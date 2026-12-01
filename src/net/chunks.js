// 把訊息切成小段再送、收到後組回來。WebRTC 資料通道（PeerJS 的 JSON 通道）單一訊息大約 16 KB 就會被拒絕，
// 而進房時的完整狀態有幾十 KB，所以每則訊息都先變成文字、每 CHUNK_CHARS 個字一段。通道是可靠有序的，段會照順序到。
//   splitMessage(msg, id) → [{ k: id, i: 第幾段, n: 共幾段, t: 這一段的文字 }, …]
//   createAssembler()     → add(段) 回傳組好的訊息（還沒收齊回傳 undefined）
// 呼叫者：src/net/transport_webrtc.js；測試 tests/net_core.test.mjs。

export const CHUNK_CHARS = 4000; // 一段幾個字（文字再包成 JSON 會多一點跳脫字元；中文一個字 3 bytes，留足餘裕）

export function splitMessage(msg, id) {
  const text = JSON.stringify(msg);
  const n = Math.max(1, Math.ceil(text.length / CHUNK_CHARS));
  return Array.from({ length: n }, (_, i) => ({ k: id, i, n, t: text.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS) }));
}

export function createAssembler() {
  const pending = new Map(); // id → 已收到的段
  return {
    add(part) {
      if (!part || typeof part.t !== "string") return undefined;
      if (part.n === 1) return JSON.parse(part.t);
      const list = pending.get(part.k) ?? [];
      list[part.i] = part.t;
      pending.set(part.k, list);
      if (list.filter((x) => x !== undefined).length < part.n) return undefined;
      pending.delete(part.k);
      return JSON.parse(list.join(""));
    },
  };
}
