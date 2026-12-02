// 使用者設為「無法取得、無法選擇」的內容（2026-12-01）：定義留在遊戲裡（圖鑑看得到、舊存檔讀得進來），
// 但不會掉落、不會出現在商店／祭壇／混沌／既視感／命運交易，角色候選清單裡也拿掉；角色（伊芮）不能在大廳選、標題示範也不用。
// 跟 removed.js（真的從遊戲刪除）不同：這裡只是拿不到。index.js 組內容時把這些定義標上 excludeFromPool＋unavailable。
// 呼叫者：src/content/index.js。

export const UNAVAILABLE_CONTENT = new Set([
  "skill.parry_master", // 截擊律（女武神的被動候選）
  // 伊芮：角色本身＋專屬記憶（Q／R／被動候選、普攻、迴避）
  "hero.iren", "skill.warm_rift", "skill.copper_glint", "skill.pressing_pulse", "skill.echo_ring", "skill.rending_claw", "skill.ring_feathers", "skill.iren_claw", "skill.feather_step",
  // 精華
  "essence.edge_sand", // 刻鋒砂
  "essence.thorn_halo", // 反芒環
  "essence.rebound_pearl", // 返鋒珠
  "essence.poise_needle", // 靜準針
  "essence.lastmark_sliver", // 終刻片
  "essence.startle_plume", // 驚羽
  "essence.clearwater_disc", // 淨潮盤
  "essence.faultline_core", // 裂紋核
  "essence.farpoint_pin", // 遠準釘
  "essence.glintfall_anchor", // 懸輝錨
  "essence.cold_apathy_scale", // 寒漠鱗
  "essence.iron_toll_chip", // 鐵償片
  "essence.discord_apple", // 紛爭果
  "essence.gold_heart_sand", // 金心砂（使用者寫「金心殺」，遊戲裡沒有這個名字，最接近的是金心砂）
  "essence.pure_white_plume", // 純白羽
]);
