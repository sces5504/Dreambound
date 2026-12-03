// 把 ElevenLabs 的原始 mp3（assets/audio/_raw/）處理成遊戲／試聽可用的候選音檔 → assets/audio/takes/<id>/take_<n>.ogg＋.m4a（不進 git）。
//   音效：切掉開頭與結尾的靜音（mp3 開頭的空白會讓打擊對不上拍）、尾巴 15ms 淡出、音量對齊（峰值 −1 dBFS、平均不超過 −14 dBFS）。
//   循環（音樂、環境音）：去掉前面的靜音與結尾的淡出、尾巴和開頭交叉淡化接起來，再多接 2 秒開頭 → 循環區間 [1, 1+L] 秒前後一定連得起來
//     （不管解碼器在檔頭補了多少空白）；音樂響度對齊 −16 LUFS，環境音 −24 LUFS（遊戲裡再壓小聲）。
// 產出 takes/index.json（每個 take 的長度、峰值、響度、循環點、提示詞）給 demos/audio_preview 讀；tools/audio/promote.mjs 用它把選中的 take 放進遊戲。
// 用法：node tools/audio/process.mjs [--only id1,id2] [--force]

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SOUNDS, MUSIC } from "./prompts.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const RAW = join(ROOT, "assets/audio/_raw");
const OUT = join(ROOT, "assets/audio/takes");
const RATE = 48000;
const arg = (n) => { const i = process.argv.indexOf("--" + n); return i < 0 ? null : process.argv[i + 1]; };
const only = arg("only")?.split(",") ?? null;
const force = process.argv.includes("--force");

const db = (x) => 20 * Math.log10(Math.max(1e-9, x));
const undb = (d) => Math.pow(10, d / 20);

/** 解碼成交錯的 float32 立體聲 PCM（48 kHz）。 */
function decode(file) {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-ac", "2", "-ar", String(RATE), "-"], { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4).slice();
}

/** PCM（立體聲）→ .ogg（Opus）＋ .m4a（AAC，Safari 用）。channels＝1：混成單聲道（遊戲會自己分左右）。 */
function encode(pcm, base, { kbps, channels = 2 }) {
  const input = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const raw = ["-f", "f32le", "-ac", "2", "-ar", String(RATE), "-i", "-", "-ac", String(channels)];
  execFileSync("ffmpeg", ["-v", "error", "-y", ...raw, "-c:a", "libopus", "-b:a", `${kbps}k`, base + ".ogg"], { input, maxBuffer: 1 << 30 });
  execFileSync("ffmpeg", ["-v", "error", "-y", ...raw, "-c:a", "aac_at", "-b:a", `${Math.round(kbps * 1.4)}k`, base + ".m4a"], { input, maxBuffer: 1 << 30 });
}

/**
 * 每種聲音的編碼（2026-12-03 使用者：第一次載入要快、能壓就壓）：
 *   一般音效＝單聲道 Opus 48k（遊戲用 StereoPanner 依位置分左右，原本的立體聲寬度用不到；檔案與解碼後的記憶體都減半）；
 *   介面、首領登場／轉階段／倒下／大招、升級、清房＝立體聲 80k（不分左右、要寬）；環境音＝立體聲 64k（很小聲的底）；音樂＝立體聲 80k。
 */
export function encodingFor(s) {
  if (s.kind === "music") return { kbps: 80, channels: 2 };
  if (s.kind === "ambience") return { kbps: 64, channels: 2 };
  if (/^(ui_|boss_(ult|intro|phase|death)|levelup|room_clear|tutorial_done|party_)/.test(s.id)) return { kbps: 80, channels: 2 };
  return { kbps: 48, channels: 1 };
}

const frames = (pcm) => pcm.length / 2;
const slice = (pcm, a, b) => pcm.slice(a * 2, b * 2);
const frameAmp = (pcm, i) => Math.max(Math.abs(pcm[i * 2]), Math.abs(pcm[i * 2 + 1]));
function peak(pcm) { let m = 0; for (let i = 0; i < pcm.length; i++) m = Math.max(m, Math.abs(pcm[i])); return m; }
function rms(pcm) { let s = 0; for (let i = 0; i < pcm.length; i++) s += pcm[i] * pcm[i]; return Math.sqrt(s / Math.max(1, pcm.length)); }
function scale(pcm, g) { for (let i = 0; i < pcm.length; i++) pcm[i] *= g; return pcm; }

/** 用 ffmpeg 量整合響度（LUFS）。 */
function measureLufs(pcm) {
  const input = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const r = execFileSync("sh", ["-c", `ffmpeg -hide_banner -nostats -f f32le -ac 2 -ar ${RATE} -i - -af ebur128 -f null - 2>&1 | grep -E "^ +I:" | tail -1`], { input, maxBuffer: 1 << 30 }).toString();
  const m = r.match(/(-?[\d.]+) LUFS/);
  return m ? Number(m[1]) : null;
}

/** 音效：切靜音、淡出、音量對齊。 */
function processOneShot(pcm) {
  const n = frames(pcm);
  const p = peak(pcm);
  const startTh = p * undb(-36), endTh = p * undb(-50);
  let a = 0; while (a < n && frameAmp(pcm, a) < startTh) a++;
  a = Math.max(0, a - Math.round(RATE * 0.002)); // 留 2ms 起音
  let b = n - 1; while (b > a && frameAmp(pcm, b) < endTh) b--;
  b = Math.min(n, b + Math.round(RATE * 0.03));
  const out = slice(pcm, a, b);
  const m = frames(out), fade = Math.min(m, Math.round(RATE * 0.015));
  for (let i = 0; i < fade; i++) { const g = i / fade; out[(m - 1 - i) * 2] *= g; out[(m - 1 - i) * 2 + 1] *= g; }
  const gain = Math.min(undb(-1) / Math.max(1e-6, peak(out)), undb(-14) / Math.max(1e-6, rms(out)));
  return scale(out, gain);
}

/** 找循環的切點：在最後 12 秒裡找 T，讓 A[T-X:T] 的起音曲線和 A[0:X] 的相關最高（10ms 一格）。 */
function alignedCut(pcm, n, X) {
  const hop = Math.round(RATE * 0.01);
  const env = [];
  for (let i = 0; i + hop <= n; i += hop) { let s = 0; for (let k = i; k < i + hop; k++) { const v = (pcm[k * 2] + pcm[k * 2 + 1]) / 2; s += v * v; } env.push(Math.log10(1e-9 + s / hop)); }
  const onset = env.map((v, k) => (k ? Math.max(0, v - env[k - 1]) : 0));
  const w = Math.floor(X / hop);
  const head = onset.slice(0, w);
  const norm = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; const d = a.map((x) => x - m); const s = Math.sqrt(d.reduce((x, y) => x + y * y, 0)) || 1; return d.map((x) => x / s); };
  const hn = norm(head);
  const last = onset.length, lo = Math.max(Math.floor(last / 2), last - Math.round(12 / 0.01));
  let best = last, bestScore = -Infinity;
  for (let t = lo; t <= last; t++) {
    const tn = norm(onset.slice(t - w, t));
    let c = 0; for (let k = 0; k < w; k++) c += hn[k] * tn[k];
    const score = c - (last - t) * 1e-4; // 一樣像時偏好留長一點
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return Math.min(n, best * hop);
}

/** 循環：去靜音與結尾淡出 → 尾巴交叉淡化進開頭 → 後面多接 2 秒開頭。回傳 { pcm, loopStart, loopEnd }。 */
function processLoop(pcm, { targetLufs, xfade, align }) {
  let n = frames(pcm);
  const win = Math.round(RATE * 0.1);
  const levels = [];
  for (let i = 0; i + win <= n; i += win) levels.push(rms(slice(pcm, i, i + win)));
  const sorted = [...levels].sort((x, y) => x - y), median = sorted[Math.floor(sorted.length / 2)] || 1e-6;
  let first = 0; while (first < levels.length && levels[first] < median * undb(-24)) first++;
  let last = levels.length - 1; while (last > first && levels[last] < median * undb(-9)) last--; // 結尾淡出／收尾的部分不要
  pcm = slice(pcm, first * win, Math.min(n, (last + 1) * win));
  n = frames(pcm);
  const X = Math.min(Math.round(RATE * xfade), Math.floor(n / 4));
  // 切點 T 對齊節拍：尾巴 A[T-X:T] 的起音位置要和開頭 A[0:X] 最像（交叉淡化時拍子疊在一起，不會「拍子錯開」）
  const T = align ? alignedCut(pcm, n, X) : n; // 環境音沒有拍子，不用對齊
  // B = A[X:T]，最後 X 個 frame 和 A[0:X] 等功率交叉淡化 → B 的結尾自然接回 B 的開頭（A[X]）
  const L = T - X;
  const B = slice(pcm, X, T);
  for (let i = 0; i < X; i++) {
    const t = i / X, gOut = Math.cos(t * Math.PI / 2), gIn = Math.sin(t * Math.PI / 2);
    const j = L - X + i; // B 裡的位置
    for (let c = 0; c < 2; c++) B[j * 2 + c] = B[j * 2 + c] * gOut + pcm[i * 2 + c] * gIn;
  }
  const head = Math.min(L, RATE * 2);
  const C = new Float32Array((L + head) * 2);
  C.set(B, 0); C.set(slice(B, 0, head), L * 2);
  const now = measureLufs(C);
  let g = now == null ? 1 : undb(targetLufs - now);
  g = Math.min(g, undb(-1.5) / Math.max(1e-6, peak(C)));
  scale(C, g);
  return { pcm: C, loopStart: 1, loopEnd: Number((1 + L / RATE).toFixed(5)) };
}

const specs = [
  ...SOUNDS.map((s) => ({ ...s, kind: s.loop ? "ambience" : "sfx" })),
  ...MUSIC.map((m) => ({ ...m, kind: "music" })),
];
const indexFile = join(OUT, "index.json");
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, "utf8")) : { items: {} };

for (const s of specs) {
  if (only && !only.includes(s.id)) continue;
  const dir = join(RAW, s.id);
  if (!existsSync(dir)) continue;
  mkdirSync(join(OUT, s.id), { recursive: true });
  const entry = { id: s.id, kind: s.kind, cue: s.cue ?? null, use: s.use, prompt: s.prompt, takes: [] };
  const old = index.items[s.id]?.takes ?? [];
  for (const f of readdirSync(dir).filter((x) => /^take_\d+\.mp3$/.test(x)).sort((x, y) => parseInt(x.slice(5)) - parseInt(y.slice(5)))) {
    const n = parseInt(f.slice(5));
    const base = join(OUT, s.id, `take_${n}`);
    const prev = old.find((t) => t.n === n);
    if (!force && prev && existsSync(base + ".ogg") && statSync(base + ".ogg").mtimeMs > statSync(join(dir, f)).mtimeMs) { entry.takes.push(prev); continue; }
    const pcm = decode(join(dir, f));
    let out, loop = null;
    if (s.kind === "sfx") out = processOneShot(pcm);
    else { const r = processLoop(pcm, s.kind === "music" ? { targetLufs: -16, xfade: 3, align: true } : { targetLufs: -24, xfade: 1.5, align: false }); out = r.pcm; loop = { loopStart: r.loopStart, loopEnd: r.loopEnd }; }
    encode(out, base, encodingFor(s));
    const t = { n, file: `takes/${s.id}/take_${n}`, seconds: Number((frames(out) / RATE).toFixed(3)), peakDb: Number(db(peak(out)).toFixed(1)), lufs: measureLufs(out), ...loop };
    entry.takes.push(t);
    console.log(`✓ ${s.id} take_${n}  ${t.seconds}s  峰值 ${t.peakDb} dBFS  ${t.lufs ?? "?"} LUFS${loop ? `  循環 ${loop.loopStart}–${loop.loopEnd}s` : ""}`);
  }
  index.items[s.id] = entry;
}
index.updated = new Date().toISOString();
writeFileSync(indexFile, JSON.stringify(index, null, 1));
console.log(`寫入 ${indexFile}`);
