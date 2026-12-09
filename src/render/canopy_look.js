// 樹冠長什麼樣子（兩套畫面共用）：地面主題 → 葉色（靛痕庭墨色、區域包的 canopy 色，或區域包 paintCanopy 整個換掉）＋畫法。
// 呼叫者：draw_world.js（舊畫面的邊界樹冠與小障礙的樹冠）、hd2d/room_obstacles.js（新畫面把樹幹＋樹冠拼成一張立牌）。樹冠放在哪裡在 ground_plan.js。

import { ZONE_THEMES } from "./zone_packs/index.js";
import { paintCanopy, INK_LEAF } from "./sprites/props.js";

/** theme＝world.room.theme；回傳 { tag（換了葉色或畫法＝主題名，沒換＝""；快取鍵用）, paint（() → { buf, ax, ay }） }。 */
export function canopyLook(theme, size, variant) {
  const zt = ZONE_THEMES[theme];
  const leaf = theme === "ink" ? INK_LEAF : zt?.canopy;
  return { tag: leaf || zt?.paintCanopy ? theme : "", paint: () => (zt?.paintCanopy ? zt.paintCanopy(size, variant) : paintCanopy(size, variant, leaf)) };
}
