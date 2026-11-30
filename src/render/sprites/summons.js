// 英雄召喚物的程式像素圖（原創）：芒童（記憶「芒童」的小光靈）、熔心幼龍（記憶「熔心龍」）。
// 每個 paintXxx(pose) 回傳 { buf, ax, ay, lights }：ax/ay 是地面錨點（影子的位置），兩者都浮在錨點上方；lights＝發光點（draw_world 疊在發光層）。
// pose.hover 時 pose.frame 會輪播（上下飄、拍翅）；pose.action "windup"＝攻擊起手（芒童蓄光、幼龍張嘴）。
// 呼叫者：render/draw_world.js（PAINTERS 表）；素材清單 content/assets.js 把 skill.little_baam／skill.small_molten_core 綁到這裡。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#140f10";

export const SUMMON_PALETTES = {
  "skill.little_baam": ["#6a4a20", "#d8a440", "#ffe08a", "#fffbe0"], // 暗金、金、淡金、白光
  "skill.small_molten_core": ["#2a1716", "#58302a", "#c2502a", "#ff9a3c", "#ffe0a0"], // 玄武岩暗、岩、熔紅、熔橙、白熱
};

const float = (pose) => [0, -1, -1, 0][pose.frame % 4];
/** 實心三角形（翅膀膜）。shade(u) 依離第一個頂點的比例 u 回傳顏色。 */
function tri(b, ax, ay, bx, by, cx, cy, shade) {
  const minX = Math.floor(Math.min(ax, bx, cx)), maxX = Math.ceil(Math.max(ax, bx, cx));
  const minY = Math.floor(Math.min(ay, by, cy)), maxY = Math.ceil(Math.max(ay, by, cy));
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (!area) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w1 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, w2 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, w3 = 1 - w1 - w2;
    if (w1 >= 0 && w2 >= 0 && w3 >= 0) b.set(x, y, shade(1 - w1));
  }
}
const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };

/** 芒童：大頭的小光靈孩子，頭頂一顆發光的芒穗、周圍一圈短光刺，身體往下收成飄動的光尾，兩隻小手。18×28，錨點 (9,27)（身體浮在錨點上方約 6 像素）。 */
export function paintLittleBaam(pose, pal = SUMMON_PALETTES["skill.little_baam"]) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(18, 28);
  const y = 2 + float(pose);
  const charging = pose.action === "windup";
  const t = pose.frame % 4;
  // 光尾（往下收尖、越下面越淡，尾端左右擺）
  const sway = [0, 1, 0, -1][t];
  for (let i = 0; i < 6; i++) {
    const k = i / 5, w = Math.max(0, Math.round(2.4 - k * 2.4));
    const cx = 9 + Math.round(sway * k * 1.5);
    for (let dx = -w; dx <= w; dx++) b.set(cx + dx, y + 15 + i, Math.abs(dx) === w ? m : l, 255 - i * 25);
  }
  // 身體（小小的一團）
  b.ellipse(9, y + 14, 3, 2.5, l, (dx) => (dx < -0.4 ? m : l));
  // 小手（蓄光時舉高）
  const arm = charging ? -3 : 0;
  b.set(5, y + 13 + arm, l); b.set(4, y + 12 + arm, h);
  b.set(13, y + 13 + arm, l); b.set(14, y + 12 + arm, h);
  // 大頭（淡金、右上受光）
  b.ellipse(9, y + 8, 5, 4.5, l, (dx, dy) => (dx < -0.55 || dy > 0.65 ? m : dy < -0.2 && dx > -0.2 ? h : l));
  // 眼睛（兩格高的黑豆眼）與臉頰
  b.set(7, y + 8, d); b.set(7, y + 9, d); b.set(11, y + 8, d); b.set(11, y + 9, d);
  b.set(6, y + 10, "#f0a080"); b.set(12, y + 10, "#f0a080");
  if (charging) b.set(9, y + 10, d); // 蓄光時張嘴
  // 頭頂芒穗（一顆亮點）與光刺（蓄光時伸長）
  b.set(9, y + 2, h); b.set(9, y + 1, h); b.set(8, y + 2, l); b.set(10, y + 2, l);
  const len = charging ? 2 : 1;
  for (const [ax, ay] of [[-0.75, -0.65], [0.75, -0.65], [-1, 0], [1, 0]]) {
    const x0 = 9 + ax * 6, y0 = y + 8 + ay * 5.5;
    b.line(Math.round(x0), Math.round(y0), Math.round(x0 + ax * len), Math.round(y0 + ay * len), (t + (ax > 0 ? 1 : 0)) % 2 ? h : l, 1);
  }
  return done(b, pose, 9, 27, { lights: [{ x: 9, y: y + 9, r: charging ? 6 : 4, c: [255, 230, 150] }, { x: 9, y: y + 2, r: 2, c: [255, 250, 220] }] });
}

/** 熔心幼龍：側身的玄武岩小龍，胸口一顆發光的熔核，背上兩片小翅膀拍動，尾巴尖燒著火。32×30，錨點 (15,29)（身體浮在錨點上方約 8 像素）。 */
export function paintMoltenWhelp(pose, pal = SUMMON_PALETTES["skill.small_molten_core"]) {
  const [d, m, r, o, w] = pal;
  const b = new PixelBuffer(32, 30);
  const t = pose.frame % 4;
  const y = 2 + float(pose);
  const breath = pose.action === "windup";
  const flap = [-4, -1, 2, -1][t];
  // 遠側翅膀（在身體後面，較暗）
  tri(b, 15, y + 12, 19, y + 3 + flap, 21, y + 11, (u) => (u > 0.8 ? d : mix(d, m, 0.4)));
  // 尾巴（往左後方捲起，尾尖小火苗）
  b.line(9, y + 15, 5, y + 14, m, 2); b.line(5, y + 14, 3, y + 10, m, 2); b.line(3, y + 10, 4, y + 7, d, 1);
  b.set(4, y + 6, o); b.set(3, y + 5, r); b.set(5, y + 5, [w, o, r, o][t]); b.set(4, y + 4, [o, w, o, r][t]);
  // 後腳、前腳（短短縮在肚子下）
  b.rect(10, y + 18, 2, 3, d); b.rect(17, y + 18, 2, 3, d);
  b.set(10, y + 21, m); b.set(18, y + 21, m);
  // 身體（圓滾滾）
  b.ellipse(14, y + 15, 6.5, 4.5, m, (dx, dy) => (dy < -0.45 ? mix(m, r, 0.35) : dx < -0.5 || dy > 0.5 ? d : m));
  // 肚子的熔岩紋路與胸口熔核
  b.line(10, y + 17, 13, y + 16, r, 1); b.line(13, y + 16, 15, y + 18, r, 1);
  b.ellipse(17, y + 15, 2, 2, o, (dx, dy) => (dx * dx + dy * dy < 0.3 ? w : o));
  // 脖子與頭（朝右）
  b.line(19, y + 13, 21, y + 9, m, 3);
  b.ellipse(23, y + 8, 3.5, 3, m, (dx, dy) => (dy < -0.3 ? mix(m, r, 0.3) : dy > 0.5 ? d : m));
  // 吻部（吐火時張嘴）
  if (breath) {
    b.rect(25, y + 6, 4, 2, m); b.rect(25, y + 10, 4, 1, d); b.rect(26, y + 8, 3, 2, o); b.set(29, y + 8, w); b.set(29, y + 9, o);
  } else {
    b.rect(25, y + 7, 4, 3, m); b.set(28, y + 9, d); b.set(28, y + 7, r); // 鼻孔冒紅光
  }
  // 角（兩根小角）與眼睛
  b.line(21, y + 5, 19, y + 2, d, 1); b.line(23, y + 5, 22, y + 2, d, 1); b.set(19, y + 2, r); b.set(22, y + 2, r);
  b.set(24, y + 7, w); b.set(23, y + 7, o);
  // 近側翅膀（膜：岩色，邊緣暗，中間一條熔紅翼骨）
  tri(b, 12, y + 12, 7, y + 2 + flap, 17, y + 10, (u) => (u > 0.85 ? d : u > 0.45 ? m : mix(m, r, 0.25)));
  b.line(12, y + 12, 7, y + 2 + flap, d, 1); b.line(12, y + 11, 9, y + 5 + flap, r, 1);
  // 背脊的熔岩小刺
  for (const [x, yy] of [[11, 11], [14, 10], [17, 11]]) b.set(x, y + yy - 1, o);
  const lights = [{ x: 17, y: y + 15, r: breath ? 5 : 3.5, c: [255, 150, 60] }, { x: 4, y: y + 5, r: 2, c: [255, 170, 80] }];
  if (breath) lights.push({ x: 29, y: y + 8, r: 3, c: [255, 210, 120] });
  return done(b, pose, 15, 29, { lights });
}
