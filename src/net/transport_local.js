// 同一台電腦、同一個瀏覽器的兩個分頁之間的傳輸（BroadcastChannel）：開發與測試多人用，不需要任何伺服器。
// 介面跟其他傳輸一樣：id、send(to, msg)、broadcast(msg)、onMessage = (from, msg) => {}、close()。
// lag／jitter（毫秒）：故意加上延遲與抖動（保持順序），因為同機兩分頁幾乎零延遲，看不出預測與平滑做得對不對。
// 之後的 WebRTC 傳輸（src/net/transport_webrtc.js，M3 後段）是同一個介面，房主與客端的程式不用改。
// 呼叫者：src/net/mp_boot.js。

export function createLocalTransport({ room, id, lag = 0, jitter = 0 }) {
  const channel = new BroadcastChannel(`dreambound:${room}`);
  let lastAt = 0;
  const transport = {
    id, onMessage: null,
    send(to, msg) {
      const packet = { from: id, to, msg };
      if (lag <= 0 && jitter <= 0) return channel.postMessage(packet);
      const at = Math.max(lastAt, performance.now() + lag + Math.random() * jitter); // 不讓後送的先到（像可靠有序的通道）
      lastAt = at;
      setTimeout(() => channel.postMessage(packet), at - performance.now());
    },
    broadcast(msg) { transport.send("*", msg); },
    close() { channel.close(); },
  };
  channel.onmessage = (ev) => {
    const p = ev.data;
    if (!p || p.from === id || (p.to !== id && p.to !== "*")) return;
    transport.onMessage?.(p.from, p.msg);
  };
  return transport;
}
