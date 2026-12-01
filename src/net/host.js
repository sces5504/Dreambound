// 多人的房主端：自己跑模擬（多人 session），收其他玩家的輸入、把房間狀態送給大家。
//   host.assign(peerId) → 給這位玩家一個座位（第 0 位是房主自己）
//   host.tick(localCommand) → 推進一個模擬 tick（60Hz 由呼叫者驅動：瀏覽器的計時器或測試）
//   host.takeEvents() → 這個 tick 的事件（房主自己的畫面、音效用）
// 規則（docs/spec/COOP.md）：只有房主提交遊戲結果；客端只送輸入。每個座位的輸入照序號排隊，一個 tick 用一筆並回報用到哪裡（ack）。
// 這個檔案不知道訊息怎麼送出去：transport 只要有 send(to, msg)、onMessage 就行（src/net/transport_*.js）。
// 呼叫者：src/main.js（多人房主）、tests/net_core.test.mjs。

import { drainEvents } from "../sim/world.js";
import { decodeCommand } from "../run/commands.js";
import { captureState, diffState, plainValue } from "./snapshot.js";
import { SNAP_EVERY, PROTOCOL_VERSION, CHAT_MAX, releasePresses, mergeCommands } from "./protocol.js";
import { flatRun } from "../run/players.js";

const MAX_BACKLOG = 4; // 某個座位積了超過這麼多筆輸入就併起來追進度

export function createHost({ session, transport, refs, maxSeats = 4, names = [] }) { // maxSeats：這一局有幾位玩家（開始之後不能再加人）；names：每個座位的暱稱（聊天用）
  let chatInbox = []; // 還沒被房主自己的畫面取走的聊天訊息
  /** 把一則聊天（或系統訊息）送給每個人，包含房主自己。 */
  function chat(msg) {
    const out = { t: "chat", ...msg, name: names[msg.seat] ?? "" };
    chatInbox.push(out);
    for (const s of remoteSeats()) transport.send(s.peer, out);
  }
  const seats = [{ peer: null }]; // 座位 → { peer（null＝房主自己）, queue: [{ seq, cmd }], received（收到的最新序號）, consumed（用掉的最新序號）, last }
  let world = null, epoch = 0, n = 0, prev = null, pending = [], lastEvents = [];

  const seatOf = (peer) => seats.findIndex((s) => s.peer === peer);
  const remoteSeats = () => seats.map((s, i) => ({ ...s, index: i })).filter((s) => s.peer !== null);

  /** 給 peer 一個座位（已經有就回傳原本的）。回傳座位編號；滿了回傳 -1。 */
  function assign(peer) {
    let i = seatOf(peer);
    if (i >= 0) return i;
    if (seats.length >= maxSeats) return -1;
    seats.push({ peer, queue: [], received: 0, consumed: 0, last: null });
    return seats.length - 1;
  }

  /** 這個座位的玩家看到的一局資料（地圖、結算、自己的配裝…）。 */
  const runFor = (seat) => (session.run ? plainValue(flatRun(session.run, seat), refs) : null);
  function roomMessage(seat) {
    return { t: "room", v: PROTOCOL_VERSION, epoch, seat, seats: seats.length, roomId: world.roomId, roomSeed: world.roomSeed, nodeType: world.nodeType, n, tick: world.tick, state: prev, run: runFor(seat) };
  }
  /** 房主不在房間裡（選路、結算）：客端照這份資料顯示地圖或結算畫面。 */
  const idleMessage = (seat) => ({ t: "idle", epoch, seat, view: session.view, run: runFor(seat) });

  /** 進了新房間（或第一次）：世代＋1，送完整狀態給每一位。 */
  function startRoom() {
    world = session.world;
    epoch++; n = 0; pending = [];
    refreshUiHints(world);
    prev = captureState(world, refs);
    for (const s of remoteSeats()) transport.send(s.peer, roomMessage(s.index));
  }

  /** 執行某個座位送來的一次性操作，回傳結果（純資料）。 */
  function runAct(seat, msg) {
    if (msg.kind === "edit") {
      if (session.view !== "room" || !session.world) return { ok: false, reason: "not-in-room" };
      const r = session.forPlayer(seat, () => session.edit(msg.data));
      return { ok: !!r?.ok, reason: r?.reason ?? null };
    }
    return { ok: false, reason: "unknown-act" };
  }

  /** 每位玩家的介面提示（旁邊可以互動的東西、能不能在這裡升級…）：房主算好放進他那份戰利品資料，客端的 HUD 直接讀。 */
  function refreshUiHints(w) {
    if (!w.lootByPlayer) return;
    w.lootByPlayer.forEach((loot, i) => {
      if (!loot || !w.heroes[i]) return;
      loot.ui = session.forPlayer(i, () => ({ near: session.nearby(), well: session.nearWell(), editShrine: session.editShrine(), exitConfirming: session.exitConfirming(), loopExit: session.loopExit(), travel: session.travelInfo?.() ?? null }));
    });
  }

  /** 離開房間（回地圖、結算）：告訴大家現在沒有房間可看。 */
  function leaveRoom() {
    if (!world) return;
    world = null; prev = null;
    for (const s of remoteSeats()) transport.send(s.peer, idleMessage(s.index));
  }

  /** 這個 tick 第 i 個座位要用的命令：排隊中最舊的一筆；積太多就併起來；沒有新的就沿用上一筆（按鍵放開）。 */
  function commandFor(i) {
    const s = seats[i];
    if (!s.queue.length) return (s.last = releasePresses(s.last));
    const take = s.queue.length > MAX_BACKLOG ? s.queue.splice(0, s.queue.length - 1) : [s.queue.shift()];
    s.consumed = take[take.length - 1].seq;
    return (s.last = take.length > 1 ? mergeCommands(take.map((x) => x.cmd)) : take[0].cmd);
  }

  transport.onMessage = (from, msg) => {
    if (msg.t === "hello") {
      const seat = assign(from);
      if (seat < 0) return transport.send(from, { t: "full" });
      transport.send(from, world ? roomMessage(seat) : idleMessage(seat));
    } else if (msg.t === "in") {
      const s = seats[seatOf(from)];
      if (!s) return;
      for (const [seq, enc] of msg.list) { // 一包會重複帶還沒確認的輸入：只收比上次新的
        if (seq <= s.received) continue;
        s.received = seq;
        s.queue.push({ seq, cmd: decodeCommand(enc) });
      }
    } else if (msg.t === "chat") {
      const seat = seatOf(from), text = String(msg.text ?? "").trim().slice(0, CHAT_MAX);
      if (seat >= 0 && text) chat({ seat, text });
    } else if (msg.t === "act") {
      const seat = seatOf(from), s = seats[seat];
      if (!s) return;
      s.acts ??= new Map(); // 請求編號 → 結果（同一個請求重送時回原結果，不重做；規格 COOP_RULES 第 2 節）
      if (!s.acts.has(msg.id)) {
        s.acts.set(msg.id, runAct(seat, msg));
        if (s.acts.size > 64) s.acts.delete(s.acts.keys().next().value);
      }
      transport.send(from, { t: "res", id: msg.id, result: s.acts.get(msg.id) });
    } else if (msg.t === "need") {
      const seat = seatOf(from);
      if (seat >= 0 && world && msg.epoch <= epoch) transport.send(from, roomMessage(seat));
    }
  };

  return {
    assign,
    get seats() { return seats.length; },
    get epoch() { return epoch; },
    /** 推進一個 tick。localCommand＝房主自己的命令。 */
    tick(localCommand) {
      if (session.view !== "room" || !session.world) { leaveRoom(); lastEvents = []; return; }
      if (session.world !== world) startRoom();
      const w = world;
      const commands = seats.map((s, i) => (s.peer === null ? localCommand : commandFor(i)));
      while (commands.length < w.heroes.length) commands.push(null); // 座位還沒坐滿的英雄：不動
      session.step(commands);
      lastEvents = drainEvents(w);
      for (const ev of lastEvents) pending.push(plainValue(ev, refs));
      if (session.world !== w) { if (session.view !== "room") leaveRoom(); return; } // 這個 tick 離開房間了：新房間下個 tick 再處理
      if (w.tick % SNAP_EVERY) return;
      refreshUiHints(w);
      const state = captureState(w, refs);
      const msg = { t: "snap", epoch, n: ++n, tick: w.tick, ack: seats.map((s) => s.consumed ?? 0) };
      const d = diffState(prev, state);
      if (d !== undefined) msg.d = d;
      if (pending.length) { msg.ev = pending; pending = []; }
      prev = state;
      for (const s of remoteSeats()) transport.send(s.peer, msg);
    },
    /** 房主自己說話。 */
    say(text) { const clean = String(text ?? "").trim().slice(0, CHAT_MAX); if (clean) chat({ seat: 0, text: clean }); },
    /** 取走新的聊天訊息（給畫面）。 */
    takeChat() { const out = chatInbox; chatInbox = []; return out; },
    /** 這個 tick 產生的事件（房主自己的畫面與音效用；世界的事件已經被取走了）。 */
    takeEvents() { const out = lastEvents; lastEvents = []; return out; },
  };
}
