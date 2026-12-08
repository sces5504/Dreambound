// 英雄的畫面姿勢（只給畫面用）：英雄的方向、移動、出手 → 新風格繪製器要的姿勢（朝向、走路／待機第幾格、武器在不在手上、要不要左右翻）。
// 呼叫者：舊畫面 draw_world.js（styledHeroSprite）、HD-2D 立牌的格 hd2d/frames.js（heroFrame）。兩套畫面用同一份規則，英雄看起來才一樣。

/** 英雄面向（舊的人形與新風格共用）：往上 45°–135° 是背面、往下是正面，其餘是側面。dir＝弧度。 */
export function heroFacing(dir) {
  const deg = (dir * 180) / Math.PI;
  return deg > -135 && deg < -45 ? "up" : deg > 45 && deg < 135 ? "down" : "side";
}

/**
 * 新風格角色的姿勢（src/render/sprites/hero_styled.js 的 paintStyledHero 參數）。time＝畫面時間（秒）。
 * 走路 4 格、待機 16 格，每秒 8 格；出手中武器不在手上（armed＝false，由畫面另外畫跟著瞄準方向的武器）。
 * 正面與背面不左右翻轉（造型不對稱），只有側面朝左才翻（left）。
 */
export function styledHeroPose(h, time) {
  const facing = heroFacing(h.dir);
  const armed = !h.action, moving = !!h.moving;
  const cycle = Math.floor(time * 8) % (moving ? 4 : 16);
  return { facing, moving, cycle, armed, left: facing === "side" && Math.cos(h.dir) < -0.01 };
}
