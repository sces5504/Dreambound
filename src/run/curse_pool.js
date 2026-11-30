// 詛咒池（一局層，純資料）：依強度、權重與「可不可行」抽一個詛咒（規格 Shrine_Hatred.DoCurse、LucidDream_MarshOfDestiny、
// Shrine_MarshOfDestiny_SeedOfTorment.AddChoice_GetPenaltyParameter 的 SelectRandomWeightedInList）。
// 呼叫者：src/run/room_props.js（憎恨祭壇）、src/run/lucid_run.js（宿命沼的苦難之種與每房隨機詛咒）、src/run/run.js（失我拿掉被動）。
// 資料在 src/content/batches/curses.js；房內效果在 src/sim/curses.js。

import { CURSES } from "../content/batches/curses.js";
import { nextFloat, int } from "../sim/rng.js";
import { statAtLevel } from "../sim/progression.js";
import { deriveTags } from "../content/content_tags.js";

const SLOTS = ["q", "w", "e", "r"];

/**
 * 規格 CurseStatusEffect.IsViable（單人）：暗慾、間歇爆裂要 2 人以上 → 不行；
 * 軟膚（Se_Curse_SoftSkin.IsViable）：護甲 > 20，或 Q/W/E/R 的記憶、任一精華帶「護盾」標籤。
 * 假設：一局層的護甲＝角色等級護甲＋混沌祭壇＋永久屬性（星座與精華的護甲不算）。
 */
export function curseViable(content, run, id) {
  const def = CURSES[id];
  if (!def || def.multiplayerOnly) return false;
  if (id !== "soft_skin") return true;
  const hero = content.get(run.heroId);
  const armor = statAtLevel(hero.params, hero.growth, run.level ?? 1).armor + (run.chaos?.armor ?? 0) + (run.permStats?.armor ?? 0);
  if (armor > def.armorThreshold) return true;
  const eq = run.equipment ?? {};
  const shieldSkill = SLOTS.some((s) => eq.slots?.[s] && content.has(eq.slots[s].id) && deriveTags(content.get(eq.slots[s].id)).includes("shield"));
  const shieldGem = SLOTS.some((s) => (eq.gems?.[s] ?? []).some((g) => g && content.has(g.id) && Object.keys(content.get(g.id).params ?? {}).some((k) => /shield/i.test(k))));
  return shieldSkill || shieldGem;
}

/** 這個詛咒在某強度的抽中權重（不可用＝0）。已經身上有的不再抽（本作沿用舊做法：規格允許重複，本作的詛咒清單一種一筆）。strength＝null：不看強度。 */
export function curseWeight(content, run, id, strength = null) {
  const def = CURSES[id];
  if (!def) return 0;
  if (strength !== null && !def.strengths.includes(strength)) return 0;
  if ((run.curses ?? []).some((c) => c.id === id)) return 0;
  return curseViable(content, run, id) ? def.weight : 0;
}

/** 依權重抽一個詛咒 id（規格 Dew.SelectRandomWeightedInList：一次亂數、照資料順序累加）。都不行＝null。 */
export function pickCurse(content, run, rng, strength = null) {
  const ids = Object.keys(CURSES), weights = ids.map((id) => curseWeight(content, run, id, strength));
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0) return null;
  let r = nextFloat(rng) * total, k = 0;
  while (k < ids.length - 1 && (weights[k] <= 0 || r >= weights[k])) { r -= weights[k]; k++; }
  return ids[k];
}

/** 隨機一個這個詛咒可用的強度（規格 LucidDream_MarshOfDestiny：availableStrengths 裡平均抽）。 */
export const randomStrength = (rng, id) => { const s = CURSES[id].strengths; return s[int(rng, s.length)]; };

/** 詛咒「失我」（規格 Se_Curse_LossOfIdentity）：建英雄時不裝被動（解除時裝回）。沒有這個詛咒時回傳原本的配裝物件（存檔與重播不變）。 */
export function cursedEquipment(run) {
  if (!(run.curses ?? []).some((c) => c.id === "loss_of_identity") || !run.equipment?.identity) return run.equipment;
  return { ...run.equipment, identity: null };
}
