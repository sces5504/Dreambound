// 記憶（技能）與精華的「特效種類 → 聲音」（純顯示層，2026-12-03 使用者：招式、記憶、精粹的特效要有聲音和回饋感）。
// 看技能資料上的 pixelfx 配方（src/content/skill_fx_recipes.js 合併到 def.fx.pfx／精華 def.fx）：畫面放什麼特效，就配同一類的聲音——
// 斬波配斬擊聲、砸地配重擊、雷配雷、花配自然…，不用每個技能各寫一次，新增的技能自動有聲音。
// 呼叫者：src/audio/event_sounds.js（skill.fx、essence.proc 兩列）；tests/audio_events.test.mjs。

/** 特效名稱（"分類/名字"）→ 聲音家族。先查完整名稱，再查分類。 */
const BY_NAME = {
  "impacts/ground-slam": "slam", "impacts/heavy-landing": "slam", "nature/quake": "slam", "nature/earth-spike": "slam", "explosions/dirt-explosion": "slam",
  "impacts/hit-spark": "blunt", "impacts/blunt-hit": "blunt", "impacts/crit-hit": "blunt", "impacts/bullet-impact": "blunt", "impacts/ricochet": "blunt",
  "impacts/hit-flash": "blunt", "impacts/parry": "blunt", "melee/uppercut": "blunt",
  "explosions/implosion": "implosion", "shadow/black-hole": "implosion", "shadow/void-orb": "implosion", "shadow/eclipse": "implosion", "water/whirlpool": "implosion",
  "holy/heal": "heal", "holy/heal-aoe": "heal", "nature/healing-bloom": "heal", "holy/divine-shield": "holy",
  "custom/energy-beam": "beam", "projectiles/laser-bolt": "beam", "scifi/emp-blast": "lightning",
  "custom/crescent-wave": "blade", "custom/sword-wave": "blade", "custom/arc-sweep": "blade", "custom/claw-rake": "blade", "custom/blade-cyclone": "blade",
  "custom/crescent-slash": "blade", "custom/cleave-crack": "slam", "custom/jaw-chomp": "blunt", "custom/ice-spike-ring": "ice",
  "custom/bolt-link": "lightning", "custom/spark-pop": "blunt", "custom/frost-cone": "ice", "custom/ground-zone": "arcane", "custom/guard-arc": "holy", "custom/cone-wave": "shadow",
  "nature/toxic-puddle": "nature", "status/bleeding": "blunt",
};
const BY_CATEGORY = {
  melee: "blade", impacts: "blunt", explosions: "explosion", fire: "fire", ice: "ice", lightning: "lightning", holy: "holy",
  shadow: "shadow", arcane: "arcane", nature: "nature", water: "water", scifi: "beam", critters: "nature", spawn: "arcane",
};

/** 一個特效名稱的聲音家族（不認得＝null）。custom/buff-aura 等「身上的光」不算（另有增益聲）。 */
export function fxFamily(name) {
  if (typeof name !== "string") return null;
  return BY_NAME[name] ?? BY_CATEGORY[name.split("/")[0]] ?? null;
}

/** 配方清單（[{ fx }...]）裡第一個認得的家族。 */
export function familyOf(list) {
  for (const it of Array.isArray(list) ? list : []) { const f = fxFamily(it?.fx ?? it); if (f) return f; }
  return null;
}

/** 技能某個階段的配方：先找「phase.細分」（strike.big…），再找 phase。variant：這次事件的細分（有給就先看 phase.variant；
 *  例：引燃的單體命中 strike.small 不能拿爆炸的 strike 來決定打擊感）。 */
export function recipeFamily(def, phase, variant = null) {
  const pfx = def?.fx?.pfx;
  if (!pfx || typeof pfx !== "object") return null;
  if (variant && pfx[`${phase}.${variant}`]) return familyOf(pfx[`${phase}.${variant}`]);
  if (pfx[phase]) return familyOf(pfx[phase]);
  for (const [k, v] of Object.entries(pfx)) if (k.startsWith(phase + ".")) { const f = familyOf(v); if (f) return f; }
  return null;
}

// 家族 → 音效鍵。命中（strike／hit）、施放（cast／release／charge）、精華觸發（proc）各一張。
export const STRIKE_KEY = {
  blade: "skill_blade", slam: "skill_slam", blunt: "skill_blunt", explosion: "explosion", implosion: "skill_implosion",
  fire: "fire_hit", ice: "ice_hit", lightning: "skill_lightning", holy: "light_hit", heal: "light_hit", shadow: "dark_hit", // heal：治療類記憶的命中改用聖光聲（使用者 2026-12-04：移除回血的音效）
  arcane: "skill_arcane", nature: "skill_nature", water: "skill_water", beam: "skill_beam",
};
export const CAST_KEY = {
  fire: "fire_cast", ice: "ice_cast", lightning: "lightning_cast", holy: "light_cast", heal: "light_cast", shadow: "dark_cast", implosion: "dark_cast",
  nature: "nature_cast", water: "water_cast", arcane: "magic_cast", beam: "lightning_cast", explosion: "fire_cast",
};
export const PROC_KEY = {
  fire: "proc_fire", explosion: "proc_impact", ice: "proc_ice", holy: "proc_holy", heal: "proc_holy", blunt: "proc_impact", blade: "proc_impact", slam: "proc_impact",
  lightning: "proc_lightning", beam: "proc_lightning", shadow: "proc_shadow", implosion: "proc_shadow", arcane: "proc_arcane",
  nature: "proc_nature", water: "proc_nature",
};
/** 元素（舊的判斷：技能的傷害元素或特效風格）→ 家族，配方認不出來時用。 */
export const ELEMENT_FAMILY = { ice: "ice", fire: "fire", light: "holy", dark: "shadow" };

/** 精華觸發事件（essence.proc 的 subKind）→ 精華資料（fx.procKind 相同的那一個）。每份內容建一次表。 */
const procIndex = new WeakMap();
export function essenceForProc(content, subKind) {
  if (!content?.all || !subKind) return null;
  let map = procIndex.get(content);
  if (!map) { map = new Map(); for (const d of content.all("essence")) if (d.fx?.procKind) map.set(d.fx.procKind, d); procIndex.set(content, map); }
  return map.get(subKind) ?? null;
}

export const ALL_FX_KEYS = [...new Set([...Object.values(STRIKE_KEY), ...Object.values(CAST_KEY), ...Object.values(PROC_KEY)])];
