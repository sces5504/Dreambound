// WebRTC 穿透用的伺服器清單（ICE servers）。
// 目前只有公開的 STUN（告訴瀏覽器自己的對外位址，免費、不經手遊戲資料）。這樣家用固網之間、固網對手機網路通常連得上；
// 兩邊都在電信商共用位址（例如兩台都接手機熱點）時可能連不上，那時需要 TURN（轉送伺服器）。
// **預留**（使用者指示）：之後要加 TURN，只改這個函式——改成向自己的後端要短期憑證再回傳
//   [{ urls: "turns:…:443?transport=tcp", username, credential }]；憑證不能寫死在前端（規格：密鑰不放前端）。
// 查證資料與備案（自架信令＋TURN、WebSocket 轉送）在 docs/MULTIPLAYER_HANDOFF.md 6.5。呼叫者：src/net/transport_webrtc.js。

export async function iceServers() {
  return [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
}
