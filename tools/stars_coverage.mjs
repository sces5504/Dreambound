// 產生 305 顆星的覆蓋盤點表 → docs/batches/stars_coverage.md（補充規格包 ACCEPTANCE.md 第 1 條：逐項記錄）。
// 讀：補充包 data/stars.json（規格 id ↔ 本作 id）、本作內容、docs/batches/star_audit/*.md（改之前的稽核結果）、tests/*.mjs（哪些測試指名這顆星）。
// 用法：node tools/stars_coverage.mjs（改了星座或測試後重跑）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createContent } from "../src/content/index.js";
import { t } from "../src/content/locale.js";
import { REMOVED_CONTENT } from "../src/content/removed.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SUP = process.env.STAR_SUPPLEMENT ?? "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/star_spec_supplement_2026-12-04 2";
const AUD = path.join(ROOT, "docs/batches/star_audit");
const OUT = path.join(ROOT, "docs/batches/stars_coverage.md");

const c = createContent();
const spec = JSON.parse(fs.readFileSync(`${SUP}/data/stars.json`, "utf8")).stars;

// 稽核標記：每份報告的「### star.#### 本作id — 標記」
const tags = {};
for (const f of fs.readdirSync(AUD).filter((x) => x.endsWith(".md"))) {
  for (const line of fs.readFileSync(path.join(AUD, f), "utf8").split("\n")) {
    const m = line.match(/^### (star\.\d{4}) \S+ — (.+)$/);
    if (m) tags[m[1]] = m[2].replace(/\(.*?\)/g, "").replace(/\s*\|\s*/g, "／").trim();
  }
}

// 每顆星被哪些測試檔指名（本作 id 原字出現）
const testDir = path.join(ROOT, "tests");
const testFiles = fs.readdirSync(testDir).filter((x) => x.endsWith(".test.mjs")).map((f) => [f, fs.readFileSync(path.join(testDir, f), "utf8")]);
const testsOf = (rid) => {
  const re = new RegExp(`["'\`]${rid.replace(/\./g, "\\.")}["'\`]`);
  return testFiles.filter(([, src]) => re.test(src)).map(([f]) => f.replace(/\.test\.mjs$/, ""));
};

const n = (id) => Number(id.slice(5));
const group = (i) => (i <= 63 ? "通用" : i <= 118 ? "伊芮／葉縫" : i <= 172 ? "寒鑄／鉚影" : i <= 221 ? "燧痕／霧刃" : i <= 276 ? "苔語／燼砧" : "星屑");

// 沒有完全照規格的（使用者要決定、使用者規則優先、或規格沒寫清楚而自行決定）
const NOTE = {
  "star.0037": "已刪除（使用者 2026-12-04；src/content/removed.js）",
  "star.0048": "部分：暈眩＋擊退的範圍用 4 格（規格包沒寫碰撞範圍，假設）",
  "star.0058": "未改：規格程式碼乘 1.0（沒效果）、說明寫 +100%；現在照說明 → 使用者決定",
  "star.0070": "未改：圈外治療也給召喚物（先前的設計）→ 使用者決定",
  "star.0076": "部分：「在戰鬥中」在施放時檢查（規格在迴避當下；只差迴避後才出現敵人的情況）",
  "star.0083": "部分：每位玩家各自上限、再訪同一位商人照算已做；持續傷害等不觸發攻擊效果的傷害不算（規格算所有傷害）",
  "star.0094": "部分：機率、不造成傷害、觸發攻擊效果已做；箭用「距離 ÷ 速度 20」的延遲表示，沒有真的飛行物（不被牆擋、沒有彎曲）",
  "star.0095": "部分：層數在每次重建英雄（進房、換配裝）時歸零（規格整局保留）",
  "star.0096": "部分：每個記憶都要射程內有敵人才自動放（本作記憶沒有施放方式資料）；讀不到射程用 6 格",
  "star.0098": "部分：多 4 發已做；蓄力時不能移動略過（使用者規則：招式不影響移動）",
  "star.0133": "需求維持 50（使用者例外）",
  "star.0155": "部分：波的削弱、架式期間迴避充能與急速、擊敗首領永久加急速已做；規格另外恢復普攻的射程檢查，沒做",
  "star.0163": "部分：蓄力減速、斬後減速略過（使用者規則：招式不影響移動）",
  "star.0178": "已刪除（使用者 2026-12-04；src/content/removed.js）",
  "star.0216": "未改：商人的貓（先前的設計）→ 使用者決定",
  "star.0249": "部分：只看燃燒狀態；規格還算營火與熔岩（本作場景沒有對應物件）",
  "star.0253": "部分：即時換算已做；不乘「額外攻擊力%」（本作沒有這個屬性）",
  "star.0255": "部分：延長沒有上限（規格是否限在最長時間內不確定）",
  "star.0260": "已補正（蓄力時不加護甲；能移動是使用者規則，全部角色都一樣）",
  "star.0264": "部分：「每 4 擊起點 +1」照混沌祭壇的顯示解讀成每 3 擊一次強化擊",
  "star.0266": "部分：指定地點施放與兩種減冷卻已做；減冷卻在場地結束時一次扣（終極技鎖住期間扣不了；規格在開場與爆炸當下）",
  "star.0282": "部分：即時換算已做；不乘「額外法力%」（本作沒有這個屬性）",
  "star.0296": "部分：拉向中心已做；擊飛用暈眩代替（本作沒有擊飛狀態）",
  "star.0140": "已補正（觸發改成「你給出護盾」；目前只有給自己的護盾會觸發，沒有技能把護盾給隊友）",
  "star.0144": "已補正（放大「你給出的護盾」；給隊友的部分同 0140）",
};

const rows = spec.map((s) => {
  const def = c.has(s.runtimeId) ? c.get(s.runtimeId) : null;
  const tag = tags[s.id] ?? "?";
  const status = NOTE[s.id] ?? (/^OK/.test(tag) ? "沿用（核對一致）" : "已補正");
  const tests = testsOf(s.runtimeId);
  return `| ${s.id} | ${s.runtimeId} | ${def ? t(def.nameKey) : REMOVED_CONTENT.has(s.runtimeId) ? "（已刪除）" : "（缺）"} | ${group(n(s.id))} | ${def?.behavior ?? ""} | ${tag} | ${status} | ${tests.length ? tests.join("、") : "—"} |`;
});
const tested = rows.filter((r) => !r.endsWith("| — |")).length;

const out = `# 星座覆蓋盤點（305 顆；2026-12-04 照補充規格包）

由 \`node tools/stars_coverage.mjs\` 產生，不要手改。
補充包：\`${SUP}\`（ACCEPTANCE.md 第 1 條：逐項記錄）。
「稽核」＝改之前跟規格比對的結果（OK／VALUE 數值／BEHAVIOR 行為／MISSING 缺／TEXT 說明），報告在 docs/batches/star_audit/；「狀態」＝現在。
「測試」＝指名這顆星的測試檔（${tested}／305 顆有）；「—」＝沒有單獨指名，只有全部星座共用的檢查（tests/stars.test.mjs：305 顆都收錄、處理器存在、每級說明填得出數值、每位角色帶滿能用的星打 15 秒不出錯）。
處理器所在：src/sim/stars.js、src/sim/batches/stars_more.js（＋_kit、_skill、_bismuth）、各角色技能檔的 params.star 掛點、run 層 src/run/star_effects.js。
滿級取值：資料的 values 最後一格＝補充包 maxValues（不另外升級、解鎖、購買）。

| 規格 | 本作 id | 名稱 | 組 | 處理器 | 稽核 | 狀態 | 測試 |
|---|---|---|---|---|---|---|---|
${rows.join("\n")}
`;
fs.writeFileSync(OUT, out);
const missing = rows.filter((r) => r.includes("（缺）") || r.includes("| ? |")).length;
console.log(`${rows.length} 列、缺定義或稽核 ${missing}、有測試 ${tested}`);
