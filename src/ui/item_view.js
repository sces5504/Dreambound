// 技能（記憶）與精華的共用顯示：圖示、名稱色、說明卡（tooltip）。HUD、編輯面板、選角、地圖、結算都用這裡。
// 圖示來自內容資料的 icon: { shape, hue }，由 src/render/icons.js 程式繪製。

import { t } from "../content/locale.js";
import { iconUrl } from "../render/icons.js";
import { esc } from "./dom.js";
import { describe, skillCooldownAt, isUltimateDef } from "./describe.js";
import { deriveTags } from "../content/content_tags.js";

// 說明卡的數值依「目前英雄」計算：房間中由 ui.js 每幀設定，其他畫面用角色基礎屬性。
let statSource = null;
export const setStatSource = (stats) => { statSource = stats; };

/** 圖示 <img>（像素放大）。def 可為 null（空槽）。 */
export function iconImg(def, cls = "") {
  if (!def) return `<span class="icon empty ${cls}"></span>`;
  return `<img class="icon ${cls}" src="${iconUrl(def.icon ?? { shape: def.kind === "essence" ? "gem" : "blade", hue: "#9fe8e0" })}" alt="" draggable="false"/>`;
}

export const rarityOf = (def) => def?.rarity ?? (def?.slot && def.slot !== "any" ? "hero" : "common");

/** 說明卡 HTML。entry：{ kind, id, level?, quality? }（地上物品、手上物品或裝備中的）。extra：額外一行提示。 */
export function itemCard(content, entry, extra = "") {
  if (!entry) return "";
  const def = content.get(entry.id);
  const rarity = rarityOf(def);
  const kind = entry.kind ?? def.kind;
  const sub = kind === "essence"
    ? `${t("item.essence")}・${t("rarity." + rarity)}・${t("ui.quality")} ${entry.quality ?? "—"}`
    : `${t("item.skill")}・${rarity === "hero" ? t("ui.heroSkill") : t("rarity." + rarity)}${entry.level ? `・${t("ui.level")} ${entry.level}` : ""}`;
  // 冷卻依等級縮短（規格每級 +6 技能急速）；2 級以上附上 1 級的冷卻
  const cdNow = def.params?.cooldown ? skillCooldownAt(def.params.cooldown, entry.level ?? 1) : 0;
  const cd = isUltimateDef(def) && def.params?.cooldown ? `<span class="cd">${t("ui.ultCharge")} ${def.params.cooldown}</span>` // 終極技：戰鬥充能，不隨等級變
    : def.params?.cooldown ? `<span class="cd">${t("ui.cooldown")} ${cdNow}s${cdNow !== def.params.cooldown ? `<small>（${esc(t("ui.cooldownBase").replace("{v}", def.params.cooldown))}）</small>` : ""}</span>` : "";
  return `<div class="item-card r-${rarity}">
    <div class="ic-head">${iconImg(def, "big")}<div><div class="ic-name">${esc(t(def.nameKey))}</div><div class="ic-sub">${esc(sub)}</div></div></div>
    <div class="ic-desc">${describe(content, def, { stats: statSource ?? undefined, level: entry.level ?? 1, quality: entry.quality ?? 30 })}</div>
    ${cd ? `<div class="ic-meta">${cd}</div>` : ""}
    ${rulesHtml(def)}
    ${extra ? `<div class="ic-extra">${extra}</div>` : ""}
  </div>`;
}

/** 規則標籤：技能＝描述標籤＋每段傷害的攻擊效果／觸發係數／連鎖；精華＝觸發時機與作用範圍（docs/DAMAGE_RULES.md §8）。 */
export function rulesHtml(def) {
  const chips = [];
  if (def.kind === "skill") {
    for (const tag of deriveTags(def)) chips.push(`<span class="chip tag-${tag}">${esc(t("tag." + tag))}</span>`);
    const dmg = Object.values(def.params?.dmg ?? {});
    const seen = new Set();
    for (const d of dmg) {
      const key = `${d.attackEffect}|${d.proc}|${!!d.chain}`;
      if (seen.has(key)) continue;
      seen.add(key);
      chips.push(`<span class="chip rule">${esc(d.attackEffect > 0 ? t("rule.attackEffect").replace("{v}", d.attackEffect) : t("rule.noAttackEffect"))}・${esc(t("rule.proc").replace("{v}", d.proc))}${d.chain ? "・" + esc(t("rule.chain")) : ""}</span>`);
    }
  } else if (def.kind === "essence" && def.trigger) {
    chips.push(`<span class="chip rule">${esc(t("rule.trigger").replace("{v}", t("trigger." + def.trigger)))}</span>`);
    chips.push(`<span class="chip rule">${esc(t("rule.scope." + def.scope))}</span>`);
  }
  return chips.length ? `<div class="ic-rules">${chips.join("")}</div>` : "";
}

/**
 * 說明區塊：有精簡說明（<id>.brief，src/content/skill_briefs.js）就平常顯示精簡的一句、按住 Ctrl 顯示完整數值；沒有就直接完整說明。
 * fullHtml＝describe() 的結果（已跳脫）。使用者 2026-12-03「技能描述不要寫這麼詳細的數字，按 ctrl 才顯示詳細數字」。
 */
export function descBlock(def, fullHtml) {
  const key = `${def.id}.brief`, brief = t(key);
  if (brief === key) return `<small>${fullHtml}</small>`;
  return `<small class="desc-brief">${esc(brief)}</small><small class="desc-full">${fullHtml}</small>`;
}
// 按住 Ctrl：所有精簡說明換成完整數值（body.show-detail；放開或切走視窗就換回來）
if (typeof window !== "undefined") {
  const set = (on) => document.body?.classList.toggle("show-detail", on);
  window.addEventListener("keydown", (ev) => { if (ev.key === "Control") set(true); });
  window.addEventListener("keyup", (ev) => { if (ev.key === "Control") set(false); });
  window.addEventListener("blur", () => set(false));
}
