// 連線測試用的開關（測試控制台的 drop／back／lag 指令用）：包在任何一種傳輸外面，可以模擬「這一邊斷線」與「這一邊送出去的訊息有延遲」。
//   controls.mute(秒)   這一邊不送也不收（像網路斷了）；給秒數＝時間到自動恢復，不給＝直到 unmute()
//   controls.setLag(毫秒, 抖動)   這一邊送出的訊息延後（保持順序）
// 介面跟傳輸一樣（send、broadcast、onMessage、onPeerClose、close、status、error、peers），房主端與客端的程式不用知道有這一層。
// 呼叫者：src/net/mp_boot.js（每條傳輸都包一層）；指令在 src/ui/dev_console.js。

export function withNetControls(transport) {
  let muted = false, timer = null, lag = 0, jitter = 0, lastAt = 0;
  const later = (fn) => {
    if (lag <= 0 && jitter <= 0) return fn();
    const at = Math.max(lastAt, performance.now() + lag + Math.random() * jitter);
    lastAt = at;
    setTimeout(() => { if (!muted) fn(); }, at - performance.now());
  };
  const wrapped = {
    get id() { return transport.id; },
    get status() { return muted ? "failed" : transport.status; },
    get error() { return muted ? "測試：模擬斷線中（控制台輸入 back 恢復）" : transport.error; },
    get peers() { return transport.peers; },
    onMessage: null, onPeerClose: null,
    send(to, msg) { if (!muted) later(() => transport.send(to, msg)); },
    broadcast(msg) { if (!muted) later(() => transport.broadcast(msg)); },
    close() { transport.close(); },
    controls: {
      get muted() { return muted; },
      get lag() { return lag; },
      get jitter() { return jitter; },
      mute(seconds = 0) {
        muted = true;
        clearTimeout(timer);
        if (seconds > 0) timer = setTimeout(() => { muted = false; }, seconds * 1000);
      },
      unmute() { muted = false; clearTimeout(timer); },
      setLag(ms = 0, jit = 0) { lag = Math.max(0, ms); jitter = Math.max(0, jit); },
    },
  };
  transport.onMessage = (from, msg) => { if (!muted) wrapped.onMessage?.(from, msg); };
  transport.onPeerClose = (peer) => wrapped.onPeerClose?.(peer);
  return wrapped;
}
