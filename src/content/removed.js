// 使用者從遊戲中刪除的記憶／精華／星座（2026-11-30，看過特效稽核 docs/FX_TIMING_AUDIT.md 後決定「刪除」）。
// 定義檔還留在原本的批次檔（以後要加回來只要從這裡拿掉）；index.js 組內容時濾掉，連帶濾掉：角色候選清單裡的這些 id、
// 只對這些技能生效的彈性星（skillRef＝它們的規格編號）。舊存檔裡的這些物品在讀檔時移除（src/run/save.js）。
// 呼叫者：src/content/index.js、src/run/save.js。

export const REMOVED_CONTENT = new Set([
  "skill.doomsday_meteor", // 劫火隕星
  "skill.dark_grenade", // 黯雷
  "skill.mental_corruption", // 蝕心
  "skill.ice_cold_presence", // 凝域脈（霜鑄的被動候選）
  "essence.blaze_sun_eye", // 熾日瞳
  "skill.great_frost_sword", // 霜闊劍
  "skill.permafrost", // 萬年封凍
  "star.more_shrine_items", // 豐饒之星（規格 star.0037；使用者 2026-12-04 刪除）
  "star.lac_cannon_push", // 重膛（規格 star.0178；使用者 2026-12-04 刪除）
  "essence.shield_heart", // 護盾之心（規格 essence.0096 Gem_L_Supersymmetry；使用者 2026-12-05 刪除）
]);
