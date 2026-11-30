// 技能／精華說明的數值填入（docs/CONTENT_RULES.md「說明模板」）：
//   {dmg.名字}  → 依 params.dmg.名字 的規格係數，用目前英雄的 AD／AP／額外生命與技能等級算出實際傷害，並標示類型與元素
//   {dmg.basic} → 普攻（params.ratio 或 1）× AD 物理
//   {p.路徑}    → 參數值（例 {p.cooldown}、{p.dmg.shot.apFull}）；技能的 {p.cooldown} 依等級縮短（skillCooldownAt）
//   {pct.路徑}  → 參數 ×100 加 %
//   {zp.路徑}   → 怪物生命類參數 × 區域／難度的生命倍率 ctx.zoneHp（src/run/difficulty.js difficultyScale().hp，模擬用同一個倍率）；
//                 沒有區域（圖鑑）就顯示基礎值加「（隨區域成長）」。例：伏擊召喚陣的生命
//   {g.路徑}    → 精華的品質成長值（GemDefault：基礎 × (1+0.01·m·品質)），{gpct.路徑} 為百分比
//   {s.路徑}    → 星座在 ctx.starLevel 等級的值（預設最高等級），{spct.路徑} 為百分比
// 回傳 HTML（已跳脫），傷害數字依類型上色。呼叫者：item_view.js、screen_select.js、圖鑑。

import { t } from "../content/locale.js";
import { gemValue } from "../sim/essences.js";
import { levelCooldownMultiplier } from "../sim/skills/skill_common.js";
import { esc } from "./dom.js";

const ELEMENT = { fire: "el.fire", cold: "el.cold", light: "el.light", dark: "el.dark" };
const TYPE = { physical: "dmgtype.physical", magic: "dmgtype.magic", true: "dmgtype.true" };

const num = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : String(+v.toFixed(2)));
const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

/** 規格傷害數值：(ad·AD + ap·AP + bonusHp·額外生命) × SkillDefault 成長。 */
export function damageOf(spec, stats, level = 1) {
  const bonusHp = Math.max(0, (stats.maxHp ?? 0) - (stats.baseMaxHp ?? stats.maxHp ?? 0));
  const g = 1 + 0.25 * (spec.m ?? 1) * (level - 1);
  return ((spec.ad ?? 0) * stats.attackDamage + (spec.ap ?? 0) * stats.abilityPower + (spec.bonusHp ?? 0) * bonusHp) * g;
}

/** 技能在某等級的冷卻秒數（顯示用，取到 0.1 秒）：資料冷卻 × 等級倍率（sim/skills/skill_common.js，規格每級 +6 急速）。 */
export const skillCooldownAt = (base, level = 1) => Math.round(base * levelCooldownMultiplier(level) * 10) / 10;
/** 終極技（規格 SkillType.Ultimate）：靠戰鬥充能、沒有等級急速（src/sim/ultimate_charge.js）。 */
export const isUltimateDef = (def) => def?.kind === "skill" && def.skillType === "ultimate";

/** 係數文字，例：「1.8 AP 火焰魔法」。 */
export function coefText(spec) {
  const parts = [];
  if (spec.ad) parts.push(`${num(spec.ad)} AD`);
  if (spec.ap) parts.push(`${num(spec.ap)} AP`);
  if (spec.bonusHp) parts.push(`${num(spec.bonusHp)} ${t("stat.bonusHp")}`);
  const type = spec.type ?? (spec.ad > 0 ? "physical" : "magic");
  return `${parts.join("＋")} ${spec.element ? t(ELEMENT[spec.element]) : ""}${t(TYPE[type])}`;
}

/**
 * 把說明模板換成實際數值。ctx：{ stats: {attackDamage, abilityPower, maxHp, baseMaxHp}, level, quality, zoneHp? }
 */
export function describe(content, def, ctx = {}) {
  const raw = t(def.descKey ?? "");
  const stats = ctx.stats ?? { attackDamage: 50, abilityPower: 35, maxHp: 250, baseMaxHp: 250 };
  const level = ctx.level ?? 1;
  const quality = ctx.quality ?? 30;
  const p = def.params ?? {};
  const out = [];
  let last = 0;
  raw.replace(/\{(dmg|p|pct|zp|g|gpct|s|spct)\.([\w.]+)\}/g, (m, kind, path, at) => {
    out.push(esc(raw.slice(last, at)));
    last = at + m.length;
    if (kind === "dmg") {
      const spec = path === "basic" ? { ad: p.ratio ?? 1, type: "physical" } : get(p.dmg ?? {}, path);
      if (!spec) { out.push(esc(m)); return m; }
      const type = spec.type ?? (spec.ad > 0 ? "physical" : "magic");
      out.push(`<b class="dmg t-${type} ${spec.element ? "e-" + spec.element : ""}">${Math.round(damageOf(spec, stats, level))}</b><small class="coef">（${esc(coefText(spec))}）</small>`);
    } else if (kind === "s" || kind === "spct") { // 星座：目前等級的值
      const list = get(p, path);
      const v = Array.isArray(list) ? list[Math.max(0, Math.min(list.length, ctx.starLevel ?? list.length) - 1)] : null;
      out.push(v == null ? esc(m) : `<b class="val">${kind === "spct" ? num(v * 100) + "%" : num(v)}</b>`);
    } else if (kind === "zp") { // 隨區域成長的怪物生命（模擬：Math.round(值 × encounter.scale.hp)）
      const v = get(p, path);
      if (typeof v !== "number") out.push(esc(m));
      else out.push(typeof ctx.zoneHp === "number" ? `<b class="val">${Math.round(v * ctx.zoneHp)}</b>` : `<b class="val">${num(v)}</b>${esc(t("ui.desc.zoneScaled"))}`);
    } else if (kind === "p" || kind === "pct") {
      let v = get(p, path);
      if (path === "cooldown" && def.kind === "skill" && typeof v === "number" && !isUltimateDef(def)) v = skillCooldownAt(v, level); // 冷卻依技能等級縮短（規格每級 +6 急速；終極技 0）
      out.push(typeof v === "number" ? `<b class="val">${kind === "pct" ? num(v * 100) + "%" : num(v)}</b>` : esc(m));
    } else {
      const spec = get(p, path);
      const v = spec == null ? null : gemValue(spec, quality);
      out.push(v == null ? esc(m) : `<b class="val">${kind === "gpct" ? num(v * 100) + "%" : num(v)}</b>`);
    }
    return m;
  });
  out.push(esc(raw.slice(last)));
  if (isUltimateDef(def) && typeof p.cooldown === "number") { // 終極技：一律說明「靠戰鬥充能」（需求＝params.cooldown）
    const [a, b] = t("ui.ultChargeDesc").split("{v}");
    out.push(`<br>${esc(a)}<b class="val">${num(p.cooldown)}</b>${esc(b ?? "")}`);
  }
  return out.join("");
}
