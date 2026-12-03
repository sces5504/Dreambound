// 新風格（樣板 A）的英雄召喚物：輕語的葉犬（記憶「葉犬令」）與月契狼人（記憶「月契躍」的月獸）。
// 使用者指示（2026-12-02）：「輕語 2 種召喚物要用目前新版的外觀畫法重畫」——原本兩隻都用舊的四足犬（characters.js 的 paintHound）換色。
// 葉犬用四足骨架 canine()（背上的葉片、葉尾、葉耳）；月契狼人是站著的人形狼（使用者 2026-12-03，原本也是四足的大狼）：長臂利爪、蓬尾、額頭的新月。
// 呼叫者：render/draw_world.js（PAINTERS 表與新風格登記 STYLED）；素材清單 content/assets.js 把 skill.leaf_hound_call／skill.moon_pact_leap 綁到這裡。
// 姿勢由 render/enemy_anim.js 的 summonAnim 算（召喚物的動作資料跟敵人不一樣）。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, finishSprite, zig, by, ik2, lerp } from "./style_kit.js";
import { beastLegs, curve, spike } from "./creature_kit.js";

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

// ───────────────────────── 月契狼人 ─────────────────────────
// 使用者指示（2026-12-03）：「月契躍的形象應該是一隻狼人」「狼人不是兩腳站起來的狼」——原本是四足的銀白大狼。
// 狼人的體型（圖面向右）：上身比下身大很多——寬厚的肩與胸、收窄的腰、駝背前傾、頭壓在肩膀前面；粗壯的長臂垂到膝蓋、大手掌與長爪；
// 短而彎的反關節腿（粗大腿、細小腿、長腳掌）；背脊一排豎起的深色鬃毛、頸邊的毛領；長吻、露出的獠牙、往後壓的尖耳、發亮的眼與額頭的新月。
// 判定半徑 0.7。招式樣式沿用 SUMMON_MOVES：bite＝爪擊（上身後仰、近側手臂高舉 → 整個人往前壓、手臂往前下方揮）、leap＝深蹲蓄勢 → 身體打橫往前撲、雙爪前伸。
const MW = { fur: "#8696b0", hi: "#b4c3d8", shade: "#535f7a", mane: "#2b3348", belly: "#dfe9f6", pad: "#262b3c", eye: "#e4f6ff", moon: "#6fb4f6", claw: "#f6faff", gum: "#7a3a4a" };
const MOON = [190, 225, 255]; // 月光（發光層）

export function paintMoonWolf(pose) {
  const W = 120, H = 92, gy = 84, cx = 52;
  const s = new Sheet(W, H), m = motion(pose), sw = m.swing, leap = pose.move === "leap";
  const wound = Math.max(0, -sw), struck = Math.max(0, sw);
  // 骨盆：走路上下晃、蹲低；撲＝蓄勢深蹲、出手時離地往前
  const drop = Math.round(-m.bob * 1.5 + m.flinch * 2 + (leap ? wound * 6 - struck * 4 : m.crouch * 2));
  const hipX = cx - 5 + (leap ? struck * 4 : struck * 2 - wound * 1.5), hipY = gy - 17 + drop;
  // 肩膀（胸腔中心）：平常在骨盆前上方（駝背）；爪擊蓄勢＝後仰抬高、出手＝往前下壓；撲＝身體打橫
  const shX = hipX + by(sw, 9, leap ? 8 : 5, leap ? 19 : 14);
  const shY = hipY - by(sw, 17, leap ? 13 : 19, leap ? 5 : 13) + (m.walk ? 0 : Math.round(m.breathe * 0.6));

  /** 反關節的腿：髖 → 膝（往前）→ 跗（往後）→ 腳掌（往前、著地）。 */
  const leg = (far) => {
    const ph = far ? -1 : 1, col = far ? MW.shade : MW.fur, bias = far ? -0.25 : 0;
    const hx0 = hipX + (far ? 3 : -1), hy0 = hipY + 1;
    let fx = hx0 + 2 + m.stride * ph * 5, fy = gy - 1 - Math.max(0, m.stride * ph) * 3;
    if (leap) { fx -= struck * 11 - wound * 2; fy -= struck * 5; } // 撲出去：兩腿往後蹬直
    const hockX = fx - 5, hockY = fy - 7;
    const j = ik2(hx0, hy0, hockX, hockY, 9, 8, -1);
    s.limb(hx0, hy0, j.ex, j.ey, far ? 8.5 : 10.5, far ? 6 : 7, col, bias); // 粗大腿
    s.limb(j.ex, j.ey, j.hx, j.hy, far ? 5 : 6, 3.6, col, bias - 0.1); // 小腿
    s.limb(j.hx, j.hy, fx, fy, 3.2, 3, col, bias - 0.15); // 跗蹠
    s.limb(fx, fy, fx + 5, fy + 0.5, 3, 2.4, col, bias); // 腳掌
    for (const d of [0, 2, 4]) s.px(fx + 3 + d * 0.8, fy + 1, MW.claw);
  };
  /** 手臂：粗上臂、更粗的前臂、大手掌與三根長爪。mode：far 遠側（暗）。 */
  const armOf = (far) => {
    const col = far ? MW.shade : MW.fur, bias = far ? -0.25 : 0.05;
    const sx = shX + (far ? 5 : -1), sy = shY + (far ? 0 : 1);
    let tx, ty, ang;
    if (leap) { tx = sx + by(sw, 7, -4, 18); ty = sy + by(sw, 18, 10, far ? 5 : 9); ang = by(sw, 1.0, 1.6, 0.25); }
    else if (!far) { tx = sx + by(sw, 7, -7, 18); ty = sy + by(sw, 18, -13, 9); ang = by(sw, 1.0, -1.7, 0.6); } // 爪擊的那隻手
    else { tx = sx + by(sw, 9, 10, 4); ty = sy + by(sw, 16, 12, 17); ang = 1.0; }
    tx += (far ? -1 : 1) * m.stride * 3;
    const j = ik2(sx, sy, tx, ty, 10.5, 10.5, far || struck > 0.3 || leap ? 1 : -1);
    s.part(() => {
      s.limb(sx, sy, j.ex, j.ey, far ? 6.5 : 7.5, far ? 5.5 : 6.5, col, bias);
      s.limb(j.ex, j.ey, j.hx, j.hy, far ? 5.5 : 6.5, far ? 6 : 7.2, col, bias - 0.05); // 前臂往手腕變粗（毛）
      s.blob(j.hx + Math.cos(ang) * 1.5, j.hy + Math.sin(ang) * 1.5, 3.4, 3.2, far ? MW.shade : MW.fur, far ? -0.2 : 0.1);
      for (const d of [-0.55, 0, 0.55]) { // 長爪：根部深、尖端白
        const bx0 = j.hx + Math.cos(ang) * 3, by0 = j.hy + Math.sin(ang) * 3;
        s.stroke(bx0 + Math.cos(ang + d * 1.6) * 1.2, by0 + Math.sin(ang + d * 1.6) * 1.2, bx0 + Math.cos(ang + d) * 6.5, by0 + Math.sin(ang + d) * 6.5, MW.claw);
      }
      if (!far) { s.blob(sx, sy, 5.4, 5, MW.fur, 0.12); for (const d of [-2, 1]) spike(s, sx + d, sy - 3.5, -0.5, -0.87, 3.5, 2, MW.mane, 0.05); } // 隆起的肩＋肩上的硬毛
    });
  };

  leg(true);
  armOf(true);
  // 尾巴：粗而蓬、往後下方垂（撲出去時往後甩直）
  const wave = Math.sin(((pose.cycle ?? 0) / (m.walk ? 4 : 16)) * Math.PI * 2) * (m.walk ? 2 : 1);
  const tx1 = hipX - 15 - struck * 3, ty1 = hipY + 8 + wave * 1.5 - struck * (leap ? 9 : 3);
  curve(s, [[hipX - 2, hipY - 1], [hipX - 9, hipY + 2 + wave], [tx1, ty1]], 4.5, 7, MW.fur, -0.1);
  s.blob(tx1 - 1, ty1 + 0.5, 3.6, 3.2, MW.mane);
  // 軀幹：窄腰 → 厚胸
  s.part(() => {
    s.limb(hipX, hipY, shX - 2, shY + 5, 9.5, 15, MW.fur);
    s.blob(shX, shY + 3, 10, 9, MW.fur, 0.05); // 胸腔
    s.poly([[shX + 3, shY - 2], [shX + 9.5, shY + 3], ...zig(shX + 9, shX - 1, shY + 14, 3.5, 4)], MW.belly, 0.1); // 胸口的淺色厚毛（鋸齒下緣）
    s.limb(hipX + 1, hipY + 1, shX + 2, shY + 11, 4, 5, MW.belly, -0.05); // 腹部淺色
    // 背脊的鬃毛：從後頸到腰一排往後上方豎起的尖毛
    const n = 6;
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), bx0 = lerp(shX + 3, hipX - 3, u), by0 = lerp(shY - 5.5, hipY - 5, u) - Math.sin(u * Math.PI) * 2.5;
      spike(s, bx0, by0, -0.55, -0.83, 6.5 - u * 2.5, 2.3, MW.mane, 0.05);
    }
    s.limb(shX + 2, shY - 4, hipX - 2, hipY - 4, 3.5, 3, MW.mane, -0.05); // 鬃毛的根部（背上一道深色）
  });
  leg(false);
  // 頭：壓在肩膀前面（比肩頂低），蓄勢時抬頭、出手時往前探
  const hx = shX + 11 + struck * 2 - wound * 2, hy = shY - 1 - wound * 4 + struck * (leap ? -4 : 2); // 撲出去時頭抬在雙臂上方（看得到臉）
  const open = Math.max(1, leap ? struck * 3 : wound * 2.5 + struck * 2.5); // 下顎張開幾像素（平常微張、露牙）
  s.part(() => {
    s.limb(shX + 3, shY - 1, hx - 2, hy + 1, 11, 8, MW.fur); // 粗頸
    s.poly([[hx - 6, hy - 1], [hx + 1, hy + 4], ...zig(hx, hx - 8, hy + 9, 3, 3)], MW.hi, 0.05); // 頸邊的毛領
    for (const [ox, far] of [[-2.5, true], [0, false]]) s.poly([[hx - 3 + ox, hy - 2.5], [hx - 9 + ox, hy - 10.5], [hx + 0.5 + ox, hy - 4.5]], far ? MW.shade : MW.fur, far ? -0.1 : 0.1); // 往後壓的尖耳
    s.px(hx - 5, hy - 6, MW.mane, 2, 2); // 耳內
    s.blob(hx, hy, 5.6, 5, MW.fur, 0.1); // 顱
    s.poly([[hx + 1, hy - 3.5], [hx + 13, hy - 1], [hx + 13.5, hy + 1], [hx + 2, hy + 2]], MW.fur, 0.1); // 上顎（長吻）
    s.poly([[hx - 1, hy + 2.5], [hx + 11, hy + 1.5 + open], [hx + 11, hy + 3 + open], [hx - 1, hy + 4.5 + open * 0.3]], MW.shade, -0.15); // 下顎
    if (open > 1.4) s.poly([[hx + 2, hy + 2], [hx + 11, hy + 1.5], [hx + 11, hy + 1.5 + open], [hx + 2, hy + 2.5]], MW.gum, -0.1); // 張開的口腔
    for (const tx0 of [4, 7, 10]) s.px(hx + tx0, hy + 2, MW.claw, 1, tx0 === 10 ? 2 : 1); // 上排的牙（最前面一顆獠牙長一點）
    s.px(hx + 9, hy + 1 + Math.round(open), MW.claw); // 下獠牙
    s.px(hx + 12, hy - 1, MW.pad, 2, 2); // 鼻頭
    s.px(hx + 1, hy - 3, MW.mane, 4, 1); // 眉骨（壓低的眼神）
    s.px(hx + 1, hy - 2, MW.mane, 4, 2); s.px(hx + 2, hy - 2, MW.eye, 2, 2);
    s.light(hx + 3, hy - 1.5, 2, MOON);
    s.px(hx - 2, hy - 5, MW.moon, 1, 2); s.px(hx - 1, hy - 6, MW.moon); s.px(hx - 1, hy - 3, MW.moon); // 額頭的新月
    s.light(hx - 1.5, hy - 4.5, 2.8, MOON);
  });
  armOf(false);
  return finishSprite(s, cx, gy, 40, pose.facingLeft);
}
