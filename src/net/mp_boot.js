// 多人的啟動（開發用入口，正式的大廳在 M6）：依網址參數決定當房主或客端，回傳主程式要用的東西。
//   ?mp=host&room=代號&heroes=hero.verdedge,hero.flinttrail&seed=數字   當房主：開一局多人（每個座位的角色先由網址決定）
//   ?mp=join&room=代號                                              當客端：加入同一台電腦上另一個分頁開的房間
//   &lag=80&jitter=20   故意加延遲與抖動（毫秒），用來看預測與平滑
// 目前的傳輸是同機兩分頁（src/net/transport_local.js）；WebRTC 傳輸完成後在這裡換。
// 呼叫者：src/main.js（只有網址帶 mp 時）。

import { createSession } from "../run/session.js";
import { t } from "../content/locale.js";
import { fmt } from "../ui/dom.js";
import { contentRefs } from "./snapshot.js";
import { createHost } from "./host.js";
import { createClient } from "./client.js";
import { createLocalTransport } from "./transport_local.js";
import { startHostClock } from "./host_clock.js";
import { hostFacade, clientFacade } from "./mp_session.js";

/** 回傳 { mode, session（替身，見 mp_session.js）, startClock(onTicks)（只有房主有）, statusText() }。 */
export function startMultiplayer({ params, content, storage }) {
  const mode = params.get("mp"), room = params.get("room") ?? "test";
  const lag = Number(params.get("lag") ?? 0), jitter = Number(params.get("jitter") ?? 0);
  const refs = contentRefs(content);
  if (mode === "host") {
    const heroes = (params.get("heroes") ?? "hero.verdedge,hero.flinttrail").split(",").slice(0, 4);
    const session = createSession({ content, storage, coop: true, chooseBossUpgrade: true });
    const host = createHost({ session, transport: createLocalTransport({ room, id: "host", lag, jitter }), refs });
    session.newCoopRun({ seed: Number(params.get("seed") ?? Date.now() % 1000000), players: heroes.map((heroId, i) => ({ id: `p${i + 1}`, heroId })) });
    let clock = null;
    return {
      mode, session: hostFacade(session, host, 0),
      startClock(onTicks) { clock = startHostClock(onTicks); return clock; },
      statusText: () => fmt(t("mp.status.host"), { room, seats: host.seats, max: heroes.length, rate: clock ? clock.rate().toFixed(0) : "-" }),
    };
  }
  const id = `c${Math.random().toString(36).slice(2, 8)}`;
  const client = createClient({ transport: createLocalTransport({ room, id, lag, jitter }), hostId: "host", content, refs });
  client.hello();
  return {
    mode: "join", session: clientFacade(client), startClock: null,
    statusText: () => (client.status === "room" ? fmt(t("mp.status.client"), { room, seat: client.seat + 1 }) : client.status === "waiting" ? t("mp.status.waiting") : fmt(t("mp.status.connecting"), { room })),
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
