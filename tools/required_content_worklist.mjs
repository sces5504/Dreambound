// 必做記憶／精粹（規格包 REQUIRED_CONTENT_CHECKLIST，178 項）的對照工作表：規格 ID → 本作定義、內容檔、處理器檔、規格文件路徑。
// 用法：node tools/required_content_worklist.mjs [規格包路徑]  → 輸出 docs/required_content_worklist.json
// 給逐項核對規格的人（或代理）用；不在遊戲執行時載入。
import fs from "node:fs";
import { execSync } from "node:child_process";
import { createContent } from "../src/content/index.js";
import { t } from "../src/content/locale.js";

const PACK = process.argv[2] ?? "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack";
const man = JSON.parse(fs.readFileSync(`${PACK}/portable/required_content_manifest.json`, "utf8"));
const inv = JSON.parse(fs.readFileSync(`${PACK}/portable/required_content_reuse_inventory.json`, "utf8"));
const res = JSON.parse(fs.readFileSync(`${PACK}/provenance/required_content_resource_index.json`, "utf8"));
const content = createContent();
const defs = [...content.all("skill"), ...content.all("essence")];
const bySource = new Map(defs.filter((d) => d.sourceRef).map((d) => [d.sourceRef, d]));
const grep = (pat, dirs) => { try { return execSync(`grep -rlF -- '${pat}' ${dirs}`, { encoding: "utf8" }).trim().split("\n").filter(Boolean); } catch { return []; } };

const out = [];
for (const it of man.items) {
  const d = bySource.get(it.id);
  const invItem = inv.items.find((x) => x.id === it.id);
  const resources = {};
  for (const [kind, keys] of Object.entries(invItem?.resources ?? {})) resources[kind] = keys.map((k) => res[k] ?? k);
  // 內容檔：定義 id 出現、且 sourceRef 也出現的那個檔
  let contentFiles = d ? grep(`"${d.id}"`, "src/content").filter((f) => fs.readFileSync(f, "utf8").includes(`"${it.id}"`)) : [];
  if (d && !contentFiles.length) contentFiles = grep(`"${it.id}"`, "src/content").filter((f) => fs.readFileSync(f, "utf8").includes(`"${d.id.split(".")[1]}"`)); // 用輔助函式建的定義只寫短名
  let simFiles = d ? grep(`${d.behavior}`, "src/sim").filter((f) => new RegExp(`\\b${d.behavior}\\b\\s*[:(]|"${d.behavior}"`).test(fs.readFileSync(f, "utf8"))) : [];
  if (d && !simFiles.length) simFiles = grep(d.behavior.replace(/^ep/, ""), "src/sim"); // 史詩記憶的處理器名稱用輔助函式加前綴
  out.push({
    specId: it.id, specName: it.name, category: it.category, storyHero: it.storyAssociatedHero ?? null,
    gameId: d?.id ?? null, gameName: d ? t(d.nameKey) : null, rarity: d?.rarity ?? null, behavior: d?.behavior ?? null, slot: d?.slot ?? null,
    contentFiles, simFiles, resources,
  });
}
fs.writeFileSync("docs/required_content_worklist.json", JSON.stringify({ pack: PACK, generated: new Date().toISOString().slice(0, 10), items: out }, null, 1));
const byFile = {};
for (const o of out) for (const f of o.contentFiles.length ? o.contentFiles : ["(沒找到)"]) (byFile[f] ??= []).push(o.specId);
for (const [f, ids] of Object.entries(byFile)) console.log(f, ids.length);
console.log("名稱不同：", out.filter((o) => o.gameName !== o.specName).map((o) => `${o.specId} 規格「${o.specName}」本作「${o.gameName}」`).join("\n"));
