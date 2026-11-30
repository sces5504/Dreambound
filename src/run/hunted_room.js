// 被獵人佔領的房間（run 層，規格 portable/HUNTER_PROGRESSION.md、RoomMod_Hunted、RoomMonsters.WelcomingSpawnRoutine）：
//   Hunted 修飾器 → 波次人口 ×spawnedPopMultiplier、每隻怪 addedHunterChance 機率帶獵人增益；
//   節點已被佔領（≥ Level1）→ 每次進房（含回訪）一組迎接波（人口 × 房間面積曲線 × Hunted 人口倍率）。
// 數值在 src/content/hunted.js；房內流程在 src/sim/hunted.js。呼叫者：run.js roomSetup。

import { generateEncounter } from "./encounters.js";
import { createRng, hashSeed, range } from "../sim/rng.js";
import { hermiteCurve } from "../sim/essences.js";
import { layoutOf } from "../content/room_layouts/index.js";
import { makeGrid } from "../sim/room_grid.js";
import { HUNTED, HUNTED_MOD, WELCOMING, NO_MERCHANT_MOD, BACKPACK_MOD } from "../content/hunted.js";

export const isHuntedNode = (node) => (node.mods ?? []).includes(HUNTED_MOD);

/** 規格 room.map.mapData.area：原版房間＝可走格面積（平方單位），手做房間＝寬×高。 */
const areaCache = new Map();
export function roomArea(content, roomId) {
  if (!areaCache.has(roomId)) {
    const p = content.get(roomId).params, L = p.layout ? layoutOf(p.layout) : null;
    let area = p.w * p.h;
    if (L) { const g = makeGrid(L); let n = 0; for (const v of g.walk) n += v ? 1 : 0; area = n * g.cell * g.cell; }
    areaCache.set(roomId, area);
  }
  return areaCache.get(roomId);
}

/** Hunted 修飾器的人口倍率（波次預算的乘數；沒有 Hunted＝1）。huntLevel：整局獵殺等級（進房時已 +1）。 */
export const huntedPopulation = (node, huntLevel) => (isHuntedNode(node) ? HUNTED.spawnedPopMultiplier(huntLevel) : 1);

/**
 * 把獵人的效果掛到遭遇上：encounter.hunterChance／hunterLevel（波次怪物擲獵人增益）、encounter.welcome（迎接波，進房就刷）。
 * encOpts：roomSetup 產生遭遇用的參數（迎接波沿用區域、難度、已清節點數）。
 */
export function withHunted(content, run, zone, node, entry, encounter, encOpts) {
  const L = entry.huntLevel ?? run.map.hunter?.huntLevel ?? 0;
  const hunterChance = isHuntedNode(node) ? HUNTED.addedHunterChance(L) : 0;
  if (hunterChance > 0 && encounter.kind === "waves") encounter = { ...encounter, hunterChance, hunterLevel: L };
  if (!entry.hunted || node.type === "boss" || !zone.params.encounters?.combat) return encounter;
  const firstVisit = run.visited.filter((v) => v === node.index).length <= 1;
  const seed = hashSeed(`${entry.roomSeed}:welcome`);
  // 規格：轉場後等 0.5–1 秒；有主要修飾器（Hunted 本身就是主要修飾器）且第一次進入再等 1.25 秒；刷怪規則的初始延遲 ×0.1
  const delay = range(createRng(seed), WELCOMING.delay[0], WELCOMING.delay[1]) + (firstVisit && isHuntedNode(node) ? WELCOMING.mainModDelay : 0);
  const population = hermiteCurve(WELCOMING.popByArea, roomArea(content, node.roomId)) * huntedPopulation(node, L);
  const w = generateEncounter(content, zone, { ...encOpts, nodeType: "combat", roomSeed: seed, miniBoss: false, mods: [], population });
  if (w.kind !== "waves") return encounter;
  return { ...encounter, welcome: { waves: w.waves, scale: w.scale, delay: delay + (w.initialDelay ?? 0) * WELCOMING.initDelayMultiplier, hunterChance, hunterLevel: L } };
}

/** 商人撤離了（規格 RoomMod_NoMerchant）：不開店、不顯示商人。 */
export const merchantFled = (node) => (node.mods ?? []).includes(NO_MERCHANT_MOD);

/**
 * 商人的背包（規格 RoomMod_MerchantBackpack → Shrine_Merchant_Backpack，lockedUntilCleared）：放在商人原本的位置，進房時補放一次（存在 run.roomProps）。
 * 撿起的效果在 src/run/room_props.js useRoomProp（kind "backpack"）。
 */
export function placeBackpack(content, run, nodeIndex) {
  const node = run.map.nodes[nodeIndex];
  if (!(node.mods ?? []).includes(BACKPACK_MOD) || !node.roomId) return;
  run.roomProps = run.roomProps ?? {};
  const props = (run.roomProps[nodeIndex] = run.roomProps[nodeIndex] ?? []);
  if (props.some((p) => p.kind === "backpack")) return;
  const at = content.get(node.roomId).params.altar; // 商人房的 altar＝商人站的位置
  props.push({ kind: "backpack", x: at.x, y: at.y, locked: true, used: false });
}
