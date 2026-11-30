// 曙核守望者的畫面（原創程式像素圖）：首領繪製器 lightWardenSprite、召喚備援 lightMoteSprite、首領房主題 "lightJail"（地面色、光牢稜柱、碎晶簇）。
// 外觀照 portable/art/BOSS_BATCH8_ART.md「enemy.0057｜曙核守望者」：懸浮的多面光核、外覆短棱晶翼，投影固定作地面錨點；
//   暖白核心、淡金邊光與薄青陰影，保持明暗分區。光核上下浮動（pose.hover），地面光池與投影不動。
// 姿態（pose.flags.mode，模擬的 e.drawFlags）：idle 待機／aim 定向光束蓄光（晶翼前收、虹膜亮起）／fire 放束（晶翼外張、核心白熾）／
//   barrage 掃射光陣（晶翼平展、八道放射光）／storm 追跡雷落（晶翼上舉、頂上分叉電光）／summon 環衛召集（光環外擴、三色元素光點繞行）。
// 呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS、ground.js／lighting.js 的主題。

import { PixelBuffer } from "../pixel.js";

const OUTLINE = "#0a0c16";
const WHITE = ["#fffdf4", "#fff6dc", "#ffeec0"]; // 暖白核心
const GOLD = ["#6e5422", "#a8843c", "#d8b866", "#f2dc98"]; // 淡金邊光（暗→亮）
const CYAN = ["#1c2c3c", "#2c4658", "#46687a", "#7aa2b0"]; // 薄青陰影（暗→亮）
const SLATE = ["#141a26", "#1e2636", "#2a3448", "#3a465c"]; // 地底石
const ICE = "#9fe4ff", DARK = "#9a78e0", FIRE = "#ff9a4a"; // 召喚的三色（冰、暗、火）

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

const modeOf = (pose) => pose.flags?.mode ?? (pose.action === "windup" ? "aim" : pose.action === "charge" ? "storm" : "idle");

/**
 * 一片棱晶翼：根部 (rx, ry)，沿角度 ang（弧度，0＝朝右、負＝往上）伸出 len，寬 wid；受光面淡金、背光面薄青，中脊一條亮線。
 * 菱形四點：根、左肩、尖、右肩（肩在 40% 處）。
 */
function wing(b, rx, ry, ang, len, wid, lit = 1) {
  const cx = Math.cos(ang), cy = Math.sin(ang), nx = -cy, ny = cx;
  const tip = [rx + cx * len, ry + cy * len];
  const sh = 0.38;
  const l = [rx + cx * len * sh + nx * wid, ry + cy * len * sh + ny * wid];
  const r = [rx + cx * len * sh - nx * wid, ry + cy * len * sh - ny * wid];
  // 上半（法線朝上那側）受光、下半背光
  const upIsN = ny < 0;
  poly(b, [[rx, ry], upIsN ? l : r, tip], lit > 0.5 ? GOLD[2] : GOLD[1], (x, y) => ((x + y * 2) % 7 === 0 ? GOLD[3] : lit > 0.5 ? GOLD[2] : GOLD[1]));
  poly(b, [[rx, ry], tip, upIsN ? r : l], CYAN[1], (x, y) => ((x * 2 + y) % 6 === 0 ? CYAN[2] : CYAN[1]));
  b.line(rx + cx * 2, ry + cy * 2, tip[0] - cx, tip[1] - cy, lit > 0.5 ? WHITE[2] : GOLD[3], 1); // 中脊
  b.set(Math.round(tip[0]), Math.round(tip[1]), WHITE[0]);
  return { x: tip[0], y: tip[1] };
}

/**
 * 曙核守望者：80×88，錨點 (40,84)，面向右（facingLeft 時翻轉；光點座標給未翻轉的，渲染器會鏡像）。
 * 光核中心約在 (40, 47)，依影格上下浮動 0–2 像素；地面光池（半透明）與投影（渲染器畫）固定不動。
 */
export function paintLightWarden(pose) {
  const mode = modeOf(pose);
  const W = 80, H = 88;
  const b = new PixelBuffer(W, H);
  const f = pose.frame % 4;
  const bob = pose.hover || pose.moving ? [0, -1, -2, -1][f] : 0;
  const cx = 40, cy = 47 + bob;
  const lights = [];
  const hot = mode === "fire" || mode === "barrage";

  // ---- 後方光環（3/4 俯視的傾斜軌道環；後半段先畫，前半段最後畫在核心前面）----
  const ringR = mode === "summon" ? 31 : mode === "barrage" ? 29 : 24, ringRy = Math.round(ringR * 0.3);
  const ringSeg = (front) => {
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2 + f * 0.16;
      const s = Math.sin(a);
      if ((s > 0) !== front) continue;
      if (i % 5 === 4) continue; // 斷續的刻段
      const x = cx + Math.cos(a) * ringR, y = cy + 10 + s * ringRy;
      b.set(Math.round(x), Math.round(y), front ? GOLD[3] : GOLD[1]);
      if (front && i % 5 === 0) b.set(Math.round(x), Math.round(y) - 1, WHITE[1]);
    }
  };
  ringSeg(false);

  // ---- 棱晶翼（依姿態改角度與長度）：上兩片長、下兩片短 ----
  const W_ = {
    idle: { up: -0.62, upLen: 25, lo: 0.55, loLen: 13, wid: 4.2 },
    aim: { up: -0.32, upLen: 22, lo: 0.32, loLen: 12, wid: 3.4, lean: 5 }, // 前收：兩翼往面向側靠攏
    fire: { up: -0.42, upLen: 29, lo: 0.42, loLen: 16, wid: 4.8 },
    barrage: { up: -0.12, upLen: 31, lo: 0.2, loLen: 18, wid: 4.6 },
    storm: { up: -1.15, upLen: 27, lo: 0.85, loLen: 12, wid: 3.8 },
    summon: { up: -0.8, upLen: 23, lo: 0.75, loLen: 15, wid: 4.4 },
  }[mode] ?? { up: -0.62, upLen: 25, lo: 0.55, loLen: 13, wid: 4.2 };
  const flap = [0, 0.04, 0.07, 0.04][f];
  const lean = W_.lean ?? 0;
  // 遠側（左）的翼稍暗；aim 時往右（面向）收
  const tl = wing(b, cx - 9 + lean * 0.4, cy - 4, Math.PI - W_.up - flap + lean * 0.03, W_.upLen - lean, W_.wid, 0);
  const bl = wing(b, cx - 7 + lean * 0.4, cy + 6, Math.PI - W_.lo + flap, W_.loLen - lean * 0.5, W_.wid * 0.75, 0);
  const tr = wing(b, cx + 9 + lean * 0.4, cy - 4, W_.up + flap, W_.upLen, W_.wid, 1);
  const br = wing(b, cx + 7 + lean * 0.4, cy + 6, W_.lo - flap, W_.loLen, W_.wid * 0.75, 1);
  for (const t of [tl, tr]) lights.push({ x: t.x, y: t.y, r: hot ? 3 : 2, c: [255, 236, 180] });
  void bl; void br;

  // ---- 光核：多面八面體（菱形四面）＋中央暖白心 ----
  const top = [cx, cy - 17], right = [cx + 13, cy], bottom = [cx, cy + 16], left = [cx - 13, cy];
  const mid = [cx + 2, cy - 1]; // 中稜交點偏向面向側（立體感）
  poly(b, [top, right, mid], GOLD[3], (x, y) => ((x + y) % 9 === 0 ? WHITE[2] : GOLD[3])); // 右上受光面
  poly(b, [top, mid, left], WHITE[2], (x, y) => ((x * 3 + y) % 11 === 0 ? WHITE[1] : WHITE[2])); // 左上最亮
  poly(b, [left, mid, bottom], CYAN[2], (x, y) => ((x + y * 3) % 8 === 0 ? CYAN[3] : CYAN[2])); // 左下薄青陰影
  poly(b, [mid, right, bottom], GOLD[1], (x, y) => ((x * 2 + y) % 7 === 0 ? GOLD[2] : GOLD[1])); // 右下暗金
  // 稜線
  b.line(top[0], top[1], mid[0], mid[1], WHITE[0], 1);
  b.line(left[0], left[1], mid[0], mid[1], GOLD[2], 1);
  b.line(mid[0], mid[1], right[0], right[1], GOLD[3], 1);
  b.line(mid[0], mid[1], bottom[0], bottom[1], CYAN[3], 1);
  // 小切面（上下的錐尖再切一刀，避免太規整）
  poly(b, [[cx - 4, cy - 12], [cx, cy - 17], [cx + 3, cy - 12]], WHITE[0]);
  poly(b, [[cx - 3, cy + 11], [cx + 4, cy + 11], [cx, cy + 16]], CYAN[1]);
  // 核心心光（依姿態變大／變白）；虹膜偏向面向側
  const heart = mode === "fire" || mode === "barrage" ? 6 : mode === "aim" ? 5 : 4;
  const ix = cx + (mode === "aim" ? 4 : 2), iy = cy - 1;
  b.ellipse(ix, iy, heart, heart, WHITE[1], (dx, dy) => (dx * dx + dy * dy < 0.25 ? "#ffffff" : dx * dx + dy * dy < 0.6 ? WHITE[0] : WHITE[2]));
  if (mode === "aim") b.line(ix + 1, iy, ix + heart + 3, iy, "#ffffff", 1); // 瞄準縫光

  // ---- 姿態附件 ----
  if (mode === "storm") {
    // 頂上分叉電光（兩道鋸齒，影格輪替）
    for (const side of [-1, 1]) {
      let x = cx + side * (3 + f), y = cy - 19;
      for (let k = 0; k < 6; k++) {
        const nx = x + side * ((k + f) % 2 ? 3 : -1), ny = y - 3;
        b.line(x, y, nx, ny, k % 2 ? WHITE[0] : ICE, 1);
        if (k === 3) b.line(nx, ny, nx + side * 4, ny - 1, ICE, 1); // 分叉
        x = nx; y = ny;
      }
    }
    lights.push({ x: cx, y: cy - 30, r: 6, c: [200, 240, 255] });
  }
  if (mode === "summon") {
    // 三色元素光點繞行（冰、暗、火），在核心下方的環上
    [ICE, DARK, FIRE].forEach((col, k) => {
      const a = (k / 3) * Math.PI * 2 + f * 0.5;
      const x = Math.round(cx + Math.cos(a) * 22), y = Math.round(cy + 10 + Math.sin(a) * 7);
      b.ellipse(x, y, 2.2, 2.2, col);
      b.set(x, y - 1, "#ffffff");
      lights.push({ x, y, r: 4, c: [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)] });
    });
  }

  ringSeg(true);
  b.outline(OUTLINE);

  // ---- 不描邊的光（半透明，最後畫）：放射光、核心光暈、地面光池 ----
  if (mode === "barrage" || mode === "fire") {
    const n = mode === "barrage" ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (mode === "barrage" ? f * 0.1 : -Math.PI / 2 - 0.9 + i * 0.45 - (i / n) * Math.PI * 2);
      for (let r = 15; r < 30; r++) b.set(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.8), WHITE[0], Math.max(30, 190 - (r - 15) * 11));
    }
  }
  for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
    const d = Math.hypot(dx, dy);
    if (d > 9 || d < 5) continue;
    if (!b.get(ix + dx, iy + dy)) b.set(ix + dx, iy + dy, WHITE[2], Math.round(70 * (1 - d / 9)) + (hot ? 40 : 0));
  }
  // 地面光池：腳下（錨點）一圈淡金點描橢圓，不隨浮動
  const gy = H - 5;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * 17), y = Math.round(gy + Math.sin(a) * 4.5);
    if (!b.get(x, y)) b.set(x, y, GOLD[3], i % 2 ? 110 : 60);
  }
  for (let dx = -12; dx <= 12; dx++) if (!b.get(cx + dx, gy)) b.set(cx + dx, gy, WHITE[2], Math.round(90 * (1 - Math.abs(dx) / 12)));

  lights.push({ x: ix, y: iy, r: hot ? 12 : mode === "aim" ? 10 : 8, c: [255, 240, 200] });
  lights.push({ x: cx, y: gy, r: 6, c: [255, 220, 150] });
  const flip = pose.facingLeft;
  return { buf: flip ? b.flipped() : b, ax: 40, ay: 84, lights };
}

/** 曙塵（召喚備援）：24×28 的四芒小光晶，浮動。錨點 (12,26)。 */
export function paintLightMote(pose) {
  const b = new PixelBuffer(24, 28);
  const f = pose.frame % 4, bob = [0, -1, -2, -1][f];
  const cx = 12, cy = 12 + bob;
  const wind = pose.action === "windup";
  const L = wind ? 9 : 7;
  poly(b, [[cx, cy - L], [cx + 3, cy], [cx, cy + L], [cx - 3, cy]], GOLD[2], (x) => (x < cx ? WHITE[2] : GOLD[2]));
  poly(b, [[cx - L + 2, cy], [cx, cy - 2], [cx + L - 2, cy], [cx, cy + 2]], GOLD[3], (x, y) => (y > cy ? CYAN[2] : GOLD[3]));
  b.ellipse(cx, cy, 2, 2, "#ffffff");
  b.outline(OUTLINE);
  for (let dx = -5; dx <= 5; dx++) b.set(cx + dx, 25, GOLD[3], Math.round(80 * (1 - Math.abs(dx) / 5)));
  return { buf: pose.facingLeft ? b.flipped() : b, ax: 12, ay: 26, lights: [{ x: cx, y: cy, r: wind ? 6 : 4, c: [255, 236, 190] }] };
}

// ---------------------------------------------------------------- 場景物件（theme.props；錨點＝底邊中點）

/** 光牢稜柱：從暗石座升起的六角晶柱，正面一條淡金光縫；柱頂切面受光。寬 w 格。 */
export function paintLightJailPrism(p) {
  const W = Math.max(18, Math.round((p.w ?? 1.6) * 16) + 4), H = 64;
  const b = new PixelBuffer(W, H);
  const m = W / 2;
  // 石座
  b.ellipse(m, H - 5, m - 1, 4, SLATE[2], (dx, dy) => (dy < 0 ? SLATE[3] : SLATE[1]));
  // 柱身（左背光、右受光、中光縫）
  const top = 8, bot = H - 7, half = Math.round(m - 4);
  for (let y = top; y < bot; y++) {
    for (let x = -half; x <= half; x++) {
      const col = x < -half / 3 ? CYAN[1] : x > half / 3 ? GOLD[1] : CYAN[2];
      b.set(m + x, y, (y + x * 2) % 13 === 0 ? CYAN[3] : col);
    }
    if (y % 2 === 0) b.set(m, y, y % 6 === 0 ? WHITE[0] : GOLD[3]); // 光縫
  }
  // 柱頂斜切面
  poly(b, [[m - half, top], [m, top - 6], [m + half + 1, top], [m, top + 3]], GOLD[3], (x) => (x < m ? WHITE[2] : GOLD[2]));
  b.set(m, top - 6, "#ffffff");
  b.outline(OUTLINE);
  return { buf: b, ax: m, ay: H - 2 };
}

/** 碎晶簇：四角的斜插晶片，高低不一。寬 w 格。 */
export function paintLightShardCluster(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 2.4) * 16) + 26;
  const b = new PixelBuffer(W, H);
  const shards = [[0.22, 0.55, -0.25], [0.45, 0.85, 0.08], [0.68, 0.62, 0.3], [0.86, 0.4, 0.5]];
  for (const [u, k, tilt] of shards) {
    const bx = Math.round(W * u), by = H - 4, len = Math.round((H - 8) * k), w = 4;
    const tx = bx + Math.round(Math.sin(tilt) * len), ty = by - Math.round(Math.cos(tilt) * len);
    poly(b, [[bx - w, by], [tx, ty], [bx + w, by]], CYAN[1], (x) => (x < (bx + tx) / 2 ? CYAN[2] : GOLD[1]));
    b.line(bx, by - 1, tx, ty + 1, GOLD[3], 1);
    b.set(tx, ty, WHITE[0]);
  }
  b.rect(1, H - 4, W - 2, 3, SLATE[1]);
  b.outline(OUTLINE);
  return { buf: b, ax: W / 2, ay: H - 1 };
}

/** 首領房地面（提案中的掛點，同 pivotlight／mawden 的 paintFloor；ground.js 目前不呼叫）：場地圓的淡金封印紋。 */
export function paintLightJailFloor(ctx, room, toPx) {
  const def = room.arena ?? { center: { x: room.w / 2, y: room.h / 2 }, radius: 17 };
  const [cx, cy] = toPx(def.center.x, def.center.y);
  const R = (def.radius ?? 17) * 16;
  ctx.strokeStyle = "rgba(216,184,102,0.32)"; ctx.lineWidth = 2;
  for (const k of [1, 0.62, 0.3]) { ctx.beginPath(); ctx.ellipse(cx, cy, R * k, R * k * 0.82, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = "rgba(122,162,176,0.22)"; ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.3, cy + Math.sin(a) * R * 0.3 * 0.82); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.82); ctx.stroke();
  }
}

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export default {
  painters: { lightWardenSprite: paintLightWarden, lightMoteSprite: paintLightMote },
  themes: {
    lightJail: {
      // 本作設計：地底暗石板（暗→亮 5 階 RGB）、淡金光屑、薄青陰影；石板縫
      floor: ["#0c0f17", "#121722", "#19202d", "#212a38", "#2a3444"].map(rgb),
      dirt: ["#1a1f2a", "#232a37", "#2d3646", "#384356", "#465267"].map(rgb),
      litter: [GOLD[2], CYAN[3], WHITE[2], SLATE[3]], grass: ["#1b2230", "#232c3c", "#151b26"], flowers: [WHITE[1], "#9fd4e6", GOLD[3]],
      tiles: true,
      tufts: [["#18202c", "#232e3e", "#33425a"], ["#1a2230", "#26324a", "#3a4c66"], ["#161c28", "#202a3a", "#2e3c52"], ["#3a3a30", "#6e5f3a", "#a8915a"]],
      canopy: ["#07090e", "#0d1018", "#141a24", "#1c2432", "#263042", "#334058"],
      ambient: "rgb(70,74,98)", ambientBoss: "rgb(60,62,88)",
      sun: { color: [1, 0.92, 0.7], intensity: 0.8 }, rays: false, falling: null, glow: null,
      motes: { colors: [[255, 236, 180], [255, 248, 220], [160, 210, 230]], density: 0.7, rise: 0.15 },
      props: { lightJailPrism: paintLightJailPrism, lightShardCluster: paintLightShardCluster },
      paintFloor: paintLightJailFloor,
    },
  },
};

