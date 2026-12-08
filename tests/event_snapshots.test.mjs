// 事件的輸出快照（tests/event_snapshots.mjs）跟凍結的基準比：畫面的事件特效對每個事件做的事（播的特效＋震動、閃光、標記…）、
// 音效對照表對每個事件回傳的聲音清單，一項都不能變。架構整理第 3 輪（事件目錄，docs/arch/R3_EVENT_CATALOG.md）靠它證明「看得到、聽得到的沒變」。
// 紅燈時：訊息列出哪幾個鍵（情境）變了，鍵的內容照事件名稱分。這一輪不該重寫基準；畫面或聲音本來就該變的票才用
// node tests/event_snapshots.mjs --write 重寫，並在票上列出差異。
import fs from "node:fs";
import { buildAllSnapshots, FEEDBACK_URL, SOUND_URL } from "./event_snapshots.mjs";
import { diffSnapshot } from "./fx_snapshot.mjs";

// 畫面事件特效裡「純轉發」的分支（2026-12-08 數的 25 個；#26 要把它們改成預設查表）：每一個都要真的經過分派、而且播出特效，
// 不然刪掉分支之後快照照樣是綠的（證明是空的）。#26 之後它們沒有專屬分支了，這條照樣要成立（預設查表要播出同一份配方）。
const FORWARDING = ["block", "windTrail", "shield", "smallSoul.hit", "ink.volley", "boss.jump", "enemy.whirl", "enemy.rush", "enemy.land", "enemy.stalk", "enemy.summon", "lava.breath",
  "spin.end", "summon.spawn", "hero.spawn", "exp.gain", "gold.gain", "dust.gain", "rmm.stardust", "rmm.ambushShot", "rmm.hunterArrive", "orb.expire", "hero.bossHeal", "orb.pickup", "bomb.throw"];

const report = (what, diff) => `${what}跟基準不一樣（${diff.length} 個鍵）：\n    ${diff.slice(0, 12).join("\n    ")}${diff.length > 12 ? `\n    …還有 ${diff.length - 12} 個` : ""}`;

export default {
  async "畫面：事件特效對每個事件做的事跟基準完全一樣（播的特效、震動、閃光、光源、標記、預警、傷害數字…）"(t) {
    const diff = diffSnapshot(JSON.parse(fs.readFileSync(FEEDBACK_URL, "utf8")), (await buildAllSnapshots()).feedback);
    t.ok(!diff.length, report("畫面的事件輸出", diff));
  },

  async "聲音：音效對照表對每個事件回傳的聲音清單跟基準完全一樣"(t) {
    const diff = diffSnapshot(JSON.parse(fs.readFileSync(SOUND_URL, "utf8")), (await buildAllSnapshots()).sound);
    t.ok(!diff.length, report("聲音的事件輸出", diff));
  },

  async "涵蓋：純轉發的 25 個事件每一個都經過分派、播出特效；分派過程沒有出錯"(t) {
    const { feedback } = await buildAllSnapshots();
    const fxCount = {}, errors = [];
    for (const [key, byKind] of feedback.entries) for (const [kind, { ops }] of Object.entries(byKind)) for (const [op, n] of Object.entries(ops)) {
      if (op.startsWith("fx ")) fxCount[kind] = (fxCount[kind] ?? 0) + n;
      if (op.startsWith("error ")) errors.push(`${key} ${kind}：${op}`);
    }
    const missing = FORWARDING.filter((n) => !fxCount[n]);
    t.ok(!missing.length, `這些事件在快照裡沒有播出任何特效（要補樣本：tests/event_snapshots/samples.json）：${missing.join(", ")}`);
    t.ok(!errors.length, `分派樣本時出錯：\n    ${errors.slice(0, 10).join("\n    ")}`);
  },
};
