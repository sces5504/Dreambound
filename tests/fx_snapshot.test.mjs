// 特效的解析結果快照（tests/fx_snapshot.mjs）跟凍結的基準比：播放器最後交給特效庫的名稱、位置、選項、倍率、角度一項都不能變。
// 架構整理第 2 輪（docs/arch/R2_FX_FACTS.md）靠它證明「沒被點名的招式畫面沒變」。
// 紅燈時：訊息會列出是哪幾個鍵變了。畫面本來就該變的票（修大小）確認差異正好是點名的項目後，用 node tests/fx_snapshot.mjs --write 重寫基準。
import fs from "node:fs";
import { diffSnapshot, allRecipeLists, BASELINE_URL } from "./fx_snapshot.mjs";
import { buildAllSnapshots } from "./event_snapshots.mjs";

// 跟事件的輸出快照（tests/event_snapshots.test.mjs）共用同一次執行：施放、精華、敵人那三部分的事件只跑一次
const snapshot = async () => (await buildAllSnapshots()).fx;

export default {
  async "解析結果跟基準完全一樣（每一筆配方項目、投射物本體、真的施放每個記憶與精華、每隻敵人）"(t) {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_URL, "utf8"));
    const diff = diffSnapshot(baseline, await snapshot());
    t.ok(!diff.length, `特效的解析結果跟基準不一樣（${diff.length} 個鍵）：\n    ${diff.slice(0, 15).join("\n    ")}${diff.length > 15 ? `\n    …還有 ${diff.length - 15} 個` : ""}`);
  },

  async "每一筆配方項目都錄到了：非本體的每一筆有自己的鍵而且至少一種形狀播得出來，投射物本體的每一份清單都播過"(t) {
    const { entries } = await snapshot();
    const lists = allRecipeLists(), isBody = (path) => /\/(proj|body)$/.test(path) && !/\/proj\/[^/]+\/(hit|fizzle)$/.test(path);
    let items = 0;
    for (const { path, list } of lists.filter((l) => !isBody(l.path))) list.forEach((it, i) => {
      if (!it?.fx) return;
      items++;
      const got = entries.get(`recipe:${path}#${i}:${it.fx}`);
      t.ok(got && Object.values(got).some((records) => records.length), `${path}#${i}（${it.fx}）在每一種形狀下都沒播出來`);
    });
    const bodyNames = new Set([...entries].filter(([k]) => k.startsWith("body:")).map(([, records]) => records.map((r) => r.fx).join("+")));
    for (const { path, list } of lists.filter((l) => isBody(l.path))) t.ok(bodyNames.has(list.map((it) => it.fx).join("+")), `投射物本體 ${path} 沒有被播到`);
    t.ok(items > 850, `非本體的配方項目只有 ${items} 筆（2026-12-08 是 906 筆）`);
  },
};
