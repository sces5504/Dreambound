// 新風格（樣板 A）的英雄召喚物：輕語的葉犬（記憶「葉犬令」）與月契狼（記憶「月契躍」）。
// 使用者指示（2026-12-02）：「輕語 2 種召喚物要用目前新版的外觀畫法重畫」——原本兩隻都用舊的四足犬（characters.js 的 paintHound）換色。
// 兩隻共用一副四足骨架 canine()，各自給大小、底色與辨識特徵（葉犬：背上的葉片、葉尾、葉耳；月契狼：厚頸毛、蓬尾、額頭的新月）。
// 呼叫者：render/draw_world.js（PAINTERS 表與新風格登記 STYLED）；素材清單 content/assets.js 把 skill.leaf_hound_call／skill.moon_pact_leap 綁到這裡。
// 姿勢由 render/enemy_anim.js 的 summonAnim 算（召喚物的動作資料跟敵人不一樣）。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, finishSprite, zig } from "./style_kit.js";
import { beastLegs, curve } from "./creature_kit.js";

/** 招式 → 動作樣式（summonAnim 直接給樣式名稱）：bite＝壓低前身、張口往前咬；leap＝後腿蹬低再整個伸展撲出去。 */
export const SUMMON_MOVES = { bite: "bite", leap: "leap" };

/**
 * 四足骨架（圖面向右）。o：
 *   w, h：畫布；gy：地面；cx：身體中心的 x；len：身長的一半；tall：肩高；legW：腿粗；head：頭的大小；snout：口鼻長
 *   C：{ fur 主色, shade 遠側與下顎, belly 胸腹, leg 腳掌, eye 眼的顏色 }；glow：眼睛的發光色 [r,g,b]
 *   tail(s, tx, ty, wave, struck)、back(s, bx, by)、ears(s, hx, hy)、mark(s, hx, hy)：各自的辨識特徵（選用）
 */
function canine(pose, o) {
  const s = new Sheet(o.w, o.h), m = motion(pose), sw = m.swing, leap = pose.move === "leap", C = o.C;
  const wound = Math.max(0, -sw), struck = Math.max(0, sw), gy = o.gy;
  // 身體中心：咬＝出手時往前頂一點；撲＝蓄勢壓低、出手時整個往前伸
  const bx = o.cx + struck * (leap ? 5 : 3) - wound * 2;
  const by = gy - o.tall + Math.round(-m.bob + m.flinch + (leap ? wound * 3 - struck * 2 : m.crouch * 1.5)) + (m.walk ? 0 : m.breathe * 0.4);
  const leg = (far) => beastLegs(s, m, far, { front: bx + o.len * 0.8, hind: bx - o.len * 0.85, y: by + 3, gy, len: o.tall - 1, w: far ? o.legW - 0.5 : o.legW, color: far ? C.shade : C.fur, paw: C.leg, step: 3 + o.len * 0.1, reach: leap ? struck * 6 : struck * 2 });
  leg(true);
  const wave = Math.sin(((pose.cycle ?? 0) / (m.walk ? 4 : 16)) * Math.PI * 2) * (m.walk ? 2 : 1);
  o.tail?.(s, bx - o.len - 1, by - 1, wave, struck);
  s.limb(bx - o.len + 1, by + 1, bx + o.len - 3, by - 1.5, o.tall * 0.62, o.tall * 0.74, C.fur); // 肩比臀高的身體
  s.limb(bx - o.len + 3, by + 3.5, bx + o.len - 5, by + 3, 3, 3.5, C.belly, -0.1); // 淺色的腹部
  o.back?.(s, bx, by);
  const hx = bx + o.len + o.head * 0.9 + struck * 3, hy = by - o.tall * 0.3 - wound * 1.5 + struck * 1.5;
  const open = leap ? struck * 1.5 : wound * 2 + struck; // 下顎張開幾像素
  s.limb(bx + o.len - 4, by - 2, hx - 2, hy, o.tall * 0.5, o.head * 1.3, C.fur); // 頸
  o.ears?.(s, hx, hy);
  s.blob(hx, hy, o.head, o.head * 0.9, C.fur, 0.1);
  s.poly([[hx + 2, hy - 2], [hx + o.snout, hy - 0.5], [hx + o.snout, hy + 1.5], [hx + 2, hy + 1.5]], C.fur, 0.05); // 口鼻
  s.poly([[hx + 1, hy + 2 + open * 0.4], [hx + o.snout - 2, hy + 2 + open], [hx + o.snout - 2, hy + 3 + open], [hx + 1, hy + 3.5 + open * 0.4]], C.shade, -0.2); // 下顎
  s.px(hx + o.snout - 1, hy - 0.5, C.leg, 2, 1); // 鼻頭
  s.px(hx + 2, hy - 1, C.eye);
  s.light(hx + 2.5, hy - 0.5, 1.6, o.glow);
  o.mark?.(s, hx, hy);
  leg(false);
  return finishSprite(s, o.cx, gy, o.top, pose.facingLeft);
}

// ───────────────────────── 葉犬 ─────────────────────────
// 苔綠色的瘦長獵犬：背上三片往後掃的葉片、一片大葉子當尾巴、葉形的尖耳，胸腹與口鼻是奶油色。判定半徑 0.5。
const LH = { fur: "#6b8d60", shade: "#4a6a4c", belly: "#f4daac", leg: "#31453c", leaf: "#b4c493", vein: "#8fae78", eye: "#fff2c0" };

/** 一片葉子：從根部 (x, y) 朝 (dx, dy) 方向長 len、最寬 w；中間一條葉脈。 */
function leaf(s, x, y, dx, dy, len, w, color, vein) {
  const n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n, px = -uy, py = ux;
  const mx = x + ux * len * 0.45, my = y + uy * len * 0.45, tx = x + ux * len, ty = y + uy * len;
  s.poly([[x, y], [mx + px * w, my + py * w], [tx, ty], [mx - px * w, my - py * w]], color, 0.1);
  if (vein) s.stroke(x + ux, y + uy, tx - ux * 1.5, ty - uy * 1.5, vein);
}

export function paintLeafHound(pose) {
  return canine(pose, {
    w: 84, h: 52, gy: 44, cx: 40, len: 9, tall: 12, legW: 2.6, head: 3.6, snout: 9, top: 19, C: LH, glow: [255, 240, 180],
    tail: (s, tx, ty, wave, struck) => { // 一片大葉子，根部一小段莖
      s.limb(tx + 3, ty + 1, tx - 1, ty - 1 + wave * 0.5, 2, 1.6, LH.shade);
      leaf(s, tx - 1, ty - 1 + wave * 0.5, -1, -0.45 + wave * 0.12 - struck * 0.3, 11, 3.2, LH.leaf, LH.vein);
    },
    back: (s, bx, by) => { for (let i = 0; i < 3; i++) leaf(s, bx - 5 + i * 5, by - 5.5 - (i === 2 ? 0.5 : 0), -0.75, -1, 6.5 - (i === 0 ? 1 : 0), 1.8, LH.leaf, null); }, // 背上三片往後掃的葉片
    ears: (s, hx, hy) => { leaf(s, hx - 2.5, hy - 2.5, -0.45, -1, 6.5, 1.7, LH.shade, null); leaf(s, hx - 0.5, hy - 3, -0.3, -1, 7, 1.9, LH.leaf, LH.vein); }, // 葉形的尖耳
  });
}

// ───────────────────────── 月契狼 ─────────────────────────
// 銀白色的大狼：厚頸毛、蓬尾、背上一道深藍灰的毛，額頭一枚發亮的新月。比葉犬大一圈（判定半徑 0.7）。
const MW = { fur: "#c8d4e0", shade: "#7a8896", belly: "#f0f6ff", leg: "#2e3345", saddle: "#56627a", eye: "#d8f0ff", moon: "#5fa8f0" };
const MOON = [190, 225, 255]; // 月光（發光層）

export function paintMoonWolf(pose) {
  return canine(pose, {
    w: 104, h: 62, gy: 54, cx: 50, len: 12, tall: 16, legW: 3.5, head: 4.6, snout: 11, top: 26, C: MW, glow: MOON,
    tail: (s, tx, ty, wave, struck) => { // 蓬尾：越往尾端越粗，尾尖偏暗
      curve(s, [[tx + 3, ty], [tx - 4, ty + 2 + wave], [tx - 11, ty + 1 + wave * 1.5 - struck * 3]], 4.5, 6.5, MW.fur, -0.1);
      s.blob(tx - 12, ty + 1 + wave * 1.5 - struck * 3, 3.4, 3, MW.shade);
    },
    back: (s, bx, by) => {
      s.limb(bx - 9, by - 4.5, bx + 6, by - 6.5, 3, 3.5, MW.saddle, -0.1); // 背上的深色毛
      s.poly([[bx + 6, by - 9], [bx + 15, by - 6], ...zig(bx + 15, bx + 6, by + 8, 3, 4)], MW.belly, 0.15); // 胸頸的厚毛（鋸齒下緣）
    },
    ears: (s, hx, hy) => { for (const ox of [-3.5, -0.5]) s.poly([[hx + ox - 1.5, hy - 3], [hx + ox - 1, hy - 10], [hx + ox + 2.2, hy - 3.5]], ox < -1 ? MW.shade : MW.fur, 0.1); },
    mark: (s, hx, hy) => { // 額頭的新月：兩個像素的弧＋發光
      s.px(hx - 1, hy - 3.5, MW.moon, 1, 2); s.px(hx, hy - 4.5, MW.moon); s.px(hx, hy - 1.5, MW.moon);
      s.light(hx - 0.5, hy - 3, 2.6, MOON);
    },
  });
}
