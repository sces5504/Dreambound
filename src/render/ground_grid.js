// 原版房間（規格佈局）的地面預繪：可走格畫成該區域主題的地面（中央乾土／石板、邊緣苔地），
// 不可走的地方畫成區域邊界（深色地形＋沿邊排列的樹冠／岩柱／雲，用主題的 paintCanopy），邊緣有描邊與陰影。
// 回傳格式同 ground.js buildGround：{ canvas, tufts, canopies, lights, W, H }，再加 floorMask（每個像素：2 地板、1 描邊、0 邊界；HD-2D 的地形貼圖用）。
// 呼叫者：ground.js（room.grid 存在時改走這裡）、ui/room_minimap.js（圖鑑的房間小地圖，px 較小）。

import { makeCanvas, fbm, hash2 } from "./pixel.js";
import { gridField, planGrid } from "./ground_plan.js";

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

  // 地板範圍（可走格往外 1 格、模糊過的遮罩、牆離地板幾格）：擺細節也用同一份，在 ground_plan.js
  const field = gridField(room);
  const { sample, depthAt } = field;
  const clearAt = field.clearAt;
  const clearSmooth = (fx, fy) => { // 離牆距離的雙線性內插（乾土與苔地的分界才不會是一格一格的）
    const c0 = Math.floor(fx), r0 = Math.floor(fy), tx = fx - c0, ty = fy - r0;
    return (clearAt(c0, r0) * (1 - tx) + clearAt(c0 + 1, r0) * tx) * (1 - ty) + (clearAt(c0, r0 + 1) * (1 - tx) + clearAt(c0 + 1, r0 + 1) * tx) * ty;
  };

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

  // 地上細節（落葉、小石、苔斑、小花、發光菇）、草叢、邊界與房內的樹冠、光：擺法在 ground_plan.js（純資料，HD-2D 也用同一份），這裡只畫細節
  const plan = planGrid(room, seed, T, field, { BORDER });
  paintMarks(ctx, plan, toPx);
  return { canvas, tufts: plan.tufts, canopies: plan.canopies, lights: plan.lights, W, H, floorMask };
}

/** 照擺法（ground_plan.js）把地上的小記號、小花、發光菇畫進地面圖。手做房間（ground.js）與原版房間共用。 */
export function paintMarks(ctx, plan, toPx) {
  for (const m of plan.marks) {
    const [sx, sy] = toPx(m.x, m.y);
    if (m.k === "litter") {
      ctx.fillStyle = m.c;
      ctx.fillRect(Math.round(sx), Math.round(sy), m.w, 1);
    } else if (m.k === "pebble") {
      ctx.fillStyle = "#57534b";
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 1);
      ctx.fillStyle = "#2a2824";
      ctx.fillRect(Math.round(sx), Math.round(sy) + 1, 2, 1);
    } else if (m.k === "root") {
      ctx.strokeStyle = "#2a1f18";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(sx) + 0.5, Math.round(sy) + 0.5);
      ctx.lineTo(Math.round(sx + m.dx) + 0.5, Math.round(sy + m.dy) + 0.5); ctx.stroke();
    } else if (m.k === "grass") {
      ctx.fillStyle = m.c;
      ctx.fillRect(Math.round(sx), Math.round(sy), m.w, m.h);
    }
  }
  for (const f of plan.flowers) {
    const [sx, sy] = toPx(f.x, f.y);
    ctx.fillStyle = "#2b4a2a"; ctx.fillRect(Math.round(sx), Math.round(sy) + 1, 1, 2);
    ctx.fillStyle = f.c; ctx.fillRect(Math.round(sx) - 1, Math.round(sy), 3, 1); ctx.fillRect(Math.round(sx), Math.round(sy) - 1, 1, 3);
  }
  for (const m of plan.mushrooms) { // 主題沒有發光菇（glow: null）時擺法裡就是空的
    const [sx, sy] = toPx(m.x, m.y);
    ctx.fillStyle = plan.glow.stem; ctx.fillRect(Math.round(sx), Math.round(sy), 1, 2);
    ctx.fillStyle = plan.glow.cap; ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 1);
  }
}

const mix = (a, b, k) => [a[0] * (1 - k) + b[0] * k, a[1] * (1 - k) + b[1] * k, a[2] * (1 - k) + b[2] * k];
