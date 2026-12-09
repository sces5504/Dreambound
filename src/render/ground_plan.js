// 地面圖的「擺法」：一間房的地上細節（落葉、小石、根、苔斑、小花、發光菇）、草叢、邊界樹冠、靜態光源（陽光光池、發光菇）放在哪裡、什麼顏色。
// 純資料，不碰畫布（node 裡可以跑）：只用房間資料、種子與畫面亂數。舊畫面的地面圖照它畫（ground.js、ground_grid.js：先畫地面像素，再照擺法畫細節），
// HD-2D 的地面小物（hd2d/clutter.js：草叢的立牌）也照它擺——兩套畫面的草叢位置、數量、陽光下的那幾叢才會一模一樣（issue #58，docs/hd2d/F7_GRASS.md）。
// 擺法跟畫在同一串亂數上（同一個種子、同樣的順序），所以整串都要在這裡算完，不能只算草叢那一段。
// 呼叫者：ground.js buildGround（手做房間）、ground_grid.js buildGridGround（原版房間）、hd2d/clutter.js。

import { createVisualRng } from "./pixel.js";

/**
 * room＝world.room；seed＝房間種子（>>> 0）；T＝地面主題（ground.js themeOf）；BORDER＝地面圖在房間外多畫幾格。
 * 回傳 { kind: "grid"｜"hand", marks, flowers, mushrooms, tufts, canopies, lights, ... }：
 *   marks＝依序畫在地上的小記號（{ k: "litter"｜"pebble"｜"root"｜"grass", x, y, ... }，世界座標）；tufts＝草叢 { x, y, size, phase, tint }；
 *   手做房間另外有 pathPts（小路）與 stones（石徑踏石）；原版房間另外有 field（gridField 的結果，畫地面像素用）。
 */
export function planGround(room, seed, T, { BORDER }) {
  return room.grid ? planGrid(room, seed, T, gridField(room), { BORDER }) : planHand(room, seed, T, { BORDER });
}

/** 房內小障礙（room_build.js 把小洞變成樹）的樹冠：{ size, variant, lift（樹冠中心在障礙中心以北幾單位） }；不是樹＝null。raw＝障礙物自己的變體。兩套畫面共用。 */
export function obstacleCanopy(kind, r, x, y, raw) {
  if (kind === "tree") return { size: 20 + r * 12, variant: (raw ?? 1) * 37 + 11, lift: 1.5 };
  if (kind === "bigTree") return { size: 32 + r * 12, variant: Math.round(x * 13 + y), lift: 2 };
  return null;
}

/** 房間的碰撞障礙 → 場景物件清單（舊畫面 renderer.js setWorld 的 props、新畫面 hd2d/room_obstacles.js）：同一份欄位與變體；raw＝障礙物自己的變體、circle＝圓形。 */
export function obstacleProps(room) {
  return [
    ...(room.circleObstacles ?? []).map((c) => ({ kind: c.type, x: c.x, y: c.y, r: c.r, variant: c.variant ?? Math.round(c.x * 7 + c.y * 3), raw: c.variant, circle: true })),
    ...(room.rectObstacles ?? []).map((r) => ({ kind: r.type, x: r.x, y: r.y, w: r.w, h: r.h, variant: Math.round(r.x * 5 + r.y * 11), circle: false })),
  ];
}

// ── 原版房間（照可走格） ──

/** 原版房間的地板範圍：地板遮罩（可走格往外 1 格）、模糊過的遮罩、牆離地板幾格，以及取樣函式。畫地面像素與擺細節共用。 */
export function gridField(room) {
  const g = room.grid, cell = g.cell, cols = g.cols, rows = g.rows;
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
  const depthAt = (c, r) => (c >= 0 && r >= 0 && c < cols && r < rows ? depth[r * cols + c] : 99);
  return { cell, cols, rows, floor, soft, depth, sample, clearAt, depthAt };
}

export function planGrid(room, seed, T, field, { BORDER }) {
  const { cell, cols, rows, floor, sample, clearAt, depthAt } = field;
  const rng = createVisualRng(seed ^ 0x9e37);
  const isFloor = (x, y) => sample(x / cell - 0.5, y / cell - 0.5) > 0.55;
  const nearEdge = (x, y, k) => clearAt(Math.floor(x / cell), Math.floor(y / cell)) <= k;

  // 地上細節：落葉、小石、苔斑（只畫在地板上）
  const marks = [], flowers = [], mushrooms = [];
  const count = Math.round(room.w * room.h * 1.2);
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, room.w), y = rng.range(0, room.h);
    if (!isFloor(x, y)) continue;
    const k = rng.next();
    if (k < 0.45) marks.push({ k: "litter", x, y, c: rng.pick(T.litter), w: rng.next() > 0.5 ? 2 : 1 });
    else if (k < 0.58) marks.push({ k: "pebble", x, y });
    else if (k < 0.64 && nearEdge(x, y, 6)) flowers.push({ x, y, c: rng.pick(T.flowers) });
    else if (k < 0.648 && nearEdge(x, y, 4)) mushrooms.push({ x, y });
    else if (k < 0.85) marks.push({ k: "grass", x, y, c: rng.pick(T.grass), w: rng.int(3) + 2, h: rng.int(2) + 1 });
  }
  const glow = glowOf(T);
  if (!glow) mushrooms.length = 0;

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
    const cp = obstacleCanopy(c.type, c.r, c.x, c.y, c.variant);
    if (cp) canopies.push({ x: c.x, y: c.y - cp.lift, size: cp.size, variant: cp.variant, tree: c });
  }

  // 靜態光源：每個區段中心一片暖光、發光菇
  const lights = [];
  const boss = room.type === "boss";
  const spots = room.sections?.length ? room.sections.map((s) => s.goal ?? s.pivot) : [{ x: room.w / 2, y: room.h / 2 }];
  for (const p of spots) lights.push({ x: p.x, y: p.y, r: boss ? 15 : rng.range(7, 10), color: T.sun?.color ?? [1.0, 0.78, 0.45], intensity: (boss ? 0.42 : 0.5) * (T.sun?.intensity ?? 1), flicker: 0, sun: true });
  for (const m of mushrooms) lights.push({ x: m.x, y: m.y, r: 1.6, color: glow.light, intensity: 0.45, flicker: 0.1 });
  return { kind: "grid", field, marks, flowers, mushrooms, glow, tufts, canopies, lights };
}

// ── 手做房間（舊存檔、圖鑑預覽） ──

/** 手做房間的小路：入口→出口，蜿蜒（不用亂數；畫地面像素也用）。 */
export function handPath(room, seed) {
  const cx = room.w / 2, pathPts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    pathPts.push({ x: cx + Math.sin(t * Math.PI * 2 + (seed % 7)) * 3 * Math.sin(t * Math.PI), y: room.h + 3 - t * (room.h + 6) });
  }
  const pathDist = (x, y) => {
    let best = Infinity;
    for (let i = 0; i < pathPts.length - 1; i++) {
      const a = pathPts[i], b = pathPts[i + 1];
      const vx = b.x - a.x, vy = b.y - a.y, len2 = vx * vx + vy * vy;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / len2));
      best = Math.min(best, Math.hypot(a.x + vx * t - x, a.y + vy * t - y));
    }
    return best;
  };
  return { pathPts, pathDist };
}

function planHand(room, seed, T) {
  const rng = createVisualRng(seed ^ 0x51ed);
  const { pathPts, pathDist } = handPath(room, seed);
  const cx = room.w / 2, cy = room.h / 2;
  const boss = room.type === "boss";
  const rest = room.type === "rest" || room.type === "event";
  const blocked = (x, y, pad = 0.6) =>
    room.circleObstacles.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + pad) ||
    room.rectObstacles.some((r) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad);

  // 石徑踏石（x、y＝世界座標；w、h＝像素）
  const stones = [];
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const p = pathPts[Math.floor(t * (pathPts.length - 1))];
    const x = p.x + rng.range(-1, 1), y = p.y + rng.range(-0.4, 0.4);
    stones.push({ x, y, w: rng.range(6, 11), h: rng.range(4, 7) });
  }

  // 細節：落葉、小石、根、小花、苔斑
  const marks = [], flowers = [], mushrooms = [];
  const count = Math.round(room.w * room.h * 1.6);
  for (let i = 0; i < count; i++) {
    const x = rng.range(-2, room.w + 2), y = rng.range(-2, room.h + 2);
    const r = rng.next();
    if (r < 0.45) marks.push({ k: "litter", x, y, c: rng.pick(T.litter), w: rng.next() > 0.5 ? 2 : 1 });
    else if (r < 0.6) marks.push({ k: "pebble", x, y });
    else if (r < 0.68) marks.push({ k: "root", x, y, dx: rng.range(-8, 8), dy: rng.range(-3, 3) }); // dx、dy＝像素
    else if (r < 0.74 && !blocked(x, y)) flowers.push({ x, y, c: rng.pick(T.flowers) });
    else if (r < 0.745 && !blocked(x, y, 0.9)) mushrooms.push({ x, y });
    else if (r < 0.9) marks.push({ k: "grass", x, y, c: rng.pick(T.grass), w: rng.int(3) + 2, h: rng.int(2) + 1 });
  }
  // 發光菇（主題 glow：{ stem, cap, light:[r,g,b] }；null＝這個區域沒有，例：熔脊改成熔岩裂點也可以用這個）
  const glow = glowOf(T);
  if (!glow) mushrooms.length = 0;

  // 草叢（擺動，畫在角色下方）：空地外圍密、中央疏
  const tufts = [];
  for (let i = 0; i < room.w * room.h * 0.95; i++) {
    const x = rng.range(-1.5, room.w + 1.5), y = rng.range(-1, room.h + 1.5);
    const ex = (x - cx) / (room.w * 0.36), ey = (y - cy) / (room.h * 0.36);
    const centerness = 1 - Math.sqrt(ex * ex + ey * ey);
    if (centerness > 0.15 && rng.next() < 0.85) continue;
    if (pathDist(x, y) < 1.2 || blocked(x, y, 0.4)) continue;
    tufts.push({ x, y, size: rng.int(3) + (centerness < -0.3 ? 1 : 0), phase: rng.range(0, 6.28), tint: rng.int(3) });
  }

  // 邊界密林：沿牆排列大樹冠（前景）
  const canopies = [];
  const edge = (x, y) => canopies.push({ x, y, size: rng.range(36, 56), variant: rng.int(1000) });
  for (let x = -2; x <= room.w + 2; x += rng.range(3, 4.5)) {
    if (Math.abs(x - cx) > 3.2) edge(x, -1.4 - rng.range(0, 1.5));
    if (Math.abs(x - cx) > 3.2) edge(x, room.h + 1.8 + rng.range(0, 1.5));
  }
  for (let y = 0; y <= room.h; y += rng.range(3, 4.5)) {
    edge(-1.6 - rng.range(0, 1.4), y);
    edge(room.w + 1.6 + rng.range(0, 1.4), y);
  }
  // 房內大樹的樹冠
  for (const c of room.circleObstacles) {
    if (c.type === "tree") canopies.push({ x: c.x, y: c.y - 1.5, size: 20 + c.r * 12, variant: c.variant * 37 + 11, tree: c });
    if (c.type === "bigTree") canopies.push({ x: c.x, y: c.y - 2, size: 32 + c.r * 12, variant: Math.round(c.x * 13 + c.y), tree: c });
  }

  // 靜態光源：陽光光池（穿過樹冠的暖光）、發光菇
  const lights = [];
  const pools = boss ? 1 : rest ? 1 : 2 + rng.int(2);
  for (let i = 0; i < pools; i++) {
    const x = boss || rest ? cx : cx + rng.range(-room.w * 0.25, room.w * 0.25);
    const y = boss || rest ? cy : cy + rng.range(-room.h * 0.2, room.h * 0.2);
    // 主題 sun：{ color, intensity }（光池顏色；洞窟用冷光、熔脊用紅光）
    lights.push({ x, y, r: boss ? 15 : rng.range(7, 10), color: T.sun?.color ?? [1.0, 0.78, 0.45], intensity: (boss ? 0.42 : 0.5) * (T.sun?.intensity ?? 1), flicker: 0, sun: true });
  }
  for (const m of mushrooms) lights.push({ x: m.x, y: m.y, r: 1.6, color: glow.light, intensity: 0.45, flicker: 0.1 });
  return { kind: "hand", pathPts, pathDist, stones, marks, flowers, mushrooms, glow, tufts, canopies, lights };
}

/** 發光菇的顏色（主題沒寫＝預設的青綠；null＝這個區域沒有）。 */
const glowOf = (T) => (T.glow === undefined ? { stem: "#c8d8c8", cap: "#6fe0d0", light: [0.4, 1, 0.9] } : T.glow);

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
