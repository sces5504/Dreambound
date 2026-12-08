// 內容規約檢查（docs/CONTENT_RULES.md 的程式版）：registry 載入時對每個技能／精華執行，違反就載入失敗。
//   技能：必填 icon、fx（color、style 在允許清單）、nameKey、descKey（基礎攻擊與迴避也要）；
//         說明裡的 {dmg.x} 必須對到 params.dmg.x（{dmg.basic} 例外），{p.x}/{pct.x} 必須是數字參數；
//         params.dmg 的每一項必須是規格係數物件（至少有 ad／ap／bonusHp 其一，type／element 在允許清單）。
//   精華：必填 icon、nameKey、descKey；{g.x}/{gpct.x} 必須對到 params 裡的 {base, m} 或數字。
// 呼叫者：src/content/registry.js。

import { fxKnown, fxBanned, drawsDummy, fxFittable, PLACES } from "./fx_facts.js"; // 特效的事實：有沒有這個特效、能不能當技能特效、會不會畫身體

export const FX_STYLES = ["fire", "frost", "shadow", "light", "bullet", "steel"];
export const DAMAGE_TYPES = ["physical", "magic", "true"];
export const ELEMENTS = ["fire", "cold", "light", "dark"];
/** 觸發時機（規格 Gem_*.cs 用到的事件歸納，docs/DAMAGE_RULES.md §8）。 */
export const TRIGGERS = ["damageMod", "cast", "skillHit", "basicFire", "basicHit", "attackEffect", "takeDamage", "kill", "crit", "heal", "shield", "status", "passive"];

const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

/**
 * 「大小跟著判定」的寫法檢查（一個配方項目；沒問題＝null）。配方只能寫 fit: true（或 fit: "scale"＝指定整體縮放），
 * 不能寫特效庫的選項名稱或原始像素半徑；那個特效要做得到（特效事實 src/content/fx_facts.js 登記了 size 或 raw）。
 * 呼叫者：下面的 checkContentRules（記憶）、tests/fx_facts.test.mjs（其他配方表與精華）。
 */
export function fitRuleProblem(it) {
  if (!it || typeof it.fx !== "string") return null;
  if (it.fitScale !== undefined || it.fitWidth !== undefined) return `${it.fx}：fitScale／fitWidth 是舊寫法，只寫 fit: true（怎麼縮放登記在特效事實 fx_facts.js）`;
  if (it.fit === undefined || it.fit === false) return null;
  if (it.fit !== true && it.fit !== "scale") return `${it.fx}：fit 只能寫 true（或 "scale"），不要寫特效庫的選項名稱 ${JSON.stringify(it.fit)}（選項登記在特效事實 fx_facts.js）`;
  if (!fxFittable(it)) return `${it.fx} 不能照判定縮放（特效事實 fx_facts.js 沒有登記它的 size 或 raw）：換一個特效、登記它，或拿掉 fit`;
  return null;
}

/** 配方項目的 place（HD-2D 的擺法，蓋掉特效事實的那一種）寫錯了嗎（沒寫＝沒問題）。回傳問題訊息或 null。 */
export function placeRuleProblem(it) {
  if (!it || typeof it.fx !== "string" || it.place === undefined) return null;
  return PLACES.includes(it.place) ? null : `${it.fx}：place 只能寫 ${PLACES.join("／")}（寫的是 ${JSON.stringify(it.place)}）`;
}

export function checkContentRules(def, strings) {
  const problems = [];
  if (def.kind === "roommod") {
    if (!def.icon?.shape || !def.nameKey || !def.descKey) problems.push("房間修飾器需要 icon、nameKey、descKey");
    if (!def.record || ![0, 1, 2].includes(def.record.spawnType)) problems.push("record.spawnType 必須是 0／1／2（規格放置模式）");
    return problems;
  }
  if (def.kind === "star") {
    if (!def.icon?.shape || !def.nameKey || !def.descKey) problems.push("星座需要 icon、nameKey、descKey");
    if (!["D", "L", "I", "F"].includes(def.category)) problems.push("星座 category 必須是 D／L／I／F");
    return problems;
  }
  if (def.kind !== "skill" && def.kind !== "essence") return problems;
  if (!def.icon?.shape || !def.icon?.hue) problems.push("缺少 icon { shape, hue }");
  if (!def.nameKey) problems.push("缺少 nameKey");
  if (!def.descKey) problems.push("缺少 descKey（說明要寫數值）");
  const p = def.params ?? {};
  if (def.kind === "skill") {
    if (!def.fx?.color || !FX_STYLES.includes(def.fx?.style)) problems.push(`fx 必須是 { color, style∈${FX_STYLES.join("/")} }`);
    // 特效配方（src/content/skill_fx_recipes.js）：基礎攻擊與迴避以外的技能都要有（{} 也算，表示由舊事件處理）
    if (!["basic", "movement"].includes(def.slot) && (!def.fx?.pfx || typeof def.fx.pfx !== "object")) problems.push("缺少特效配方（在 skill_fx_recipes.js 的 SKILL_FX 加一筆，依名稱與說明挑特效）");
    for (const [phase, list] of Object.entries(def.fx?.pfx ?? {})) for (const it of list) {
      if (typeof it?.fx !== "string" || !it.fx.includes("/")) problems.push(`特效配方 ${phase}：fx 必須是 pixelfx 名稱（分類/名稱）`);
      else if (!fxKnown(it.fx)) problems.push(`特效配方 ${phase}：沒有 ${it.fx} 這個特效（名稱打錯？新的自製模組要先跑 node tools/fx_measure.mjs）`);
      else if (fxBanned(it.fx)) problems.push(`特效配方 ${phase}：${it.fx} 遮擋視野或是側視人物動作，不能用`);
      else if (drawsDummy(it)) problems.push(`特效配方 ${phase}：${it.fx} 會畫出身體，要寫 actor（"hero"／"target"／"required"）或換成 buff_fx.js 的零件，不然會出現灰色替身人形`);
      const fitProblem = fitRuleProblem(it) ?? placeRuleProblem(it);
      if (fitProblem) problems.push(`特效配方 ${phase}：${fitProblem}`);
    }
    for (const [name, spec] of Object.entries(p.dmg ?? {})) {
      if (!spec || typeof spec !== "object" || !(spec.ad || spec.ap || spec.bonusHp)) problems.push(`params.dmg.${name} 必須有 ad／ap／bonusHp 係數`);
      if (spec?.type && !DAMAGE_TYPES.includes(spec.type)) problems.push(`params.dmg.${name}.type 不在 ${DAMAGE_TYPES.join("/")}`);
      if (spec?.element && !ELEMENTS.includes(spec.element)) problems.push(`params.dmg.${name}.element 不在 ${ELEMENTS.join("/")}`);
      if (!(spec?.attackEffect >= 0 && spec.attackEffect <= 1)) problems.push(`params.dmg.${name}.attackEffect 必須寫 0–1（攻擊效果強度）`);
      if (!(spec?.proc >= 0 && spec.proc <= 1)) problems.push(`params.dmg.${name}.proc 必須寫 0–1（觸發係數）`);
    }
  }
  if (def.kind === "essence") {
    if (!TRIGGERS.includes(def.trigger)) problems.push(`trigger 必須是 ${TRIGGERS.join("/")}`);
    if (!["skill", "holder"].includes(def.scope)) problems.push("scope 必須是 skill（所在技能）或 holder（角色）");
  }
  const text = strings && def.descKey ? strings[def.descKey] : null;
  if (text) {
    for (const [, kind, path] of text.matchAll(/\{(dmg|p|pct|zp|g|gpct|s|spct)\.([\w.]+)\}/g)) {
      if (kind === "dmg" && path !== "basic" && !get(p.dmg ?? {}, path)) problems.push(`說明的 {dmg.${path}} 在 params.dmg 找不到`);
      if ((kind === "p" || kind === "pct" || kind === "zp") && typeof get(p, path) !== "number") problems.push(`說明的 {${kind}.${path}} 不是數字參數`);
      if (kind === "g" || kind === "gpct") { const v = get(p, path); if (!(typeof v === "number" || (v && typeof v.base === "number"))) problems.push(`說明的 {${kind}.${path}} 不是精華數值`); }
    }
  }
  return problems;
}
