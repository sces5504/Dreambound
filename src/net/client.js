// 多人的客端：不跑模擬。收房主的房間狀態（完整一份＋之後的差異），組出一個「長得像 world」的觀看世界給畫面與介面讀；
// 把自己的輸入送給房主；別人的位置做平滑、自己的英雄先在本機走（預測），再跟房主回報的位置對齊。
//   client.sendInput(cmd)  每個 tick 呼叫一次（自己的命令）
//   client.frame(nowMs)    每幀呼叫：回傳 { world, events }（world＝觀看世界；events＝這一幀該播的事件）；還沒進房回傳 null
// 序號跳號（掉包）→ 丟掉後面的差異、向房主要完整一份（使用者要求：差量同步不能讓遊玩出問題）。
// 呼叫者：src/main.js（多人客端）、tests/net_core.test.mjs。

import { encodeCommand } from "../run/commands.js";
import { moveEntity } from "../sim/world.js";
import { angleTo } from "../sim/geometry.js";
import { applyDiff, reviveState } from "./snapshot.js";
import { createRoomView, updateRoomView } from "./client_view.js";
import { INPUT_KEEP, INTERP_TICKS, SNAP_EVERY, PROTOCOL_VERSION, CHAT_MAX } from "./protocol.js";

const TICK_MS = 1000 / 60;
const NEED_EVERY_MS = 250; // 要完整狀態的請求最多多久送一次
const SNAP_BIG = 1.5; // 預測位置跟房主差超過這麼多格就直接對齊（被擊退、傳送）
const HISTORY = 8; // 留幾份位置紀錄做平滑

export function createClient({ transport, hostId, content, refs, name = "", playerId = "" }) {
  let epoch = 0, n = 0, seat = 0;
  let mirror = null; // 房主狀態的純資料（一路套差異）
  let view = null; // 觀看世界
  let history = []; // [{ tick, at（收到的時間）, pos: { id: [x, y, dir] } }]
  let eventQueue = []; // 還沒播的事件
  let ack = 0, seq = 0, unacked = []; // 自己的輸入：[{ seq, cmd }]
  let run = null; // 房主送來的一局資料（自己這一份：地圖、結算、配裝…；進房與回地圖時更新）
  let lastHeard = 0, denied = false; // 上次收到房主訊息的時間；被拒絕加入
  let lastNeed = -Infinity, now = 0, shown = null, idle = null; // idle：房主不在房間裡時的畫面（"map"｜"results"）
  let chatInbox = []; // 還沒被畫面取走的聊天訊息
  const acts = new Map(); // 還沒收到回覆的一次性操作：id → { msg, sentAt }
  let actSeq = 0, lastResult = null;
  const stats = { snaps: 0, gaps: 0, keyframes: 0, stale: 0, bytesIn: 0 };

  const posOf = (state) => { const pos = {}; for (const id of state.order) { const e = state.entities[id]; if (e) pos[id] = [e.x, e.y, e.dir ?? 0]; } return pos; };
  function remember(tick) {
    history.push({ tick, at: now, pos: posOf(mirror) });
    if (history.length > HISTORY) history.shift();
  }
  function needKeyframe() {
    if (now - lastNeed < NEED_EVERY_MS) return;
    lastNeed = now;
    transport.send(hostId, { t: "need", epoch });
  }

  transport.onMessage = (from, msg) => {
    if (from !== hostId) return;
    lastHeard = now;
    if (msg.t === "full") { denied = true; return; } // 房主說這一局不能加入（滿了、或保留期已過）
    if (msg.t === "room") {
      if (msg.v !== PROTOCOL_VERSION) return; // 版本不同（M6 顯示「請重新整理」）
      if (msg.epoch < epoch) return;
      const fresh = msg.epoch !== epoch || !view;
      epoch = msg.epoch; n = msg.n; seat = msg.seat;
      mirror = msg.state;
      if (msg.run) run = reviveState(msg.run, refs);
      stats.keyframes++;
      idle = null;
      if (fresh) { view = createRoomView(content, msg); history = []; eventQueue = []; shown = null; }
      updateRoomView(view, mirror, refs, seat);
      remember(msg.tick);
    } else if (msg.t === "chat") {
      chatInbox.push(msg);
    } else if (msg.t === "res") {
      acts.delete(msg.id); // 房主已經處理（結果會反映在之後的狀態裡）
      lastResult = msg.result;
    } else if (msg.t === "idle") {
      if (msg.epoch < epoch) return;
      view = null; mirror = null; history = []; eventQueue = []; idle = msg.view ?? "map"; // 房主在選路／結算：沒有房間可看
      if (msg.seat !== undefined) seat = msg.seat;
      if (msg.run) run = reviveState(msg.run, refs);
    } else if (msg.t === "snap") {
      if (msg.epoch !== epoch || !mirror) { if (msg.epoch > epoch || !mirror) needKeyframe(); else stats.stale++; return; }
      if (msg.n <= n) { stats.stale++; return; }
      if (msg.n !== n + 1) { stats.gaps++; needKeyframe(); return; } // 中間掉了一份：這份差異不能用
      n = msg.n;
      stats.snaps++;
      if (msg.d !== undefined) applyDiff(mirror, msg.d);
      if (msg.ev) eventQueue.push(...reviveState(msg.ev, refs)); // 事件也要還原（內容參照、Infinity 記號）
      ack = msg.ack?.[seat] ?? ack;
      unacked = unacked.filter((u) => u.seq > ack);
      updateRoomView(view, mirror, refs, seat);
      remember(msg.tick);
    }
  };

  /** 兩份位置紀錄之間內插出 renderTick 當下的位置。 */
  function interpolate(renderTick) {
    let a = history[0], b = history[history.length - 1];
    for (let i = history.length - 1; i > 0; i--) if (history[i - 1].tick <= renderTick) { a = history[i - 1]; b = history[i]; break; }
    const k = b.tick > a.tick ? Math.max(0, Math.min(1, (renderTick - a.tick) / (b.tick - a.tick))) : 1;
    for (const e of view.entities) {
      const p = a.pos[e.id], q = b.pos[e.id];
      if (!q) continue;
      if (!p) { e.x = q[0]; e.y = q[1]; e.dir = q[2]; continue; }
      e.x = p[0] + (q[0] - p[0]) * k; e.y = p[1] + (q[1] - p[1]) * k;
      let dd = q[2] - p[2]; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      e.dir = p[2] + dd * k;
    }
  }

  /** 自己的英雄：從房主最新回報的位置出發，把還沒被確認的輸入在本機重走一遍。 */
  function predictSelf() {
    const hero = view.heroes[seat], auth = mirror.entities[mirror.heroes[seat]];
    if (!hero || !auth) return;
    const ghost = { x: auth.x, y: auth.y, r: auth.r ?? 0.4 };
    const free = !!auth.net?.free;
    if (free) {
      const step = (auth.net.speed ?? 0) / 60;
      for (const u of unacked) {
        let mx = u.cmd.mx, my = u.cmd.my;
        const len = Math.hypot(mx, my);
        if (len <= 0.01) continue;
        if (len > 1) { mx /= len; my /= len; }
        moveEntity(view, ghost, mx * step, my * step);
      }
    }
    // 跟目前畫面上的位置差很小就滑過去（避免抖動）；差很多（擊退、傳送、暈眩後）直接對齊
    if (!shown || Math.hypot(ghost.x - shown.x, ghost.y - shown.y) > SNAP_BIG) shown = { x: ghost.x, y: ghost.y };
    else { shown.x += (ghost.x - shown.x) * 0.5; shown.y += (ghost.y - shown.y) * 0.5; }
    hero.x = shown.x; hero.y = shown.y;
    const lastCmd = unacked.length ? unacked[unacked.length - 1].cmd : null;
    if (free && !auth.action && lastCmd) hero.dir = angleTo(hero.x, hero.y, lastCmd.ax, lastCmd.ay); // 面向跟著自己的滑鼠，不等房主
    else hero.dir = auth.dir ?? hero.dir;
  }

  return {
    stats,
    get seat() { return seat; },
    get epoch() { return epoch; },
    get ready() { return !!view; },
    /** "connecting"（還沒收到任何東西）｜"waiting"（房主在選路／結算）｜"room" */
    get status() { return view ? "room" : idle ? "waiting" : "connecting"; },
    /** 房主不在房間裡時他那邊的畫面（"map"｜"results"）；在房間裡＝null。 */
    get idleView() { return view ? null : idle; },
    /** 多久沒收到房主的任何訊息了（毫秒）。房主分頁停擺或斷線時會一直變大。 */
    get silentMs() { return now - lastHeard; },
    get denied() { return denied; },
    /** 房主送來的一局資料（自己這一份）。 */
    get run() { return run; },
    get pending() { return unacked.length; },
    get mirror() { return mirror; }, // 測試用：目前鏡像的房主狀態（純資料）
    /** 向房主報到（要座位）。 */
    hello() { lastNeed = now; transport.send(hostId, { t: "hello", v: PROTOCOL_VERSION, name, playerId }); }, // 報到本身就會拿到完整狀態：先不另外要
    /** 送出這個 tick 自己的命令（連同還沒被確認的幾筆一起送）。 */
    sendInput(cmd) {
      unacked.push({ seq: ++seq, cmd });
      if (unacked.length > INPUT_KEEP) unacked.shift();
      transport.send(hostId, { t: "in", list: unacked.map((u) => [u.seq, encodeCommand(u.cmd)]) });
    },
    /** 說話（送給房主，房主再發給大家，包含自己）。 */
    say(text) { const clean = String(text ?? "").trim().slice(0, CHAT_MAX); if (clean) transport.send(hostId, { t: "chat", text: clean }); },
    takeChat() { const out = chatInbox; chatInbox = []; return out; },
    /** 送一次性的操作給房主（例：編輯面板）。沒收到回覆會每 0.3 秒重送；房主對同一個 id 只做一次。 */
    act(kind, data) {
      const msg = { t: "act", id: `${playerId || "c"}-${++actSeq}`, kind, data };
      acts.set(msg.id, { msg, sentAt: now });
      transport.send(hostId, msg);
      return msg.id;
    },
    get pendingActs() { return acts.size; },
    get lastResult() { return lastResult; },
    /** 每幀：更新觀看世界的時間、位置（別人平滑、自己預測），回傳這一幀該播的事件。 */
    frame(nowMs) {
      now = nowMs;
      for (const a of acts.values()) if (now - a.sentAt > 300) { a.sentAt = now; transport.send(hostId, a.msg); }
      if (!view || !history.length) {
        if (!idle && now - lastNeed > 1000) { lastNeed = now; transport.send(hostId, { t: "hello", v: PROTOCOL_VERSION, name, playerId }); } // 還沒連上：每秒再報到一次（房主可能還沒開）
        return null;
      }
      const latest = history[history.length - 1];
      // 房主現在大概在第幾個 tick（最新一份之後又過了多久；最多往前猜一份的間隔），畫面再晚 INTERP_TICKS
      const renderTick = latest.tick + Math.min(SNAP_EVERY, (now - latest.at) / TICK_MS) - INTERP_TICKS;
      const lag = latest.tick - Math.floor(renderTick);
      view.tick = mirror.tick - lag;
      view.enemyClock = (mirror.enemyClock ?? mirror.tick) - lag;
      interpolate(renderTick);
      predictSelf();
      let k = 0;
      while (k < eventQueue.length && eventQueue[k].tick <= view.tick) k++;
      return { world: view, events: eventQueue.splice(0, k) };
    },
  };
}
