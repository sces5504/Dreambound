// 房間地面預繪：進房時依房間佈局＋房間種子畫一張大圖（之後每幀直接貼）。
// 暮穗林：暗苔林地、中央乾土空地、石徑、落葉、小花、發光菇；外圍是密林（樹冠在前景層）。
// 同時回傳：草叢位置（會擺動）、邊界樹冠、靜態光源（陽光光池、發光菇）。這些「放在哪裡」由 ground_plan.js 算（純資料，HD-2D 也用），這裡只負責畫。

import { makeCanvas, fbm, hash2 } from "./pixel.js";
import { ZONE_THEMES } from "./zone_packs/index.js";
import { buildGridGround, paintMarks } from "./ground_grid.js";
import { planGround } from "./ground_plan.js";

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
  const T = themeOf(room);
  if (room.grid) return buildGridGround(room, seed, T, { PX, BORDER }); // 原版房間：照可走格畫（src/render/ground_grid.js）
  const plan = planGround(room, seed, T, { BORDER }); // 細節、草叢、樹冠、光放在哪裡（純資料，HD-2D 也用同一份：src/render/ground_plan.js）
  const W = (room.w + BORDER * 2) * PX, H = (room.h + BORDER * 2) * PX;
  const { canvas, ctx } = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const toWorld = (px, py) => [px / PX - BORDER, py / PX - BORDER];
  const cx = room.w / 2, cy = room.h / 2;
  const boss = room.type === "boss";
  const { pathDist } = plan; // 小路：入口→出口，蜿蜒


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

  // 石徑踏石
  for (const s of plan.stones) {
    const [sx, sy] = toPx(s.x, s.y);
    const { w, h } = s;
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

  // 細節：落葉、小石、根、苔斑、小花、發光菇（位置與顏色在擺法裡）
  paintMarks(ctx, plan, toPx);
  return { canvas, tufts: plan.tufts, canopies: plan.canopies, lights: plan.lights, W, H };
}
