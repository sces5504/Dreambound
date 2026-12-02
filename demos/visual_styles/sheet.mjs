// 檢查工具：把新風格的精靈畫成放大的 PNG（node，不需要瀏覽器），或檢查有沒有姿勢碰到畫布邊（＝被裁掉）。
// 用法：node demos/visual_styles/sheet.mjs <輸出.png> <對象,..> <姿勢,..> [倍率]
//       node demos/visual_styles/sheet.mjs --check
// 姿勢格式：state:t:facing:cycle:move  例 idle:0:down:3、attack:1:left:0:claw（facing＝down／up／side 給角色，left＝敵人面向左）。
//           角色的 move 寫 unarmed＝遊戲裡出手時的圖（武器不畫在圖裡）。
// 對象＝角色（verdedge、flinttrail、rimeforge、rivetshade、leafstitch、mosswhisper、emberanvil、cinderloom）
//      ＋敵人繪製器名稱（forest.js 的 FOREST_PAINTERS：bristlefoot、buttonback、mossbladder、slatepincer、burlmaul、riftcrown）。
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { FOREST_PAINTERS } from "../../src/render/sprites/forest.js";
import { STYLED_HEROES, paintStyledHero } from "../../src/render/sprites/hero_styled.js";
/** 角色：姿勢欄位直接交給登錄表；armed＝false 是遊戲裡出手時的圖（武器不畫在圖裡、手往前伸）。 */
const heroPaint = (look) => (p) => paintStyledHero({ ...p, look });
const PAINT = { ...Object.fromEntries(Object.keys(STYLED_HEROES).map((id) => [id.slice(5), heroPaint(id)])), ...FOREST_PAINTERS };
/** 這張圖有沒有碰到畫布邊。新風格繪製器會裁掉空白，所以看它回報的 clipped；沒回報的直接看四邊。 */
function touchesEdge(r) {
  if (r.clipped !== undefined) return r.clipped;
  const b = r.buf;
  for (let x = 0; x < b.w; x++) if (b.data[x] || b.data[(b.h - 1) * b.w + x]) return true;
  for (let y = 0; y < b.h; y++) if (b.data[y * b.w] || b.data[y * b.w + b.w - 1]) return true;
  return false;
}
if (process.argv[2] === "--check") { // 全部狀態 × 進度 × 循環格 × 朝向 × 招式跑一遍：不能丟錯、不能碰到畫布邊
  let n = 0;
  const clipped = new Set();
  for (const [k, f] of Object.entries(PAINT)) for (const state of ["idle", "walk", "windup", "attack", "recover", "hit"]) for (const facing of ["down", "up", "side"]) for (const facingLeft of [false, true]) for (const move of ["", "slam", "claw", "cast"]) for (const armed of [true, false]) for (let t = 0; t <= 1.0001; t += 0.125) for (let cycle = 0; cycle < 16; cycle++) {
    n++;
    if (touchesEdge(f({ state, t, facing, cycle, move, facingLeft, armed }))) clipped.add(`${k} ${state} ${facing} ${move}`);
  }
  console.log(`${n} 個姿勢都畫得出來；碰到畫布邊：${[...clipped].join("、") || "沒有"}`);
  process.exit(clipped.size ? 1 : 0);
}
const [out, subjArg, poseArg, scaleArg] = process.argv.slice(2);
const subjects = subjArg.split(","), poses = poseArg.split(",").map((p) => { const [state, t, facing, cycle, move] = p.split(":"); return { state, t: +(t ?? 0), facing: facing === "left" ? "down" : facing ?? "down", facingLeft: facing === "left", cycle: +(cycle ?? 0), move: move ?? "", armed: move !== "unarmed" }; });
const S = +(scaleArg ?? 6);
const cells = [];
for (const sj of subjects) cells.push(poses.map((pose) => PAINT[sj](pose)));
const cw = Math.max(...cells.flat().map((c) => c.buf.w)) + 4, ch = Math.max(...cells.flat().map((c) => c.buf.h)) + 4;
const W = cw * cells[0].length * S, Hh = ch * cells.length * S;
const img = Buffer.alloc(W * Hh * 4);
for (let i = 0; i < W * Hh; i++) { img[i * 4] = 30; img[i * 4 + 1] = 42; img[i * 4 + 2] = 36; img[i * 4 + 3] = 255; }
cells.forEach((row, ry) => row.forEach((c, rx) => {
  const b = c.buf, ox = rx * cw + ((cw - b.w) >> 1), oy = ry * ch + (ch - b.h - 2);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const v = b.data[y * b.w + x]; if (!v) continue;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = (((oy + y) * S + j) * W + (ox + x) * S + i) * 4; img[k] = v & 255; img[k + 1] = (v >> 8) & 255; img[k + 2] = (v >> 16) & 255; }
  }
}));
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(Hh, 4); ihdr[8] = 8; ihdr[9] = 6;
const raw = Buffer.alloc((W * 4 + 1) * Hh);
for (let y = 0; y < Hh; y++) img.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
console.log(out, W + "x" + Hh);
