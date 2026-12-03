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
import { setHeroPresence, isActiveHero } from "../sim/heroes.js";
import { currentMoveSpeed } from "../sim/hero.js";
import { moveEntity, DT } from "../sim/world.js";
import { autopilot } from "../bot/autopilot.js";
import { chooseNextNode } from "../bot/route.js";
import { AWAY_MS, LEAVE_MS } from "./protocol.js";

// 輸入排隊（2026-12-01 真實網路實測後改）：客端每個 tick 送一筆輸入，房主每個 tick 用一筆——「一筆輸入＝英雄走一步」這個對應不能破，
// 客端的預測（從房主位置重走還沒確認的輸入）才會跟房主一致。真實網路的到達時間忽快忽慢，所以：
//   沒有新輸入的 tick → 英雄**站著等**（不沿用上一筆繼續走：多走的那幾步客端沒有對應的輸入，畫面會被往前推再拉回來）；
//   輸入一次湧到 → 一個 tick **多補走幾筆**（只補移動，按鍵併進這個 tick 的命令），不丟掉任何一筆的移動（丟掉＝客端被拉回去）；
//   打擊停頓（world.hitstop：全隊共用的時鐘，停頓的 tick 英雄不更新）→ 那幾個 tick **不吃輸入**，留到停頓結束再補走。
//     （以前照吃：客端已經照那幾筆輸入往前走了，房主卻沒動 → 每次重擊／擊殺客端都被拉回一小段。世界照樣一起停，只是客端的輸入不被吃掉。）
//   排隊裡留 target 筆當緩衝（常常「差一點」等不到輸入就自動加大，最多 4 筆；穩定後慢慢縮回 1 筆）。
const INPUT_TARGET_MIN = 1, INPUT_TARGET_MAX = 4;
const CATCHUP_MAX = 2; // 一個 tick 最多多補走幾筆
const BACKLOG_SKIP = 24; // 積超過這麼多筆（客端跑得比房主快、房主卡了很久）才放棄舊的，只留最新幾筆

// 斷線（規格 COOP_RULES 第 9 節）：AWAY_MS 沒訊息＝失聯（英雄留在場上、不動、會挨打；不參與發獎與提案）；
//   LEAVE_MS 內用同一個玩家 id 報到＝坐回原座位、拿到完整狀態（不回滿、不重領）；超過＝離開這一局。時間用實際時鐘（now），不受遊戲暫停影響。
// now：實際時間（毫秒）；測試傳假網路的時鐘。
export function createHost({ session, transport, refs, maxSeats = 4, names = [], now = () => performance.now() }) { // maxSeats：這一局有幾位玩家（開始之後不能再加人）；names：每個座位的暱稱（聊天用）
  let chatInbox = []; // 還沒被房主自己的畫面取走的聊天訊息
  /** 把一則聊天（或系統訊息）送給每個人，包含房主自己。 */
  function chat(msg) {
    const out = { t: "chat", ...msg, name: names[msg.seat] ?? "" };
    chatInbox.push(out);
    for (const s of remoteSeats()) transport.send(s.peer, out);
  }
  const seats = [{ peer: null, state: "ok" }]; // 座位 → { peer（null＝房主自己）, queue: [{ seq, cmd }], received（收到的最新序號）, consumed（用掉的最新序號）, last }
  let world = null, epoch = 0, n = 0, prev = null, pending = [], lastEvents = [];
  let snapErrors = 0; // 打包／送出狀態出錯的次數（只用來控制錯誤訊息不要洗版）
  const editRequests = [], mapRequests = []; // 每個座位被請求打開編輯面板／地圖的次數（refreshUiHints）
  const opSeats = new Set(); // 房主給了測試控制台權限的座位（控制台指令 op）
  const botSeats = new Set(); // 由電腦代打的座位（控制台指令 bot <座位>；玩家不在、想讓他的英雄繼續打的時候用）

  const seatOf = (peer) => seats.findIndex((s) => s.peer === peer);
  const remoteSeats = () => seats.map((s, i) => ({ ...s, index: i })).filter((s) => s.peer !== null && s.state !== "left");

  /** 給 peer 一個座位（已經有就回傳原本的）。playerId：這位玩家的身分（重連認人用）。回傳座位編號；滿了回傳 -1。 */
  function assign(peer, playerId = null) {
    let i = seatOf(peer);
    if (i >= 0) return i;
    // 重連：同一個玩家 id、還沒離開的座位（失聯中，或剛重新整理還沒被判定失聯）→ 換成新的連線，輸入序號從頭來
    i = playerId ? seats.findIndex((s) => s.peer !== null && s.playerId === playerId && s.state !== "left") : -1;
    if (i >= 0) {
      Object.assign(seats[i], { peer, queue: [], received: 0, consumed: 0, acts: new Map() });
      touch(i);
      return i;
    }
    if (seats.length >= maxSeats) return -1;
    seats.push({ peer, playerId, queue: [], received: 0, consumed: 0, last: null, lastSeen: now(), state: "ok" });
    return seats.length - 1;
  }

  /**
   * 加一個電腦隊友的座位（大廳的「電腦」座位；沒有連線，房主端用機器人算他的命令）。要照座位順序呼叫（跟 assign 一樣是往後排）。
   * 回傳座位編號；滿了回傳 -1。
   */
  function assignBot(playerId = null) {
    if (seats.length >= maxSeats) return -1;
    seats.push({ peer: null, bot: true, playerId, queue: [], received: 0, consumed: 0, last: null, lastSeen: now(), state: "ok" });
    botSeats.add(seats.length - 1);
    return seats.length - 1;
  }

  /** 把座位的連線狀態套到他的英雄上（換房間後也要重套）。 */
  function applyPresence(i) {
    const hero = world?.heroes[i], s = seats[i];
    if (hero && s.peer !== null) setHeroPresence(world, hero, { away: s.state !== "ok", left: s.state === "left" });
  }
  /** 收到這個座位的訊息：記時間；失聯中的話＝回來了。 */
  function touch(i) {
    const s = seats[i];
    s.lastSeen = now();
    if (s.state === "away") { s.state = "ok"; applyPresence(i); chat({ seat: i, system: "back" }); }
  }
  /** 每個 tick 檢查誰太久沒消息。 */
  function checkPresence() {
    const t = now();
    seats.forEach((s, i) => {
      if (s.peer === null || s.state === "left") return;
      const silent = t - s.lastSeen;
      if (s.state === "ok" && silent > AWAY_MS) { s.state = "away"; s.queue = []; applyPresence(i); chat({ seat: i, system: "away" }); }
      if (s.state === "away" && silent > LEAVE_MS) { s.state = "left"; applyPresence(i); chat({ seat: i, system: "left" }); }
    });
  }
  const IDLE = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };

  /** 這個座位的玩家看到的一局資料（地圖、結算、自己的配裝…）。 */
  const runFor = (seat) => (session.run ? plainValue(flatRun(session.run, seat), refs) : null);
  function roomMessage(seat) {
    return { t: "room", v: PROTOCOL_VERSION, epoch, seat, seats: seats.length, roomId: world.roomId, roomSeed: world.roomSeed, nodeType: world.nodeType, n, tick: world.tick, state: prev, run: runFor(seat) };
  }
  /** 房主不在房間裡（選路、結算）：客端照這份資料顯示地圖或結算畫面。 */
  // view：房主那邊的畫面（map／results）。房主已經在房間裡、只是還沒跑第一個 tick（開局直接進起點房、續玩讀進房間）＝"waiting"：
  //   下一個 tick 就會送房間的完整狀態。（不能照實回 "room"：客端會以為有房間可看卻沒有資料 → 當掉。）
  const idleMessage = (seat) => ({ t: "idle", epoch, seat, view: session.view === "room" ? "waiting" : session.view, run: runFor(seat) });

  /** 進了新房間（或第一次）：世代＋1，送完整狀態給每一位。 */
  function startRoom() {
    world = session.world;
    epoch++; n = 0; pending = [];
    seats.forEach((s, i) => applyPresence(i)); // 失聯／離開的狀態帶到新房間的英雄上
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
    if (msg.kind === "dev") { // 測試控制台的指令：房主給過權限（op）的座位才能用
      if (!opSeats.has(seat)) return { ok: false, reason: "no-op" };
      if (!session.run) return { ok: false, reason: "not-in-run" };
      const r = session.forPlayer(seat, () => session.dev(msg.data));
      return { ok: r?.ok !== false, reason: r?.reason ?? null };
    }
    if (msg.kind === "travel") { // 在出口選好了下一個房間 → 過房提案（session.proposeNode 會重新檢查位置與節點）
      if (session.view !== "room" || !session.world) return { ok: false, reason: "not-in-room" };
      const r = session.forPlayer(seat, () => session.proposeNode(Number(msg.data?.node)));
      return { ok: !!r?.ok, reason: r?.reason ?? null };
    }
    return { ok: false, reason: "unknown-act" };
  }

  /** 每位玩家的介面提示（旁邊可以互動的東西、能不能在這裡升級…）：房主算好放進他那份戰利品資料，客端的 HUD 直接讀。 */
  function refreshUiHints(w) {
    if (!w.lootByPlayer) return;
    w.lootByPlayer.forEach((loot, i) => {
      if (!loot || !w.heroes[i]) return;
      loot.ui = session.forPlayer(i, () => {
        // 「請打開編輯面板」（首領之魂）：其他座位的請求換成一個只會增加的數字送過去，客端看到數字變大就打開（房主自己的介面直接讀 session.requestEdit）
        if (i > 0 && session.requestEdit) { session.requestEdit = false; editRequests[i] = (editRequests[i] ?? 0) + 1; }
        if (i > 0 && session.requestMap) { session.requestMap = false; mapRequests[i] = (mapRequests[i] ?? 0) + 1; } // 「請打開地圖選下一個房間」也一樣
        return { near: session.nearby(), well: session.nearWell(), editShrine: session.editShrine(), exitConfirming: session.exitConfirming(), loopExit: session.loopExit(), travel: session.travelInfo?.() ?? null, editReq: editRequests[i] ?? 0, mapReq: mapRequests[i] ?? 0, op: opSeats.has(i) };
      });
    });
  }

  /** 離開房間（回地圖、結算）：告訴大家現在沒有房間可看。 */
  function leaveRoom() {
    if (!world) return;
    world = null; prev = null;
    for (const s of remoteSeats()) transport.send(s.peer, idleMessage(s.index));
  }

  /** 排隊裡多出來的輸入：只把它的「走一步」補上（跟模擬的移動同一個公式與碰撞）。英雄現在不能自由移動就不補。 */
  function catchUpMove(hero, cmd) {
    let mx = cmd.mx ?? 0, my = cmd.my ?? 0;
    const len = Math.hypot(mx, my);
    if (len <= 0.01) return;
    if (len > 1) { mx /= len; my /= len; }
    const speed = currentMoveSpeed(world, hero);
    moveEntity(world, hero, mx * speed * DT, my * speed * DT);
    hero.moving = true; hero.lastMoveDir = Math.atan2(my, mx); hero.lastMoveTick = world.tick;
  }
  // 跟模擬一樣的條件：暈眩、被擊退、過場演出鎖住、正在做不能移動的動作時不補走
  const canWalk = (hero) => !!hero && isActiveHero(hero) && !hero.statuses?.stun && !hero.knock && !world.cutscene && (!hero.action || hero.action.allowMove);

  /** 這個 tick 第 i 個座位要用的命令（規則見檔頭「輸入排隊」）。 */
  function commandFor(i) {
    const s = seats[i];
    if (botSeats.has(i)) { // 電腦代打：用機器人算這個 tick 的命令（玩家送來的輸入丟掉）
      s.queue.length = 0;
      const hero = world?.heroes[i];
      if (!hero || !isActiveHero(hero)) return { ...IDLE };
      // 房間清完後有隊友的遺魂：走過去按 F 把他救起來（機器人原本不會救人）
      const soul = world.flags.cleared ? world.entities.find((e) => e.alive && e.type === "prop" && e.kind === "soul") : null;
      if (soul) {
        const dx = soul.x - hero.x, dy = soul.y - hero.y, d = Math.hypot(dx, dy) || 1;
        return { ...IDLE, mx: d > 1.2 ? dx / d : 0, my: d > 1.2 ? dy / d : 0, ax: soul.x, ay: soul.y, interact: d <= 2.2 && world.tick % 10 === 0 };
      }
      const cmd = { ...IDLE, ...session.forPlayer(i, () => autopilot(world)) };
      // 電腦隊友不拖累大家：有人提案過房 → 馬上準備；有人想略過演出 → 跟著按
      const tr = session.travelInfo?.();
      if ((tr && !tr.ready.includes(i)) || (world.cutscene?.votes?.length && !world.cutscene.votes.includes(hero.id))) cmd.interact = true;
      return cmd;
    }
    if (s.state !== "ok") return { ...IDLE, ax: s.last?.ax ?? 0, ay: s.last?.ay ?? 0 }; // 失聯：站著不動（規格：清掉移動與按住的輸入）
    const st = (s.stats ??= { starved: 0, caughtUp: 0, skipped: 0, used: 0 });
    if (world?.hitstop > 0) return s.last ? releasePresses(s.last) : s.last; // 打擊停頓：這個 tick 英雄不會更新 → 輸入先留著
    s.target = Math.max(INPUT_TARGET_MIN, (s.target ?? INPUT_TARGET_MIN) - 0.002); // 緩衝慢慢縮回去（約 4 秒縮半筆）
    if (!s.queue.length) { // 沒有新輸入：站著等（按住的攻擊與瞄準照舊）
      if (s.last) { st.starved++; s.starving = (s.starving ?? 0) + 1; }
      return (s.last = s.last ? { ...releasePresses(s.last), mx: 0, my: 0 } : s.last);
    }
    // 剛才等了幾個 tick 才等到：短的（≤ 3 個 tick，多留幾筆就接得上）→ 緩衝加大半筆；長的（整段卡住）加大也沒用，不動
    if (s.starving > 0 && s.starving <= INPUT_TARGET_MAX - 1) s.target = Math.min(INPUT_TARGET_MAX, s.target + 0.5);
    s.starving = 0;
    const extra = []; // 這個 tick 多用掉的輸入（它們的按鍵併進主命令）
    if (s.queue.length > BACKLOG_SKIP) { const drop = s.queue.splice(0, s.queue.length - 2); st.skipped += drop.length; extra.push(...drop.map((x) => x.cmd)); }
    const hero = world?.heroes[i], target = Math.round(s.target);
    for (let n = 0; n < CATCHUP_MAX && s.queue.length - 1 > target && canWalk(hero); n++) {
      const more = s.queue.shift();
      catchUpMove(hero, more.cmd);
      extra.push(more.cmd);
      st.caughtUp++;
    }
    const take = s.queue.shift();
    s.consumed = take.seq;
    st.used++;
    return (s.last = extra.length ? mergeCommands([...extra, take.cmd]) : take.cmd);
  }

  transport.onPeerClose = (peer) => { const i = seatOf(peer); if (i > 0 && seats[i].state === "ok") { seats[i].state = "away"; seats[i].queue = []; applyPresence(i); chat({ seat: i, system: "away" }); } }; // 連線斷了：馬上算失聯（保留期照最後一則訊息算）
  transport.onMessage = (from, msg) => {
    const known = seatOf(from);
    if (known > 0 && seats[known].deafUntil > now()) return; // 測試：假裝這個座位斷線（silenceSeat）
    if (known > 0 && seats[known].state !== "left") touch(known);
    if (msg.t === "hello") {
      const seat = assign(from, msg.playerId || null);
      if (seat < 0) return transport.send(from, { t: "full" });
      transport.send(from, world ? roomMessage(seat) : idleMessage(seat));
    } else if (msg.t === "in") {
      const s = seats[seatOf(from)];
      if (!s) return;
      for (const [seq, enc] of msg.list) { // 用過的、已經在排隊的不收；晚到的（順序亂了）插回它該在的位置
        if (seq <= (s.consumed ?? 0) || s.queue.some((q) => q.seq === seq)) continue;
        s.received = Math.max(s.received ?? 0, seq);
        const item = { seq, cmd: decodeCommand(enc) };
        let at = s.queue.length;
        while (at > 0 && s.queue[at - 1].seq > seq) at--;
        s.queue.splice(at, 0, item);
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
    assign, assignBot,
    get seats() { return seats.length; },
    get epoch() { return epoch; },
    /** 推進一個 tick。localCommand＝房主自己的命令。 */
    tick(localCommand) {
      if (session.view !== "room" || !session.world) { leaveRoom(); lastEvents = []; return; }
      if (session.world !== world) startRoom();
      checkPresence();
      const w = world;
      const commands = seats.map((s, i) => (s.peer === null && !s.bot ? localCommand : commandFor(i)));
      while (commands.length < w.heroes.length) commands.push(null); // 座位還沒坐滿的英雄：不動
      session.step(commands);
      for (const i of botSeats) {
        if (session.view !== "room" || session.world !== w) break;
        // 電腦代打的座位在出口按了 F → 被請去選下一個房間：有真人在場就讓真人決定（電腦不提案）；全部都是電腦在撐才自己選
        if (session.forPlayer(i, () => session.requestMap)) session.forPlayer(i, () => {
          session.requestMap = false;
          const humanAround = seats.some((x, k) => !botSeats.has(k) && isActiveHero(w.heroes[k]) && x.state === "ok");
          if (!humanAround) session.proposeNode(chooseNextNode(session.run));
        });
        // 首領之魂：真人是開編輯面板選；電腦直接隨機升級一件（不然他永遠沒用，全隊的爆發獎勵就出不來）
        if (session.forPlayer(i, () => session.requestEdit)) session.forPlayer(i, () => { session.requestEdit = false; session.edit({ type: "upgrade", target: null }); });
      }
      lastEvents = drainEvents(w);
      for (const ev of lastEvents) if (ev.kind === "coop.give") chat({ seat: ev.from, system: "give", to: names[ev.to] ?? "", toSeat: ev.to, currency: ev.currency, amount: ev.amount }); // 給隊友金幣／夢塵：聊天欄記一行
      for (const ev of lastEvents) pending.push(plainValue(ev, refs));
      // 這個 tick 離開房間了（回地圖、結算）：馬上告訴大家。結算時房間還留著（world 沒換），所以要看 view——
      // 主程式在離開房間後就不再呼叫 tick 了，等下一個 tick 才通知的話客端永遠收不到（戰敗時客端卡在房間裡、顯示「房主沒有回應」）。
      if (session.world !== w || session.view !== "room") { if (session.view !== "room") leaveRoom(); return; } // 換了新房間：下個 tick 再處理
      if (w.tick % SNAP_EVERY) return;
      // 打包與送出包在 try 裡：這裡出錯（例：狀態裡有打包不了的東西）不能讓房主自己的這個 tick 也壞掉——
      // 以前錯誤往外丟，主程式這一幀就拿不到事件（takeEvents 沒被呼叫），房主的畫面掉事件、預警留在地上。
      try {
        refreshUiHints(w);
        const state = captureState(w, refs);
        const msg = { t: "snap", epoch, n: ++n, tick: w.tick, ack: seats.map((s) => s.consumed ?? 0) };
        const d = diffState(prev, state);
        if (d !== undefined) msg.d = d;
        if (pending.length) { msg.ev = pending; pending = []; }
        prev = state;
        for (const s of remoteSeats()) transport.send(s.peer, msg);
      } catch (err) {
        snapErrors++;
        if (pending.length > 500) pending = pending.slice(-500); // 一直送不出去時不要無限累積
        if (snapErrors === 1 || snapErrors % 600 === 0) console.error(`[多人] 狀態同步出錯（第 ${snapErrors} 次；客端會暫時收不到更新）`, err);
      }
    },
    /** 測試控制台：每個座位的狀態。 */
    seatInfo: () => seats.map((s, i) => ({ seat: i, name: names[i] ?? "", host: s.peer === null && !s.bot, state: s.state ?? "ok", silentMs: s.peer === null ? 0 : Math.round(now() - s.lastSeen), queued: s.queue?.length ?? 0, consumed: s.consumed ?? 0, op: opSeats.has(i), bot: botSeats.has(i), ...(s.stats ? { input: { ...s.stats, target: Math.round((s.target ?? 1) * 10) / 10 } } : {}) })),
    /** 第 i 個座位的輸入排隊統計（量測用）：starved＝等不到輸入的 tick、caughtUp＝多補走的筆數、skipped＝放棄的筆數。 */
    inputStats: (i) => (seats[i]?.stats ? { ...seats[i].stats, target: Math.round((seats[i].target ?? 1) * 10) / 10, queued: seats[i].queue.length } : null),
    /** 測試控制台 op：給（或收回）第 i 個座位用測試指令的權限。 */
    setOp(i, on = true) { if (!seats[i] || seats[i].peer === null) return false; if (on) opSeats.add(i); else opSeats.delete(i); return true; },
    /** 測試控制台 bot <座位>：第 i 個座位改由電腦代打（或交還給玩家）。房主自己的座位由主程式的自動示範處理，這裡不管。 */
    setBot(i, on = true) { if (!seats[i] || seats[i].peer === null) return false; if (on) botSeats.add(i); else botSeats.delete(i); return true; },
    /** 測試控制台：假裝第 i 個座位斷線 seconds 秒（這段時間房主不理他的訊息；之後自然走失聯→回來／離開的流程）。 */
    silenceSeat(i, seconds) { const s = seats[i]; if (!s || s.peer === null) return false; s.deafUntil = now() + seconds * 1000; return true; },
    /** 房主自己說話。 */
    say(text) { const clean = String(text ?? "").trim().slice(0, CHAT_MAX); if (clean) chat({ seat: 0, text: clean }); },
    /** 取走新的聊天訊息（給畫面）。 */
    takeChat() { const out = chatInbox; chatInbox = []; return out; },
    /** 這個 tick 產生的事件（房主自己的畫面與音效用；世界的事件已經被取走了）。 */
    takeEvents() { const out = lastEvents; lastEvents = []; return out; },
  };
}
