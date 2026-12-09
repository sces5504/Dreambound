// HD-2D 地形補充包 V2 的人工覆寫（issue #63）：看過畫面、確定補充包某一段邊的分類不對時，在這裡改那一段的 surfaceClass。
// 誰讀：tools/hd2d/surface_classes.mjs（產生 src/content/scene_surfaces/<區>.js 之前套用；改了這裡要重跑那個工具）。遊戲執行時不讀這個檔。
// 鍵＝補充包的房號（"room.0156"、首領前廳 "room.0183a"）→ 邊的 id（補充包 boundarySegments 的 id，例 "room.0156.edge.00012"）→ { surfaceClass, why }。
// 只改呈現：補充包原本的分類與證據不動（產生的資料會標「覆寫過」）；不能拿來把同高不可走改成可走（模擬不讀這份資料）。
// 規則：docs/hd2d/R2_SURFACE_CLASSES.md「人工覆寫」。

export default {
  // 例："room.0156": { "room.0156.edge.00012": { surfaceClass: "upward_wall", why: "看演示頁：這一段是岩壁，補充包判成沒判定" } },
};
