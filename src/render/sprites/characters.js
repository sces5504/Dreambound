// 程式繪製的角色像素圖（原創）：女武神的舊圖與四足犬（召喚物葉犬、月契狼用）。
// 暮穗林的敵人與首領已換成新風格，在 forest.js（外觀翻新，docs/VISUAL_STYLE.md）。
// 每個 paintXxx(pose) 回傳 { buf: PixelBuffer, ax, ay }，ax/ay 是腳底錨點。
// 造型依規格包美術簡報的剪影與色盤設計（art/hero_briefs.json、forest_enemy_briefs.json）。
// 色盤可由素材清單覆寫（素材替換驗收用），所以每個函式都吃 palette 參數。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#0d1216";

export const HERO_PALETTE = { dark: "#233D46", mid: "#537D7F", light: "#D3E5DD", copper: "#C49863", skin: "#E6C2A0", skinShade: "#B88866", pants: "#2E3B40", boot: "#2A221E" };

/**
 * 女武神。pose: { facing: "down"|"up"|"side", walk: 0..3, moving, action: "idle"|"attack"|"dash"|"guard"|"cast"|"hurt", palette }
 * 32×40，錨點 (16, 37)。
 */
export function paintHero(pose) {
  const P = { ...HERO_PALETTE, ...(pose.palette ?? {}) };
  const b = new PixelBuffer(32, 40);
  const step = pose.moving ? [0, 1, 0, -1][pose.walk % 4] : 0;
  const bob = pose.moving && pose.walk % 2 === 1 ? -1 : 0;
  const crouch = pose.action === "attack" || pose.action === "cast" ? 1 : 0;
  const y0 = bob + crouch;
  const f = pose.facing;

  // 腿與靴
  const leg = (x, lift) => {
    b.rect(x, 29 + y0 - lift, 3, 6, P.pants);
    b.rect(x, 34 - lift, 3, 2, P.boot);
    b.set(x, 34 - lift, mix(P.boot, P.copper, 0.3));
  };
  if (f === "side") {
    leg(12 - step, step < 0 ? 1 : 0);
    leg(17 + step, step > 0 ? 1 : 0);
  } else {
    leg(12, step > 0 ? 1 : 0);
    leg(17, step < 0 ? 1 : 0);
  }

  // 披肩（偏一側的短披肩，移動時往後飄）
  const flutter = pose.moving ? 1 + (pose.walk % 2) : 0;
  if (f === "side") {
    for (let y = 18; y < 31 + flutter; y++) {
      const w = 3 + Math.floor((y - 18) / 4);
      for (let x = 0; x < w; x++) b.set(10 - x - (y > 26 ? flutter : 0), y + y0, x === 0 ? P.mid : P.dark);
    }
  } else if (f === "up") {
    for (let y = 18; y < 32; y++) for (let x = 10; x < 22; x++) b.set(x, y + y0, x < 13 || y > 29 ? mix(P.dark, OUTLINE, 0.25) : P.dark);
  }

  // 軀幹（青灰外衣＋銅扣腰帶）
  b.ellipse(16, 24 + y0, 5.5, 6, P.mid, (dx, dy) => (dy < -0.5 ? mix(P.mid, P.light, 0.25) : dx < -0.4 ? mix(P.mid, P.dark, 0.5) : P.mid));
  b.rect(11, 26 + y0, 10, 1, P.copper);
  b.set(16, 26 + y0, "#F1D49A");
  if (f !== "up") {
    b.rect(14, 19 + y0, 4, 2, P.light); // 領口
    if (f === "down") { b.set(13, 21 + y0, P.dark); b.set(18, 21 + y0, P.dark); }
  }
  if (f === "down") {
    // 正面看得到兩側的短披肩
    b.rect(10, 19 + y0, 2, 8, P.dark);
    b.rect(20, 19 + y0, 2, 6, P.dark);
  }

  // 頭
  const hx = f === "side" ? 16 : 16, hy = 14 + y0;
  b.ellipse(hx, hy, 4.5, 4.5, P.skin, (dx, dy) => (dx > 0.3 && f === "side" ? P.skinShade : P.skin));
  // 頭髮（深青，往後梳）
  if (f === "up") {
    b.ellipse(hx, hy, 4.6, 4.6, P.dark, (dx, dy) => (dy < -0.4 ? mix(P.dark, P.mid, 0.4) : P.dark));
  } else if (f === "side") {
    b.ellipse(hx - 1, hy - 1.5, 4.5, 3.5, P.dark, (dx, dy) => (dy < -0.5 ? mix(P.dark, P.mid, 0.45) : P.dark));
    b.rect(hx - 5, hy - 1, 3, 4, P.dark);
    b.set(hx + 2, hy, OUTLINE); // 眼
    b.set(hx + 3, hy + 2, P.skinShade);
  } else {
    b.ellipse(hx, hy - 2, 4.7, 3, P.dark, (dx, dy) => (dy < -0.3 ? mix(P.dark, P.mid, 0.45) : P.dark));
    b.set(hx - 4, hy, P.dark); b.set(hx + 4, hy, P.dark);
    b.set(hx - 2, hy + 1, OUTLINE); b.set(hx + 1, hy + 1, OUTLINE); // 眼
  }

  // 手臂（持刀手由畫面另外畫刀）
  if (f === "side") b.rect(18, 22 + y0, 2, 5, P.mid);
  else { b.rect(10, 22 + y0, 2, 4, P.mid); b.rect(20, 22 + y0, 2, 4, P.mid); }

  b.outline(OUTLINE);
  return { buf: b, ax: 16, ay: 37 };
}

/** 四足犬的預設色盤（暗 → 亮）。召喚物各自的色盤在 src/content/assets.js。 */
const HOUND_PALETTE = ["#303331", "#64624B", "#A57C54", "#E8B983"];

/** 四足犬：肩高臀低的四足獸，背上三道倒刺、額前硬甲。36×26，錨點 (18,23)。
 *  現在只給召喚物用（葉犬、月契狼，色盤由素材清單給；使用者 2026-12-02：召喚物維持這個外形）。棘足自己的新造型在 forest.js。 */
export function paintHound(pose, pal = HOUND_PALETTE) {
  const [d, m, l, h] = pal;
  const b = new PixelBuffer(36, 26);
  const t = pose.frame % 4;
  const low = pose.action === "windup" ? 2 : 0;
  const stretch = pose.action === "dash" ? 3 : 0;
  // 腿
  const legs = [[10, 0], [13, 2], [22, 2], [25, 0]];
  legs.forEach(([x, ph], i) => {
    const s = pose.moving || stretch ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(x + s - (i < 2 ? stretch : -stretch), 17, 2, 5, d);
  });
  // 身體（前高後低）
  b.ellipse(18, 14 + low * 0.5, 10 + stretch, 5, m, (dx, dy) => (dy < -0.3 ? mix(m, l, 0.35) : dy > 0.5 ? mix(m, d, 0.5) : m));
  // 倒刺
  for (let i = 0; i < 3; i++) {
    const x = 13 + i * 4;
    b.line(x, 10 + low * 0.5, x - 2, 5 + low * 0.5 + (i === 1 ? -1 : 0), l, 1);
    b.set(x - 2, 5 + low * 0.5 + (i === 1 ? -1 : 0), h);
  }
  // 頭與額甲
  const hx = 28 + stretch, hy = 13 + low;
  b.ellipse(hx, hy, 4.5, 3.5, m);
  b.ellipse(hx + 1, hy - 1.5, 4, 2.2, d, (dx, dy) => (dy < 0 ? mix(d, l, 0.5) : d));
  b.set(hx + 3, hy + 1, "#FFE9B0"); // 眼
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 18, ay: 23, eye: { x: pose.facingLeft ? 36 - hx - 3 : hx + 3, y: hy + 1 } };
}
