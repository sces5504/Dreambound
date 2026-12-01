// 多人的啟動：把傳輸、房主端／客端、session 替身組起來，交給主程式（src/main.js）。兩個入口：
//   1. 大廳（正式）：createLobbyController —— 大廳畫面（src/ui/screen_lobby.js）用它建立／加入房間；
//      房主按出發後 takeGame() 交出 mp 物件。網址 ?net=local＝同機兩分頁（測試用）；沒寫＝WebRTC。邀請連結＝目前網址加 ?room=房間碼。
//   2. 開發用網址（略過大廳，方便自動測試）：startMultiplayer
//        ?mp=host&room=代號&heroes=hero.verdedge,hero.flinttrail&seed=數字   當房主（每個座位的角色由網址決定）
//        ?mp=join&room=代號                                              當客端
//        &lag=80&jitter=20  故意加延遲與抖動（毫秒；只有同機兩分頁有）　&net=rtc  用 WebRTC
// mp 物件＝{ mode: "host"｜"join", session（替身，見 mp_session.js）, startClock(onTicks)（只有房主有） }。
// 畫面上的多人資訊（隊友框、橫幅）由 src/ui/hud_coop.js 讀 session.coopInfo() 顯示，這裡不畫任何東西。

import { createSession } from "../run/session.js";
import { t } from "../content/locale.js";
import { contentRefs } from "./snapshot.js";
import { createHost } from "./host.js";
import { createClient } from "./client.js";
import { createLocalTransport } from "./transport_local.js";
import { createWebRtcTransport } from "./transport_webrtc.js";
import { startHostClock } from "./host_clock.js";
import { hostFacade, clientFacade } from "./mp_session.js";
import { createHostLobby, createClientLobby, MAX_SEATS } from "./lobby.js";
import { LEAVE_MS } from "./protocol.js";
import { withNetControls } from "./net_debug.js";
import { COOP_SAVE_KEY } from "../run/save.js";
import { keepPlayers } from "../run/players.js";

const netOf = (transport) => () => ({ status: transport.status ?? "connected", error: transport.error ?? null });

/** 房主的 mp 物件：session 已經開好局、連線已經入座。 */
function hostGame({ session, host, transport, room }) {
  let clock = null;
  return {
    mode: "host",
    session: hostFacade(session, host, 0, { room, net: netOf(transport), rate: () => (clock ? clock.rate() : null), controls: transport.controls }),
    startClock(onTicks) { clock = startHostClock(onTicks); return clock; },
  };
}

/** 客端的 mp 物件。 */
function clientGame({ client, transport, room }) {
  return { mode: "join", session: clientFacade(client, { room, net: netOf(transport), controls: transport.controls }), startClock: null };
}

/** 開發用網址入口（見檔頭）。 */
export function startMultiplayer({ params, content, storage }) {
  const mode = params.get("mp"), room = params.get("room") ?? "test";
  const lag = Number(params.get("lag") ?? 0), jitter = Number(params.get("jitter") ?? 0);
  const refs = contentRefs(content);
  const rtc = params.get("net") === "rtc";
  const transportFor = (role, id) => withNetControls(rtc ? createWebRtcTransport({ room, role }) : createLocalTransport({ room, id, lag, jitter }));
  if (mode === "host") {
    const heroes = (params.get("heroes") ?? "hero.verdedge,hero.flinttrail").split(",").slice(0, MAX_SEATS);
    const session = createSession({ content, storage, coop: true, chooseBossUpgrade: true, startRoom: true });
    const transport = transportFor("host", "host");
    const host = createHost({ session, transport, refs, maxSeats: heroes.length, names: heroes.map((_, i) => `P${i + 1}`) });
    session.newCoopRun({ seed: Number(params.get("seed") ?? Date.now() % 1000000), players: heroes.map((heroId, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, heroId })) });
    return hostGame({ session, host, transport, room });
  }
  const transport = transportFor("client", `c${Math.random().toString(36).slice(2, 8)}`);
  const client = createClient({ clock: () => performance.now(), transport, hostId: "host", content, refs });
  client.hello();
  return clientGame({ client, transport, room });
}

/** 照座位順序讓每位玩家入座：真人記下連線與玩家 id（掉線重連認人用），電腦隊友開一個由機器人代打的座位。第一位＝房主自己（座位已經在了）。 */
function seatPlayers(host, players) {
  players.forEach((p, i) => { if (p.bot) host.assignBot(p.id); else if (i > 0 && p.peer !== null) host.assign(p.peer, p.id); });
}

/**
 * 開局時每個座位的玩家資料。全隊的設定（難度、清醒夢、靈薄獄、幻膚、種子）只用房主的 opts；每個人自己的只有角色、起始配裝、星座、既視感。
 * seats＝大廳交出來的座位（第一位＝房主，他的角色等以 opts 為準：按出發那一刻的選擇）。靈薄獄不能帶既視感（規格 EnforceGameRules）→ 不管客端送什麼，房主這邊都拿掉。
 */
export function startPlayers(seats, opts) {
  return seats
    .map((p, i) => (i === 0 ? { ...p, heroId: opts.heroId, picks: opts.picks, stars: opts.stars, dejavu: opts.dejavu ?? null } : p))
    .map((p) => (opts.limbo ? { ...p, dejavu: null } : p));
}

// ───────────────────────── 大廳 ─────────────────────────
// 身分：瀏覽器記一個隨機的玩家 id（dreambound.playerId）與暱稱（dreambound.nickname）。

// 房間碼：4 碼數字（使用者 2026-12-01：好唸、好打）。只有一萬組，撞到別人正在用的碼時自動換一組（見 create）。
export const CODE_LENGTH = 4;
const randomCode = () => String(Math.floor(Math.random() * 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
export const cleanCode = (text) => String(text ?? "").replace(/[^0-9]/g, "").slice(0, CODE_LENGTH);

export function createLobbyController({ content, storage, params }) {
  const local = params.get("net") === "local";
  const refs = contentRefs(content);
  const read = (key) => { try { return storage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { storage.setItem(key, value); } catch { /* 無痕模式等：不記也沒關係 */ } };
  let playerId = read("dreambound.playerId");
  if (!playerId) { playerId = `p-${Math.random().toString(36).slice(2, 10)}`; write("dreambound.playerId", playerId); }
  let name = read("dreambound.nickname") ?? "";
  let room = null; // { role, code, transport, lobby }
  let game = null, version = 0;
  const bump = () => { version++; };
  const transportFor = (role, code) => withNetControls(local ? createLocalTransport({ room: code, id: role === "host" ? "host" : `c-${playerId}-${Math.random().toString(36).slice(2, 6)}` }) : createWebRtcTransport({ room: code, role }));
  const me = () => ({ id: playerId, name: name || t("mp.lobby.noName") });
  const fmtName = (n) => t("mp.lobby.botName").replace("{n}", n);

  // 客端重新整理網頁後自動回到同一個房間（保留期 60 秒內；房主用玩家 id 認人）。紀錄放 sessionStorage：只在這個分頁有效。
  const REJOIN_KEY = "dreambound.mp.rejoin";
  const session = globalThis.sessionStorage;
  let forgotten = false; // 玩家自己離開了（回標題）：之後不要再記（離開頁面時的那一次也不記，不然重新載入又被拉回房間）
  const remember = (code) => {
    const save = () => { if (forgotten) return; try { session?.setItem(REJOIN_KEY, JSON.stringify({ code, at: Date.now(), local })); } catch { /* 存不了就不自動重連 */ } }; // local：當時用的是同機兩分頁還是 WebRTC
    save();
    globalThis.addEventListener?.("pagehide", save); // 記下離開的時間（保留期從這時候算）
  };
  function startClient(code, transport) {
    const client = createClient({ clock: () => performance.now(), transport, hostId: "host", content, refs, name, playerId });
    client.hello();
    remember(code);
    return clientGame({ client, transport, room: code });
  }

  return {
    /** 剛重新整理、而且 60 秒內還在某個房間裡：直接連回去（回傳 true＝已經在連了，主程式照常 takeGame）。 */
    rejoin() {
      let rec = null;
      try { rec = JSON.parse(session?.getItem(REJOIN_KEY) ?? "null"); } catch { rec = null; }
      if (!rec?.code || Date.now() - rec.at > LEAVE_MS || room || game) return false;
      if (!!rec.local !== local) return false; // 連線方式跟當時不一樣（網址換了）：連不回同一個房間，不要卡在「找不到房間」
      game = startClient(rec.code, transportFor("client", rec.code));
      return true;
    },
    /** 離開多人（回標題）：不要再自動連回去。 */
    forget() { forgotten = true; try { session?.removeItem(REJOIN_KEY); } catch { /* 沒關係 */ } },
    get name() { return name; },
    setName(next) { name = String(next ?? "").trim().slice(0, 12); write("dreambound.nickname", name); },
    /** 網址帶來的房間碼（邀請連結）：大廳把它預先填好。 */
    invitedCode: cleanCode(params.get("room")),
    /**
     * 上次沒打完的多人冒險（存在這個瀏覽器、而且當時自己是房主才有）：{ players: [{ id, name, heroId }], zoneId, rooms }；沒有＝null。
     * 規格：續玩由原房主重開、原玩家用原本的身分回來。
     */
    saved() {
      try {
        const run = JSON.parse(read(COOP_SAVE_KEY) ?? "null")?.run;
        if (!run?.players?.length || run.players[0].id !== playerId || run.phase === "concluded") return null;
        return { players: run.players.map((p) => ({ id: p.id, name: p.name, heroId: p.heroId })), zoneId: run.zoneId, rooms: run.cleared?.length ?? 0 };
      } catch { return null; }
    },
    /** 建立房間（自己當房主）。resume＝true：續玩上次的多人冒險（只有原本的隊友能加入，角色照存檔）。 */
    create({ resume = false } = {}) {
      if (room) return;
      const save = resume ? this.saved() : null;
      const code = randomCode();
      const transport = transportFor("host", code);
      room = { role: "host", code, transport, resume: !!save, lobby: createHostLobby({ transport, me: me(), onChange: bump, resume: save?.players ?? null }) };
      bump();
    },
    /** 用房間碼加入。 */
    join(codeText) {
      const code = cleanCode(codeText);
      if (room || code.length < CODE_LENGTH) return false;
      const transport = transportFor("client", code);
      const lobby = createClientLobby({ transport, hostId: "host", me: me(), onChange: bump });
      room = { role: "client", code, transport, lobby };
      lobby.join();
      bump();
      return true;
    },
    leave() {
      if (!room) return;
      if (room.role === "client") room.lobby.leave();
      room.transport.close();
      room = null;
      bump();
    },
    /** 大廳畫面要顯示的東西（不在房間裡＝null）。 */
    info() {
      if (!room) return null;
      // 房主：房間碼剛好有人在用 → 自動換一組再開（最多試 5 次；續玩的大廳也一樣，座位照舊）
      if (room.role === "host" && room.transport.taken && (room.retries ?? 0) < 5 && !room.lobby.seats.some((x) => !x.host && !x.absent)) {
        const retries = (room.retries ?? 0) + 1, resume = room.resume;
        room.transport.close();
        room = null;
        this.create({ resume });
        if (room) room.retries = retries;
      }
      const { role, code, lobby, transport } = room;
      const link = `${location.origin}${location.pathname}?room=${code}${local ? "&net=local" : ""}`;
      return { role, code, link, resuming: !!room.resume, seats: lobby.seats, max: room.resume ? lobby.seats.length : MAX_SEATS, settings: lobby.settings, you: lobby.you, net: transport.status ?? "connected", error: transport.error ?? null, denied: lobby.denied ?? null, canStart: role === "host" && lobby.canStart(), ready: role === "client" && lobby.ready };
    },
    /** 畫面要不要重畫：這個字串變了就重畫。 */
    key() { return room ? `${version}:${room.transport.status ?? ""}:${room.transport.error ?? ""}` : "-"; },
    // ── 電腦隊友（房主）：點隊伍的空位加入；還沒有房間就先建立一個（一個人也能玩多人模式，朋友照樣可以加入剩下的空位）──
    /** 加一位電腦隊友。角色挑一個隊伍裡還沒有人用的（都用過了就從頭輪）。 */
    addBot() {
      if (!room) this.create();
      if (room?.role !== "host") return false;
      const heroes = content.all("hero").filter((h) => !h.unavailable).map((h) => h.id);
      const used = new Set(room.lobby.seats.map((x) => x.heroId));
      const n = room.lobby.seats.filter((x) => x.bot).length + 1;
      return room.lobby.addBot(heroes.find((id) => !used.has(id)) ?? heroes[n % heroes.length], fmtName(n));
    },
    /** 第 i 個座位的電腦隊友換下一個角色。 */
    cycleBot(i) {
      if (room?.role !== "host") return false;
      const heroes = content.all("hero").filter((h) => !h.unavailable).map((h) => h.id);
      const cur = heroes.indexOf(room.lobby.seats[i]?.heroId);
      return room.lobby.setBotHero(i, heroes[(cur + 1) % heroes.length]);
    },
    removeBot(i) { return room?.role === "host" ? room.lobby.removeBot(i) : false; },
    /** 大廳每次重畫時回報目前選的角色與（房主的）設定。 */
    setPick(pick) { room?.lobby.setPick(pick); },
    setSettings(settings) { if (room?.role === "host") room.lobby.setSettings(settings); },
    /** 客端按「準備」／再按一次取消。pick＝這一刻選的角色、配裝、星座、既視感。 */
    toggleReady(pick) { if (room?.role !== "client") return; room.lobby.setPick(pick); room.lobby.setReady(!room.lobby.ready); },
    /** 房主按「全隊出發」。opts＝大廳選好的開局參數（自己的角色＋全隊的設定）。 */
    start(opts) {
      if (room?.role !== "host" || !room.lobby.canStart() || game) return false;
      if (room.resume) return this.resumeStart();
      const players = startPlayers(room.lobby.start(), opts);
      const session = createSession({ content, storage, coop: true, chooseBossUpgrade: true, startRoom: true });
      const host = createHost({ session, transport: room.transport, refs, maxSeats: players.length, names: players.map((p) => p.name) });
      seatPlayers(host, players);
      session.newCoopRun({ seed: opts.seed, difficulty: opts.difficulty, lucidDreams: opts.lucidDreams ?? [], limbo: opts.limbo ?? 0, mirageSkin: opts.mirageSkin, players });
      game = hostGame({ session, host, transport: room.transport, room: room.code });
      return true;
    },
    /** 續玩：把沒到場的人從存檔裡排除，讀檔，照座位把到場的人接回去。 */
    resumeStart() {
      const players = room.lobby.start();
      const env = JSON.parse(read(COOP_SAVE_KEY));
      keepPlayers(env.run, players.map((p) => p.id));
      write(COOP_SAVE_KEY, JSON.stringify(env));
      const session = createSession({ content, storage, coop: true, chooseBossUpgrade: true, startRoom: true });
      const host = createHost({ session, transport: room.transport, refs, maxSeats: players.length, names: players.map((p) => p.name) });
      seatPlayers(host, players);
      const r = session.continueRun();
      if (!r.ok) throw new Error(`讀不到多人存檔：${r.error}`);
      game = hostGame({ session, host, transport: room.transport, room: room.code });
      return true;
    },
    /** 遊戲開始了嗎：開始的話交出 mp 物件（只交一次）。主程式每幀問。 */
    takeGame() {
      if (!game && room?.role === "client" && room.lobby.started) game = startClient(room.code, room.transport);
      if (!game) return null;
      const out = game;
      game = null; room = null;
      return out;
    },
  };
}
