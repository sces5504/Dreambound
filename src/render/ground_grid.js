// 原版房間（規格佈局）的地面預繪：可走格畫成該區域主題的地面（中央乾土／石板、邊緣苔地），
// 不可走的地方畫成區域邊界（深色地形＋沿邊排列的樹冠／岩柱／雲，用主題的 paintCanopy），邊緣有描邊與陰影。
// 回傳格式同 ground.js buildGround：{ canvas, tufts, canopies, lights, W, H }，再加 floorMask（每個像素：2 地板、1 描邊、0 邊界；HD-2D 的地形貼圖用）。
// 呼叫者：ground.js（room.grid 存在時改走這裡）、ui/room_minimap.js（圖鑑的房間小地圖，px 較小）。

import { makeCanvas, fbm, hash2, createVisualRng } from "./pixel.js";

/**
 * @param {object} room world.room（要有 grid）
 * @param {number} seed 房間種子（只影響畫面細節）
 * @param {object} T 區域主題（已轉成 RGB 陣列的 floor／dirt）
 * @param {object} o { PX, BORDER, details }：details=false 時只畫地面（小地圖）
 */
export function buildGridGround(room, seed, T, { PX = 16, BORDER = 7, details = true } = {}) {
  const g = room.grid, cell = g.cell, cols = g.cols, rows = g.rows;
  const W = Math.round((room.w + BORDER * 2) * PX), H = Math.round((room.h + BORDER * 2) * PX);
  const { canvas, ctx } = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const rng = createVisualRng(seed ^ 0x9e37);

  // 地板範圍＝可走格往外 1 格（導航網格已扣掉角色半徑，畫面上的地板要比可走區大一點，角色才不會踩在牆上）
  const floor = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let v = 0;
    for (let dr = -1; dr <= 1 && !v; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < cols && rr < rows && g.walk[rr * cols + cc]) { v = 1; break; }
    }
    floor[r * cols + c] = v;
  }
  // 3×3 平均模糊一次：雙線性取樣後的邊緣是圓角，不會是一格一格的階梯
  const soft = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let sum = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      sum += cc >= 0 && rr >= 0 && cc < cols && rr < rows ? floor[rr * cols + cc] : 0;
    }
    soft[r * cols + c] = sum / 9;
  }
  const depth = distanceFrom(floor, cols, rows); // 牆格離地板幾格（樹冠、陰影深淺用）
  const sample = (fx, fy) => { // 雙線性取樣地板遮罩（邊緣才會是圓的）
    const c0 = Math.floor(fx), r0 = Math.floor(fy), tx = fx - c0, ty = fy - r0;
    const at = (c, r) => (c >= 0 && r >= 0 && c < cols && r < rows ? soft[r * cols + c] : 0);
    return (at(c0, r0) * (1 - tx) + at(c0 + 1, r0) * tx) * (1 - ty) + (at(c0, r0 + 1) * (1 - tx) + at(c0 + 1, r0 + 1) * tx) * ty;
  };
  const clearAt = (c, r) => (c >= 0 && r >= 0 && c < cols && r < rows ? g.clear[r * cols + c] : 0);
  const clearSmooth = (fx, fy) => { // 離牆距離的雙線性內插（乾土與苔地的分界才不會是一格一格的）
    const c0 = Math.floor(fx), r0 = Math.floor(fy), tx = fx - c0, ty = fy - r0;
    return (clearAt(c0, r0) * (1 - tx) + clearAt(c0 + 1, r0) * tx) * (1 - ty) + (clearAt(c0, r0 + 1) * (1 - tx) + clearAt(c0 + 1, r0 + 1) * tx) * ty;
  };
  const depthAt = (c, r) => (c >= 0 && r >= 0 && c < cols && r < rows ? depth[r * cols + c] : 99);

  const n2 = (px, py) => fbm(px / 40, py / 40, seed, 3);
  const floorMask = new Uint8Array(W * H); // 每個像素是什麼：2 地板、1 描邊、0 邊界（HD-2D 的地形貼圖用，three_scenery.js；舊畫面不用）
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const x = px / PX - BORDER, y = py / PX - BORDER;
      const fx = x / cell - 0.5, fy = y / cell - 0.5;
      const c = Math.floor(x / cell), r = Math.floor(y / cell);
      const n = n2(px, py);
      const fine = hash2(px >> 1, py >> 1, seed);
      const v = sample(fx, fy) + (n - 0.5) * 0.45;
      let rgb;
      if (v > 0.5) {
        // 地板：離牆越遠越接近乾土（中央空地），靠邊是苔地
        const clearing = Math.min(1, clearSmooth(fx, fy) / 9) + (n - 0.5) * 0.7;
        if (clearing > 0.3) {
          const k = Math.min(4, Math.max(0, Math.floor((clearing - 0.3) * 4 + n * 2.2 + fine * 0.5)));
          rgb = T.dirt[k];
          if (clearing < 0.38) rgb = T.floor[3 + (fine > 0.5 ? 1 : 0)];
          if (T.tiles && clearing >= 0.38) { // 石板縫（靛痕庭等主題）
            const row = Math.floor(y / 2), tx = (x / 2 + (row % 2) * 0.5) % 1, ty = (y / 2) % 1;
            if (tx < 0.05 || ty < 0.05) rgb = T.dirt[Math.max(0, k - 2)];
          }
        } else {
          rgb = T.floor[Math.min(4, Math.max(1, Math.floor(n * 4 + fine * 0.8)))];
        }
        if (v < 0.56) rgb = mix(rgb, T.floor[0], 0.45); // 邊緣磨損
      } else {
        // 邊界：深色地形，越深越暗；緊貼地板的一圈是陰影
        const d = depthAt(c, r);
        const base = T.floor[Math.min(2, Math.floor(n * 2.4 + fine * 0.5))];
        const dark = 0.42 - Math.min(0.22, d * 0.03) + (fine - 0.5) * 0.05;
        rgb = [base[0] * dark, base[1] * dark, base[2] * dark];
        if (v > 0.4) rgb = mix(rgb, [0, 0, 0], 0.55); // 描邊
      }
      const i = (py * W + px) * 4;
      data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
      floorMask[py * W + px] = v > 0.5 ? 2 : v > 0.4 ? 1 : 0;
    }
  }
  ctx.putImageData(img, 0, 0);
  const toPx = (x, y) => [(x + BORDER) * PX, (y + BORDER) * PX];
  T.paintFloor?.(ctx, room, toPx, PX); // 區域主題的地面紋（樞光庭首領房：同心石板與片塊接縫）
  if (!details) return { canvas, tufts: [], canopies: [], lights: [], W, H, floorMask };

  const isFloor = (x, y) => sample(x / cell - 0.5, y / cell - 0.5) > 0.55;
  const nearEdge = (x, y, k) => clearAt(Math.floor(x / cell), Math.floor(y / cell)) <= k;

  // 地上細節：落葉、小石、苔斑（只畫在地板上）
  const flowers = [], mushrooms = [];
  const count = Math.round(room.w * room.h * 1.2);
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, room.w), y = rng.range(0, room.h);
    if (!isFloor(x, y)) continue;
    const [sx, sy] = toPx(x, y);
    const k = rng.next();
    if (k < 0.45) { ctx.fillStyle = rng.pick(T.litter); ctx.fillRect(Math.round(sx), Math.round(sy), rng.next() > 0.5 ? 2 : 1, 1); }
    else if (k < 0.58) { ctx.fillStyle = "#57534b"; ctx.fillRect(Math.round(sx), Math.round(sy), 2, 1); ctx.fillStyle = "#2a2824"; ctx.fillRect(Math.round(sx), Math.round(sy) + 1, 2, 1); }
    else if (k < 0.64 && nearEdge(x, y, 6)) flowers.push({ x, y, c: rng.pick(T.flowers) });
    else if (k < 0.648 && nearEdge(x, y, 4)) mushrooms.push({ x, y });
    else if (k < 0.85) { ctx.fillStyle = rng.pick(T.grass); ctx.fillRect(Math.round(sx), Math.round(sy), rng.int(3) + 2, rng.int(2) + 1); }
  }
  for (const f of flowers) {
    const [sx, sy] = toPx(f.x, f.y);
    ctx.fillStyle = "#2b4a2a"; ctx.fillRect(Math.round(sx), Math.round(sy) + 1, 1, 2);
    ctx.fillStyle = f.c; ctx.fillRect(Math.round(sx) - 1, Math.round(sy), 3, 1); ctx.fillRect(Math.round(sx), Math.round(sy) - 1, 1, 3);
  }
  const glow = T.glow === undefined ? { stem: "#c8d8c8", cap: "#6fe0d0", light: [0.4, 1, 0.9] } : T.glow;
  if (!glow) mushrooms.length = 0;
  for (const m of mushrooms) {
    const [sx, sy] = toPx(m.x, m.y);
    ctx.fillStyle = glow.stem; ctx.fillRect(Math.round(sx), Math.round(sy), 1, 2);
    ctx.fillStyle = glow.cap; ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 1);
  }

  // 草叢：地板靠邊的地方
  const tufts = [];
  for (let i = 0; i < room.w * room.h * 0.5; i++) {
    const x = rng.range(0, room.w), y = rng.range(0, room.h);
    if (!isFloor(x, y) || !nearEdge(x, y, 3)) continue;
    tufts.push({ x, y, size: rng.int(3), phase: rng.range(0, 6.28), tint: rng.int(3) });
  }

  // 邊界的樹冠（前景）：靠地板的一圈密、深處疏（格子抽樣＋抖動，同種子同結果）
  const canopies = [];
  const place = (step, dMin, dMax, sizeMin, sizeMax) => {
    for (let y = -BORDER + 1; y < room.h + BORDER - 1; y += step) for (let x = -BORDER + 1; x < room.w + BORDER - 1; x += step) {
      const jx = x + rng.range(-step * 0.35, step * 0.35), jy = y + rng.range(-step * 0.35, step * 0.35);
      const d = depthAt(Math.floor(jx / cell), Math.floor(jy / cell));
      if (d < dMin || d > dMax) continue;
      canopies.push({ x: jx, y: jy - 0.6, size: rng.range(sizeMin, sizeMax), variant: rng.int(1000) });
    }
  };
  place(3.1, 5, 10, 32, 46);
  place(4.4, 11, 999, 44, 60);
  // 房內被地板包住的不可走區（導航網格的洞：池塘、岩堆、樹叢）：用同一種樹冠／岩柱填滿，不要留一塊純黑
  const inner = enclosedMask(floor, cols, rows);
  for (let y = 0; y < room.h; y += 1.6) for (let x = 0; x < room.w; x += 1.6) {
    const jx = x + rng.range(-0.55, 0.55), jy = y + rng.range(-0.55, 0.55);
    const c = Math.floor(jx / cell), r = Math.floor(jy / cell);
    if (c < 0 || r < 0 || c >= cols || r >= rows || !inner[r * cols + c] || depthAt(c, r) < 2) continue;
    canopies.push({ x: jx, y: jy - 0.6, size: rng.range(24, 30) + Math.min(14, depthAt(c, r) * 2), variant: rng.int(1000) });
  }
  // 房內小障礙（room_build.js 把小洞變成樹／石頭）的樹冠
  for (const c of room.circleObstacles) {
    if (c.type === "tree") canopies.push({ x: c.x, y: c.y - 1.5, size: 20 + c.r * 12, variant: (c.variant ?? 1) * 37 + 11, tree: c });
    if (c.type === "bigTree") canopies.push({ x: c.x, y: c.y - 2, size: 32 + c.r * 12, variant: Math.round(c.x * 13 + c.y), tree: c });
  }

  // 靜態光源：每個區段中心一片暖光、發光菇
  const lights = [];
  const boss = room.type === "boss";
  const spots = room.sections?.length ? room.sections.map((s) => s.goal ?? s.pivot) : [{ x: room.w / 2, y: room.h / 2 }];
  for (const p of spots) lights.push({ x: p.x, y: p.y, r: boss ? 15 : rng.range(7, 10), color: T.sun?.color ?? [1.0, 0.78, 0.45], intensity: (boss ? 0.42 : 0.5) * (T.sun?.intensity ?? 1), flicker: 0, sun: true });
  for (const m of mushrooms) lights.push({ x: m.x, y: m.y, r: 1.6, color: glow.light, intensity: 0.45, flicker: 0.1 });
  return { canvas, tufts, canopies, lights, W, H, floorMask };
}

const mix = (a, b, k) => [a[0] * (1 - k) + b[0] * k, a[1] * (1 - k) + b[1] * k, a[2] * (1 - k) + b[2] * k];

/** 不可走、而且和房間外框不相連的格（被地板包住的洞）＝1。 */
function enclosedMask(floor, cols, rows) {
  const out = new Uint8Array(cols * rows).fill(1);
  const q = [];
  const push = (c, r) => { const i = r * cols + c; if (!floor[i] && out[i]) { out[i] = 0; q.push(i); } };
  for (let c = 0; c < cols; c++) { push(c, 0); push(c, rows - 1); }
  for (let r = 0; r < rows; r++) { push(0, r); push(cols - 1, r); }
  while (q.length) {
    const i = q.pop(), c = i % cols, r = (i / cols) | 0;
    if (c > 0) push(c - 1, r); if (c < cols - 1) push(c + 1, r); if (r > 0) push(c, r - 1); if (r < rows - 1) push(c, r + 1);
  }
  for (let i = 0; i < out.length; i++) if (floor[i]) out[i] = 0;
  return out;
}

/** 每格到最近「值為 1」的格的距離（8 方向 BFS，單位：格）。 */
function distanceFrom(mask, cols, rows) {
  const d = new Int16Array(cols * rows).fill(-1);
  const q = new Int32Array(cols * rows);
  let tail = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { d[i] = 0; q[tail++] = i; }
  for (let head = 0; head < tail; head++) {
    const i = q[head], c = i % cols, r = (i / cols) | 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (d[j] < 0) { d[j] = d[i] + 1; q[tail++] = j; }
    }
  }
  for (let i = 0; i < d.length; i++) if (d[i] < 0) d[i] = 999;
  return d;
}
