// 記憶體裡的假網路（測試用）：可以設延遲、抖動、掉包，時間由測試自己推進（不用真的時鐘，結果可重現）。
// 介面跟真的傳輸（src/net/transport_local.js 等）一樣：
//   endpoint.id、endpoint.send(to, msg)、endpoint.broadcast(msg)、endpoint.onMessage = (from, msg) => {}、endpoint.close()
// 呼叫者：tests/net_core.test.mjs。

import { createRng, nextFloat } from "../sim/rng.js";

/**
 * options：{ latency 毫秒, jitter 毫秒（0–jitter 隨機加上去）, loss 掉包機率 0–1, seed, ordered（預設 true：同一對端點之間保持順序，像可靠通道）,
 *   spike: { chance, ms }（每則訊息有 chance 的機率多卡 ms 毫秒：模擬可靠通道掉包後重傳——後面的訊息會被它擋住，然後一起到）}
 */
export function createHub({ latency = 0, jitter = 0, loss = 0, seed = 1, ordered = true, spike = null } = {}) {
  const rng = createRng(seed);
  const endpoints = new Map();
  let now = 0, order = 0;
  let queue = []; // { at, order, from, to, text }
  const lastAt = new Map(); // "from>to" → 最後一筆的送達時間（保持順序用）
  const hub = {
    options: { latency, jitter, loss },
    sent: 0, dropped: 0, bytes: 0,
    get now() { return now; },
    endpoint(id) {
      const ep = {
        id, onMessage: null,
        lossy: loss > 0 || !ordered, // 會掉包／不保序：客端要把還沒確認的輸入重送（真的傳輸都是可靠有序的，沒有這個欄位）
        send(to, msg) {
          const text = JSON.stringify(msg); // 真的網路會把物件變成文字：這裡也一樣，才抓得到不能 JSON 的東西
          hub.sent++; hub.bytes += text.length;
          if (hub.options.loss > 0 && nextFloat(rng) < hub.options.loss) { hub.dropped++; return; }
          let at = now + hub.options.latency + (hub.options.jitter > 0 ? nextFloat(rng) * hub.options.jitter : 0);
          if (spike && nextFloat(rng) < spike.chance) at += spike.ms;
          at += hub.options.extraFrom?.[id] ?? 0; // 測試：只讓某一邊「送出去」的訊息變慢（hub.options.extraFrom = { 端點 id: 毫秒 }）
          const key = `${id}>${to}`;
          if (ordered) { at = Math.max(at, lastAt.get(key) ?? 0); lastAt.set(key, at); }
          queue.push({ at, order: order++, from: id, to, text });
        },
        broadcast(msg) { for (const other of endpoints.keys()) if (other !== id) ep.send(other, msg); },
        close() { endpoints.delete(id); },
      };
      endpoints.set(id, ep);
      return ep;
    },
    /** 把時間往前推 ms 毫秒，送達到期的訊息。 */
    advance(ms) {
      now += ms;
      const due = queue.filter((m) => m.at <= now).sort((a, b) => a.at - b.at || a.order - b.order);
      queue = queue.filter((m) => m.at > now);
      for (const m of due) endpoints.get(m.to)?.onMessage?.(m.from, JSON.parse(m.text));
    },
  };
  return hub;
}
