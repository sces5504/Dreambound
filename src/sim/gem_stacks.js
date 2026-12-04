// 精華的「層數」給畫面看（使用者 2026-12-04：「精粹有疊層數的，要顯示」）。
// 精華處理器在層數改變時呼叫 showGemStacks，寫進 hero.gemStacks[精華 uid] = { n, until? }（純資料：多人的狀態同步也帶得到）。
// 只給 HUD 讀（src/ui/hud.js 在精華插槽右下角畫數字），不影響模擬；沒有 uid（測試直接建的精華）就不寫。
// 呼叫者：src/sim/essences.js（赤晶坩）、src/sim/batches/essences_epic_legendary.js、essences_common_rare_b.js。

/** 記下這顆精華目前的層數；n ≤ 0 → 不顯示。until＝層數到這個 tick 自動消失（沒有就一直顯示到下次更新）。 */
export function showGemStacks(hero, gem, n, until) {
  if (!gem?.uid) return;
  const all = (hero.gemStacks ??= {});
  const v = Math.max(0, Math.round(n));
  if (!v) { delete all[gem.uid]; return; }
  all[gem.uid] = until === undefined ? { n: v } : { n: v, until };
}

/** HUD 用：這顆精華現在要顯示的層數（0＝不顯示）。 */
export function gemStacksOf(hero, uid, tick) {
  const s = hero?.gemStacks?.[uid];
  if (!s || (s.until !== undefined && tick > s.until)) return 0;
  return s.n;
}
