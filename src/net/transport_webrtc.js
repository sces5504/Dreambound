// 真正跨電腦的傳輸：WebRTC 資料通道（點對點），用 PeerJS（src/vendor/peerjs）與它的公開信令伺服器牽線。
// 房主是星狀的中心：每位客端各有一條連到房主的通道，客端之間不直接連。通道是「可靠、保持順序」的。
// 介面跟其他傳輸一樣：id、send(to, msg)、broadcast(msg)、onMessage = (from, msg) => {}、close()，另外：
//   status："signaling"（跟信令伺服器連線中）｜"waiting"（房主：等人加入）｜"connecting"（客端：跟房主打洞中）｜"connected"｜"failed"
//   error：失敗原因（給畫面顯示）；peers：目前連著的對象；onPeerClose = (id) => {}
// 信令只交換連線資訊（房間代號變成的 id、位址），遊戲資料不經過它。信令與 ICE 伺服器都可以換：這個檔與 ice_config.js。
// 客端程式一律把房主叫做 "host"（不管 PeerJS 給的 id 是什麼）。呼叫者：src/net/mp_boot.js。

import { iceServers } from "./ice_config.js";
import { splitMessage, createAssembler } from "./chunks.js"; // 單一訊息有大小上限：切段送、收到再組回來

const SCRIPT = new URL("../vendor/peerjs/peerjs.min.js", import.meta.url).href;
const hostPeerId = (room) => `dreambound-${String(room).toLowerCase().replace(/[^a-z0-9]/g, "")}-host`;

let loading = null;
/** 需要時才載入 PeerJS（它是傳統腳本，載入後提供全域的 Peer）。 */
function loadPeerJs() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  loading ??= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.onload = () => resolve(globalThis.Peer);
    el.onerror = () => reject(new Error("載入 PeerJS 失敗"));
    document.head.appendChild(el);
  });
  return loading;
}

/** role："host"｜"client"；room：房間代號。馬上回傳傳輸物件（連線在背景建立；連上之前送的訊息會先排隊）。 */
export function createWebRtcTransport({ room, role }) {
  const conns = new Map(); // 對方的 id（客端這邊固定叫 "host"）→ 連線
  const queued = []; // 連上之前要送的訊息 [to, msg]
  let peer = null, sendSeq = 0;
  /** 真正送出：切成小段（src/net/chunks.js）。 */
  const sendOn = (conn, msg) => { for (const part of splitMessage(msg, ++sendSeq)) conn.send(part); };
  const transport = {
    id: role === "host" ? "host" : "client", role, status: "signaling", error: null, onMessage: null, onPeerClose: null,
    get peers() { return [...conns.keys()]; },
    send(to, msg) {
      const conn = conns.get(to);
      if (conn?.open) sendOn(conn, msg);
      else if (role === "client") queued.push([to, msg]); // 客端：等跟房主連上再送（例如一開始的報到）
    },
    broadcast(msg) { for (const conn of conns.values()) if (conn.open) sendOn(conn, msg); },
    close() { peer?.destroy(); conns.clear(); },
  };
  const fail = (reason) => { transport.status = "failed"; transport.error = reason; };

  function adopt(conn, name) {
    const assembler = createAssembler();
    conn.on("open", () => {
      conns.set(name, conn);
      transport.status = "connected";
      for (const [to, msg] of queued.splice(0)) if (to === name) sendOn(conn, msg);
    });
    conn.on("data", (part) => { const msg = assembler.add(part); if (msg !== undefined) transport.onMessage?.(name, msg); });
    conn.on("close", () => { conns.delete(name); transport.onPeerClose?.(name); if (role === "client") fail("跟房主的連線中斷了"); });
    conn.on("error", (err) => { if (role === "client") fail(`連線錯誤：${err?.type ?? err}`); });
  }

  Promise.all([loadPeerJs(), iceServers()]).then(([Peer, servers]) => {
    const options = { config: { iceServers: servers }, debug: 1 };
    peer = role === "host" ? new Peer(hostPeerId(room), options) : new Peer(options);
    peer.on("open", () => {
      if (role === "host") { transport.status = "waiting"; return; }
      transport.status = "connecting";
      adopt(peer.connect(hostPeerId(room), { reliable: true, serialization: "json" }), "host");
    });
    if (role === "host") peer.on("connection", (conn) => adopt(conn, conn.peer)); // 房主：每位客端用他的 PeerJS id 當名字
    peer.on("disconnected", () => { if (transport.status !== "failed") peer.reconnect(); }); // 跟信令伺服器斷了：已經連上的通道不受影響，重連信令就好
    peer.on("error", (err) => {
      const type = err?.type ?? "unknown";
      if (type === "unavailable-id") { transport.taken = true; fail("這個房間代號已經有人在用了"); } // taken：大廳會自動換一個房間碼再開（src/net/mp_boot.js）
      else if (type === "peer-unavailable") fail("找不到這個房間（房主還沒開，或代號打錯）");
      else if (type === "network" || type === "server-error" || type === "socket-error" || type === "socket-closed") fail("連不上信令伺服器（檢查網路）");
      else if (type === "webrtc") fail("兩邊的網路無法直接連線（可能需要轉送伺服器）");
      else if (type === "browser-incompatible") fail("這個瀏覽器不支援 WebRTC");
      else fail(`連線失敗：${type}`);
    });
  }).catch((err) => fail(String(err.message ?? err)));
  return transport;
}
