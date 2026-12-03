// 首領招式的聲音（純顯示層，2026-12-03 使用者：首領的招式要特別做，原本打起來很安靜）。
// 每位首領的每一招分成一種「招式類型」（近戰、重擊、衝撞、光束、齊射、法術、黑洞、召喚、瞬移、咆哮、抓取、架式），每位首領有一個「屬性」（聖、冰、火、星、暗、大地）：
//   起手（招式開始）→ 類型的起手聲（法術類用屬性的施法聲）；出手（蓄勢階段結束、真的打出去）→ 揮擊／衝撞／光束／齊射；
//   命中（首領的範圍落下 area.hit）→ 斬擊落地／砸地（大範圍＝震地）／屬性的爆炸；大招（boss.ultimate）→ 屬性的大招聲。
// 起手與出手是每幀看首領身上的招式狀態（e.action：哪一招、第幾個階段；多人客端也有同步），不靠模擬多發事件——模擬完全不動。
// 呼叫者：src/audio/sfx.js（update 每幀 createBossWatcher().scan）、src/audio/event_sounds.js（area.hit、boss.ultimate 等列）。

import { phaseKind } from "../render/enemy_anim.js";

/** 首領 → 屬性（決定法術、命中、大招用哪一種聲音）。 */
export const BOSS_THEME = {
  "enemy.riftcrown": "earth", "enemy.flintseal": "dark", "enemy.foldedge": "dark", "enemy.lampseer": "dark", "enemy.cinder_titan": "fire",
  "enemy.winterking": "ice", "enemy.duskweaver": "star", "enemy.despair_azurak": "earth", "enemy.trioath": "holy", "enemy.polaris": "holy",
  "enemy.maw_devourer": "dark", "enemy.obliviax_hunter": "dark", "enemy.erebos": "star", "enemy.light_warden": "holy",
};
export const THEMES = ["holy", "ice", "fire", "star", "dark", "earth"];

// 招式類型：melee 近戰、slam 重擊／踐踏、dash 衝撞、beam 光束、volley 齊射／彈幕、magic 法術、void 黑洞／吸引、summon 召喚、
// blink 瞬移、roar 咆哮、grab 抓取、guard 架式／護壁、silent 不發聲（轉階段由 boss.phase 事件發聲）。「類型:屬性」可以蓋掉首領的屬性。
// 招式名稱來自 src/sim/enemies/、src/sim/batches/zone_*.js 的 startAction；說明在 src/content/enemy_codex_text.js（<首領>.move.<招式>）。
export const BOSS_MOVES = {
  "enemy.riftcrown": { blink: "blink", dashAttack: "dash", lines: "magic", missiles: "volley", spawn: "summon", specialAttack: "magic", stomp: "slam", trackingStomp: "slam" },
  "enemy.flintseal": { stepArc: "dash", gatherSeal: "magic", wheelSweep: "beam", palms: "slam", phase: "silent", sealCollapse: "magic", rockLines: "slam",
    lightSpear: "volley", smokeFan: "magic", unionFist: "slam", flintRush: "dash" },
  "enemy.foldedge": { slantStep: "blink", curveStep: "dash", lineThrust: "dash", rockHammer: "slam", hangingBlades: "volley", twinReturn: "melee", shadowShift: "blink",
    backCut: "melee", spearMark: "volley", refractArray: "beam", phase: "silent" },
  "enemy.lampseer": { attack: "volley", blink: "blink", blinkBarrage: "blink", tunnelVision: "magic", hallucination: "magic", redFissure: "magic", greenOrb: "magic",
    substitution: "blink", substitutionBlink: "blink", yellowDiagram: "magic", purpleOrb: "magic" },
  "enemy.cinder_titan": { titanAltPunch: "slam", titanBomb: "volley", titanBreath: "beam", titanDash: "dash", titanJump: "slam", titanPunch: "slam", titanShield: "guard",
    titanStomp: "slam", titanSwipe: "melee" },
  "enemy.winterking": { attack: "melee", auraBlade: "magic", auraBladeRain: "volley", auraExplosion: "magic", auraSlice: "melee", capture: "grab", deathFromAbove: "slam",
    roar: "roar", summonArrow: "volley", summonSword: "summon", swipe: "melee", whirlwind: "melee" },
  "enemy.duskweaver": { blackhole: "void", createSeeds: "summon", phaseChange: "silent", pillar: "magic", starfall: "volley", stellarDash: "dash", swipe: "melee",
    teleport: "blink", altTeleport: "blink", laser: "beam", lineAtk: "volley", pullAfter: "void", pullAtk: "void", starBuff: "guard" },
  "enemy.despair_azurak": { atk: "slam", roll: "dash", stompBlock: "slam", stompGlobal: "slam", stompTarget: "slam", summonDisplacers: "summon", altAtk: "slam",
    doubleStomp: "slam", roarAtk: "roar", spawnMonsters: "summon", stompProjectile: "slam", burrow: "blink" },
  "enemy.trioath": { spawnAttack: "slam", adaptAtk: "volley", arbalest: "volley", dash: "dash", dashAttack: "dash", doom: "magic", forceAtk: "melee", goldRain: "volley",
    grab: "grab", iceBlock: "guard:ice", iceClaw: "magic:ice", jump: "slam", drop: "slam", massDelusion: "magic:dark", massSilence: "magic:dark", rageAtk: "melee",
    smiteStorm: "volley", starfall: "volley:star", swipe: "melee" },
  "enemy.polaris": { daze: "silent", holyAtk: "melee", holyCleanse: "magic", holyCounter: "guard", holyDash: "dash", holyGoldenSpear: "volley", holyPurgatory: "magic",
    holyRainFire: "volley", holyScatter: "volley", holyShortGuard: "guard", holySummon: "summon",
    monsterAtk: "melee:dark", monsterCircularSwipe: "melee:dark", monsterDash: "dash:dark", monsterJumpStomp: "slam:dark", monsterPizzaLightning: "magic:dark",
    monsterScream: "roar:dark", monsterSlashDash: "dash:dark", monsterSmite: "slam:dark" },
  "enemy.maw_devourer": { atk: "melee", shadowWalk: "blink", darkSpear: "volley", pillarOfFlame: "magic:fire", scatterShot: "volley", precisionShot: "volley",
    chainReaction: "magic", annihilation: "magic", moonlightPact: "summon", purgatory: "magic:fire", cataclysm: "magic", cataclysmEnd: "slam", shadowOverdrive: "guard",
    chomp: "melee", sliceThroat: "dash" },
  "enemy.obliviax_hunter": { atk: "melee", dashAtk: "dash", turnAtk: "melee", turretMode: "volley", needleAtk: "volley", needleBurst: "volley", artillery: "volley",
    backStep: "blink", shadowWalk: "blink", chargeSequence: "dash", chargeBroken: "silent", laugh: "silent" },
  "enemy.erebos": { atk: "melee", meteor: "magic", ripple: "magic", teleport: "blink", starRain: "volley", gaze: "beam", tormentor: "summon", blackhole: "void", antiGravity: "void" },
  "enemy.light_warden": { beamAtk: "beam", beamBarrage: "beam", lightning: "magic", summon: "summon", pulse: "magic" },
};

/** 沒列到的招式（之後新增的）用名字猜。 */
const GUESS = [
  [/phase|daze|broken/i, "silent"], [/roar|scream/i, "roar"], [/laugh|taunt/i, "silent"], [/blackhole|vortex|pull|gravity/i, "void"],
  [/summon|spawn|seed|create|pact/i, "summon"], [/blink|teleport|walk|shift|burrow|step$/i, "blink"], [/beam|laser|breath|gaze|sweep/i, "beam"],
  [/rain|barrage|missile|scatter|shot|spear|volley|arrow|artillery|needle|bomb|turret/i, "volley"], [/dash|rush|charge|roll|thrust/i, "dash"],
  [/stomp|slam|hammer|jump|drop|fist|punch|smite|quake/i, "slam"], [/grab|capture|claw/i, "grab"], [/guard|shield|counter|block/i, "guard"],
  [/atk|attack|swipe|slash|cut|blade|bite|chomp|whirl|sword/i, "melee"],
];

/** 首領的某一招 → { type, theme }（不是首領＝null）。 */
export function moveOf(contentId, action) {
  const theme0 = BOSS_THEME[contentId];
  if (!theme0) return null;
  let spec = BOSS_MOVES[contentId]?.[action];
  if (!spec) spec = GUESS.find(([re]) => re.test(action ?? ""))?.[1] ?? "magic";
  const [type, theme] = spec.split(":");
  return { type, theme: theme ?? theme0 };
}

const P = (key, gain, prio, th) => ({ key, gain, prio, th });

/** 招式開始時的起手聲（沒有＝[]）。windup＝第一個階段是蓄勢。 */
export function tellSounds(m, id, windup) {
  const th = [`btell${id}`, 300];
  switch (m.type) {
    case "melee": case "grab": return windup ? [P("boss_tell_melee", 0.6, 75, th)] : [];
    case "slam": return windup ? [P("boss_tell_slam", 0.65, 75, th)] : [];
    case "beam": return [P("boss_beam_charge", 0.7, 80, th)];
    case "volley": case "magic": return [P(`boss_cast_${m.theme}`, 0.6, 75, th)];
    case "void": return [P("boss_void", 0.8, 82, th)];
    case "summon": return [P("boss_summon", 0.7, 75, th)];
    case "blink": return [P("boss_blink", 0.6, 70, th)];
    case "roar": return [P("boss_roar", 0.9, 88, th)];
    case "guard": return [P("boss_guard", 0.6, 70, th)];
    default: return [];
  }
}

/** 蓄勢結束、真的打出去的那一刻（沒有＝[]；重擊與法術的聲音在命中時）。 */
export function strikeSounds(m, id) {
  const th = [`bstrike${id}`, 300];
  switch (m.type) {
    case "melee": return [P("boss_swing", 0.8, 78, th)];
    case "dash": return [P("boss_dash", 0.8, 78, th)];
    case "beam": return [P("boss_beam_fire", 0.85, 82, th)];
    case "volley": return [P("boss_volley", 0.7, 75, th)];
    case "grab": return [P("boss_grab", 0.8, 78, th)];
    default: return [];
  }
}

/** 首領的範圍落下（area.hit）。r＝判定半徑（圓形；其他形狀算 0）。 */
export function impactSounds(m, id, r) {
  const th = [`bimpact${id}`, 120];
  if (m.type === "melee" || m.type === "grab") return [P("boss_slash_impact", 0.8, 70, th)];
  if (m.type === "slam" || m.type === "dash") return [P(r >= 3 ? "boss_quake" : "boss_land", r >= 3 ? 0.95 : 0.8, 75, ["land", 150])];
  return [P(`boss_impact_${m.theme}`, 0.7, 70, th)];
}

export const BOSS_MOVE_KEYS = [
  "boss_tell_melee", "boss_tell_slam", "boss_beam_charge", "boss_void", "boss_summon", "boss_blink", "boss_roar", "boss_guard",
  "boss_swing", "boss_dash", "boss_beam_fire", "boss_volley", "boss_grab", "boss_slash_impact", "boss_quake", "boss_land",
  ...THEMES.flatMap((t) => [`boss_cast_${t}`, `boss_impact_${t}`]),
];

/**
 * 每幀看房裡的首領：招式換了 → 起手聲；從蓄勢階段走到出手階段 → 出手聲（每一招最多一次）。
 * 只讀實體；記憶放在 WeakMap（實體消失自動清掉）。回傳 [{ key, gain, prio, th, at }]。
 */
export function createBossWatcher() {
  const seen = new WeakMap(); // 實體 → { action（物件）, index, struck }
  return {
    scan(world) {
      const out = [];
      for (const e of world?.entities ?? []) {
        if (!e.boss || e.alive === false) continue;
        const a = e.action;
        const prev = seen.get(e);
        if (!a) { if (prev) prev.action = null; continue; }
        const m = moveOf(e.contentId, a.name);
        if (!m || m.type === "silent") { seen.set(e, { action: a, index: a.index, struck: true }); continue; }
        const kind = phaseKind(a.phases?.[a.index]?.name);
        const at = { x: e.x, y: e.y };
        if (!prev || prev.action !== a) { // 新的一招
          const windup = kind === "windup";
          for (const s of tellSounds(m, e.id, windup)) out.push({ ...s, at });
          const struck = !windup;
          if (struck) for (const s of strikeSounds(m, e.id)) out.push({ ...s, at });
          seen.set(e, { action: a, index: a.index, struck });
          continue;
        }
        if (prev.index !== a.index) {
          if (!prev.struck && kind !== "windup") { for (const s of strikeSounds(m, e.id)) out.push({ ...s, at }); prev.struck = true; }
          prev.index = a.index;
        }
      }
      return out;
    },
  };
}
