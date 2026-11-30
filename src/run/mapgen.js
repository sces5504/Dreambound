// 地圖生成（照規格 WORLD_GENERATION.md，演算法在 src/run/worldgen/ 的規格參考移植）：
//   區域節點數（森林 22）→ 300 次格網候選評分 → 出口（首領）距起點約 6 步 → 起點交換 → 商人 1–2 個 → 其餘為戰鬥。
//   玩家可以走到任何相鄰節點（含已走過的），所以首領前可以多打幾間；「獵人」會逐回合佔領節點（施壓）。
// 戰鬥／商人房間在第一次抵達時才從房間池抽（規格 assignRoomOnArrival）；小頭目依「沒遇到小頭目的戰鬥房次數」曲線加入。
// 節點：{ index, x, y（0..1，畫地圖用）, type: "start"|"combat"|"merchant"|"boss", roomId（抵達前可能是 null）, edges, modifier }。

import { generateZoneTopology } from "./worldgen/world_graph.js";
import { assignZoneNodes, assignRoomOnArrival, defaultMinibossChance } from "./worldgen/room_assignment.js";
import { WorldRandomStreams } from "./worldgen/world_random.js";
import { advanceHunter } from "./worldgen/hunter.js";
import { generateWorldModifiers } from "./worldgen/world_modifiers.js";
import { NODE_MULTIPLIER } from "../content/room_mods.js";

const TYPE = { Start: "start", Combat: "combat", Merchant: "merchant", ExitBoss: "boss", Event: "event" };

const cache = new Map(); // 同一個種子的地圖結果（拓撲計算要 300 次候選，測試會重複開同種子）

/** 產生整張地圖（純資料，可存檔）。seed：uint32。 */
export function generateMap(seed, zoneDef, { difficulty = "normal", roomMods = [] } = {}) {
  const key = `${zoneDef.id}:${seed >>> 0}:${difficulty}:${roomMods.length}`;
  if (!cache.has(key)) cache.set(key, buildMap(seed, zoneDef, difficulty, roomMods));
  return structuredClone(cache.get(key));
}

function buildMap(seed, zoneDef, difficulty, roomMods) {
  const p = zoneDef.params;
  const zone = { ...p.world, startRooms: p.roomPools.start, bossRooms: p.roomPools.boss, eventRooms: [], combatRooms: p.roomPools.combat, shopRooms: p.roomPools.merchant };
  const topo = generateZoneTopology(seed, zone);
  const assigned = assignZoneNodes(seed, topo, zone);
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
 * 抵達節點（規格 ZoneManager 的旅行流程）：推進獵人一回合 → 第一次抵達時抽房間 → 戰鬥房依曲線加小頭目。
 * 回傳 { hunted }：這個節點已被獵人佔領（≥ Level1）。
 */
export function arriveAt(map, zoneDef, nodeIndex, { firstVisit, spreadChance = 0.8 }) {
  const p = zoneDef.params;
  const streams = WorldRandomStreams.fromSnapshot(map.streams);
  const node = map.nodes[nodeIndex];
  // 獵人（規格 hunter_reference）：每次旅行推進；佔領的節點會越來越強
  const h = map.hunter;
  h.currentIndex = nodeIndex;
  advanceHunter(h, {
    distances: map.distances, exitIndices: new Set([map.exit]),
    positions: map.nodes.map((nd) => [nd.x * 240, nd.y * 120]), spreadChance, spreadMultiplier: 1,
  }, streams.get(513));
  const hunted = h.statuses[nodeIndex] >= 100;
  if (hunted) h.huntLevel++;
  // 抵達才抽房間（戰鬥池／商人池用完才重填）
  const zone = { combatRooms: p.roomPools.combat, shopRooms: p.roomPools.merchant };
  node.roomId = assignRoomOnArrival({ room: node.roomId, type: node.type === "merchant" ? "Merchant" : "Combat" }, zone, map.pools, streams);
  // 小頭目（規格 applyArrivalMiniboss）：第一次抵達的戰鬥房，依「連續沒有小頭目的戰鬥房數」曲線
  if (firstVisit && node.type === "combat" && !node.modifier && !hunted) {
    const chance = defaultMinibossChance(map.visitedCombatWithoutMiniBoss);
    if (streams.get(-84711).nextFloat() < chance) { node.modifier = "miniBoss"; map.visitedCombatWithoutMiniBoss = 0; }
    else map.visitedCombatWithoutMiniBoss++;
  }
  map.streams = streams.snapshot();
  return { hunted, huntLevel: h.huntLevel };
}

/** 獵人狀態給畫面用：0 無、1 即將佔領、100+ 已佔領（等級 1–3）。 */
export const hunterStatus = (map, index) => map.hunter?.statuses[index] ?? 0;
