// 測試用驅動：用 session（和瀏覽器同一份流程程式）跑整局。
//   recordRun()  — 機器人玩，同時錄下「腳本」（選角與起始技能、選路、每 tick 命令；撿取／放槽都在命令裡）
//   replayRun()  — 照腳本重播（不用機器人），產出同樣格式的摘要以便比對
// 摘要包含：房間順序、關鍵戰鬥事件、最終存檔。

import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, SAVE_KEY } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";
import { chooseNextNode } from "../src/bot/route.js";
import { hashSeed } from "../src/sim/rng.js";
import { encodeCommand, decodeCommand } from "../src/run/commands.js";

const KEY_EVENTS = new Set([
  "room.enter", "door.seal", "wave.start", "spawn", "death", "room.clear", "exit.open",
  "boss.intro", "boss.phase", "hero.death", "parry", "stagger", "vanguard.finish",
  "shrine.appear", "shrine.use", "item.drop", "item.pickup", "item.dismantle", "loadout.change", "miniboss.spawn",
]);

/** 命令序列壓縮：只記「跟上一個不同」的 tick。 */
const encode = (cmd) => JSON.stringify(encodeCommand(cmd));

function attachLogger(world, sink) {
  world.eventLog = [];
  sink.worlds.push(world);
}

export function summarizeEvents(world) {
  const counts = {};
  let hitTotal = 0;
  const key = [];
  for (const e of world.eventLog) {
    counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    if (e.kind === "hit") hitTotal += e.amount;
    if (KEY_EVENTS.has(e.kind)) key.push(`${e.tick}:${e.kind}${e.contentId ? ":" + e.contentId : ""}`);
  }
  return { roomId: world.roomId, ticks: world.tick, counts, hitTotal, key, rngDraws: world.rng.draws, rngState: world.rng.s.join(",") };
}

/**
 * 依策略玩完整局並錄腳本。
 * picks：起始技能 { q, r, identity }（角色 slots 候選）；policy: { pathChoice(index list, run), maxRoomTicks }
 */
export function recordRun({ seed = 16, heroId = "hero.verdedge", picks = {}, difficulty = "normal", policy = {}, content = createContent(), storage = createRecordingStorage(), botOptions = {}, stopAfterRooms = Infinity, zonePlan = null } = {}) {
  const sink = { worlds: [] };
  const session = createSession({ content, storage, onWorldCreated: (w) => attachLogger(w, sink) });
  const script = { seed, heroId, picks, difficulty, steps: [] };
  session.newRun({ seed, heroId, picks, difficulty });
  if (zonePlan) session.run.zonePlan = zonePlan; // 測試可以固定區域路線（例：只打暮穗林，驗證勝利流程）
  let rooms = 0;
  const maxRoomTicks = policy.maxRoomTicks ?? 60 * 60 * 6;

  while (session.view !== "results" && rooms < stopAfterRooms) {
    if (session.view === "map") {
      const choices = session.run.map.nodes[session.run.currentNode].edges;
      const pick = policy.pathChoice ? policy.pathChoice(choices, session.run) : chooseNextNode(session.run, { targetRooms: policy.targetRooms ?? 7 });
      script.steps.push({ type: "node", index: pick });
      session.chooseNode(pick);
      rooms++;
      continue;
    }
    if (session.view === "room") {
      const frames = [];
      let last = "";
      let t = 0;
      while (session.view === "room" && t < maxRoomTicks) {
        const cmd = autopilot(session.world, botOptions);
        const enc = encode(cmd);
        if (enc !== last) { frames.push([t, ...encodeCommand(cmd)]); last = enc; }
        session.step(cmd);
        t++;
      }
      script.steps.push({ type: "room", ticks: t, frames });
      if (t >= maxRoomTicks) throw new Error(`房間超時：${session.world?.roomId}（機器人卡住？）`);
      continue;
    }
    throw new Error(`未預期的 view：${session.view}`);
  }
  return { script, session, storage, summary: summarizeRun(session, storage, sink) };
}

/**
 * 照腳本重播。可傳入不同 content（例如只加資料的新精華）或 storage。
 * refreshes：在指定步驟「重新整理網頁」（用同一份儲存開新 session 讀檔續玩）：
 *   { stepIndex }          在該步驟開始前重新整理（應是選路步驟＝安全節點）
 *   { stepIndex, atTick }  在該房間步驟打到第 atTick 個 tick 時重新整理（遭遇中重開），
 *                          讀檔後從進房節點重打整個房間。
 */
export function replayRun(script, { content = createContent(), storage = createRecordingStorage(), refreshes = [] } = {}) {
  const sink = { worlds: [] };
  const open = () => createSession({ content, storage, onWorldCreated: (w) => attachLogger(w, sink) });
  let session = open();
  session.newRun({ seed: script.seed, heroId: script.heroId, picks: script.picks, difficulty: script.difficulty });
  const refresh = () => {
    if (session.world) session.world.aborted = true;
    session = open();
    const r = session.continueRun();
    if (!r.ok) throw new Error(`讀檔失敗：${r.error}`);
  };
  script.steps.forEach((step, i) => {
    for (const rf of refreshes.filter((x) => x.stepIndex === i)) {
      if (rf.atTick === undefined) refresh();
      else {
        playFrames(session, step, rf.atTick);
        refresh();
      }
    }
    if (step.type === "node") session.chooseNode(step.index);
    else if (step.type === "room") playFrames(session, step);
  });
  return { session, storage, summary: summarizeRun(session, storage, sink) };
}

/**
 * 播放一個房間步驟的命令。step.ops（可選）：[[tick, 編輯操作]]，在該 tick 前套用 session.edit。
 * onTick（可選）：每個 tick 走完後呼叫 onTick(session, world)（world＝這個 tick 開始時的房間）——逐 tick 基準用（tests/sp_trace.mjs）。
 */
export function playFrames(session, step, upTo = step.ticks, onTick = null) {
  let fi = 0, oi = 0, cmd = null;
  const ops = step.ops ?? [];
  for (let t = 0; t < upTo; t++) {
    while (fi < step.frames.length && step.frames[fi][0] <= t) cmd = decodeCommand(step.frames[fi++].slice(1));
    while (oi < ops.length && ops[oi][0] <= t) session.edit(ops[oi++][1]);
    const world = session.world;
    session.step(cmd);
    if (onTick) onTick(session, world);
  }
}

export function summarizeRun(session, storage, sink) {
  const rooms = sink.worlds.filter((w) => !w.aborted).map(summarizeEvents);
  const finalSave = storage.getItem(SAVE_KEY);
  return {
    view: session.view,
    roomOrder: rooms.map((r) => r.roomId),
    rooms,
    flow: session.log.filter((l) => l.type !== "continue" && l.type !== "newRun"),
    saveHashes: storage.history ?? [],
    lastSave: storage.lastSave ?? null,
    finalSave,
    finalSaveHash: hashSeed(finalSave ?? "none"),
    result: session.run?.result ?? null,
  };
}

/** 會記錄每次續玩存檔內容雜湊的記憶體儲存（比對「每個安全節點的存檔」用）。 */
export function createRecordingStorage() {
  const inner = createMemoryStorage();
  const rec = {
    history: [],
    lastSave: null,
    getItem: inner.getItem,
    removeItem: inner.removeItem,
    setItem(k, v) {
      inner.setItem(k, v);
      if (k === SAVE_KEY) {
        const run = JSON.parse(v).run; // 去掉 saveIndex（讀檔後計數會重設），只比對 run 內容
        const body = JSON.stringify(run);
        rec.history.push(hashSeed(body));
        rec.lastSave = run;
      }
    },
  };
  return rec;
}
