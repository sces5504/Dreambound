// 多人的客端：不跑模擬。收房主的房間狀態（完整一份＋之後的差異），組出一個「長得像 world」的觀看世界給畫面與介面讀；
// 把自己的輸入送給房主；別人的位置做平滑、自己的英雄先在本機走（預測），再跟房主回報的位置對齊。
//   client.sendInput(cmd)  每個 tick 呼叫一次（自己的命令）
//   client.frame(nowMs)    每幀呼叫：回傳 { world, events }（world＝觀看世界；events＝這一幀該播的事件）；還沒進房回傳 null
// 序號跳號（掉包）→ 丟掉後面的差異、向房主要完整一份（使用者要求：差量同步不能讓遊玩出問題）。
// 呼叫者：src/main.js（多人客端）、tests/net_core.test.mjs。

import { encodeCommand } from "../run/commands.js";
import { applyDiff, reviveState } from "./snapshot.js";
import { createRoomView, updateRoomView } from "./client_view.js";
import { createPredictor } from "./client_predict.js";
import { INPUT_KEEP, INTERP_TICKS, SNAP_EVERY, PROTOCOL_VERSION, CHAT_MAX } from "./protocol.js";

const TICK_MS = 1000 / 60;
const NEED_EVERY_MS = 250; // 要完整狀態的請求最多多久送一次
const SNAP_BIG = 1.5; // 預測位置跟房主差超過這麼多格就直接對齊（被擊退、傳送）
const HISTORY = 30; // 留幾份位置紀錄做平滑（30Hz → 1 秒）
// 畫面時鐘（2026-12-01 真實網路實測後改）：別人的位置畫在「房主時間往回 buffer 個 tick」的地方。
//   以前直接用「最新一份狀態到達的時間」當基準 → 封包到達忽快忽慢，畫面就跟著一頓一頓。
//   現在：用最近幾秒裡「最快到的那幾份」估房主時鐘（延遲只會加、不會減，最快的最接近真實）；畫面時間照自己的時鐘穩定前進，只做很小的校正；
//   buffer 依最近的抖動自動調（大部分的狀態都來得及在被畫到之前到）；偶爾一份卡很久（重傳）來不及 → 照最後的速度往前推一小段，不要停在原地。
const CLOCK_WINDOW = 120; // 用最近幾份狀態估時鐘與抖動（30Hz → 4 秒）
const BUFFER_MIN = INTERP_TICKS, BUFFER_MAX = 12; // 畫面最少／最多晚幾個 tick（最多 200 毫秒）
const EXTRAPOLATE_MAX = 9; // 狀態來不及時最多往前推幾個 tick（150 毫秒；再久就停住等）

/** clock（可選）：現在的時間（毫秒，跟 frame(nowMs) 同一個時間基準）。瀏覽器傳 performance.now：狀態「到達的那一刻」才記得準（不然只知道上一幀的時間）。測試不傳＝用上一幀的時間。 */
export function createClient({ transport, hostId, content, refs, name = "", playerId = "", clock = null }) {
  let epoch = 0, n = 0, seat = 0;
  let mirror = null; // 房主狀態的純資料（一路套差異）
  let view = null; // 觀看世界
  let history = []; // [{ tick, at（收到的時間）, pos: { id: [x, y, dir] } }]
  let clockSamples = []; // 最近每份狀態 [{ tick, at（到達的本機時間，毫秒）}]
  let clock0 = { rate: 1 / TICK_MS, offset: 0, late: 0 }; // 目前的時鐘估計：房主 tick ≈ 本機毫秒 × rate ＋ offset；late＝抖動（tick）
  let renderClock = null; // 畫面現在畫到房主的第幾個 tick（小數；每幀照實際經過的時間前進）
  let lastFrameAt = null, bufferTicks = BUFFER_MIN;
  const net = { buffer: BUFFER_MIN, jitterMs: 0, underruns: 0, extrapolated: 0, hostRate: 60 }; // 給測試控制台 mp 指令看的數字（hostRate＝估到的房主每秒 tick 數）
  let eventQueue = []; // 還沒播的事件
  let ack = 0, seq = 0, unacked = []; // 自己的輸入：[{ seq, cmd }]
  let sentSeq = 0; // 已經送出去的最新一筆輸入
  let run = null; // 房主送來的一局資料（自己這一份：地圖、結算、配裝…；進房與回地圖時更新）
  let lastHeard = 0, denied = false; // 上次收到房主訊息的時間；被拒絕加入
  const predictor = createPredictor();
  let lastNeed = -Infinity, now = 0, idle = null; // idle：房主不在房間裡時的畫面（"map"｜"results"）
  let chatInbox = []; // 還沒被畫面取走的聊天訊息
  const acts = new Map(); // 還沒收到回覆的一次性操作：id → { msg, sentAt }
  let actSeq = 0, lastResult = null;
  const stats = { snaps: 0, gaps: 0, keyframes: 0, stale: 0, bytesIn: 0 };

  const posOf = (state) => { const pos = {}; for (const id of state.order) { const e = state.entities[id]; if (e) pos[id] = [e.x, e.y, e.dir ?? 0]; } return pos; };
  function remember(tick) {
    const at = clock ? clock() : now;
    history.push({ tick, at, pos: posOf(mirror) });
    if (history.length > HISTORY) history.shift();
    clockSamples.push({ tick, at });
    if (clockSamples.length > CLOCK_WINDOW) clockSamples.shift();
    clock0 = clockEstimate();
  }
  /**
   * 房主時鐘的估計：房主 tick ≈ 本機毫秒 × rate ＋ offset。
   *   rate＝房主實際每毫秒跑幾個 tick（最近幾秒的趨勢線；房主的電腦跑不滿 60 次／秒時不會以為它跑得比實際快）；
   *   offset 取「最快到的那 5%」（延遲只會加、不會減，最快的最接近真實；不用最大值，避免單一異常值）；
   *   late＝九成的狀態比最快的晚不超過幾個 tick（＝抖動，拿來決定 buffer）。
   */
  function clockEstimate() {
    const n = clockSamples.length, nominal = 1 / TICK_MS;
    let rate = nominal;
    if (n >= 20 && clockSamples[n - 1].at - clockSamples[0].at > 800) { // 資料夠（約 1 秒以上）才估速度：最小平方的斜率
      let st = 0, sk = 0;
      for (const c of clockSamples) { st += c.at; sk += c.tick; }
      const mt = st / n, mk = sk / n;
      let num = 0, den = 0;
      for (const c of clockSamples) { num += (c.at - mt) * (c.tick - mk); den += (c.at - mt) * (c.at - mt); }
      if (den > 0) rate = Math.max(nominal * 0.5, Math.min(nominal * 1.1, num / den));
    }
    const sorted = clockSamples.map((c) => c.tick - c.at * rate).sort((a, b) => b - a); // 大（快）→ 小（慢）
    const offset = sorted[Math.min(n - 1, Math.floor(n * 0.05))];
    const late = offset - sorted[Math.min(n - 1, Math.floor(n * 0.9))];
    return { rate, offset, late: Math.max(0, late) };
  }
  function resetClock() { clockSamples = []; clock0 = { rate: 1 / TICK_MS, offset: 0, late: 0 }; renderClock = null; lastFrameAt = null; bufferTicks = BUFFER_MIN; }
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
      if (fresh) { view = createRoomView(content, msg); history = []; eventQueue = []; predictor.reset(); resetClock(); }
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
      resetClock();
      if (msg.seat !== undefined) seat = msg.seat;
      if (msg.run) run = reviveState(msg.run, refs);
    } else if (msg.t === "snap") {
      if (msg.epoch !== epoch || !mirror) { if (msg.epoch > epoch || !mirror) needKeyframe(); else stats.stale++; return; }
      if (msg.n <= n) { stats.stale++; return; }
      if (msg.n !== n + 1) { stats.gaps++; needKeyframe(); return; } // 中間掉了一份：這份差異不能用
      n = msg.n;
      stats.snaps++;
      if (msg.d !== undefined) applyDiff(mirror, msg.d);
      if (msg.ev) eventQueue.push(...predictor.filterAuthoritative(reviveState(msg.ev, refs), mirror.heroes[seat], now)); // 事件也要還原（內容參照、Infinity 記號）；自己已經先播過的不重播
      ack = msg.ack?.[seat] ?? ack;
      unacked = unacked.filter((u) => u.seq > ack);
      updateRoomView(view, mirror, refs, seat);
      remember(msg.tick);
    }
  };

  /** 兩份位置紀錄之間內插出 renderTick 當下的位置；renderTick 超過最新一份（狀態來不及）時，照最後兩份的速度往前推一小段。 */
  function interpolate(renderTick) {
    let a = history[0], b = history[history.length - 1];
    for (let i = history.length - 1; i > 0; i--) if (history[i - 1].tick <= renderTick) { a = history[i - 1]; b = history[i]; break; }
    const span = b.tick - a.tick;
    const ahead = b === history[history.length - 1] ? Math.min(EXTRAPOLATE_MAX, Math.max(0, renderTick - b.tick)) : 0;
    if (ahead >= 1) net.extrapolated++; // 不到 1 個 tick 的不算（看不出來）
    const k = span > 0 ? Math.max(0, Math.min(1 + (span <= SNAP_EVERY * 2 ? ahead / span : 0), (renderTick - a.tick) / span)) : 1; // 兩份隔太遠（中間卡過）就不外推
    for (const e of view.entities) {
      const p = a.pos[e.id], q = b.pos[e.id];
      if (!q) continue;
      if (!p) { e.x = q[0]; e.y = q[1]; e.dir = q[2]; continue; }
      e.x = p[0] + (q[0] - p[0]) * k; e.y = p[1] + (q[1] - p[1]) * k;
      let dd = q[2] - p[2]; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      e.dir = p[2] + dd * k;
    }
  }

  /** 自己的英雄：位置、面向、動作姿勢的預測（src/net/client_predict.js）。 */
  function predictSelf() {
    const hero = view.heroes[seat], auth = mirror.entities[mirror.heroes[seat]];
    if (hero && auth) predictor.apply({ view, auth, hero, unacked, ack, now });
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
    /** 連線品質的數字（測試控制台 mp）：buffer＝畫面晚幾個 tick、jitterMs＝最近的到達時間抖動、underruns＝狀態斷太久的幀數、extrapolated＝往前推的幀數。 */
    get net() { return { ...net }; },
    get mirror() { return mirror; }, // 測試用：目前鏡像的房主狀態（純資料）
    /** 向房主報到（要座位）。 */
    hello() { lastNeed = now; transport.send(hostId, { t: "hello", v: PROTOCOL_VERSION, name, playerId }); }, // 報到本身就會拿到完整狀態：先不另外要
    /** 送出這個 tick 自己的命令（連同還沒被確認的幾筆一起送）。 */
    sendInput(cmd) {
      unacked.push({ seq: ++seq, cmd });
      if (unacked.length > INPUT_KEEP) unacked.shift();
      if (view && mirror) { // 按下就先在本機開始（閃避、攻擊起手）
        const hero = view.heroes[seat], auth = mirror.entities[mirror.heroes[seat]];
        if (hero && auth) predictor.onInput({ view, auth, hero, cmd, seq, ack, unacked, now, tick: mirror.tick, state: mirror, refs, seat, held: view.loot?.held ?? null }); // state／refs：技能預演要用房主狀態的複本試跑
      }
      // 可靠有序的通道（WebRTC、同機兩分頁）：每筆輸入只送一次。會掉包的通道（測試用的假網路）才把還沒確認的全部重送。
      // （以前一律全部重送：延遲越高每包越大，最多 30 筆 × 每秒 60 包，上行會被塞住，反而更卡。）
      const fresh = transport.lossy ? unacked : unacked.filter((u) => u.seq > sentSeq);
      sentSeq = seq;
      transport.send(hostId, { t: "in", list: fresh.map((u) => [u.seq, encodeCommand(u.cmd)]) });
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
      // 畫面時間：照自己的時鐘穩定前進，目標＝估計的房主時間 − buffer；跟目標差一點就慢慢靠過去，差很多（剛進房、卡很久）直接對齊
      const { rate, offset, late } = clock0;
      const wantBuffer = Math.max(BUFFER_MIN, Math.min(BUFFER_MAX, SNAP_EVERY + 1 + late));
      bufferTicks += Math.max(-0.01, Math.min(0.05, wantBuffer - bufferTicks)); // 加大快、縮小慢（避免來回）
      const target = now * rate + offset - bufferTicks;
      const dt = lastFrameAt === null ? 0 : Math.max(0, (now - lastFrameAt) * rate);
      lastFrameAt = now;
      if (renderClock === null || Math.abs(target - renderClock) > 20) renderClock = target;
      else { renderClock += dt; renderClock += Math.max(-0.1, Math.min(0.1, (target - renderClock) * 0.05)); } // 每幀最多校正 0.1 個 tick：看不出來
      if (renderClock > latest.tick + EXTRAPOLATE_MAX) { renderClock = latest.tick + EXTRAPOLATE_MAX; net.underruns++; } // 狀態斷太久：停在最後能推到的地方
      const renderTick = renderClock;
      net.buffer = Math.round(bufferTicks * 10) / 10; net.jitterMs = Math.round(late * TICK_MS); net.hostRate = Math.round(rate * 10000) / 10;
      const lag = latest.tick - Math.floor(renderTick);
      view.tick = mirror.tick - lag;
      view.enemyClock = (mirror.enemyClock ?? mirror.tick) - lag;
      interpolate(renderTick);
      predictSelf();
      let k = 0;
      while (k < eventQueue.length && eventQueue[k].tick <= view.tick) k++;
      return { world: view, events: [...predictor.takeLocalEvents(now), ...eventQueue.splice(0, k)] };
    },
  };
}
