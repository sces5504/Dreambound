// 多人大廳的連線邏輯（不含畫面）：誰在房間裡、坐哪個座位、選了什麼角色、準備好了沒、房主的設定、開始。
// 規格（docs/spec/COOP.md 第 1 節）：2–4 人；全員準備後房主才能開始；有人改了角色／配裝、或房主改了難度等設定 → 準備狀態清掉；
//   可以選同一個角色；開始之後不能再加入（原座位重連在之後的階段）；版本不同不能進房。
//   房主決定：難度、清醒夢、靈薄獄、幻膚、種子。每個人自己決定：角色、起始配裝、星座、既視感、暱稱。
// 訊息（t 欄位）：客端 → 房主 lobby.join { name, playerId, v }、lobby.pick { pick, ready }、lobby.leave；
//   房主 → 客端 lobby.state { seats, settings, you }、lobby.start、lobby.denied { reason }。
// 跟遊戲中的訊息共用同一條傳輸；開始之後傳輸交給 host.js／client.js（它們會換掉 onMessage）。
// 電腦隊友（使用者 2026-12-01：點隊伍的空位加入，讓一個人也能玩多人模式）：房主可以在空位加「電腦」座位（bot: true，沒有連線、永遠準備好），
//   換角色、移除；開始後由房主端的機器人代打（src/net/host.js assignBot）。其他人照樣可以加入剩下的空位。
// 呼叫者：src/net/mp_boot.js（大廳控制器）、tests/net_lobby.test.mjs。

import { PROTOCOL_VERSION } from "./protocol.js";

export const MAX_SEATS = 4;
const publicSeat = (s) => ({ id: s.id, name: s.name, heroId: s.pick?.heroId ?? null, ready: !!s.ready, host: !!s.host, absent: s.peer === undefined, bot: !!s.bot });
/** 電腦隊友的玩家 id（存檔也用這個認：續玩時電腦隊友會自動回來）。 */
export const BOT_ID = "bot-";
export const isBotId = (id) => typeof id === "string" && id.startsWith(BOT_ID);

/**
 * 房主的大廳。me＝{ id, name }。onChange()：狀態變了（畫面重畫）。
 * resume（可選）：續玩上次的多人冒險——存檔裡的玩家 [{ id, name, heroId }]（第一位＝房主）。座位先照存檔排好，
 *   只有存檔裡的人（同一個玩家 id）能坐回自己的位子，角色不能換；沒來的人出發時排除（規格：不能讓別人接手缺席者的角色）。
 */
export function createHostLobby({ transport, me, onChange = () => {}, resume = null }) {
  const seats = resume
    ? resume.map((p, i) => (isBotId(p.id) ? { id: p.id, name: p.name, peer: null, bot: true, pick: { heroId: p.heroId }, ready: true, host: false } // 電腦隊友：直接回來
      : { id: p.id, name: i === 0 ? me.name : p.name, peer: i === 0 ? null : undefined, pick: { heroId: p.heroId }, ready: i === 0, host: i === 0 })) // peer undefined＝還沒來
    : [{ id: me.id, name: me.name, peer: null, pick: null, ready: true, host: true }];
  let settings = {}, started = false;
  const state = (you) => ({ t: "lobby.state", seats: seats.map(publicSeat), settings, you });
  function broadcast() {
    seats.forEach((s, i) => { if (s.peer !== null && s.peer !== undefined && !s.bot) transport.send(s.peer, state(i)); });
    onChange();
  }
  const drop = (peer) => {
    const i = seats.findIndex((s) => s.peer === peer);
    if (i <= 0) return;
    if (resume) Object.assign(seats[i], { peer: undefined, ready: false }); else seats.splice(i, 1); // 續玩：位子留著等他回來
    broadcast();
  };
  transport.onPeerClose = (peer) => { if (!started) drop(peer); };
  transport.onMessage = (from, msg) => {
    if (started) return;
    if (msg.t === "lobby.join") {
      if (msg.v !== PROTOCOL_VERSION) return transport.send(from, { t: "lobby.denied", reason: "version" });
      let i = seats.findIndex((s) => s.peer === from);
      if (i < 0 && resume) { // 續玩：只認存檔裡的人
        i = seats.findIndex((s) => s.peer === undefined && s.id === msg.playerId);
        if (i < 0) return transport.send(from, { t: "lobby.denied", reason: "notInRun" });
      }
      if (i < 0) {
        if (seats.length >= MAX_SEATS) return transport.send(from, { t: "lobby.denied", reason: "full" });
        // 同一個瀏覽器開兩個分頁測試時兩邊的玩家 id 會一樣：座位上的 id 要各不相同（物品的保留、存檔都靠它認人）
        const id = seats.some((s) => s.id === msg.playerId) || !msg.playerId ? `${msg.playerId ?? "p"}-${seats.length + 1}` : msg.playerId;
        seats.push({ id, name: "", peer: from, pick: null, ready: false, host: false });
        i = seats.length - 1;
      }
      seats[i].peer = from;
      seats[i].name = String(msg.name ?? "").slice(0, 16);
      broadcast();
    } else if (msg.t === "lobby.pick") {
      const s = seats.find((x) => x.peer === from);
      if (!s) return;
      if (!resume) s.pick = msg.pick ?? s.pick; // 續玩：角色照存檔，不能換
      s.ready = !!msg.ready && !!s.pick?.heroId;
      broadcast();
    } else if (msg.t === "lobby.leave") drop(from);
  };
  return {
    role: "host",
    get seats() { return seats.map(publicSeat); },
    get settings() { return settings; },
    get you() { return 0; },
    get started() { return started; },
    /** 房主改設定（難度、清醒夢、靈薄獄、幻膚）：其他人的準備清掉。 */
    setSettings(next) {
      if (resume || JSON.stringify(next) === JSON.stringify(settings)) return;
      settings = next;
      for (const s of seats) if (!s.host && !s.bot) s.ready = false;
      broadcast();
    },
    /** 房主自己選的角色等。 */
    setPick(pick) { if (!resume && JSON.stringify(pick) !== JSON.stringify(seats[0].pick)) { seats[0].pick = pick; broadcast(); } },
    /** 能不能開始：至少兩個人、每個人都選好角色、其他人都準備了。 */
    /** 加一位電腦隊友（坐在最後一個座位後面）。heroId＝他用的角色；name＝顯示的名字。滿了、已經開始、續玩中＝false。 */
    addBot(heroId, name) {
      if (started || resume || seats.length >= MAX_SEATS || !heroId) return false;
      let n = 1;
      while (seats.some((s) => s.id === `${BOT_ID}${n}`)) n++;
      seats.push({ id: `${BOT_ID}${n}`, name: name ?? `Bot ${n}`, peer: null, bot: true, pick: { heroId, picks: {}, stars: [], dejavu: null }, ready: true, host: false });
      broadcast();
      return true;
    },
    /** 第 i 個座位的電腦隊友換角色。 */
    setBotHero(i, heroId) { const s = seats[i]; if (started || resume || !s?.bot || !heroId) return false; s.pick = { ...s.pick, heroId }; broadcast(); return true; },
    /** 移除第 i 個座位的電腦隊友（後面的座位往前補）。 */
    removeBot(i) { if (started || resume || !seats[i]?.bot) return false; seats.splice(i, 1); broadcast(); return true; },
    canStart: () => (resume ? seats.every((s) => s.host || s.peer === undefined || s.ready) // 續玩：到場的人都準備了就能走（沒來的排除）
      : seats.length >= 2 && seats.every((s) => s.pick?.heroId && (s.host || s.ready))),
    get resuming() { return !!resume; },
    /** 開始：通知大家，回傳每個座位的玩家資料（照座位順序）與對應的連線。之後這個大廳不再處理訊息。 */
    start() {
      started = true;
      const present = seats.filter((s) => s.peer !== undefined);
      for (const s of present) if (s.peer !== null && !s.bot) transport.send(s.peer, { t: "lobby.start" });
      return present.map((s) => ({ id: s.id, name: s.name, peer: s.peer, ...(s.bot ? { bot: true } : {}), ...s.pick }));
    },
  };
}

/** 客端的大廳。me＝{ id, name }。 */
export function createClientLobby({ transport, hostId, me, onChange = () => {} }) {
  let seats = [], settings = {}, you = -1, started = false, denied = null, mine = { pick: null, ready: false };
  const sendPick = () => transport.send(hostId, { t: "lobby.pick", pick: mine.pick, ready: mine.ready });
  transport.onMessage = (from, msg) => {
    if (from !== hostId) return;
    if (msg.t === "lobby.state") {
      const first = you < 0;
      ({ seats, settings, you } = msg);
      if (seats[you] && !seats[you].ready) mine.ready = false; // 房主改了設定 → 準備被清掉
      if (first && mine.pick) sendPick(); // 剛進房：把已經選好的角色報給房主
    } else if (msg.t === "lobby.start") started = true;
    else if (msg.t === "lobby.denied") denied = msg.reason;
    onChange();
  };
  return {
    role: "client",
    get seats() { return seats; },
    get settings() { return settings; },
    get you() { return you; },
    get started() { return started; },
    get denied() { return denied; }, // "full"｜"version"｜null
    get ready() { return mine.ready; },
    join() { transport.send(hostId, { t: "lobby.join", name: me.name, playerId: me.id, v: PROTOCOL_VERSION }); },
    /** 選角色／配裝（改了就不算準備好）。 */
    setPick(pick) {
      if (JSON.stringify(pick) === JSON.stringify(mine.pick)) return;
      mine = { pick, ready: false };
      if (you >= 0) sendPick();
    },
    /** 按「準備」／取消準備。 */
    setReady(ready) { mine.ready = !!ready && !!mine.pick?.heroId; if (you >= 0) sendPick(); onChange(); },
    leave() { transport.send(hostId, { t: "lobby.leave" }); },
  };
}
