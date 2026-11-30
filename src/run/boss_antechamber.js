// 首領前廳（規格：首領房場景裡英雄出生的入口區；熔脊／風桅／靛痕走進 Boss Room Entry 觸發區 → DewBossRoomEntry 演出＋傳送到場地，
// 寂鐘原踩傳送祭壇，森林／礦潮／霜燧沿走道走進首領區段；佈局 "room.<首領房號>a" 見 docs/ROOM_LAYOUTS.md「首領前廳」）。
// 流程：進首領節點 → 先建前廳 world（沒有戰鬥、出口一直開著）→ 英雄走進前廳出口的觸發圈 → 記下 run.roomEntry.anteDone 並存檔 → 換成首領房 world。
// 不重跑 enterNode（獵人不推進、房間種子不變）；續玩時 anteDone 已記就直接進首領房。測試控制台 fight、特殊首領、已清的首領房、樞光庭都不經過前廳。
// 呼叫者：session.js（buildWorld 包 roomSetup 的結果、afterStep 偵測走進觸發圈）。

import { dist } from "../sim/geometry.js";

/** 這次進房要不要先走前廳。 */
export function needsAntechamber(content, run) {
  const entry = run.roomEntry;
  if (!entry || entry.anteDone || entry.devFight || run.phase !== "room") return false;
  const node = run.map.nodes[entry.nodeIndex];
  if (node?.type !== "boss" || run.cleared.includes(node.index) || !content.has(node.roomId)) return false;
  const p = content.get(node.roomId).params;
  return !!p.antechamber && !p.specialBoss && content.has(p.antechamber);
}

/** roomSetup 的結果 → 前廳的房間設定（需要前廳時；否則原樣回傳）。 */
export function withAntechamber(content, run, setup) {
  if (!needsAntechamber(content, run)) return setup;
  const node = run.map.nodes[run.roomEntry.nodeIndex];
  return {
    ...setup,
    roomId: content.get(node.roomId).params.antechamber,
    nodeType: "antechamber", // 非戰鬥：一進來就「已清」、出口開著（world.js createWorld）
    encounter: { kind: "none", scale: setup.encounter?.scale ?? { hp: 1, damage: 1 } },
    mods: [], props: [], mirage: null,
  };
}

/** 英雄走進前廳出口的觸發圈（佈局 exits[0].r，比出口按 F 的 1.8 格大，所以不會按到「離開」）。 */
export function antechamberReached(world) {
  if (world.nodeType !== "antechamber" || !world.hero?.alive || !world.room.exitAt) return false;
  const r = world.room.layout?.exits?.[0]?.r ?? 3;
  return dist(world.hero.x, world.hero.y, world.room.exitAt.x, world.room.exitAt.y) <= r;
}

/** 前廳走完：記在這次進房（存檔後重新整理直接進首領房）。 */
export function finishAntechamber(run) {
  if (run.roomEntry) run.roomEntry.anteDone = true;
}
