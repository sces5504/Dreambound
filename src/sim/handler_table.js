// 處理器總表（技能、精華、星座、房間修飾器）：本體寫在各自檔案，批次內容（src/sim/batches/）的處理器在「查的時候」才合併。
// 為什麼不用一般物件合併：批次檔會 import 本體檔案（循環 import），載入順序不同時批次總表可能還沒初始化。
// 用 Proxy 每次查找都先看本體、再看批次，就跟載入順序無關。呼叫者：sim/skills/index.js、sim/essences.js、sim/stars.js、sim/room_mods.js。

export function handlerTable(base, getBatch) {
  const batch = () => { try { return getBatch() ?? {}; } catch { return {}; } }; // 批次總表還沒初始化 → 先當作空的
  return new Proxy(base, {
    get: (t, k) => (k in t ? t[k] : batch()[k]),
    has: (t, k) => k in t || k in batch(),
    ownKeys: (t) => [...new Set([...Reflect.ownKeys(t), ...Reflect.ownKeys(batch())])],
    getOwnPropertyDescriptor: (t, k) => {
      if (Object.prototype.hasOwnProperty.call(t, k)) return Reflect.getOwnPropertyDescriptor(t, k);
      const b = batch();
      return Object.prototype.hasOwnProperty.call(b, k) ? { value: b[k], enumerable: true, configurable: true, writable: true } : undefined;
    },
  });
}
