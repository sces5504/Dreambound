// 用 ElevenLabs 生成音效／音樂的候選版本（原始 mp3）→ assets/audio/_raw/<id>/take_<n>.mp3（不進 git）。
// 每個 take 旁邊存 take_<n>.json（提示詞、參數、花費），可重做；已經有的 take 不重生（省點數）。
// 用法：node tools/audio/generate.mjs [--only id1,id2] [--set slice] [--takes 3] [--dry]
// 接著跑 node tools/audio/process.mjs 把原始檔處理成試聽用的候選（assets/audio/takes/）。提示詞在 tools/audio/prompts.mjs。

import { mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SOUNDS, MUSIC } from "./prompts.mjs";
import { soundEffect, music } from "./elevenlabs.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const RAW_DIR = join(ROOT, "assets/audio/_raw");
const LEDGER = join(RAW_DIR, "ledger.json");

const arg = (name) => { const i = process.argv.indexOf("--" + name); return i < 0 ? null : process.argv[i + 1] ?? true; };
const only = arg("only") ? String(arg("only")).split(",") : null;
const set = arg("set");
const takesOverride = arg("takes") ? Number(arg("takes")) : null;
const dry = process.argv.includes("--dry");

const all = [...SOUNDS.map((s) => ({ ...s, kind: "sfx" })), ...MUSIC.map((m) => ({ ...m, kind: "music" }))];
const jobs = all.filter((s) => (!only || only.includes(s.id)) && (!set || (set === "music" ? s.kind === "music" : set === "sfx" ? s.kind === "sfx" : s.sets?.includes(set))));
const rate = (j) => (j.kind === "music" ? 12.5 : 10);
const seconds = (j) => (j.kind === "music" ? j.seconds : j.duration);

mkdirSync(RAW_DIR, { recursive: true });
const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : { total: 0, calls: [] };

let planned = 0;
const todo = [];
for (const j of jobs) {
  const n = takesOverride ?? j.takes ?? (j.kind === "music" ? 1 : 3);
  for (let t = 1; t <= n; t++) {
    const file = join(RAW_DIR, j.id, `take_${t}.mp3`);
    if (existsSync(file)) continue;
    todo.push({ j, t, file });
    planned += Math.max(0.5, seconds(j)) * rate(j);
  }
}
console.log(`要生成 ${todo.length} 個 take，估計 ${Math.round(planned)} 點${dry ? "（--dry：不呼叫）" : ""}`);
if (dry) { for (const { j, t } of todo) console.log(`  ${j.id} take_${t}  ${seconds(j)}s`); process.exit(0); }

// 同時 4 個音效請求；音樂 2 個
let spent = 0;
const queue = [...todo];
async function worker() {
  while (queue.length) {
    const { j, t, file } = queue.shift();
    try {
      const r = j.kind === "music" ? await music({ prompt: j.prompt, seconds: j.seconds }) : await soundEffect({ prompt: j.prompt, duration: j.duration, influence: j.influence ?? 0.5, loop: !!j.loop });
      mkdirSync(join(RAW_DIR, j.id), { recursive: true });
      writeFileSync(file, r.bytes);
      writeFileSync(file.replace(/\.mp3$/, ".json"), JSON.stringify({ id: j.id, kind: j.kind, prompt: j.prompt, duration: seconds(j), loop: !!j.loop, influence: j.influence ?? null, cost: r.cost, songId: r.songId ?? null, at: new Date().toISOString() }, null, 1));
      spent += r.cost ?? 0;
      ledger.total += r.cost ?? 0;
      ledger.calls.push({ id: j.id, take: t, cost: r.cost });
      console.log(`✓ ${j.id} take_${t}（${r.cost ?? "?"} 點）`);
    } catch (err) { console.error(`✗ ${j.id} take_${t}: ${err.message}`); }
  }
}
const workers = jobs.some((j) => j.kind === "music") ? 2 : 4; // 音樂同時最多 2 個請求（Starter 方案的限制）
await Promise.all(Array.from({ length: workers }, worker));
writeFileSync(LEDGER, JSON.stringify(ledger, null, 1));
console.log(`這次花了約 ${Math.round(spent)} 點；累計 ${Math.round(ledger.total)} 點`);
