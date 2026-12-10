// 檢查工具：把新風格的精靈畫成放大的 PNG（node，不需要瀏覽器），或檢查有沒有姿勢碰到畫布邊（＝被裁掉）。
// 用法：node demos/visual_styles/sheet.mjs <輸出.png> <對象,..> <姿勢,..> [倍率]
//       node demos/visual_styles/sheet.mjs --check [對象,..]     （不給對象＝全部）
//       node demos/visual_styles/sheet.mjs --list                （列出全部對象與各自的招式樣式、外觀旗標）
// 姿勢格式：state:t:facing:cycle:move:flags  例 idle:0:down:3、attack:1:left:0:claw、idle:0:down:0::form=dual+broken
//   facing＝down／up／side 給角色，left＝敵人面向左；角色的 move 寫 unarmed＝遊戲裡出手時的圖（武器不畫在圖裡）。
//   flags＝外觀旗標（模擬的 e.drawFlags），多個用 + 連接；broken＝破甲（pose.armorBroken）。
// 對象＝角色（verdedge、flinttrail…）＋敵人繪製器名稱（sprite_registry.js 的 STYLED：bristlefoot、hangblade、dcAshwing…）。
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { PAINTERS, STYLED } from "../../src/render/sprite_registry.js";
import { STYLED_HEROES, paintStyledHero } from "../../src/render/sprites/hero_styled.js";

/** 角色：姿勢欄位直接交給登錄表；armed＝false 是遊戲裡出手時的圖（武器不畫在圖裡、手往前伸）。 */
const heroPaint = (look) => (p) => paintStyledHero({ ...p, look });
const HEROES = Object.fromEntries(Object.keys(STYLED_HEROES).map((id) => [id.slice(5), heroPaint(id)]));
const ENEMIES = Object.fromEntries(Object.keys(STYLED).map((k) => [k, PAINTERS[k]]));
const PAINT = { ...HEROES, ...ENEMIES };

/** 這張圖有沒有碰到畫布邊。新風格繪製器會裁掉空白，所以看它回報的 clipped；沒回報的直接看四邊。 */
function touchesEdge(r) {
  if (r.clipped !== undefined) return r.clipped;
  const b = r.buf;
  for (let x = 0; x < b.w; x++) if (b.data[x] || b.data[(b.h - 1) * b.w + x]) return true;
  for (let y = 0; y < b.h; y++) if (b.data[y * b.w] || b.data[y * b.w + b.w - 1]) return true;
  return false;
}

/** 一隻敵人的招式樣式（"" ＝沒有表的招式）與外觀旗標的所有組合。 */
const moveKindsOf = (k) => ["", ...new Set(Object.values(STYLED[k].moves ?? {}))];
const looksOf = (k) => [null, ...(STYLED[k].looks ?? [])];

/**
 * 遊戲裡真的會出現的姿勢（src/render/enemy_anim.js 切的格數）：待機 16 格、走路 4 格；
 * 每個招式樣式：蓄勢 7 格（t＝0, 1/6 … 1）、出手 2 格（0.5、1）、收回 4 格（0, 0.25 … 0.75）。受擊（hit）只有預覽頁用。
 */
function* enemyPoses(k) {
  for (const facingLeft of [false, true]) for (const flags of looksOf(k)) for (const armorBroken of [false, true]) {
    const base = { facingLeft, flags, armorBroken, action: "idle", moving: false, frame: 0 };
    for (let cycle = 0; cycle < 16; cycle++) yield { ...base, state: "idle", t: 0, cycle, move: "" };
    for (let cycle = 0; cycle < 4; cycle++) yield { ...base, state: "walk", t: 0, cycle, move: "", moving: true };
    for (const move of moveKindsOf(k)) {
      for (let i = 0; i <= 6; i++) yield { ...base, state: "windup", t: i / 6, cycle: 0, move };
      for (const t of [0.5, 1]) yield { ...base, state: "attack", t, cycle: 0, move };
      for (const t of [0, 0.25, 0.5, 0.75]) yield { ...base, state: "recover", t, cycle: 0, move };
      for (const t of [0, 0.5]) yield { ...base, state: "hit", t, cycle: 0, move };
    }
    yield { facingLeft, flags, armorBroken, action: "idle", moving: false, frame: 0 }; // 屍體、特效用的站姿（沒有 state）
  }
}
function* heroPoses() {
  for (const facing of ["down", "up", "side"]) for (const armed of [true, false]) {
    for (let cycle = 0; cycle < 16; cycle++) yield { state: "idle", t: 0, cycle, facing, armed };
    for (let cycle = 0; cycle < 4; cycle++) yield { state: "walk", t: 0, cycle, facing, armed };
    for (const state of ["windup", "attack", "recover", "hit"]) for (let t = 0; t <= 1.0001; t += 0.125) yield { state, t, cycle: 0, facing, armed };
  }
}

if (process.argv[2] === "--list") {
  console.log("角色：" + Object.keys(HEROES).join("、"));
  for (const k of Object.keys(ENEMIES)) console.log(`${k}\t樣式：${moveKindsOf(k).filter(Boolean).join("、") || "（只有一種）"}\t旗標：${(STYLED[k].looks ?? []).map((f) => JSON.stringify(f)).join(" ") || "—"}`);
  process.exit(0);
}
if (process.argv[2] === "--check") { // 每個對象把遊戲裡會出現的姿勢都畫一遍：不能丟錯、不能碰到畫布邊
  const only = process.argv[3]?.split(",");
  let n = 0;
  const clipped = new Set();
  for (const [k, f] of Object.entries(PAINT)) {
    if (only && !only.includes(k)) continue;
    for (const pose of HEROES[k] ? heroPoses() : enemyPoses(k)) {
      n++;
      const r = f(pose);
      if (!r?.buf || !Number.isFinite(r.ax) || !Number.isFinite(r.ay)) throw new Error(`${k} 的姿勢 ${JSON.stringify(pose)} 沒有回傳圖或錨點`);
      if (touchesEdge(r)) clipped.add(`${k} ${pose.state ?? "站姿"} ${pose.facing ?? ""} ${pose.move ?? ""} ${pose.flags ? JSON.stringify(pose.flags) : ""}`.trim());
    }
  }
  console.log(`${n} 個姿勢都畫得出來；碰到畫布邊：${[...clipped].join("、") || "沒有"}`);
  process.exit(clipped.size ? 1 : 0);
}

/** "form=dual+broken" → { flags: { form: "dual" }, armorBroken: true }。 */
function parseFlags(text) {
  const flags = {};
  let armorBroken = false;
  for (const part of (text ?? "").split("+").filter(Boolean)) {
    if (part === "broken") armorBroken = true;
    else { const [key, v] = part.split("="); flags[key] = v === "true" ? true : v === "false" ? false : /^\d+$/.test(v) ? +v : v; }
  }
  return { flags: Object.keys(flags).length ? flags : null, armorBroken };
}
const [out, subjArg, poseArg, scaleArg] = process.argv.slice(2);
const subjects = subjArg.split(","), poses = poseArg.split(",").map((p) => {
  const [state, t, facing, cycle, move, flagText] = p.split(":");
  return { state, t: +(t ?? 0), facing: facing === "left" ? "down" : facing || "down", facingLeft: facing === "left", cycle: +(cycle ?? 0), move: move ?? "", armed: move !== "unarmed", ...parseFlags(flagText), action: "idle", moving: state === "walk", frame: 0 };
});
const S = +(scaleArg ?? 6);
const cells = [];
for (const sj of subjects) { if (!PAINT[sj]) throw new Error(`沒有這個對象：${sj}（--list 看全部）`); cells.push(poses.map((pose) => PAINT[sj](pose))); }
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
