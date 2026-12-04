// 既視感（Deja Vu）：開局帶一件在大廳選好的記憶或精華。本作免費、全部可選（使用者 2026-11-30：沒有星塵、預設全部解鎖）。
// 呼叫者：src/run/run.js newRun（opts.dejavu＝物品 id）、src/ui/screen_lobby.js（大廳的既視感清單）。
// 規格：PlayGameManager.DoDejavuSpawn（記憶等級 1、精華品質 100；排除角色／被動記憶與 excludeFromPool 的物品；被禁用或不合法就不給）、
//       CONTROL_AND_LOBBY.md「既視感清單、選擇與清醒夢」（記憶、精華分兩組，各依稀有度排序；同一項點兩次＝取消）。
// 不做：星塵成本表、勝場解鎖、禁用清單（使用者指示）。

import { starsOnGemEquip } from "./star_effects.js";

/** 規格 DoDejavuSpawn：Dew.CreateSkillTrigger(..., level 1)、Dew.CreateGem(..., quality 100)。 */
export const DEJAVU_SKILL_LEVEL = 1;
export const DEJAVU_GEM_QUALITY = 100;

const RARITY_ORDER = ["common", "rare", "epic", "legendary", "unique"];
const rarityRank = (def) => { const i = RARITY_ORDER.indexOf(def.rarity ?? "common"); return i < 0 ? RARITY_ORDER.length : i; };

/** 這個定義能不能當既視感：任何槽可裝的記憶（不是角色專屬、被動）或精華，而且沒有 excludeFromPool。 */
export function isDejavuItem(content, id) {
  if (typeof id !== "string" || !content.has(id)) return false;
  const def = content.get(id);
  if (def.excludeFromPool) return false;
  if (def.kind === "skill") return def.slot === "any"; // 規格排除 Rarity.Character／Identity：本作是 slot 不是 any 的技能
  return def.kind === "essence";
}

/** 大廳清單：{ skills, essences }，各依稀有度排序（同稀有度維持內容資料的順序；規格沒定同稀有度的次序）。 */
export function dejavuPool(content) {
  const sorted = (list) => list.map((def, i) => ({ def, i })).sort((a, b) => rarityRank(a.def) - rarityRank(b.def) || a.i - b.i).map((x) => x.def);
  return {
    skills: sorted(content.all("skill").filter((d) => isDejavuItem(content, d.id))),
    essences: sorted(content.all("essence").filter((d) => isDejavuItem(content, d.id))),
  };
}

/** 既視感物品的實例（等級／品質照規格）。 */
export function dejavuEntry(content, id) {
  const def = content.get(id);
  return def.kind === "skill" ? { kind: "skill", id, level: DEJAVU_SKILL_LEVEL } : { kind: "essence", id, quality: DEJAVU_GEM_QUALITY };
}

/**
 * 開局給既視感物品（newRun 在星座的開局精華之後呼叫；規格也是英雄生成、進第一區之後才給）。
 * 假設：規格是掉在起點房間英雄腳邊；本作開局在地圖上、沒有起點房間，所以直接裝上（同 star_effects.js 的開局精華）：
 *   記憶 → 第一個空的技能槽（Q→W→E→R，開局通常是 W）；精華 → 第一個空的精華插槽；都滿了就拿在手上。
 * id 不合法（舊存檔、改過的內容）就什麼都不做，跟規格一樣直接略過。回傳放好的物品（或 null）。
 */
export function applyDejavu(content, run, id) {
  if (!id || !isDejavuItem(content, id)) return null;
  const entry = dejavuEntry(content, id);
  const eq = run.equipment;
  const slot = entry.kind === "skill" ? ["q", "w", "e", "r"].find((s) => !eq.slots[s]) : ["q", "w", "e", "r"].find((s) => eq.gems[s].some((g) => !g));
  if (!slot && run.held) return null; // 沒地方放（開局不會發生）
  const item = { uid: run.uidSeq++, id, ...(entry.kind === "skill" ? { level: entry.level } : { quality: entry.quality }) };
  run.dejavu = id; // 記錄（存檔、除錯用）
  if (!slot) { run.held = { kind: entry.kind, ...item }; return { held: true, item }; }
  if (entry.kind === "skill") { eq.slots[slot] = item; return { slot, item }; }
  const socket = eq.gems[slot].findIndex((g) => !g);
  eq.gems[slot][socket] = item;
  starsOnGemEquip(content, run, item); // 星座「初光」「初霜」：開局裝上也算第一顆裝上的精華（規格 OnGemEquip）
  return { slot, socket, item };
}
