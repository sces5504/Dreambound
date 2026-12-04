// 星座盤（局外成長）：選角畫面上的浮層。四類（毀滅／生命／想像／彈性）照「目前選的角色」的格數上限（content/stars.js HERO_STAR_SLOTS），
// 顯示通用星＋這位角色的專屬星；點選裝上／卸下，滑過看數值。放不進自己類別的星會佔彈性格（規則見 content/stars.js fitStars）。
// 彈性星只在裝著指定技能時生效（卡片上寫「需裝備：技能名」）；unavailable 的星（本作還沒有那個系統）灰掉不能選。
// 選擇存在 localStorage 的玩家檔案（dreambound.profile）：starsByHero[角色 id]＝這位角色的星；舊版的 profile.stars 當作沒設定過的角色的預設。
// 開新局時用 starsForRun 帶進 run.stars（全部最高等級，使用者指示：預設全部解鎖）。內建星（builtIn：夢屑之星）不顯示、不能選，只在上方提示。
// 第一次玩鎖住（使用者 2026-12-04：開過一場冒險就解鎖；規則在 src/ui/feature_lock.js，跟既視感、靈薄獄、清醒夢共用）；
//   鎖住時 starsForRun 不帶任何星（內建星照樣由模擬套用）、選角畫面的星座按鈕灰掉。
// 呼叫者：src/ui/screen_select.js、src/ui/screen_lobby.js。

import { t } from "../content/locale.js";
import { STAR_CATEGORIES, fitStars, starFitsHero } from "../content/stars.js";
import { el, esc, hoverSounds } from "./dom.js";
import { iconImg } from "./item_view.js";
import { describe } from "./describe.js";
import { featuresUnlocked } from "./feature_lock.js";

const PROFILE_KEY = "dreambound.profile";
export function loadProfile() {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}"); } catch { return {}; }
}
export function saveProfile(profile) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch { /* 無法存就算了 */ }
}

/** 星座開放了沒：開過一局冒險（src/ui/feature_lock.js）。 */
export function starsUnlocked(profile) {
  return featuresUnlocked(profile);
}

/** 這位角色目前選的星（id 陣列）。沒設定過就用舊版共用的 profile.stars。 */
export function starIdsFor(profile, heroId) {
  return [...(heroId && profile.starsByHero?.[heroId]) || profile.stars || []];
}

/**
 * 目前選擇 → run.stars（最高等級；放不下或不屬於這位角色的略過）。
 * 第二個參數可以是 id 陣列（舊用法）或玩家檔案；heroId 有給才套角色規則。傳玩家檔案時，星座還沒開放（starsUnlocked）就回傳空陣列。
 */
export function starsForRun(content, idsOrProfile, heroId = null) {
  if (!Array.isArray(idsOrProfile) && !starsUnlocked(idsOrProfile)) return []; // 還沒玩過一局：星座鎖住
  const ids = Array.isArray(idsOrProfile) ? idsOrProfile : starIdsFor(idsOrProfile ?? {}, heroId);
  const known = ids.filter((id) => content.has(id) && content.get(id).kind === "star" && !content.get(id).builtIn); // 內建星（夢屑之星）不從星座盤帶，模擬一律套用
  const placed = heroId ? fitStars(content, heroId, known).placed.map((p) => p.id) : known;
  return placed.map((id) => ({ id, level: content.get(id).params.values.length }));
}

const CAT_COLOR = { D: "#ffa07a", L: "#8fe0a0", I: "#b8a8ff", F: "#f0d080" };

/** 彈性星指定的技能（找 sourceRef 相同的技能）；沒有指定＝null。 */
function skillOf(content, star) {
  if (!star.skillRef && !star.skillId) return null;
  return content.all("skill").find((s) => s.id === star.skillId || s.sourceRef === star.skillRef) ?? { id: null, ref: star.skillRef };
}
const skillNameOf = (sk) => (sk?.nameKey ? t(sk.nameKey) : sk?.ref ?? null);

/** equipped＝目前起始配裝選的記憶 id（選角畫面的 picks）；有給的話，指定技能沒選的彈性星會變暗（使用者 2026-12-04）。 */
export function openStarBoard({ content, audio, heroId = null, equipped = null }, profile, onClose) {
  const host = el(`<div class="star-board-host"></div>`);
  document.body.appendChild(host);
  let chosen = starIdsFor(profile, heroId).filter((id) => content.has(id) && !content.get(id).builtIn && starFitsHero(content, content.get(id), heroId)); // 舊檔案選過的內建星拿掉
  const save = () => {
    if (heroId) { profile.starsByHero = { ...(profile.starsByHero ?? {}), [heroId]: chosen }; }
    profile.stars = chosen; // 舊版欄位：最後編輯的角色（選角畫面顯示數量用）
    saveProfile(profile);
  };
  const render = () => {
    const fit = fitStars(content, heroId, chosen);
    const placedSlot = Object.fromEntries(fit.placed.map((p) => [p.id, p.slot]));
    const usable = content.all("star").filter((s) => !s.builtIn && starFitsHero(content, s, heroId)); // 內建星不能選（下方提示）
    const cols = STAR_CATEGORIES.map((cat) => {
      // 專屬星排前面、還不能用的排最後
      const rank = (s) => (s.unavailable ? 2 : s.heroRef ? 0 : 1);
      const stars = usable.filter((s) => s.category === cat).sort((a, b) => rank(a) - rank(b));
      const cap = fit.caps[cat] ?? 0;
      const used = fit.used[cat] ?? 0;
      const cards = stars.map((s) => {
        const on = !!placedSlot[s.id];
        const sk = skillOf(content, s), skillName = skillNameOf(sk);
        const missing = !!sk && !!equipped && !equipped.includes(sk.id); // 指定的技能沒在起始配裝裡 → 暗掉（還是可以選）
        const tags = [
          s.heroRef ? `<em class="sb-tag">${esc(t("ui.stars.heroOnly"))}</em>` : "",
          skillName ? `<em class="sb-tag">${esc(t("ui.stars.skillOnly"))}：${esc(skillName)}</em>` : "",
          on && placedSlot[s.id] !== s.category ? `<em class="sb-tag">→ ${esc(t("star.cat." + placedSlot[s.id]))}</em>` : "",
        ].join(" ");
        const na = s.unavailable ? ` style="opacity:.35;cursor:not-allowed" title="${esc(t("ui.stars.unavailable"))}"` : missing ? ` title="${esc(t("ui.stars.skillMissing"))}"` : "";
        return `<div class="sb-star ${on ? "on" : ""} ${missing ? "skill-off" : ""}" data-id="${s.id}"${na}>${iconImg(s)}<div><b>${esc(t(s.nameKey))} ${tags}</b><small>${describe(content, s)}</small>${s.unavailable ? `<small>${esc(t("ui.stars.unavailable"))}</small>` : ""}</div></div>`;
      }).join("");
      return `<div class="sb-col cat-${cat}"><div class="sb-head" style="color:${CAT_COLOR[cat]}">${esc(t("star.cat." + cat))}<span>${used} / ${cap}</span></div>${cards}</div>`;
    }).join("");
    host.innerHTML = "";
    const heroName = heroId && content.has(heroId) ? `・${esc(t(content.get(heroId).nameKey))}` : "";
    const node = el(`<div class="star-board panel"><div class="sb-top"><h2>${esc(t("ui.stars"))}${heroName}</h2><span class="sb-hint">${esc(t("ui.stars.hint"))}</span><button class="btn small primary" data-a="close">${esc(t("ui.edit.close"))}</button></div><div class="sb-cols" style="grid-template-columns:repeat(4,1fr);max-height:72vh;overflow:auto">${cols}</div></div>`);
    host.appendChild(node);
    node.querySelectorAll(".sb-star").forEach((n) => n.onclick = () => {
      const id = n.dataset.id;
      if (chosen.includes(id)) chosen = chosen.filter((x) => x !== id);
      else {
        const next = [...chosen, id];
        if (content.get(id).unavailable || fitStars(content, heroId, next).rejected.includes(id)) { audio.ui("deny"); return; }
        chosen = next;
      }
      audio.ui("equip");
      save();
      render();
    });
    node.querySelector('[data-a="close"]').onclick = () => { audio.ui("close"); host.remove(); onClose?.(); };
    hoverSounds(node, audio, ".sb-star, button");
  };
  render();
}
