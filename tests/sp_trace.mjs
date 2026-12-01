// 單人逐 tick 基準的工具（多人工作的安全網，docs/MULTIPLAYER_HANDOFF.md 第 6 節 Q5）。
//   recordScenario(spec)  — 機器人照情境玩，錄下腳本（選路、每 tick 命令、測試指令）
//   traceScript(script)   — 照腳本重播，每個 tick 把「事件、亂數狀態、所有實體、英雄狀態」滾進雜湊，產出每房的摘要
// 用途：重構前後跑同一份腳本，摘要必須完全相同（＝單人行為沒被改到）。每 CHUNK 個 tick 記一次雜湊，方便找出從哪裡開始不同。
// 呼叫者：tests/sp_baseline.test.mjs（比對）、tools/freeze_sp_baseline.mjs（凍結）。情境清單在 tests/sp_scenarios.mjs。

import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { autopilot } from "../src/bot/autopilot.js";
import { chooseNextNode } from "../src/bot/route.js";
import { encodeCommand } from "../src/run/commands.js";
import { playFrames, createRecordingStorage } from "./harness.mjs";
import { SETUP_CALLS } from "./sp_scenarios.mjs";

export const CHUNK = 300; // 每 5 秒記一次雜湊

/**
 * 比對時要忽略的事件欄位。**只能放「封裝差異」**（例如多人加的 playerId），不能放任何遊戲結果；
 * 每加一個都要在 docs/PROGRESS.md 寫原因（規格 CLAUDE_COOP_HANDOFF「先凍結單人行為基準」第 2 點）。
 */
export const IGNORED_EVENT_FIELDS = new Set([]);

const eventText = (ev) => JSON.stringify(ev, (k, v) => (IGNORED_EVENT_FIELDS.has(k) ? undefined : v));

// 兩個獨立的 32 位元滾動雜湊（FNV-1a 與 djb2 變形），合起來當 64 位元用。
function roll(state, text) {
  let a = state.a, b = state.b;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = (Math.imul(b, 33) + c) >>> 0;
  }
  state.a = a; state.b = b;
}
const digestOf = (state) => state.a.toString(36) + "." + state.b.toString(36);

const isRng = (v) => v && typeof v === "object" && Array.isArray(v.s) && typeof v.draws === "number";
/** 房間裡所有亂數產生器的狀態（world.rng、world.lucidRng、world.mirage.rng…：掃第一層與第二層）。 */
function rngText(world) {
  const out = [];
  for (const k of Object.keys(world).sort()) {
    const v = world[k];
    if (isRng(v)) out.push(`${k}=${v.s.join(",")}/${v.draws}`);
    else if (v && typeof v === "object" && !Array.isArray(v) && k !== "room" && k !== "content" && k !== "hero") {
      for (const k2 of Object.keys(v)) if (isRng(v[k2])) out.push(`${k}.${k2}=${v[k2].s.join(",")}/${v[k2].draws}`);
    }
  }
  return out.join(";");
}

const num = (v) => (typeof v === "number" ? v : v === undefined || v === null ? "" : String(v));

function heroText(h) {
  const skills = Object.keys(h.skills ?? {}).sort().map((slot) => {
    const s = h.skills[slot];
    return s ? `${slot}:${s.id}:${num(s.level)}:${num(s.cooldownUntil)}:${num(s.charges)}:${num(s.rechargeAt)}` : `${slot}:-`;
  });
  const shields = (h.shields ?? []).reduce((sum, s) => sum + (s.amount ?? 0), 0);
  const statuses = JSON.stringify(h.statuses ?? null);
  return `H|${num(h.hp)}|${num(h.maxHp)}|${shields}|${num(h.level)}|${num(h.exp)}|${num(h.dir)}|${h.action?.kind ?? ""}|${statuses}|${skills.join(",")}`;
}

/** 一個 tick 的全部可比對內容 → 滾進這個房間的雜湊。 */
function traceTick(world, room) {
  const log = world.eventLog;
  const parts = [`T${world.tick}`];
  for (; room.cursor < log.length; room.cursor++) parts.push(eventText(log[room.cursor]));
  parts.push(rngText(world));
  for (const e of world.entities) parts.push(`${e.id},${e.type},${e.contentId ?? ""},${num(e.x)},${num(e.y)},${num(e.hp)},${e.alive ? 1 : 0}`);
  if (world.hero) parts.push(heroText(world.hero));
  parts.push(`F|${Object.keys(world.flags ?? {}).sort().map((k) => `${k}:${typeof world.flags[k] === "object" ? JSON.stringify(world.flags[k]) : world.flags[k]}`).join(",")}`);
  roll(room.state, parts.join("\n"));
  room.ticks++;
  if (room.ticks % CHUNK === 0) room.chunks.push(digestOf(room.state));
}

function makeTracer() {
  const rooms = new Map(); // world → 這個房間的累計
  const order = [];
  const roomOf = (world) => {
    let r = rooms.get(world);
    if (!r) {
      r = { roomId: world.roomId, nodeType: world.nodeType, cursor: 0, ticks: 0, state: { a: 2166136261, b: 5381 }, chunks: [] };
      rooms.set(world, r); order.push(r);
    }
    return r;
  };
  return {
    onWorldCreated(world) { world.eventLog = []; },
    onTick(session, world) { if (world) traceTick(world, roomOf(world)); },
    rooms: () => order.map((r) => ({ roomId: r.roomId, ticks: r.ticks, events: r.cursor, final: digestOf(r.state), chunks: r.chunks })),
  };
}

const newRunOptions = (script) => ({ seed: script.seed, heroId: script.heroId, picks: script.picks ?? {}, difficulty: script.difficulty ?? "normal", ...(script.options ?? {}) });

/** 開一局。回傳 ctx＝{ session, storage, open() }；open() 用同一份儲存開新的 session（＝重新整理網頁）。 */
function startSession(script, content, tracer) {
  const storage = createRecordingStorage();
  const open = () => createSession({ content, storage, onWorldCreated: (w) => tracer?.onWorldCreated(w) });
  const ctx = { session: open(), storage, open };
  ctx.session.newRun(newRunOptions(script));
  if (script.zonePlan) ctx.session.run.zonePlan = script.zonePlan;
  return ctx;
}

function applyStep(ctx, step, onTick) {
  const session = ctx.session;
  if (step.type === "node") session.chooseNode(step.index);
  else if (step.type === "room") playFrames(session, step, step.ticks, onTick);
  else if (step.type === "dev") { const r = session.dev(step.op); if (r && r.ok === false) throw new Error(`測試指令失敗 ${JSON.stringify(step.op)}：${r.reason}`); }
  else if (step.type === "call") SETUP_CALLS[step.name](session);
  else if (step.type === "refresh") { // 重新整理網頁：讀檔續玩（房間中途＝從進房節點重打）
    ctx.session = ctx.open();
    const r = ctx.session.continueRun();
    if (!r.ok) throw new Error(`讀檔失敗：${r.error}`);
  } else throw new Error(`未知步驟 ${step.type}`);
}

/**
 * 機器人照情境玩並錄腳本。spec＝{ seed, heroId, picks, difficulty, options（newRun 的其他參數）, zonePlan, plan }。
 * plan 的每一項：{ dev: 測試指令 }｜{ call: SETUP_CALLS 的名字 }｜{ node: true（只選下一個節點、進房）}｜{ rooms: n（玩 n 間，含選路）}
 *   ｜{ ticks: n（目前房間最多玩 n 個 tick）}｜{ refresh: true（重新整理網頁、讀檔續玩）}。
 */
export function recordScenario(spec, content = createContent()) {
  const script = { seed: spec.seed, heroId: spec.heroId, picks: spec.picks ?? {}, difficulty: spec.difficulty ?? "normal", options: spec.options ?? {}, zonePlan: spec.zonePlan ?? null, steps: [] };
  const ctx = startSession(script, content, null);
  const maxRoomTicks = spec.maxRoomTicks ?? 60 * 60 * 4;
  const push = (step) => { applyStep(ctx, step); script.steps.push(step); };
  const playRoom = (limit) => {
    const session = ctx.session;
    const frames = [];
    let last = "", t = 0;
    while (session.view === "room" && t < limit) {
      const cmd = autopilot(session.world, spec.botOptions ?? {});
      const enc = JSON.stringify(encodeCommand(cmd));
      if (enc !== last) { frames.push([t, ...encodeCommand(cmd)]); last = enc; }
      session.step(cmd);
      t++;
    }
    script.steps.push({ type: "room", ticks: t, frames });
    return t;
  };
  const chooseNode = () => push({ type: "node", index: chooseNextNode(ctx.session.run, { targetRooms: spec.targetRooms ?? 7 }) });
  for (const item of spec.plan) {
    if (item.dev) push({ type: "dev", op: item.dev });
    else if (item.call) push({ type: "call", name: item.call });
    else if (item.refresh) push({ type: "refresh" });
    else if (item.node) { if (ctx.session.view === "map") chooseNode(); }
    else if (item.ticks) { if (ctx.session.view === "room") playRoom(item.ticks); }
    else if (item.rooms) {
      let rooms = 0, stuck = false;
      while (ctx.session.view !== "results" && rooms < item.rooms) {
        if (ctx.session.view === "map") { chooseNode(); rooms++; }
        else if (ctx.session.view === "room") {
          if (playRoom(maxRoomTicks) >= maxRoomTicks) { stuck = true; break; } // 機器人卡住：這個情境到此為止（腳本照樣可重播）
        } else throw new Error(`未預期的 view：${ctx.session.view}`);
      }
      if (!stuck && ctx.session.view === "room") playRoom(maxRoomTicks); // 把最後選的那一間打完
    }
  }
  // 回傳「存成檔案再讀回來」的樣子：JSON 會把機器人命令裡的 -0 變成 0，而 Math.atan2 對 -0 與 0 的結果不同，
  // 所以基準一律以檔案裡的腳本為準（錄製當下那一局可能跟重播差一點點，那一局不拿來比對）。
  return JSON.parse(JSON.stringify(script));
}

/** 照腳本重播，每個 tick 呼叫 onTick(session, world)（其他測試借用凍結的腳本當素材，例：tests/net_snapshot.test.mjs）。回傳 session。 */
export function replayScript(script, onTick, content = createContent()) {
  const ctx = startSession(script, content, { onWorldCreated() {} });
  for (const step of script.steps) applyStep(ctx, step, onTick);
  return ctx.session;
}

/** 照腳本重播並產出逐 tick 摘要。 */
export function traceScript(script, content = createContent()) {
  const tracer = makeTracer();
  const ctx = startSession(script, content, tracer);
  for (const step of script.steps) applyStep(ctx, step, tracer.onTick);
  const { session, storage } = ctx;
  const flow = { a: 2166136261, b: 5381 };
  roll(flow, JSON.stringify(session.log));
  const fin = { a: 2166136261, b: 5381 };
  roll(fin, JSON.stringify(session.run ?? null));
  return {
    view: session.view,
    rooms: tracer.rooms(),
    flow: digestOf(flow),
    saves: storage.history,
    finalRun: digestOf(fin),
    result: session.run?.result ? { outcome: session.run.result.outcome, level: session.run.result.level ?? null } : null,
  };
}
