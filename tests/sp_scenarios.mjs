// 單人逐 tick 基準的情境清單（工具 tests/sp_trace.mjs；凍結 tools/freeze_sp_baseline.mjs；比對 tests/sp_baseline.test.mjs）。
// 目的：涵蓋「會被多人改造碰到」的單人程式——每位可選角色、每個區域的敵人與首領、特殊首領、各難度、
// 靈薄獄、清醒夢、詛咒、星座、既視感。**清單與腳本凍結後不要改**；要加情境就新增一項並只凍結那一項。
// plan 的寫法見 sp_trace.mjs recordScenario。

import { CURSES } from "../src/content/batches/curses.js";

const VERD = "hero.verdedge", FLINT = "hero.flinttrail", RIME = "hero.rimeforge", RIVET = "hero.rivetshade";
const LEAF = "hero.leafstitch", MOSS = "hero.mosswhisper", EMBER = "hero.emberanvil", CINDER = "hero.cinderloom";

const zone = (id) => ({ dev: { type: "zone", id } });
const GOD = { dev: { type: "god", on: true } };
const BOSS = { dev: { type: "boss" } };
const fight = (id) => ({ dev: { type: "fight", id } });
const BOSS_TICKS = 2700; // 首領戰看 45 秒（機器人無敵，只為了走過首領的招式）

/** 腳本裡 { call: 名字 } 步驟實際做的事（錄製與重播跑同一個函式）。 */
export const SETUP_CALLS = {
  // 直接掛上 6 個詛咒（心錨、誘夢病、淡憶、夢遊、帶電、痛滯），強度 2
  curses(session) {
    const ids = ["anchor_of_mind", "affliction_inductive", "faint_memory", "somnambulism", "electrified", "amplified_pain"];
    for (const id of ids) if (!CURSES[id]) throw new Error(`沒有詛咒 ${id}`);
    session.run.curses = ids.map((id) => ({ id, strength: 2, type: "travel", need: 99, progress: 0 }));
  },
  // 編輯面板的操作（session.edit）：戰鬥中換配裝會重建英雄（rebuildHero）
  swapQR(session) { const r = session.edit({ type: "swapSkills", a: "q", b: "r" }); if (!r.ok) throw new Error(`swapQR 失敗：${r.reason}`); },
  unequipQ(session) { const r = session.edit({ type: "unequip", target: { kind: "skill", slot: "q" } }); if (!r.ok) throw new Error(`unequipQ 失敗：${r.reason}`); },
};

const NODE = { node: true }, REFRESH = { refresh: true };

export const SCENARIOS = [
  // ── 每位角色正常玩幾間（不同區域、不同難度；有 GOD 的＝機器人無敵，才走得完後面區域的房間）──
  { name: "hero_verdedge_duskhusk", seed: 101, heroId: VERD, plan: [{ rooms: 5 }] },
  { name: "hero_flinttrail_inkcourt_hard", seed: 102, heroId: FLINT, difficulty: "hard", plan: [GOD, zone("zone.inkcourt"), { rooms: 4 }] },
  { name: "hero_rimeforge_darkcave", seed: 103, heroId: RIME, plan: [zone("zone.darkcave"), { rooms: 4 }] },
  { name: "hero_rivetshade_kilnridge_easy", seed: 104, heroId: RIVET, difficulty: "easy", plan: [zone("zone.kilnridge"), { rooms: 4 }] },
  { name: "hero_leafstitch_frostflint", seed: 105, heroId: LEAF, plan: [zone("zone.frostflint"), { rooms: 4 }] },
  { name: "hero_mosswhisper_windmast", seed: 106, heroId: MOSS, plan: [GOD, zone("zone.windmast"), { rooms: 4 }] },
  { name: "hero_emberanvil_hushbell", seed: 107, heroId: EMBER, plan: [GOD, zone("zone.hushbell"), { rooms: 4 }] },
  { name: "hero_cinderloom_nightmare", seed: 108, heroId: CINDER, difficulty: "nightmare", plan: [{ rooms: 4 }] },
  // ── 一局的規則變化 ──
  { name: "rules_limbo3", seed: 201, heroId: VERD, options: { limbo: 3, lucidDreams: ["lucid.fish_scales", "lucid.grievous_wounds", "lucid.overpopulation"] }, plan: [{ rooms: 4 }] },
  { name: "rules_lucid_chaotic", seed: 202, heroId: FLINT, options: { lucidDreams: ["lucid.false_lifeline", "lucid.kind_armadillo", "lucid.embrace_mortality", "lucid.harmless_whispers", "lucid.darkest_urge", "lucid.wild"] }, plan: [{ rooms: 4 }] },
  // 宿命沼沒放進來：機器人不會選苦難之種，出口會一直鎖著（它有自己的測試 tests/lucid_dreams.test.mjs）
  { name: "rules_lucid_evil", seed: 203, heroId: RIME, options: { lucidDreams: ["lucid.mad_life", "lucid.prudent_jellyfish", "lucid.sparkling_dream_flask", "lucid.bland_star_soup"] }, plan: [{ rooms: 4 }] },
  { name: "rules_curses", seed: 204, heroId: VERD, plan: [{ call: "curses" }, { rooms: 4 }] },
  { name: "rules_stars_dejavu", seed: 205, heroId: VERD, options: { stars: [{ id: "star.mist_attack_damage", level: 4 }, { id: "star.start_skill", level: 4 }, { id: "star.dismantle_bonus", level: 5 }], dejavu: "skill.ink_bolt" }, plan: [{ rooms: 5 }] },
  // ── 英雄被重建、房間被重建的路徑（多人改造會重寫這兩條）──
  { name: "edit_midcombat", seed: 206, heroId: VERD, plan: [NODE, { ticks: 500 }, { call: "swapQR" }, { ticks: 300 }, { call: "swapQR" }, { ticks: 300 }, { call: "unequipQ" }, { rooms: 2 }] },
  { name: "continue_midroom", seed: 207, heroId: FLINT, plan: [NODE, { ticks: 300 }, REFRESH, { rooms: 1 }, NODE, { ticks: 600 }, REFRESH, { rooms: 1 }] },
  // ── 每個區域的首領（機器人無敵，看 45 秒）──
  { name: "boss_riftcrown", seed: 301, heroId: VERD, plan: [GOD, BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_inkcourt", seed: 302, heroId: FLINT, plan: [GOD, zone("zone.inkcourt"), BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_inkcourt_hard", seed: 303, heroId: VERD, difficulty: "nightmare", plan: [GOD, zone("zone.inkcourt"), BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_lampseer", seed: 304, heroId: RIME, plan: [GOD, zone("zone.darkcave"), BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_cinder_titan", seed: 305, heroId: RIVET, plan: [GOD, zone("zone.kilnridge"), BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_winterking", seed: 306, heroId: LEAF, plan: [GOD, zone("zone.frostflint"), BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_duskweaver", seed: 307, heroId: MOSS, plan: [GOD, zone("zone.windmast"), BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_despair_azurak", seed: 308, heroId: EMBER, plan: [GOD, zone("zone.hushbell"), BOSS, { ticks: BOSS_TICKS }] },
  { name: "boss_trioath", seed: 309, heroId: CINDER, plan: [GOD, zone("zone.pivotlight"), BOSS, { ticks: BOSS_TICKS * 2 }] },
  // ── 特殊首領 ──
  { name: "special_polaris", seed: 401, heroId: VERD, plan: [GOD, fight("enemy.polaris"), { ticks: BOSS_TICKS }] },
  { name: "special_maw", seed: 402, heroId: FLINT, plan: [GOD, fight("enemy.maw_devourer"), { ticks: BOSS_TICKS }] },
  { name: "special_obliviax", seed: 403, heroId: RIME, plan: [GOD, fight("enemy.obliviax_hunter"), { ticks: BOSS_TICKS }] },
  { name: "special_erebos", seed: 404, heroId: RIVET, plan: [GOD, fight("enemy.erebos"), { ticks: BOSS_TICKS }] },
  { name: "special_light_warden", seed: 405, heroId: LEAF, plan: [GOD, fight("enemy.light_warden"), { ticks: BOSS_TICKS }] },
];
