// 配裝小條：四個技能槽圖示＋每槽 3 個精華小點（地圖與結算畫面用）。
import { t } from "../content/locale.js";
import { KEY_LABELS } from "../input/input.js";
import { ACTIVE_SLOTS } from "../run/run.js";
import { esc } from "./dom.js";
import { iconImg, rarityOf } from "./item_view.js";

export function loadoutStrip(content, equipment) {
  return `<div class="loadout-strip">${ACTIVE_SLOTS.map((slot) => {
    const s = equipment.slots[slot];
    const def = s ? content.get(s.id) : null;
    const gems = equipment.gems[slot].map((g) => (g ? `<i class="dot r-${rarityOf(content.get(g.id))}" title="${esc(t(content.get(g.id).nameKey))} ${g.quality}">${iconImg(content.get(g.id))}</i>` : `<i class="dot"></i>`)).join("");
    return `<div class="ls-slot" title="${def ? esc(t(def.nameKey)) : esc(t("ui.empty"))}"><span class="kbd">${esc(KEY_LABELS[slot])}</span>${iconImg(def)}<div class="ls-gems">${gems}</div></div>`;
  }).join("")}</div>`;
}
