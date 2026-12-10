// 量測用的固定場景（demos/perf/bench.js、區域場景頁 demos/hd2d_zones/、HD-2D 場景描述快照共用）：固定種子＋自動駕駛 → 每次跑的內容一樣，數字才能互相比。
// buildWorld(content, scene) 回傳一個建好的房間 world（英雄不會倒下）。
// 壓力場景 STRESS（量測頁 &scene=stress；不在 SCENES 裡，過關標準照舊看三個固定場景）：大量敵人＋技能連發同時，stressTick 每個 tick 補敵人、改命令。

import { createWorld } from "../../src/sim/world.js";
import { newRun } from "../../src/run/run.js";
import { generateEncounter, withSectionWaves } from "../../src/run/encounters.js";
import { createEnemy } from "../../src/sim/enemies/common.js";
import { reachableSpot } from "../../src/sim/room_path.js";
import { createRng, nextFloat } from "../../src/sim/rng.js";

/** 三個固定場景：一般戰鬥、首領戰、敵人多的戰鬥（區域索引高 → 波數與人口多；敵人耐打 → 場上會累積）。 */
export const SCENES = [
  { key: "combat", label: "一般戰鬥（暮穗林）", zone: "zone.duskhusk", boss: false, seed: 4101, cleared: 3, zoneIndex: 0 },
  { key: "boss", label: "首領戰（裂冠）", zone: "zone.duskhusk", boss: true, seed: 4102, cleared: 6, zoneIndex: 0 },
  { key: "crowd", label: "敵人多的戰鬥（熔脊）", zone: "zone.kilnridge", boss: false, seed: 4103, cleared: 8, zoneIndex: 5, tough: 12 },
];

/**
 * 壓力場景（使用者 2026-12-10「大量技能／大量敵人，同時」）：暮穗林的戰鬥房，場上一直維持 STRESS_ENEMIES 隻敵人（被打死就在英雄附近補，出生與死亡的特效一直有）、
 * 兩隻帶特技的小頭目（旋箭、冰環；死了也補）；英雄四個槽都是範圍大、特效重的記憶，冷卻每個 tick 歸零、每 8 個 tick 換一個鍵放，同時一直普攻。
 * 數字都是假設（量測用），敵人生命 ×4（技能連發下約幾秒一隻，死亡與補位一直發生）。
 */
export const STRESS_ENEMIES = 40;
export const STRESS = {
  key: "stress", label: `壓力：${STRESS_ENEMIES} 隻敵人＋四個技能連發（暮穗林）`, zone: "zone.duskhusk", boss: false, seed: 4104, cleared: 6, zoneIndex: 3,
  stress: { enemies: STRESS_ENEMIES, hp: 4, minibosses: ["spinning_arrow", "ice_aura"], skills: { q: "skill.frost_fan", w: "skill.whirl_blade", e: "skill.glacier_stomp", r: "skill.resolve" } },
};
const STRESS_FOES = ["enemy.buttonback", "enemy.buttonback", "enemy.mossbladder", "enemy.bristlefoot", "enemy.slatepincer", "enemy.burlmaul"];

/** 壓力場景每個 tick（stepWorld 之前）：補敵人、冷卻歸零、改命令（cmd 是自動駕駛給的，這裡直接改）。tick＝第幾個 tick。 */
export function stressTick(w, cmd, tick) {
  const st = w.stressState ??= { rng: createRng(w.roomSeed ^ 0x5eed), n: 0 };
  const cfg = STRESS.stress, h = w.hero;
  const alive = w.entities.filter((e) => e.alive && e.type === "enemy");
  const place = () => { const a = nextFloat(st.rng) * Math.PI * 2, d = 2.5 + nextFloat(st.rng) * 5; return reachableSpot(w, h.x, h.y, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d); };
  for (const effect of cfg.minibosses) if (!alive.some((e) => e.miniBoss && e.mbEffect?.id === effect)) { const p = place(); createEnemy(w, "enemy.slatepincer", p.x, p.y, { scale: { hp: cfg.hp * 3, damage: 1 }, miniBoss: true, spec: { miniBossEffect: effect } }); }
  for (let k = alive.filter((e) => !e.miniBoss).length; k < cfg.enemies; k++) { const p = place(); createEnemy(w, STRESS_FOES[st.n++ % STRESS_FOES.length], p.x, p.y, { scale: { hp: cfg.hp, damage: 1 } }); }
  for (const sk of Object.values(h.skills)) { sk.cooldownUntil = 0; sk.charges = sk.maxCharges; sk.rechargeAt = 0; }
  const key = ["q", "w", "e", "r"][Math.floor(tick / 8) % 4];
  Object.assign(cmd, { q: key === "q", w: key === "w", e: key === "e", r: key === "r", attack: true });
  return cmd;
}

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
  if (s.stress) for (const [slot, id] of Object.entries(s.stress.skills)) equipment.slots[slot] = { uid: 900 + slot.charCodeAt(0), id, level: 1 }; // 壓力場景：四個槽換成特效重的記憶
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
