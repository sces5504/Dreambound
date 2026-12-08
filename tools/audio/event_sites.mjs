// 掃描「每個事件在哪裡發出」與「每個介面音在哪裡呼叫」，產生：
//   src/audio/event_sites.js（給試聽頁的事件對照分頁）、docs/AUDIO.md（人看的總表：事件 → 播什麼 → 條件 → 發出位置）。
// 用法：node tools/audio/event_sites.mjs（改了模擬的事件、event_sounds.js 或介面音之後重跑；tests/audio_events.test.mjs 會檢查有沒有過期）。

import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { EVENT_SOUNDS } from "../../src/audio/event_sounds.js";
import { MATERIALS, ENEMY_MATERIAL } from "../../src/audio/materials.js";
import { eventInfo, COMPUTED } from "../../src/sim/event_catalog.js";
import { scanEmitSites } from "../event_scan.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : []; });

/**
 * 事件名稱 → ["檔案:行", …]（src/sim、src/run 裡的 emit(...)；以事件目錄 src/sim/event_catalog.js 為準）。
 * 字面名稱照原始碼掃位置（tools/event_scan.mjs，可以跨行）；名稱是算出來的位置，用目錄的 COMPUTED 登記它會產生哪些名稱。
 * 原始碼裡有目錄沒有的名稱、或算出來的位置沒登記：丟錯（先到目錄登記）。
 */
export function scanEmits() {
  const scan = scanEmitSites(), sites = {}, problems = [];
  for (const [name, at] of Object.entries(scan.sites)) {
    if (!eventInfo(name)) problems.push(`「${name}」（${at[0]}）不在事件目錄`);
    sites[name] = [...at];
  }
  for (const c of scan.computed) {
    const entry = COMPUTED.find((x) => x.at === c.file && x.expr === c.expr);
    if (!entry) { problems.push(`${c.file}:${c.line} 的名稱是算出來的（${c.expr}），事件目錄的 COMPUTED 沒有登記`); continue; }
    for (const name of entry.names) (sites[name] ??= []).push(`${c.file}:${c.line}`);
  }
  if (problems.length) throw new Error(`事件發出位置對不上事件目錄（src/sim/event_catalog.js）：\n  ${problems.join("\n  ")}`);
  return Object.fromEntries(Object.entries(sites).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** 介面音 kind → ["檔案:行", …]（audio.ui("…") 的呼叫）。 */
export function scanUi() {
  const sites = {};
  for (const file of [...walk(join(ROOT, "src/ui")), join(ROOT, "src/main.js")]) {
    readFileSync(file, "utf8").split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/audio\.ui\(\s*(?:r\?\.ok \? )?"(\w+)"(?:\s*:\s*"(\w+)")?/g)) for (const k of [m[1], m[2]].filter(Boolean)) (sites[k] ??= []).push(`${relative(ROOT, file)}:${i + 1}`);
    });
  }
  return sites;
}

// 直接執行才寫檔（測試只 import 掃描函式）
if (process.argv[1] === fileURLToPath(import.meta.url)) main();

function main() {
  const emits = scanEmits();
  const ui = scanUi();
  writeFileSync(join(ROOT, "src/audio/event_sites.js"),
    "// 自動產生（node tools/audio/event_sites.mjs）：每個模擬事件在哪個檔案哪一行發出、每個介面音在哪裡呼叫。不要手改。\n" +
    "// 呼叫者：demos/audio_preview（事件對照分頁）、tests/audio_events.test.mjs（檢查有沒有過期）。\n" +
    `export const EVENT_SITES = ${JSON.stringify(emits, null, 1)};\n\nexport const UI_SITES = ${JSON.stringify(ui, null, 1)};\n`);
  
  // ── docs/AUDIO.md ──
  const rows = EVENT_SOUNDS.map((r) => `| \`${r.event}\` | ${r.silent ? "（刻意安靜）" : (r.keys ?? []).map((k) => `\`${k}\``).join(" ")} | ${(r.silent ?? r.when ?? "").replace(/\|/g, "／")} | ${(emits[r.event] ?? ["（目前沒有 emit）"]).slice(0, 6).join("<br>")}${(emits[r.event]?.length ?? 0) > 6 ? `<br>…共 ${emits[r.event].length} 處` : ""} |`);
  const known = new Set(EVENT_SOUNDS.map((r) => r.event));
  const unmapped = Object.keys(emits).filter((k) => !known.has(k)).sort();
  const byMat = MATERIALS.map((m) => `| \`${m}\` | ${Object.entries(ENEMY_MATERIAL).filter(([, v]) => v === m).map(([k]) => k.replace("enemy.", "")).join("、")} |`);
  const uiRows = Object.entries(ui).sort().map(([k, s]) => `| \`${k}\` | \`ui_${k}\` | ${s.join("<br>")} |`);
  writeFileSync(join(ROOT, "docs/AUDIO.md"), `# 音效與音樂：每個聲音在哪裡觸發（自動產生，不要手改）
  
  產生：\`node tools/audio/event_sites.mjs\`。對照表本體：\`src/audio/event_sounds.js\`；肉質：\`src/audio/materials.js\`；引擎：\`src/audio/sfx.js\`（混音 \`mixer.js\`）。
  試聽：\`npm start\` → \`/demos/audio_preview/\`（「事件對照」分頁同這張表，可直接播）。音檔製作：\`tools/audio/\`（ElevenLabs；提示詞 \`prompts.mjs\`）。
  
  ## 聲音怎麼進遊戲（全部唯讀，不影響玩法）
  
  | 掛點 | 誰呼叫 | 做什麼 |
  |---|---|---|
  | \`audio.handleEvents(events, world)\` | \`src/main.js\`（每個 tick 的模擬事件；多人客端用 asLocal 讓 world.hero＝本機玩家） | 查下表播聲音；節流、同時發聲上限 24、依距離左右 |
  | \`audio.ui(kind)\` | \`src/ui/*\`（見最後一節） | 介面音，固定一個檔案、不變音高 |
  | \`audio.update({ view, session, paused })\` | \`src/main.js\` 每幀 | 區域環境音：只在遊戲房間、沒暫停時；標題／大廳／地圖安靜 |
  | \`audio.dismantleHold(p)\` | \`src/main.js\` 每幀 | 按住 G 分解的循環聲，放開就停 |
  | \`audio.playMusic(slot)\` | \`src/main.js\` 每幀（\`pickMusicSlot\`） | 背景音樂（\`assets/audio/music.json\`），同一首不重頭、換曲淡入淡出 |
  | \`audio.prepare()\`／\`unlock()\` | 讀取畫面結束／第一次點擊或按鍵 | 瀏覽器規定點過才能發聲：讀取畫面停在「點一下或按任意鍵進入」 |
  
  ## 模擬事件 → 聲音（${EVENT_SOUNDS.length} 個事件）
  
  | 事件 | 播什麼（sounds.json 的鍵） | 條件／節流 | 發出位置 |
  |---|---|---|---|
  ${rows.join("\n")}
  
  ${unmapped.length ? `### 有 emit 但對照表沒列的事件（＝安靜；要聲音就加進 event_sounds.js）\n\n${unmapped.map((k) => `- \`${k}\`：${emits[k].slice(0, 3).join("、")}`).join("\n")}\n` : "所有 emit 的事件都在對照表裡（有聲音或刻意安靜）。\n"}
  ## 敵人的肉質（受擊 \`hit_<材質>\`、死亡 \`death_<材質>\`）
  
  | 材質 | 敵人 |
  |---|---|
  ${byMat.join("\n")}
  
  沒列到的敵人與英雄召喚物＝\`flesh\`。
  
  ## 介面音 → 呼叫位置
  
  | kind | 音效鍵 | 呼叫位置 |
  |---|---|---|
  ${uiRows.join("\n")}
  `);
  console.log(`事件 ${Object.keys(emits).length} 種（對照表沒列：${unmapped.length}）、介面音 ${Object.keys(ui).length} 種 → src/audio/event_sites.js、docs/AUDIO.md`);
  if (unmapped.length) console.log("沒列：", unmapped.join(", "));
}
