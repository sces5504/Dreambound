// 檢查工具：把樣板精靈畫成放大的 PNG（node，不需要瀏覽器），或檢查有沒有姿勢碰到畫布邊（＝被裁掉）。
// 用法：node demos/visual_styles/sheet.mjs <輸出.png> <對象,..> <姿勢,..> [倍率] [風格 A/B/C]
//       node demos/visual_styles/sheet.mjs --check
// 姿勢格式：state:t:facing:time  例 idle:0:down:0.4。對象＝valkyrie、rivetshade、bristlefoot、riftcrown。
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
const ROOT = new URL("./", import.meta.url).href;
const { PROFILES } = await import(ROOT + "profiles.js");
const H = await import(ROOT + "fig_heroes.js");
const E = await import(ROOT + "fig_enemies.js");
const PAINT = { ...H, ...E };
if (process.argv[2] === "--check") { // 全部狀態 × 進度 × 時間跑一遍：不能丟錯、不能碰到畫布邊
  let n = 0;
  const clipped = new Set();
  for (const P of PROFILES) for (const [k, f] of Object.entries(PAINT)) for (const state of ["idle", "walk", "windup", "attack", "recover", "hit"]) for (const facing of ["down", "side"]) for (let t = 0; t <= 1.0001; t += 0.1) for (const time of [0, 0.13, 0.37, 0.61, 0.9]) {
    const b = f({ state, t, facing, time }, P).buf;
    n++;
    let edge = false;
    for (let x = 0; x < b.w; x++) if (b.data[x] || b.data[(b.h - 1) * b.w + x]) edge = true;
    for (let y = 0; y < b.h; y++) if (b.data[y * b.w] || b.data[y * b.w + b.w - 1]) edge = true;
    if (edge) clipped.add(`${P.id} ${k} ${state} ${facing}`);
  }
  console.log(`${n} 個姿勢都畫得出來；碰到畫布邊：${[...clipped].join("、") || "沒有"}`);
  process.exit(clipped.size ? 1 : 0);
}
const [out, subjArg, poseArg, scaleArg, profArg] = process.argv.slice(2);
const subjects = subjArg.split(","), poses = poseArg.split(",").map((p) => { const [state, t, facing, time] = p.split(":"); return { state, t: +t, facing, time: +(time ?? 0.4) }; });
const S = +(scaleArg ?? 6);
const profs = PROFILES.filter((p) => !profArg || profArg.includes(p.id));
const cells = [];
for (const P of profs) { const row = []; for (const sj of subjects) for (const pose of poses) row.push(PAINT[sj](pose, P)); cells.push(row); }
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
