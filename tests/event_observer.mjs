// 事件的「觀察」（架構整理第 3 輪：事件目錄，docs/arch/R3_EVENT_CATALOG.md）：掛在發出事件的函式上（src/sim/world.js setEmitWatcher），
// 整套測試期間記下每個事件名稱出現幾次、每個欄位出現幾次與值的型別、單人／多人分開算、第一個發出它的測試、一筆樣本。
// 只讀事件：不改事件、不改 world、自己的錯誤自己吞掉（不能讓模擬看到例外）。
// 呼叫者：tests/run_all.mjs --observe-events=<檔案>（結束時寫成 JSON）；tools/event_inventory.mjs --observe 讀那個檔案寫盤點。

const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

/** 樣本：JSON 能存的樣子（函式、循環參照會被拿掉）。太大的（> 6 KB）只留欄位名稱。 */
function sampleOf(event) {
  try {
    const text = JSON.stringify(event);
    if (text.length <= 6144) return JSON.parse(text);
  } catch { /* 循環參照之類：退回只留欄位 */ }
  return { "#tooBig": Object.keys(event) };
}

export function createEventObserver() {
  const stats = new Map(); // 事件名稱 → { n, single: { n, fields }, multi: { n, fields }, firstIn, sample, sampleMulti }
  let label = null;
  const part = () => ({ n: 0, fields: {} });
  function watch(event, world) {
    try {
      let s = stats.get(event.kind);
      if (!s) { s = { n: 0, single: part(), multi: part(), firstIn: label, sample: null }; stats.set(event.kind, s); }
      s.n++;
      const multi = (world?.heroes?.length ?? 1) > 1;
      const p = multi ? s.multi : s.single;
      p.n++;
      for (const k of Object.keys(event)) {
        const f = (p.fields[k] ??= { n: 0, types: {} });
        f.n++;
        const ty = typeOf(event[k]);
        f.types[ty] = (f.types[ty] ?? 0) + 1;
      }
      // 樣本優先用單人的（重新發出時 emit 不會再加 heroId）；只在多人出現過的才用多人的
      if (!s.sample || (s.sampleMulti && !multi)) { s.sample = sampleOf(event); s.sampleMulti = multi; }
    } catch { /* 觀察不能影響模擬 */ }
  }
  return {
    watch,
    /** 目前在跑哪個測試（記「第一個發出它的測試」用）。 */
    setLabel(l) { label = l; },
    /** 全部結果（純資料，依名稱排序）。 */
    result() {
      const events = {};
      for (const name of [...stats.keys()].sort()) events[name] = stats.get(name);
      return { events };
    },
  };
}
