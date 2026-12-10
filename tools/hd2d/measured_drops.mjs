// 量測房間的擺件「放了哪些、沒放哪些、為什麼」畫成俯視圖（第六輪；回答「這裡空空的，是拆多了還是規格本來就沒有」）。
// 用法：node tools/hd2d/measured_drops.mjs <房間 id> [輸出.png]（預設 docs/img/hd2d/v6/drops_<房號>.png）；印出每種原因幾個。
// 圖例：地板＝土色；地板外照高度深淺（鏡頭那一側＝偏藍）；大石＝灰；綠點＝放了的視覺包植物；藍點＝區域主題的物件；
//       紅＝蓋進地板（決定 41）、橘＝蓋到出口、紫＝跟區域物件同一點、黃＝在可走格上、灰＝地形格子外。沒有任何點的地方＝視覺包本來就沒有東西。
// 誰用：開發者手動執行；不在 npm test 裡。
import { buildScenery } from "../../src/render/hd2d/scenery.js";
import { createAtlas } from "../../src/render/hd2d/atlas.js";
import { emptyRoom } from "../../tests/arena.mjs";
import { writePng } from "../fx_compare/render.mjs";

const id = process.argv[2] ?? "room.spec_0156";
const out = process.argv[3] ?? new URL(`../../docs/img/hd2d/v6/drops_${id.replace(/^room\.spec_/, "")}.png`, import.meta.url);
const world = emptyRoom({ room: id, seed: 4100, encounter: "none" });
const dropLog = [];
const sc = buildScenery(world, { atlas: createAtlas(), dropLog });
const t = sc.terrain;
if (!t.measured) { console.log(`${id} 不是量測的房間`); process.exit(0); }

const S = 8, W = Math.round(t.cols * t.cell * S), H = Math.round(t.rows * t.cell * S); // 1 單位＝8 像素
const data = new Uint8Array(W * H * 4);
const put = (x, y, [r, g, b]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; };
for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
  const c = Math.round(px / S / t.cell), r = Math.round(py / S / t.cell), k = Math.min(t.rows - 1, r) * t.cols + Math.min(t.cols - 1, c);
  if (t.walk[k]) { put(px, py, [150, 120, 80]); continue; }
  const v = Math.max(0, Math.min(1, (t.heights[k] + 6) / 14)), g = 30 + v * 120;
  put(px, py, t.mat[k] ? [g + 30, g + 30, g + 30] : t.rise[k] ? [g * 0.6, g, g * 0.7] : [g * 0.5, g * 0.7, g + 20]);
}
const toPx = (x, y) => [Math.round((x - t.x0) * S), Math.round((y - t.y0) * S)];
const dot = (x, y, rad, col) => { const [cx, cy] = toPx(x, y); for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dy * dy <= rad * rad) put(cx + dx, cy + dy, col); };
const COL = { south: [230, 40, 40], exit: [255, 150, 0], taken: [200, 60, 220], walk: [250, 230, 60], offGrid: [120, 120, 120] };
for (const b of sc.trees) dot(b.foot.x, b.foot.y, Math.max(1, Math.min(6, Math.round(b.size.w * 1.5))), /^(m|lm|mf):/.test(b.id) ? [60, 210, 90] : [80, 140, 255]);
for (const d of dropLog) dot(d.x, d.y, 3, COL[d.why] ?? [255, 255, 255]);
if (world.room.exitAt) dot(world.room.exitAt.x, world.room.exitAt.y, 5, [255, 255, 255]);
writePng(out, { w: W, h: H, data });

const why = {};
for (const d of dropLog) why[d.why] = (why[d.why] ?? 0) + 1;
const kept = sc.trees.filter((b) => /^(m|lm|mf):/.test(b.id)).length;
console.log(`${id}：放了 ${kept} 個視覺包擺件、${sc.trees.length - kept} 個區域物件；沒放 ${dropLog.length}：${JSON.stringify(why)}`);
console.log(`圖：${out instanceof URL ? out.pathname : out}`);
