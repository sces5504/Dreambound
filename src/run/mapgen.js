// 地圖生成（照規格 WORLD_GENERATION.md，演算法在 src/run/worldgen/ 的規格參考移植）：
//   區域節點數（森林 22）→ 300 次格網候選評分 → 出口（首領）距起點約 6 步 → 起點交換 → 商人 1–2 個 → 其餘為戰鬥。
//   玩家可以走到任何相鄰節點（含已走過的），所以首領前可以多打幾間；「獵人」會逐回合佔領節點（施壓）。
// 戰鬥／商人房間在第一次抵達時才從房間池抽（規格 assignRoomOnArrival）；小頭目依「沒遇到小頭目的戰鬥房次數」曲線加入（applyArrivalMiniboss）。
// 獵人佔領的節點：拿掉一個主要修飾器、加 Hunted（roommod.hunted），商人撤離（src/content/hunted.js）。
// 節點：{ index, x, y（0..1，畫地圖用）, type: "start"|"combat"|"merchant"|"boss", roomId（抵達前可能是 null）, edges, modifier }。

import { generateZoneTopology } from "./worldgen/world_graph.js";
import { assignZoneNodes, assignRoomOnArrival, applyArrivalMiniboss } from "./worldgen/room_assignment.js";
import { WorldRandomStreams } from "./worldgen/world_random.js";
import { advanceHunter } from "./worldgen/hunter.js";
import { generateWorldModifiers } from "./worldgen/world_modifiers.js";
import { NODE_MULTIPLIER } from "../content/room_mods.js";
import { HUNTED_MOD, NO_MERCHANT_MOD, BACKPACK_MOD } from "../content/hunted.js";

const TYPE = { Start: "start", Combat: "combat", Merchant: "merchant", ExitBoss: "boss", Event: "event" };

const cache = new Map(); // 同一個種子的地圖結果（拓撲計算要 300 次候選，測試會重複開同種子）

/** 產生整張地圖（純資料，可存檔）。seed：uint32。 */
/** zoneIndex：區域索引（規格 assignZoneNodes：區域 0 的商人放在離起點近的地方，之後的區域隨機）。 */
export function generateMap(seed, zoneDef, { difficulty = "normal", roomMods = [], zoneIndex = 0 } = {}) {
  const key = `${zoneDef.id}:${seed >>> 0}:${difficulty}:${roomMods.map((m) => m.id).join(",")}:${zoneIndex > 0 ? 1 : 0}`;
  if (!cache.has(key)) cache.set(key, buildMap(seed, zoneDef, difficulty, roomMods, zoneIndex));
  return structuredClone(cache.get(key));
}

function buildMap(seed, zoneDef, difficulty, roomMods, zoneIndex) {
  const p = zoneDef.params;
  const zone = { ...p.world, startRooms: p.roomPools.start, bossRooms: p.roomPools.boss, eventRooms: [], combatRooms: p.roomPools.combat, shopRooms: p.roomPools.merchant };
  const topo = generateZoneTopology(seed, zone);
  const assigned = assignZoneNodes(seed, topo, zone, { zoneIndex });
  // 房間修飾器（規格 generateWorldModifiers：每個修飾器獨立亂數、Chance／Count／Ratio、互斥）
  const byType = new Map(roomMods.map((m) => [m.record.type, m]));
  const mult = NODE_MULTIPLIER[difficulty] ?? NODE_MULTIPLIER.normal;
  generateWorldModifiers({
    seed, nodes: assigned.nodes, hunterStart: assigned.hunterStart, nextId: 1,
    modifiers: roomMods.map((m) => ({ ...m.record, name: m.record.type })),
    resolveModifier: (type) => byType.get(type)?.record ?? {},
    difficulty: { beneficialNodeMultiplier: mult.beneficial, harmfulNodeMultiplier: mult.harmful },
    canSpawnAtNode: (m, index) => !m.minStartDistance || topo.distances[0][index] > 2, // 規格：林火在區域 0 要離起點 > 2 步
  });
  const n = topo.points.length;
  const xs = topo.points.map((pt) => pt[0]), ys = topo.points.map((pt) => pt[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const nodes = topo.points.map((pt, i) => ({
    index: i,
    x: (pt[0] - minX) / Math.max(1, maxX - minX),
    y: (pt[1] - minY) / Math.max(1, maxY - minY),
    type: TYPE[assigned.nodes[i].type] ?? "combat",
    roomId: assigned.nodes[i].room,
    edges: topo.rows[i].map((edge, j) => (edge ? j : -1)).filter((j) => j >= 0),
    mods: assigned.nodes[i].modifiers.map((m) => byType.get(m.type)?.id).filter(Boolean),
    modifier: assigned.nodes[i].modifiers.some((m) => m.type === "RoomMod_SpawnMiniBoss") ? "miniBoss" : null,
    // 距出口步數（地圖提示用）
    toExit: topo.distances[i][topo.exit],
  }));
  return {
    nodes,
    exit: topo.exit,
    distances: topo.distances.flat(),
    points: topo.points.map((pt) => [pt[0], pt[1]]), // 規格節點原始座標（獵人擴散用距離；nodes 的 x/y 是正規化過的畫面座標）
    worldSeed: seed >>> 0,
    pools: { combat: [], shop: [] },
    streams: new WorldRandomStreams(seed).snapshot(),
    visitedCombatWithoutMiniBoss: 0,
    hunter: { statuses: Array(n).fill(0), startIndex: assigned.hunterStart, currentIndex: 0, skippedTurns: assigned.hunterSkippedTurns, credit: 0, huntLevel: 0, disabled: false },
  };
}

export function isAdjacent(map, from, to) {
  return map.nodes[from]?.edges.includes(to) ?? false;
}

/**
 * 抵達節點（規格 ZoneManager 旅行流程 1340–1450 行的順序）：
 *   第一次抵達抽房間 → 小頭目擲骰（applyArrivalMiniboss：有主要修飾器的房只累計）→ 獵人推進一回合（擴散係數讀「出發」節點）
 *   → 依獵人狀態更新各節點修飾器（佔領：拿掉一個主要修飾器、加 Hunted；商人撤離）→ 目前節點改成目的地 → 目的地已被佔領就獵殺等級 +1。
 * isMain(id)：修飾器 id 是不是主要修飾器（run.js 傳內容表的 record.isMain）。
 * 回傳 { hunted, huntLevel }：hunted＝目的地已被獵人佔領（≥ Level1，會有迎接波）。
 */
export function arriveAt(map, zoneDef, nodeIndex, { firstVisit, spreadChance = 0.8, spreadMultiplier = 1, isMain = () => false }) {
  const p = zoneDef.params;
  const streams = WorldRandomStreams.fromSnapshot(map.streams);
  const node = map.nodes[nodeIndex];
  const h = map.hunter;
  // 抵達才抽房間（戰鬥池／商人池用完才重填）
  const zone = { combatRooms: p.roomPools.combat, shopRooms: p.roomPools.merchant };
  node.roomId = assignRoomOnArrival({ room: node.roomId, type: node.type === "merchant" ? "Merchant" : "Combat" }, zone, map.pools, streams);
  // 小頭目（規格 applyArrivalMiniboss，原樣移植）：第一次抵達的戰鬥房，依「連續沒有小頭目的戰鬥房數」曲線；有主要修飾器（含 Hunted）只累計
  const counter = { visitedCombatNodesWithoutMiniBoss: map.visitedCombatWithoutMiniBoss ?? 0 };
  applyArrivalMiniboss({
    node: { type: node.type === "combat" ? "Combat" : node.type, modifiers: modifierList(node).map((id) => ({ type: id === MINIBOSS_MOD ? "RoomMod_SpawnMiniBoss" : id, id })) },
    zone: { disableRoomModifiers: !!p.disableRoomModifiers }, isTravelingRoom: true, visitedRoomSave: firstVisit ? null : true, run: counter, streams,
    resolveModifier: (type) => ({ isMain: type === "RoomMod_SpawnMiniBoss" || isMain(type) }),
    addMiniboss: () => { node.modifier = "miniBoss"; },
  });
  map.visitedCombatWithoutMiniBoss = counter.visitedCombatNodesWithoutMiniBoss;
  // 獵人（規格 hunter_reference）：每次旅行推進；currentIndex 還是出發節點（規格 AdvanceHunterTurn 早於 SetCurrentNodeIndex）
  advanceHunter(h, {
    distances: map.distances, exitIndices: new Set([map.exit]),
    positions: map.points ?? map.nodes.map((nd) => [nd.x * 240, nd.y * 120]), // 舊存檔沒有原始座標：退回正規化座標
    spreadChance, spreadMultiplier, // spreadMultiplier：靈薄獄深度 1 ×1.2（規格 ZoneManager.hunterSpreadMultiplier；src/run/limbo.js）
  }, streams.get(513));
  updateModifiersByHunterStatus(map, nodeIndex, isMain);
  h.currentIndex = nodeIndex;
  const hunted = h.statuses[nodeIndex] >= 100;
  if (hunted) h.huntLevel++;
  map.streams = streams.snapshot();
  return { hunted, huntLevel: h.huntLevel };
}

const MINIBOSS_MOD = "roommod.spawn_miniboss";
/** 節點的修飾器清單（規格 WorldNodeData.modifiers 的順序）：node.mods，抵達時才加的小頭目（node.modifier）排最後。 */
const modifierList = (node) => [...(node.mods ?? []), ...(node.modifier === "miniBoss" && !(node.mods ?? []).includes(MINIBOSS_MOD) ? [MINIBOSS_MOD] : [])];
function removeModifier(node, id) {
  node.mods = (node.mods ?? []).filter((m) => m !== id);
  if (id === MINIBOSS_MOD) node.modifier = null;
}

/**
 * 規格 ZoneManager.UpdateModifiersByHunterStatus（逐節點、讀當下快照）：
 *   有 Hunted 但狀態是 None／AboutToBeTaken → 拿掉；狀態 None、或目的地正是 AboutToBeTaken → 跳過；
 *   商人節點兩種撤離修飾器都沒有 → 加 MerchantBackpack、NoMerchant；從快照末端往前拿掉第一個主要、非 Hunted 的修飾器（至多一個）；
 *   快照沒有 Hunted 才加 Hunted（第一步剛拿掉的也算有，當次不重加）。
 */
export function updateModifiersByHunterStatus(map, destination, isMain) {
  const st = map.hunter.statuses;
  for (const node of map.nodes) {
    const i = node.index, snapshot = modifierList(node);
    if (snapshot.includes(HUNTED_MOD) && (st[i] === 0 || st[i] === 1)) removeModifier(node, HUNTED_MOD);
    if (st[i] === 0 || (st[i] === 1 && i === destination)) continue;
    if (node.type === "merchant" && !snapshot.includes(BACKPACK_MOD) && !snapshot.includes(NO_MERCHANT_MOD)) node.mods = [...(node.mods ?? []), BACKPACK_MOD, NO_MERCHANT_MOD];
    for (let k = snapshot.length - 1; k >= 0; k--) {
      const id = snapshot[k];
      if (id !== HUNTED_MOD && (id === MINIBOSS_MOD || isMain(id))) { removeModifier(node, id); break; }
    }
    if (!snapshot.includes(HUNTED_MOD)) node.mods = [...(node.mods ?? []), HUNTED_MOD];
  }
}

/** 獵人狀態給畫面用：0 無、1 即將佔領、100+ 已佔領（等級 1–3）。 */
export const hunterStatus = (map, index) => map.hunter?.statuses[index] ?? 0;
