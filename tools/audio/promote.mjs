// 把候選（assets/audio/takes/）放進遊戲：複製到 assets/audio/sfx/、assets/audio/music/，並寫進 sounds.json／music.json。
// 每個聲音用哪些 take：試聽頁匯出的標記（--marks 檔案）有 ✓ 的就只用那個；沒標記時，variants 的戰鬥聲全部當隨機變化（排除 ✗），
// 其他（介面、獎勵、提示）固定用第一個沒被 ✗ 的（使用者 2026-12-03：按鈕每次不一樣很怪）。
// 音樂／環境音只用一個 take（沒標記時用第一個沒被 ✗ 的），並寫入循環點 loopStart／loopEnd。
// 也會更新 assets/audio/README.md 的音效表。
// 用法：node tools/audio/promote.mjs [--marks marks.json]（marks.json＝試聽頁「複製我的選擇」的 JSON 部分）

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SOUNDS, MUSIC } from "./prompts.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const AUDIO = join(ROOT, "assets/audio");
const index = JSON.parse(readFileSync(join(AUDIO, "takes/index.json"), "utf8")).items;
const i = process.argv.indexOf("--marks");
const marks = i > 0 ? JSON.parse(readFileSync(process.argv[i + 1], "utf8").replace(/^[^{]*/, "")) : {};

const sounds = JSON.parse(readFileSync(join(AUDIO, "sounds.json"), "utf8"));
const music = JSON.parse(readFileSync(join(AUDIO, "music.json"), "utf8"));

function chosen(id, single) {
  const takes = index[id]?.takes ?? [];
  const m = marks[id] ?? {};
  if (m.pick) return takes.filter((t) => t.n === m.pick);
  let ok = takes.filter((t) => !(m.redo ?? []).includes(t.n));
  if (!ok.length && takes.length) { console.warn(`⚠ ${id}：全部被標 ✗，暫時用第一個（重做後再 promote）`); ok = takes.slice(0, 1); }
  return single ? ok.slice(0, 1) : ok;
}
function copyTake(t, dir, name) {
  mkdirSync(join(AUDIO, dir), { recursive: true });
  for (const ext of [".ogg", ".m4a"]) copyFileSync(join(AUDIO, t.file + ext), join(AUDIO, dir, name + ext));
  return `${dir}/${name}.ogg`.replace(/^music\//, "");
}

// 清掉舊的（重新放）
for (const d of ["sfx"]) if (existsSync(join(AUDIO, d))) rmSync(join(AUDIO, d), { recursive: true });
for (const f of existsSync(join(AUDIO, "music")) ? readdirSync(join(AUDIO, "music")) : []) if (/\.(ogg|m4a)$/.test(f)) rmSync(join(AUDIO, "music", f));

for (const s of SOUNDS) {
  if (!index[s.id]) continue;
  const key = s.key ?? s.id;
  const list = chosen(s.id, !!s.loop || !s.variants).map((t) => copyTake(t, "sfx", `${s.id}_${t.n}`));
  if (!list.length) continue;
  sounds[key] = s.loop ? { file: list[0], loopStart: index[s.id].takes.find((t) => list[0].endsWith(`_${t.n}.ogg`))?.loopStart, loopEnd: index[s.id].takes.find((t) => list[0].endsWith(`_${t.n}.ogg`))?.loopEnd } : (list.length === 1 ? list[0] : list);
  console.log(`音效 ${key} ← ${list.join("、")}`);
}
for (const m of MUSIC) {
  if (!index[m.id]) continue;
  const [t] = chosen(m.id, true);
  if (!t) continue;
  const file = copyTake(t, "music", `${m.id}_${t.n}`);
  music[m.id] = { file, volume: 0.8, loopStart: t.loopStart, loopEnd: t.loopEnd };
  console.log(`音樂 ${m.id} ← ${file}（循環 ${t.loopStart}–${t.loopEnd}s）`);
}
writeFileSync(join(AUDIO, "sounds.json"), JSON.stringify(sounds, null, 2) + "\n");
writeFileSync(join(AUDIO, "music.json"), JSON.stringify(music, null, 2) + "\n");

// README 的音效表（assets/audio/README.md 的 <!-- sounds:start --> 與 <!-- sounds:end --> 之間）
{
  const rows = new Map();
  for (const x of SOUNDS) { const key = x.key ?? x.id; if (sounds[key]) rows.set(key, `| \`${key}\` | ${x.use}${x.loop ? "（循環）" : ""} | ${[sounds[key]].flat().length} |`); }
  const table = ["| 鍵 | 何時播放 | 檔案數 |", "|---|---|---|", ...rows.values()].join("\n");
  const readmePath = join(AUDIO, "README.md");
  const readme = readFileSync(readmePath, "utf8");
  writeFileSync(readmePath, readme.replace(/<!-- sounds:start -->[\s\S]*<!-- sounds:end -->/, `<!-- sounds:start -->\n${table}\n<!-- sounds:end -->`));
}
