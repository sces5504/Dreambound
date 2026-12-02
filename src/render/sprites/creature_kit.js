// 新風格（樣板 A）敵人的共用畫法：節肢腿、四足獸的腿、人形的腿與手臂、袍子、尾巴／飄帶、直刃、錐刺、浮空的上下飄。
// 這裡只放「好幾隻都會用到的肢體」；每隻的輪廓、色塊、辨識特徵還是寫在各區自己的繪製器裡（規格包 SIMPLE_ART_TARGET：相近骨架可共用動作模板）。
// 呼叫者：src/render/sprites/forest.js、ink.js 與 src/render/zone_packs/ 的新風格繪製器。規則：docs/VISUAL_STYLE.md。
import { ik2, lerp, zig, aim } from "./style_kit.js";

/** 節肢的一條腿：髖 → 膝 → 腳尖（兩節，越往腳尖越細）；tipColor＝腳尖的一點亮色（遠側的腿不給）。點＝[x, y]。 */
export function jointLeg(s, hip, knee, tip, w, color, bias = 0, tipColor = null) {
  s.limb(hip[0], hip[1], knee[0], knee[1], w, w * 0.8, color, bias);
  s.limb(knee[0], knee[1], tip[0], tip[1], w * 0.8, 1, color, bias);
  if (tipColor) s.px(tip[0], tip[1], tipColor);
}

/** 一條可以彎的粗線（尾巴、脖子、飄帶、觸鬚）：pts＝[[x, y], …] 依序連起來，寬度從 w0 漸變到 w1。 */
export function curve(s, pts, w0, w1, color, bias = 0) {
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) s.limb(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], lerp(w0, w1, i / n), lerp(w0, w1, (i + 1) / n), color, bias);
}

/**
 * 四足獸的一條腿：髖 (hx, hy) → 腳掌 (fx, fy)，兩節，總長 len；bend＝1 膝蓋往前（後腿）、-1 往後（前腿的肘）。
 * paw＝腳掌的顏色（null＝不畫）。回傳關節位置。
 */
export function beastLeg(s, hx, hy, fx, fy, len, bend, w, color, bias = 0, paw = null) {
  const j = ik2(hx, hy, fx, fy, len / 2, len / 2, bend);
  s.limb(hx, hy, j.ex, j.ey, w, w * 0.85, color, bias);
  s.limb(j.ex, j.ey, j.hx, j.hy, w * 0.85, w * 0.7, color, bias);
  if (paw) s.px(j.hx - 1, j.hy, paw, Math.max(2, Math.round(w)), 1);
  return j;
}

/**
 * 四足獸的四條腿（走路時對角的兩條一起動）。far＝true 畫遠側的兩條（較暗，先畫）、false 畫近側的兩條。
 * o：{ front: 前腿髖的 x, hind: 後腿髖的 x, y: 髖的 y, gy: 地面, len: 腿長, w: 粗細, color, paw, step: 步幅, reach: 這一格前腳額外往前伸（撲擊）, noFront: 不畫前腿（那隻腿正在出招，另外畫） }
 */
export function beastLegs(s, m, far, o) {
  const step = o.step ?? 3, bias = far ? -0.5 : 0, shift = far ? 2 : 0, up = far ? 1 : 0;
  for (const [hipX, isFront] of [[o.hind, false], [o.front, true]]) {
    if (isFront && o.noFront) continue;
    const ph = (isFront ? 1 : -1) * (far ? -1 : 1);
    const fx = hipX + shift + m.stride * ph * step + (isFront ? o.reach ?? 0 : -(o.reach ?? 0) * 0.5);
    const fy = o.gy - 1 - up - Math.max(0, m.stride * ph) * 2;
    beastLeg(s, hipX + shift, o.y, fx, fy, o.len, isFront ? -1 : 1, o.w, o.color, bias, o.paw);
  }
}

/**
 * 人形的兩條腿（正面站姿）：走路時左右交替抬腳。
 * o：{ cx, hipY, gy, gap: 兩腿離中線多遠, w, color, boot: 鞋的顏色（null＝不畫）, step: 抬腳幾像素, spread: 腳掌比髖再往外多少 }
 */
export function bipedLegs(s, m, o) {
  const step = o.step ?? 2;
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * step, fx = o.cx + sg * (o.gap + (o.spread ?? 0.5)), fy = o.gy - 1.5 - lift;
    s.limb(o.cx + sg * o.gap, o.hipY, fx, fy, o.w, o.w - 0.4, o.color, sg < 0 ? 0 : -0.15);
    if (o.boot) { s.limb(fx, fy - 3, fx, fy, o.w + 0.4, o.w + 0.2, o.boot); s.px(fx - 1.5, fy + 0.5, o.boot, Math.max(3, Math.round(o.w + 1)), 1); }
  }
}

/** 一隻兩節的手臂：肩 (sx, sy) → 目標 (tx, ty)；l1／l2＝上臂、前臂長；回傳關節（hx, hy＝手的位置）。 */
export function arm(s, sx, sy, tx, ty, l1, l2, bend, w, upper, lower = upper, bias = 0) {
  const j = ik2(sx, sy, tx, ty, l1, l2, bend);
  s.limb(sx, sy, j.ex, j.ey, w, w * 0.9, upper, bias);
  s.limb(j.ex, j.ey, j.hx, j.hy, w * 0.9, w * 0.85, lower, bias);
  return j;
}

/**
 * 袍子／長裙：上窄下寬的一片布，下緣鋸齒（破布、尖瓣）。lag＝下襬往旁邊飄的像素（布料落後量）。
 * o：{ teeth: 鋸齒幾個, amp: 鋸齒多深, bias: 整片偏亮或偏暗 }
 */
export function robe(s, cx, topY, hemY, topHalf, hemHalf, color, lag = 0, o = {}) {
  s.poly([[cx - topHalf, topY], [cx + topHalf, topY], ...zig(cx + hemHalf + lag, cx - hemHalf + lag, hemY, o.amp ?? 3, o.teeth ?? 6)], color, o.bias ?? 0);
}

/** 一把直刃：護手在 (gx, gy)，往 ang（度）伸 len；c＝{ blade, edge, guard, hilt } 四個顏色。回傳劍尖。 */
export function blade(s, gx, gy, ang, len, c) {
  const [ux, uy] = aim(ang), nx = -uy, ny = ux;
  s.limb(gx, gy, gx - ux * 5, gy - uy * 5, 2, 2, c.hilt); // 握柄
  s.px(gx - ux * 6 - 1, gy - uy * 6 - 1, c.guard, 2, 2); // 柄頭
  s.poly([[gx + nx * 1.7, gy + ny * 1.7], [gx + ux * (len - 4) + nx * 1.5, gy + uy * (len - 4) + ny * 1.5], [gx + ux * len, gy + uy * len], [gx + ux * (len - 4) - nx * 1.5, gy + uy * (len - 4) - ny * 1.5], [gx - nx * 1.7, gy - ny * 1.7]], c.blade, 0.2);
  s.stroke(gx + ux * 1, gy + uy * 1, gx + ux * (len - 4), gy + uy * (len - 4), c.edge); // 劍脊
  s.stroke(gx + nx * 4, gy + ny * 4, gx - nx * 4, gy - ny * 4, c.guard, 2); // 護手
  return [gx + ux * len, gy + uy * len];
}

/** 一根錐刺（晶棘、岩刺、骨刺）：從 (x, y) 往 (dx, dy) 方向伸 len，根部半寬 w。 */
export function spike(s, x, y, dx, dy, len, w, color, bias = 0.15) {
  s.poly([[x - dy * w, y + dx * w], [x + dx * len, y + dy * len], [x + dy * w, y - dx * w]], color, bias);
}

/** 浮空單位這一格往上飄幾像素（待機與移動都用同一個呼吸節奏）。 */
export const hover = (m, amp = 1.5) => Math.round(m.breathe * amp);
