// 多人的啟動（開發用入口，正式的大廳在 M6）：依網址參數決定當房主或客端，回傳主程式要用的東西。
//   ?mp=host&room=代號&heroes=hero.verdedge,hero.flinttrail&seed=數字   當房主：開一局多人（每個座位的角色先由網址決定）
//   ?mp=join&room=代號                                              當客端：加入同一台電腦上另一個分頁開的房間
//   &lag=80&jitter=20   故意加延遲與抖動（毫秒），用來看預測與平滑（只有同機兩分頁的傳輸有）
//   &net=rtc            用 WebRTC（跨電腦；需要網路，透過公開信令伺服器牽線）。沒寫＝同機兩分頁（BroadcastChannel，不用網路）
// 呼叫者：src/main.js（只有網址帶 mp 時）。

import { createSession } from "../run/session.js";
import { t } from "../content/locale.js";
import { fmt } from "../ui/dom.js";
import { contentRefs } from "./snapshot.js";
import { createHost } from "./host.js";
import { createClient } from "./client.js";
import { createLocalTransport } from "./transport_local.js";
import { createWebRtcTransport } from "./transport_webrtc.js";
import { startHostClock } from "./host_clock.js";
import { hostFacade, clientFacade } from "./mp_session.js";

/** 回傳 { mode, session（替身，見 mp_session.js）, startClock(onTicks)（只有房主有）, statusText() }。 */
export function startMultiplayer({ params, content, storage }) {
  const mode = params.get("mp"), room = params.get("room") ?? "test";
  const lag = Number(params.get("lag") ?? 0), jitter = Number(params.get("jitter") ?? 0);
  const refs = contentRefs(content);
  const rtc = params.get("net") === "rtc";
  const transportFor = (role, id) => (rtc ? createWebRtcTransport({ room, role }) : createLocalTransport({ room, id, lag, jitter }));
  /** 過房提案的一行提示（房主從 session 讀、客端從房主送來的資料讀）。 */
  const travelNote = (tr) => (!tr ? "" : "　｜　" + (tr.waiting?.length ? fmt(t("mp.travel.waiting"), { who: tr.waiting.map((i) => i + 1).join("、") }) : fmt(t("mp.travel.countdown"), { n: tr.seconds, ready: tr.ready.length })));
  /** 傳輸層的狀態文字（WebRTC 才有：信令中、等人、失敗原因）。 */
  const netNote = (transport) => (transport.status === "failed" ? `　✕ ${transport.error}` : transport.status && transport.status !== "connected" ? `　（${t("mp.net." + transport.status)}）` : "");
  if (mode === "host") {
    const heroes = (params.get("heroes") ?? "hero.verdedge,hero.flinttrail").split(",").slice(0, 4);
    const session = createSession({ content, storage, coop: true, chooseBossUpgrade: true });
    const transport = transportFor("host", "host");
    const host = createHost({ session, transport, refs });
    session.newCoopRun({ seed: Number(params.get("seed") ?? Date.now() % 1000000), players: heroes.map((heroId, i) => ({ id: `p${i + 1}`, heroId })) });
    let clock = null;
    return {
      mode, session: hostFacade(session, host, 0),
      startClock(onTicks) { clock = startHostClock(onTicks); return clock; },
      statusText: () => fmt(t("mp.status.host"), { room, seats: host.seats, max: heroes.length, rate: clock ? clock.rate().toFixed(0) : "-" }) + netNote(transport) + travelNote(session.travelInfo()),
    };
  }
  const id = `c${Math.random().toString(36).slice(2, 8)}`;
  const transport = transportFor("client", id);
  const client = createClient({ transport, hostId: "host", content, refs });
  client.hello();
  const facade = clientFacade(client);
  return {
    mode: "join", session: facade, startClock: null,
    statusText: () => (client.status === "room" ? fmt(t("mp.status.client"), { room, seat: client.seat + 1 }) : client.status === "waiting" ? t("mp.status.waiting") : fmt(t("mp.status.connecting"), { room })) + netNote(transport) + travelNote(client.ready ? facade.world?.loot?.ui?.travel : null),
  };
}

/** 畫面左上角的一行多人狀態（房主看得到實際的模擬速度：切到背景時有沒有掉下來）。 */
export function createStatusLine(mp) {
  const el = document.createElement("div");
  el.id = "mp-status";
  el.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:50;font:12px/1.4 monospace;color:#e8d9a8;background:rgba(10,12,18,.72);padding:3px 8px;border:1px solid rgba(232,217,168,.35);pointer-events:none";
  document.body.appendChild(el);
  let last = "";
  return { update() { const text = mp.statusText(); if (text !== last) { el.textContent = text; last = text; } } };
}
