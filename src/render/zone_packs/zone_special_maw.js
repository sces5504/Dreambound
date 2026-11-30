// 暮顎吞誓者的畫面（原創程式像素圖）：首領繪製器 spMawDevourer、棘契伴獸 spMawPactBeast、首領房主題 "mawden"（地面色、場景物件）。
// 外觀照 portable/art/BOSS_BATCH8_ART.md「enemy.0058｜暮顎吞誓者」：低伏、肩背高聳的異形甲獸；向前張開的楔形顎甲，顎內不畫眼睛牙列、只留一條窄縫暗光；
//   背上兩片向後翻折的啞黑甲瓣；胸腹短節甲片；前肢長於後肢、鈍爪。主色煤黑、灰紫，少量冷青骨質邊緣；攻擊辨識光暗紅與灰白。
// 形態（pose.form，沒傳時讀 pose.flags.form，都沒有畫 "maw"）：maw 本相／stance 交錯裂弧（甲瓣翻成裂弧刃）／hunter 聚束獵射（伏低、顎縫聚成白線）／
//   radiant 連鎖曜爆（甲暗化、內光外洩）／pact 棘契（甲縫冷月色）／star 落星災陣（甲片外展成星災輪廓）／overdrive 暗羽過載（甲瓣收攏、冷光聚焦）。
// 伴獸：懸浮多面甲核＋短棱晶肢＋環形尾片（非狼型）。呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS、ground.js／lighting.js 的主題。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#07060a";
const COAL = ["#0d0b10", "#17141c", "#221d29", "#2e2836"]; // 煤黑
const VIOLET = ["#3a3047", "#544562", "#76668a", "#9a8cae"]; // 灰紫
const BONE = ["#4f6d72", "#7fa3a6", "#b9d6d4"]; // 冷青骨質邊緣
const EMBER = ["#4a0f16", "#8a1e26", "#d0453a", "#ff8a6a"]; // 暗紅辨識光
const ASH = ["#bdb4c2", "#e8e2ec"]; // 灰白
const MOON = ["#5c7aa0", "#9cc4e8", "#e2f2ff"]; // 冷月（棘契）
const GOLD = ["#8a6a2a", "#e0c070", "#fff4d0"]; // 星災光

/** 多邊形填色（掃描線；pts 為 [x,y] 陣列）。shade(x,y) 可回傳每點顏色。 */
function poly(b, pts, color, shade = null) {
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y + 0.5 && y1 > y + 0.5) || (y1 <= y + 0.5 && y0 > y + 0.5)) xs.push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) b.set(x, y, shade ? shade(x, y) : color);
  }
}

const formOf = (pose) => pose.form ?? pose.flags?.form ?? "maw";

/**
 * 暮顎吞誓者：80×64，錨點 (40,60)，面向右（facingLeft 時翻轉）。
 * 姿勢：windup 收顎張口、前肩壓低；dash 身體拉長前傾；charge 甲瓣豎起；moving 四肢交替。
 */
export function paintMawDevourer(pose) {
  const form = formOf(pose);
  const b = new PixelBuffer(80, 64);
  const t = pose.frame % 4;
  const wind = pose.action === "windup";
  const dash = pose.action === "dash";
  const charge = pose.action === "charge";
  const low = form === "hunter" ? 3 : 0; // 聚束：伏低
  const lean = dash ? 4 : 0;
  const crouch = (wind ? 2 : 0) + low;
  const Y = (v) => v + crouch;
  const X = (v) => v + lean;
  // 形態色：甲縫光
  const seam = form === "pact" ? MOON : form === "star" ? GOLD : form === "radiant" ? ["#3a1a5a", "#8a5ad0", "#d8b8ff"] : form === "overdrive" ? BONE : form === "hunter" ? ASH.concat(["#ffffff"]) : EMBER.slice(1);
  const dark = form === "radiant" ? 0.45 : 0; // 曜爆：甲暗化
  const C = COAL.map((c) => mix(c, "#000000", dark)), V = VIOLET.map((c) => mix(c, COAL[1], dark));
  const lights = [];

  // ---- 後肢（短、後彎）＋前肢（長、肘部前凸、鈍爪）：以漸細的多邊形畫，關節有骨質高光 ----
  const step = (ph) => (pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0);
  const limb = (pts, w0, w1, col, edge) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2, k0 = w0 + (w1 - w0) * (i / (pts.length - 1)), k1 = w0 + (w1 - w0) * ((i + 1) / (pts.length - 1));
      poly(b, [[x0 + Math.cos(a) * k0, y0 + Math.sin(a) * k0], [x1 + Math.cos(a) * k1, y1 + Math.sin(a) * k1], [x1 - Math.cos(a) * k1, y1 - Math.sin(a) * k1], [x0 - Math.cos(a) * k0, y0 - Math.sin(a) * k0]], col);
      if (edge) b.line(x0 - Math.cos(a) * (k0 - 1), y0 - Math.sin(a) * (k0 - 1), x1 - Math.cos(a) * (k1 - 1), y1 - Math.sin(a) * (k1 - 1), edge, 1);
    }
    const [fx, fy] = pts[pts.length - 1];
    b.rect(Math.round(fx) - 3, Math.round(fy) - 1, 7, 2, mix(col, "#000000", 0.3)); // 鈍爪
    b.set(Math.round(fx) + 3, Math.round(fy) - 1, BONE[0]);
  };
  const hind = (x, ph, col, edge) => limb([[X(x), Y(42)], [X(x - 5) + step(ph), Y(50)], [X(x - 2) + step(ph) * 2, 59]], 4, 1.6, col, edge);
  const fore = (x, ph, col, edge) => limb([[X(x), Y(36)], [X(x + 5) + (dash ? 2 : 0), Y(48)], [X(x + 3) + step(ph) * 2 + (dash ? 4 : 0), 59]], 5, 2, col, edge);
  hind(24, 2, C[1], null); // 遠側
  fore(50, 1, C[1], null);
  // ---- 尾端短節 ----
  poly(b, [[X(14), Y(38)], [X(6), Y(34) - (charge ? 3 : 0)], [X(4), Y(38)], [X(14), Y(44)]], C[2]);
  b.line(X(6), Y(35), X(12), Y(39), BONE[0], 1);
  // ---- 軀幹：低伏、肩背高聳（後低前高的楔形身體）----
  poly(b, [[X(12), Y(40)], [X(22), Y(31)], [X(38), Y(22)], [X(48), Y(19)], [X(58), Y(25)], [X(58), Y(46)], [X(40), Y(50)], [X(18), Y(48)]], C[2], (x, y) => {
    const u = (y - Y(19)) / 31;
    if (u < 0.18) return V[2]; // 背脊受光
    if (u < 0.4) return V[1];
    if (u > 0.82) return C[0];
    return (x + y) % 9 === 0 ? C[3] : C[2];
  });
  // 胸腹短節甲片（三節）
  for (let i = 0; i < 4; i++) {
    const sx = X(28 + i * 7), sy = Y(44 - i);
    b.line(sx, sy, sx + 5, sy - 1, V[1], 2);
    b.set(sx + 5, sy - 2, BONE[0]);
  }
  // 骨質邊緣：背脊冷青高光
  b.line(X(24), Y(31), X(38), Y(23), BONE[1], 1);
  b.line(X(38), Y(23), X(48), Y(20), BONE[2], 1);
  // ---- 背上兩片啞黑甲瓣（向後翻折；依形態改變）----
  const plate = (root, tip, tip2, col) => poly(b, [root, tip, tip2], col, (x, y) => (((x * 3 + y) >> 2) % 3 === 0 ? mix(col, C[0], 0.4) : col));
  if (form === "stance") {
    // 裂弧：兩片甲瓣翻到前上方成弧刃，side 決定哪片亮
    const side = pose.flags?.side ?? "left";
    for (const [k, s] of [[0, "left"], [1, "right"]]) {
      const rx = X(34 + k * 10), ry = Y(25);
      const lit = s === side;
      for (let a = 0; a < 14; a++) {
        const ang = -2.6 + a * 0.16 + k * 0.3, r = 15 - k * 2;
        const px = rx + Math.cos(ang) * r, py = ry + Math.sin(ang) * r * 0.7;
        b.line(rx + Math.cos(ang) * (r - 4), ry + Math.sin(ang) * (r - 4) * 0.7, px, py, lit ? V[3] : V[1], 2);
        if (a % 3 === 0) b.set(Math.round(px), Math.round(py), lit ? EMBER[2] : EMBER[1]);
      }
      if (lit) lights.push({ x: rx - 6, y: ry - 10, r: 5, c: [200, 150, 230] });
    }
  } else if (form === "star") {
    // 星災：甲片外展成放射輪廓
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI + (i / 5) * Math.PI, cx = X(38), cy = Y(26);
      plate([cx + Math.cos(ang) * 4, cy + Math.sin(ang) * 3], [cx + Math.cos(ang - 0.18) * 17, cy + Math.sin(ang - 0.18) * 12], [cx + Math.cos(ang + 0.18) * 17, cy + Math.sin(ang + 0.18) * 12], i % 2 ? V[1] : C[2]);
      b.line(cx + Math.cos(ang) * 5, cy + Math.sin(ang) * 4, cx + Math.cos(ang) * 15, cy + Math.sin(ang) * 10.5, GOLD[1], 1); // 星災光縫
      b.set(Math.round(cx + Math.cos(ang) * 16), Math.round(cy + Math.sin(ang) * 11), GOLD[2]);
    }
    lights.push({ x: X(38), y: Y(16), r: 7, c: [255, 230, 160] });
  } else if (form === "overdrive") {
    // 過載：甲瓣收攏貼背，縫隙冷光聚焦
    plate([X(26), Y(28)], [X(10), Y(25)], [X(28), Y(33)], C[0]);
    plate([X(36), Y(24)], [X(18), Y(20)], [X(36), Y(30)], C[1]);
    b.line(X(16), Y(24), X(34), Y(27), BONE[2], 1);
    lights.push({ x: X(26), y: Y(25), r: 4, c: [170, 230, 230] });
  } else {
    const lift = charge ? -6 : wind ? -2 : 0;
    plate([X(30), Y(27)], [X(10), Y(16) + lift], [X(26), Y(34)], C[0]); // 後片
    plate([X(42), Y(23)], [X(22), Y(10) + lift], [X(38), Y(31)], C[1]); // 前片（較高）
    b.line(X(30), Y(27), X(12), Y(17) + lift, BONE[0], 1);
    b.line(X(42), Y(23), X(24), Y(11) + lift, BONE[1], 1);
  }
  // 甲縫光（腹側與肩縫）
  b.line(X(22), Y(40), X(48), Y(37), seam[0], 1);
  b.line(X(44), Y(28), X(50), Y(36), seam[1], 1);
  if (form === "radiant") { for (let i = 0; i < 5; i++) b.set(X(26 + i * 6), Y(34 + (i % 2) * 3), seam[2]); lights.push({ x: X(36), y: Y(36), r: 9, c: [190, 150, 255] }); }
  if (form === "pact") lights.push({ x: X(46), y: Y(32), r: 6, c: [170, 210, 255] });
  // ---- 近側四肢 ----
  hind(30, 0, C[2], V[1]);
  fore(55, 3, C[3], BONE[0]);
  // ---- 頭：向前張開的楔形顎甲（上顎、下顎），顎內只有一條窄縫暗光 ----
  const open = wind ? 5 : charge ? 2 : 0;
  const narrow = form === "hunter";
  const hx = X(54), hy = Y(27);
  const jawLen = narrow ? 22 : 19;
  // 顎內暗面（張口時看得到）
  if (open) poly(b, [[hx + 2, hy + 1], [hx + jawLen - 3, hy + 1], [hx + jawLen - 6, hy + 3 + open], [hx + 2, hy + 6]], "#050407");
  // 上顎：厚楔形，額頂冷青骨緣、側面灰紫
  poly(b, [[hx - 2, hy - 6], [hx + 8, hy - 8], [hx + jawLen, hy - 1 - open * 0.4], [hx + jawLen - 3, hy + 1], [hx, hy + 2]], V[1], (x, y) => (y < hy - 5 ? V[3] : y < hy - 2 ? V[2] : V[1]));
  b.line(hx - 1, hy - 6, hx + 8, hy - 8, BONE[2], 1);
  b.line(hx + 8, hy - 8, hx + jawLen - 1, hy - 1 - open * 0.4, BONE[1], 1);
  // 下顎：短一點、往下張
  poly(b, [[hx, hy + 4 + open * 0.3], [hx + jawLen - 4, hy + 3 + open], [hx + jawLen - 7, hy + 7 + open], [hx - 1, hy + 9]], C[3], (x, y) => (y > hy + 6 + open ? C[1] : C[3]));
  // 顎內窄縫光（不畫眼睛與牙列）
  const slit = wind ? seam[seam.length - 1] : seam[1];
  b.line(hx + 3, hy + 2 + open * 0.5, hx + jawLen - 5, hy + 2 + open * 0.6, slit, 1);
  lights.push({ x: hx + jawLen - 6, y: hy + 2 + open * 0.6, r: wind ? 5 : 2.5, c: narrow ? [255, 255, 255] : form === "pact" ? [170, 210, 255] : [255, 110, 90] });
  if (narrow) { b.line(hx + jawLen, hy + 1, Math.min(79, hx + jawLen + 5), hy + 1, ASH[1], 1); lights.push({ x: Math.min(79, hx + jawLen + 3), y: hy + 1, r: 4, c: [255, 255, 255] }); }
  // 足底橢圓投影由 draw_world 畫；這裡只描外框
  b.outline(OUTLINE);
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 40, ay: 60, lights };
}

/**
 * 棘契伴獸：44×44，錨點 (22,40)。懸浮的多面甲核（菱形六面體），下方三支短棱晶肢，背後一圈環形尾片；冷月色核光。
 * 浮動：pose.frame（pose.hover 時也輪播）。攻擊起手（windup）時晶肢與側棘前伸、核光變亮。
 */
export function paintMawPactBeast(pose) {
  const b = new PixelBuffer(44, 44);
  const t = pose.frame % 4, bob = [0, -1, -2, -1][t];
  const wind = pose.action === "windup";
  const cx = 22, cy = 20 + bob;
  // 環形尾片（在核後方，傾斜的橢圓環）
  for (let a = 0; a < 40; a++) {
    const ang = (a / 40) * Math.PI * 2;
    const x = cx - 6 + Math.cos(ang) * 11, y = cy - 2 + Math.sin(ang) * 5;
    if (Math.sin(ang) < 0.2) b.set(Math.round(x), Math.round(y), a % 5 === 0 ? MOON[1] : VIOLET[1]);
  }
  // 三支短棱晶肢
  const reach = wind ? 5 : 0;
  for (const [dx, len] of [[-6, 9], [1, 11], [7, 9]]) {
    const fx = cx + dx + (dx > 0 ? reach : 0), fy = cy + 6 + len - bob;
    b.line(cx + dx * 0.5, cy + 5, fx, fy, VIOLET[2], 2);
    b.set(fx, fy + 1, MOON[2]);
  }
  // 多面甲核：上下兩個斜面＋中線稜
  poly(b, [[cx, cy - 11], [cx + 9, cy - 2], [cx, cy + 7], [cx - 9, cy - 2]], COAL[2], (x, y) => {
    if (y < cy - 2) return x > cx ? VIOLET[2] : VIOLET[1];
    return x > cx ? COAL[3] : COAL[1];
  });
  b.line(cx - 9, cy - 2, cx + 9, cy - 2, BONE[1], 1);
  b.line(cx, cy - 11, cx, cy + 7, mix(VIOLET[2], COAL[1], 0.4), 1);
  // 核光（冷月）
  b.ellipse(cx + 1, cy - 1, wind ? 3 : 2, wind ? 3 : 2, MOON[1], (dx, dy) => (dx * dx + dy * dy < 0.3 ? MOON[2] : MOON[1]));
  // 兩片側棘
  poly(b, [[cx + 8, cy - 4], [cx + 15 + reach, cy - 7], [cx + 10, cy]], VIOLET[1]);
  poly(b, [[cx - 8, cy - 4], [cx - 14, cy - 8], [cx - 10, cy]], VIOLET[0]);
  b.outline(OUTLINE);
  const lights = [{ x: cx + 1, y: cy - 1, r: wind ? 6 : 4, c: [170, 210, 255] }];
  const flip = pose.facingLeft;
  return { buf: flip ? b.flipped() : b, ax: 22, ay: 40, lights };
}

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 巨顎肋骨：從地面拱起的灰紫骨弧，骨縫透出暗紅燼光。寬 w 高 h 格。 */
function paintMawRib(p) {
  const W = Math.round((p.w ?? 2) * 16), H = Math.round((p.h ?? 5) * 16) + 26;
  const b = new PixelBuffer(W + 8, H);
  for (let y = 0; y < H; y++) {
    const k = y / H, bend = Math.round(Math.sin(k * Math.PI) * 6);
    const w = Math.max(3, Math.round(W * (0.35 + 0.4 * k)));
    for (let x = 0; x < w; x++) {
      const px = 4 + bend + x;
      b.set(px, y, x === 0 ? BONE[1] : x < 2 ? VIOLET[2] : k > 0.85 ? COAL[1] : x > w - 2 ? COAL[2] : VIOLET[1]);
    }
    if (y % 9 === 4) b.line(4 + bend + 1, y, 4 + bend + w - 2, y, COAL[0], 1); // 骨節
    if (y % 9 === 5) b.set(4 + bend + Math.floor(w / 2), y, EMBER[2]);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: 4, ay: H };
}

/** 斷牙：四角的楔形巨牙殘骸，牙根埋在燼土裡。 */
function paintMawFang(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 3) * 16) + 22;
  const b = new PixelBuffer(W, H);
  poly(b, [[2, H - 4], [W * 0.45, 2], [W * 0.62, 10], [W - 3, H - 4]], VIOLET[1], (x, y) => (x < W * 0.42 ? VIOLET[2] : y > H - 10 ? COAL[2] : VIOLET[1]));
  b.line(Math.round(W * 0.45), 3, Math.round(W * 0.3), H - 6, BONE[2], 1);
  b.rect(0, H - 5, W, 4, COAL[1]);
  for (let x = 3; x < W - 3; x += 6) b.set(x, H - 3, EMBER[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: 0, ay: H };
}

/** 首領房地面（提案中的掛點，同 pivotlight 的 paintFloor）：場地圓的暗紅燼縫與灰紫裂紋。 */
export function paintMawFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 17 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  const R = (def.radius ?? 17) * 16;
  ctx.strokeStyle = "rgba(138,30,38,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(118,102,138,0.25)"; ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.25, cy + Math.sin(a) * R * 0.2); ctx.lineTo(cx + Math.cos(a + 0.15) * R * 0.95, cy + Math.sin(a + 0.15) * R * 0.76); ctx.stroke();
  }
}

export default {
  painters: { spMawDevourer: paintMawDevourer, spMawPactBeast: paintMawPactBeast },
  themes: {
    mawden: {
      // 本作設計：煤黑燼土（暗→亮 5 階）、灰紫骨屑、暗紅燼點；沒有石板縫
      floor: ["#08070a", "#0e0c12", "#141118", "#1b1720", "#231e2a"],
      dirt: ["#1a1420", "#241b2a", "#2e2334", "#3a2c40", "#4a3a52"],
      litter: ["#544562", "#76668a", "#8a1e26", "#4f6d72"], grass: ["#1e1824", "#2a2232", "#16121a"], flowers: ["#d0453a", "#76668a", "#b9d6d4"],
      tiles: false,
      canopy: ["#09080c", "#110e15", "#1a1520", "#241d2c", "#33293d", "#4a3d56"],
      ambient: "rgb(52,44,62)", ambientBoss: "rgb(46,36,54)",
      props: { mawRib: paintMawRib, mawFang: paintMawFang },
      paintFloor: paintMawFloor,
    },
  },
};
