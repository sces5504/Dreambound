// 程式繪製的像素圖示（技能、精粹、祝福）：24×24 像素，含明暗與外框，介面放大 2–3 倍顯示。
// 內容資料只寫 icon: { shape, hue } ；這裡負責把形狀畫出來。原創圖形，不使用外部素材。
// 呼叫者：src/ui/（HUD、獎勵卡、配裝畫面）。結果以 data URL 快取，直接塞進 <img>。

import { PixelBuffer, mix } from "./pixel.js";

const OUTLINE = "#0b0d10";

/** 依主色產生 5 階色盤（暗 → 亮）。 */
function ramp(hex) {
  return [mix(hex, "#05070a", 0.7), mix(hex, "#05070a", 0.4), hex, mix(hex, "#ffffff", 0.35), mix(hex, "#ffffff", 0.75)];
}

const SHAPES = {
  blade(b, c) { // 斜劍
    b.line(5, 19, 17, 7, c[3], 2); b.line(6, 19, 18, 7, c[2], 1); b.line(17, 6, 19, 4, c[4], 1);
    b.line(4, 15, 8, 19, c[1], 2); b.rect(3, 19, 3, 2, c[1]);
  },
  thrust(b, c) { // 直刺與速度線
    b.line(3, 12, 20, 12, c[3], 2); b.line(17, 10, 21, 12, c[4]); b.line(17, 14, 21, 12, c[4]);
    for (let i = 0; i < 3; i++) b.line(3, 7 + i * 5, 9, 7 + i * 5, c[1]);
  },
  spin(b, c) { // 旋斬環
    for (let a = 0; a < 6.1; a += 0.12) { const r = 8 - (a / 6.3) * 2; b.set(12 + Math.cos(a) * r, 12 + Math.sin(a) * r, a > 4 ? c[4] : c[2]); }
    b.line(12, 12, 19, 7, c[3], 2);
  },
  crossdash(b, c) { // 交叉雙刃＋衝刺速度線（交鋒・衝刺型）
    b.line(5, 18, 18, 5, c[3], 2); b.line(6, 18, 19, 5, c[2], 1); b.line(18, 4, 20, 2, c[4], 1);
    b.line(5, 5, 18, 18, c[3], 2); b.line(6, 5, 19, 18, c[2], 1); b.set(19, 19, c[4]);
    for (let i = 0; i < 3; i++) b.line(1, 8 + i * 4, 4, 8 + i * 4, i === 1 ? c[4] : c[1]);
  },
  shield(b, c) { // 盾／格擋
    b.ellipse(12, 11, 7, 8, c[2], (dx, dy) => (dx < -0.3 ? c[3] : dy > 0.5 ? c[1] : c[2]));
    b.line(12, 4, 12, 19, c[4]); b.line(6, 10, 18, 10, c[3]);
  },
  flame(b, c) { // 火焰
    b.ellipse(12, 15, 6, 6, c[2]); b.ellipse(12, 11, 4, 7, c[2]); b.ellipse(12, 14, 3.5, 4, c[3]); b.ellipse(12, 15, 2, 2.5, c[4]);
    b.set(9, 5, c[2]); b.set(15, 6, c[2]);
  },
  frost(b, c) { // 雪晶
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; b.line(12 - Math.cos(a) * 8, 12 - Math.sin(a) * 8, 12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8, c[3]); }
    b.ellipse(12, 12, 2, 2, c[4]);
  },
  bolt(b, c) { // 閃電
    b.line(14, 3, 8, 12, c[3], 2); b.line(8, 12, 15, 12, c[3], 2); b.line(15, 12, 9, 21, c[4], 2);
  },
  star(b, c) { // 星
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 5; b.line(12, 12, 12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, c[3], 2); }
    b.ellipse(12, 12, 3, 3, c[4]);
  },
  leaf(b, c) { // 葉／自然
    b.ellipse(12, 12, 5, 9, c[2], (dx) => (dx < 0 ? c[3] : c[2])); b.line(12, 4, 12, 21, c[1]);
  },
  book(b, c) { // 書
    b.rect(5, 6, 14, 13, c[1]); b.rect(6, 6, 6, 12, c[3]); b.rect(12, 6, 6, 12, c[2]); b.line(12, 6, 12, 18, c[0]);
    b.rect(8, 9, 3, 1, c[1]); b.rect(14, 9, 3, 1, c[1]);
  },
  orb(b, c) { // 法球
    b.ellipse(12, 12, 7, 7, c[2], (dx, dy) => (Math.hypot(dx + 0.3, dy + 0.3) < 0.45 ? c[4] : dx + dy < 0 ? c[3] : c[2]));
  },
  arrow(b, c) { // 箭／投射
    b.line(4, 20, 18, 6, c[3], 2); b.line(15, 5, 19, 5, c[4]); b.line(19, 5, 19, 9, c[4]); b.line(4, 17, 7, 20, c[1], 2);
  },
  gun(b, c) { // 火槍
    b.rect(4, 10, 15, 4, c[2]); b.rect(4, 10, 15, 1, c[3]); b.rect(6, 14, 4, 6, c[1]); b.rect(18, 9, 3, 2, c[4]);
  },
  heart(b, c) { // 生命
    b.ellipse(9, 10, 4, 4, c[2]); b.ellipse(15, 10, 4, 4, c[2]); b.line(5, 11, 12, 19, c[2], 3); b.line(19, 11, 12, 19, c[2], 3); b.set(8, 8, c[4]);
  },
  wind(b, c) { // 風／迴避
    for (let i = 0; i < 3; i++) { for (let x = 4; x < 20; x++) b.set(x, 7 + i * 5 + Math.round(Math.sin(x / 2.5 + i) * 1.2), i === 1 ? c[4] : c[3]); }
  },
  eye(b, c) { // 眼（詛咒、伏擊等）
    b.ellipse(12, 12, 9, 5, c[2]); b.ellipse(12, 12, 3, 3, c[0]); b.set(13, 11, c[4]);
  },
  crown(b, c) { // 終極
    b.rect(5, 13, 14, 5, c[2]); b.line(5, 13, 7, 6, c[3], 2); b.line(12, 13, 12, 5, c[3], 2); b.line(19, 13, 17, 6, c[3], 2); b.set(12, 15, c[4]);
  },
  fist(b, c) { // 拳／重擊
    b.ellipse(12, 12, 7, 6, c[2], (dx, dy) => (dy < -0.3 ? c[3] : c[2])); for (let i = 0; i < 3; i++) b.line(8 + i * 3, 8, 8 + i * 3, 12, c[1]);
  },
  paw(b, c) { // 召喚獸
    b.ellipse(12, 15, 5, 4, c[2]); for (let i = 0; i < 4; i++) b.ellipse(6 + i * 4, 8 + (i === 0 || i === 3 ? 2 : 0), 1.8, 2, c[3]);
  },
  gem(b, c) { // 精粹（寶石切面）
    b.line(12, 3, 19, 10, c[3]); b.line(19, 10, 12, 21, c[1]); b.line(12, 21, 5, 10, c[2]); b.line(5, 10, 12, 3, c[4]);
    for (let y = 4; y < 21; y++) for (let x = 5; x < 20; x++) {
      const top = y < 10 ? Math.abs(x - 12) <= (y - 3) : Math.abs(x - 12) <= Math.round((21 - y) * 7 / 11);
      if (top && !b.get(x, y)) b.set(x, y, y < 10 ? (x < 12 ? c[4] : c[3]) : x < 12 ? c[2] : c[1]);
    }
  },
};

const cache = new Map();

/** 回傳圖示的 data URL。icon: { shape, hue }；shape 不存在時畫寶石。 */
export function iconUrl(icon) {
  const key = `${icon?.shape}|${icon?.hue}`;
  let url = cache.get(key);
  if (url) return url;
  const b = new PixelBuffer(24, 24);
  const c = ramp(icon?.hue ?? "#6fd0c4");
  (SHAPES[icon?.shape] ?? SHAPES.gem)(b, c);
  b.outline(OUTLINE);
  const canvas = b.toCanvas();
  url = canvas.toDataURL ? canvas.toDataURL() : "";
  cache.set(key, url);
  return url;
}

export const ICON_SHAPES = Object.keys(SHAPES);
