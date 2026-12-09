// 量測用的固定場景（demos/perf/bench.js 與 HD-2D 試作 demos/hd2d/ 共用）：固定種子＋自動駕駛 → 每次跑的內容一樣，數字才能互相比。
// buildWorld(content, scene) 回傳一個建好的房間 world（英雄不會倒下）。

import { createWorld } from "../../src/sim/world.js";
import { newRun } from "../../src/run/run.js";
import { generateEncounter, withSectionWaves } from "../../src/run/encounters.js";

/** 三個固定場景：一般戰鬥、首領戰、敵人多的戰鬥（區域索引高 → 波數與人口多；敵人耐打 → 場上會累積）。 */
export const SCENES = [
  { key: "combat", label: "一般戰鬥（暮穗林）", zone: "zone.duskhusk", boss: false, seed: 4101, cleared: 3, zoneIndex: 0 },
  { key: "boss", label: "首領戰（裂冠）", zone: "zone.duskhusk", boss: true, seed: 4102, cleared: 6, zoneIndex: 0 },
  { key: "crowd", label: "敵人多的戰鬥（熔脊）", zone: "zone.kilnridge", boss: false, seed: 4103, cleared: 8, zoneIndex: 5, tough: 12 },
];

/**
 * 網址指定的場景（任何一區的任何一間房；#39，給各區的場景量建畫面與每幀時間）：&zone=zone.inkcourt&room=room.spec_0183（不給 room＝那一區的第一間戰鬥房；
 * 首領房自動當首領戰）。沒有 zone＝null（照三個固定場景量）。區域索引 3、已清 3 房（假設：中段的難度）。
 */
export function sceneFromParams(content, params) {
  const zone = params.get("zone");
  if (!zone || !content.has(zone)) return null;
  const room = params.get("room") || content.get(zone).params.roomPools.combat[0];
  const boss = content.get(room).params.type === "boss";
  return { key: "custom", label: `指定的房間（${zone}）`, zone, room, boss, seed: Number(params.get("seed")) || 4100, cleared: 3, zoneIndex: 3 };
}

// s.nodeType（選用）："rest"（起點）、"merchant"、"antechamber"＝不打架的房間（沒有敵人、一進來就已清）；不給＝照 s.boss 是首領戰或一般戰鬥（區域場景對照頁 demos/hd2d_zones/ 用）。
export function buildWorld(content, s) {
  const zone = content.get(s.zone), pools = zone.params.roomPools;
  const roomId = s.room ?? (s.boss ? pools.boss[0] : pools.combat[0]);
  const opts = { nodeType: s.nodeType ?? (s.boss ? "boss" : "combat"), roomSeed: s.seed, clearedCount: s.cleared, difficulty: "normal", zoneIndex: s.zoneIndex };
  const fight = opts.nodeType === "combat" || opts.nodeType === "boss";
  let encounter = fight ? generateEncounter(content, zone, opts) : { kind: "none", scale: { hp: 1, damage: 1 } };
  if (fight) encounter = withSectionWaves(content, zone, encounter, opts, content.get(roomId).params.combatSections ?? 0);
  const special = content.get(roomId).params.specialBoss; // 特殊首領房：首領換成那位特殊首領（同 src/run/run.js）
  if (special && encounter.kind === "boss") encounter = { ...encounter, boss: special };
  if (s.boss) encounter = { ...encounter, initialDelay: 0.2, scale: { ...encounter.scale, bossHp: (encounter.scale.bossHp ?? 1) * 6 } }; // 首領 6 倍血：15 秒內打不完
  if (s.tough) encounter = { ...encounter, scale: { ...encounter.scale, hp: (encounter.scale.hp ?? 1) * s.tough } }; // 敵人變耐打：場上才會累積很多隻
  const equipment = s.equipment ?? newRun(content, { seed: s.seed, heroId: s.hero ?? "hero.verdedge" }).equipment; // s.equipment：HD-2D 試作換整組技能用
  const w = createWorld({ content, roomId, roomSeed: s.seed, nodeType: opts.nodeType, depth: 3, encounter, heroSetup: { heroId: s.hero ?? "hero.verdedge", equipment, hp: null, level: 5 } });
  const sec = w.room.sections?.find((x) => x.combat);
  if (sec?.pivot && !s.boss) { w.hero.x = sec.pivot.x; w.hero.y = sec.pivot.y; }
  w.devGod = true;
  return w;
}

/** 一串毫秒數的統計（平均、中位、95%、最慢）。 */
export const stat = (list) => {
  const a = [...list].sort((x, y) => x - y), n = a.length;
  const r = (v) => Math.round(v * 100) / 100;
  return n ? { mean: r(a.reduce((x, y) => x + y, 0) / n), p50: r(a[n >> 1]), p95: r(a[Math.floor(n * 0.95)]), max: r(a[n - 1]) } : { mean: 0, p50: 0, p95: 0, max: 0 };
};
