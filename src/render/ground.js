// 房間地面預繪：進房時依房間佈局＋房間種子畫一張大圖（之後每幀直接貼）。
// 暮穗林：暗苔林地、中央乾土空地、石徑、落葉、小花、發光菇；外圍是密林（樹冠在前景層）。
// 同時回傳：草叢位置（會擺動）、邊界樹冠、靜態光源（陽光光池、發光菇）。

import { makeCanvas, fbm, hash2, createVisualRng } from "./pixel.js";
import { ZONE_THEMES } from "./zone_packs/index.js";
import { buildGridGround } from "./ground_grid.js";

export const PX = 16; // 1 格 = 16 像素
export const BORDER = 7; // 牆外多畫幾格密林

const FLOOR = ["#141e1c", "#1b2a24", "#22352a", "#2c4230", "#3a5234"];
const DIRT = ["#3a2e22", "#4a3b2a", "#5e4b33", "#76603f", "#8e7550"];
const LITTER = ["#a5733f", "#c58d4a", "#d9a65f", "#7a5a34"];

const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const FLOOR_RGB = FLOOR.map(hexToRgb), DIRT_RGB = DIRT.map(hexToRgb);

/** 區域主題（房間資料 params.theme）：森林（預設）與靛痕庭（靛色石板庭院、墨漬、紫花）。 */
const THEMES = {
  forest: { floor: FLOOR_RGB, dirt: DIRT_RGB, litter: LITTER, grass: ["#2f4a2e", "#3b5a35", "#22352a"], flowers: ["#e8d6e8", "#f2e6c8", "#c9a0d6"], tiles: false },
  ink: {
    floor: ["#11121c", "#171927", "#1d2033", "#252a42", "#2e3450"].map(hexToRgb),
    dirt: ["#2a2a38", "#343447", "#403f56", "#4d4b66", "#5c5876"].map(hexToRgb),
    litter: ["#6a5aa8", "#8a78c8", "#b8a8e8", "#3e3470"], grass: ["#2a2f48", "#343a58", "#1f2338"], flowers: ["#c8b8ff", "#e8dcff", "#8f7fd8"], tiles: true,
  },
};

/** 房間的地面主題（區域包主題 src/render/zone_packs/ 缺的欄位用森林值；色碼轉成 RGB）。圖鑑小地圖也用。 */
export function themeOf(room) {
  const T = { ...THEMES.forest, ...(THEMES[room.theme] ?? ZONE_THEMES[room.theme] ?? {}) };
  for (const k of ["floor", "dirt"]) if (typeof T[k][0] === "string") T[k] = T[k].map(hexToRgb); // 區域包可以直接寫色碼
  return T;
}

export function buildGround(world) {
  const room = world.room;
  const seed = world.roomSeed >>> 0;
  const rng = createVisualRng(seed ^ 0x51ed);
  const T = themeOf(room);
  if (room.grid) return buildGridGround(room, seed, T, { PX, BORDER }); // 原版房間：照可走格畫（src/render/ground_grid.js）
  const W = (room.w + BORDER * 2) * PX, H = (room.h + BORDER * 2) * PX;
  const { canvas, ctx } = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const toWorld = (px, py) => [px / PX - BORDER, py / PX - BORDER];
  const cx = room.w / 2, cy = room.h / 2;
  const boss = room.type === "boss";
  const rest = room.type === "rest" || room.type === "event";

  // 小路：入口→出口，蜿蜒
  const pathPts = [];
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

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const [x, y] = toWorld(px, py);
      const inside = x > 0 && y > 0 && x < room.w && y < room.h;
      const n = fbm(px / 40, py / 40, seed, 3);
      const fine = hash2(px >> 1, py >> 1, seed);
      // 空地遮罩：越靠近中心越接近乾土
      const ex = (x - cx) / (room.w * (boss ? 0.48 : 0.36)), ey = (y - cy) / (room.h * (boss ? 0.48 : 0.36));
      let clearing = 1 - Math.sqrt(ex * ex + ey * ey) + (n - 0.5) * 0.7;
      const pd = pathDist(x, y);
      if (pd < 1.6 + n) clearing = Math.max(clearing, 0.45 + (1.6 - pd) * 0.2);
      let rgb;
      if (!inside && !(pd < 1.8 && Math.abs(x - cx) < 2.2)) {
        // 牆外：深色灌叢
        const k = Math.min(4, Math.floor(n * 2.2 + fine * 0.6));
        rgb = T.floor[Math.max(0, k - 1)];
      } else if (clearing > 0.25) {
        const k = Math.min(4, Math.max(0, Math.floor((clearing - 0.25) * 4 + n * 2.2 + fine * 0.5)));
        rgb = T.dirt[k];
        if (clearing < 0.34) rgb = T.floor[3 + (fine > 0.5 ? 1 : 0)];
        // 靛痕庭：石板縫（每 2 格一塊，交錯排列）
        if (T.tiles && clearing >= 0.34) {
          const row = Math.floor(y / 2), fx = (x / 2 + (row % 2) * 0.5) % 1, fy = (y / 2) % 1;
          if (fx < 0.05 || fy < 0.05) rgb = T.dirt[Math.max(0, k - 2)];
        }
      } else {
        const k = Math.min(4, Math.max(0, Math.floor(n * 4 + fine * 0.8)));
        rgb = T.floor[k];
      }
      // 靛痕庭：地上的墨漬
      if (T.tiles && inside) { const ink = fbm(px / 26 + 9, py / 26 + 3, seed ^ 0x77, 3); if (ink > 0.66) { const k = Math.min(0.55, (ink - 0.66) * 3); rgb = [rgb[0] * (1 - k) + 26 * k, rgb[1] * (1 - k) + 20 * k, rgb[2] * (1 - k) + 52 * k]; } } // 墨漬：半透明疊在石板上
      const i = (py * W + px) * 4;
      data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const toPx = (x, y) => [(x + BORDER) * PX, (y + BORDER) * PX];
  const blocked = (x, y, pad = 0.6) =>
    room.circleObstacles.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + pad) ||
    room.rectObstacles.some((r) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad);

  // 石徑踏石
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const p = pathPts[Math.floor(t * (pathPts.length - 1))];
    const [sx, sy] = toPx(p.x + rng.range(-1, 1), p.y + rng.range(-0.4, 0.4));
    const w = rng.range(6, 11), h = rng.range(4, 7);
    ctx.fillStyle = "#4d4b45";
    ctx.beginPath(); ctx.ellipse(sx, sy, w, h, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#6a6860";
    ctx.beginPath(); ctx.ellipse(sx - 1, sy - 1, w - 2, h - 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2d2c29";
    ctx.fillRect(Math.round(sx - w + 2), Math.round(sy + h - 2), Math.round(w * 2 - 4), 1);
  }

  // 首領房：中央大型古老紋陣（樹根石環）
  if (boss) {
    const [bx, by] = toPx(cx, cy);
    ctx.strokeStyle = "rgba(120,100,70,0.55)";
    ctx.lineWidth = 2;
    for (const r of [7, 10.5]) { ctx.beginPath(); ctx.ellipse(bx, by, r * PX, r * PX * 0.82, 0, 0, Math.PI * 2); ctx.stroke(); }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fillStyle = "#5b5650";
      ctx.fillRect(Math.round(bx + Math.cos(a) * 8.75 * PX) - 3, Math.round(by + Math.sin(a) * 8.75 * PX * 0.82) - 2, 6, 4);
    }
  }

  // 細節：落葉、小石、根、小花、苔斑
  const flowers = [];
  const mushrooms = [];
  const count = Math.round(room.w * room.h * 1.6);
  for (let i = 0; i < count; i++) {
    const x = rng.range(-2, room.w + 2), y = rng.range(-2, room.h + 2);
    const [sx, sy] = toPx(x, y);
    const r = rng.next();
    if (r < 0.45) {
      ctx.fillStyle = rng.pick(T.litter);
      ctx.fillRect(Math.round(sx), Math.round(sy), rng.next() > 0.5 ? 2 : 1, 1);
    } else if (r < 0.6) {
      ctx.fillStyle = "#57534b";
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 1);
      ctx.fillStyle = "#2a2824";
      ctx.fillRect(Math.round(sx), Math.round(sy) + 1, 2, 1);
    } else if (r < 0.68) {
      ctx.strokeStyle = "#2a1f18";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(sx) + 0.5, Math.round(sy) + 0.5);
      ctx.lineTo(Math.round(sx + rng.range(-8, 8)) + 0.5, Math.round(sy + rng.range(-3, 3)) + 0.5); ctx.stroke();
    } else if (r < 0.74 && !blocked(x, y)) {
      flowers.push({ x, y, c: rng.pick(T.flowers) });
    } else if (r < 0.745 && !blocked(x, y, 0.9)) {
      mushrooms.push({ x, y });
    } else if (r < 0.9) {
      ctx.fillStyle = rng.pick(T.grass);
      ctx.fillRect(Math.round(sx), Math.round(sy), rng.int(3) + 2, rng.int(2) + 1);
    }
  }
  for (const f of flowers) {
    const [sx, sy] = toPx(f.x, f.y);
    ctx.fillStyle = "#2b4a2a"; ctx.fillRect(Math.round(sx), Math.round(sy) + 1, 1, 2);
    ctx.fillStyle = f.c; ctx.fillRect(Math.round(sx) - 1, Math.round(sy), 3, 1); ctx.fillRect(Math.round(sx), Math.round(sy) - 1, 1, 3);
  }
  // 發光菇（主題 glow：{ stem, cap, light:[r,g,b] }；null＝這個區域沒有，例：熔脊改成熔岩裂點也可以用這個）
  const glow = T.glow === undefined ? { stem: "#c8d8c8", cap: "#6fe0d0", light: [0.4, 1, 0.9] } : T.glow;
  if (!glow) mushrooms.length = 0;
  for (const m of mushrooms) {
    const [sx, sy] = toPx(m.x, m.y);
    ctx.fillStyle = glow.stem; ctx.fillRect(Math.round(sx), Math.round(sy), 1, 2);
    ctx.fillStyle = glow.cap; ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 1);
  }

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

  return { canvas, tufts, canopies, lights, W, H };
}
