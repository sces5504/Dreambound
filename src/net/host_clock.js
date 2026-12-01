// 房主的模擬時鐘：用背景 Worker 的計時器每 1/60 秒叫一次，而不是靠畫面更新（requestAnimationFrame）。
// 原因：分頁切到背景時 requestAnimationFrame 會停、主執行緒的計時器會被降到每秒一次，全隊就卡住了。
// Worker 的計時器通常不受這個限制（瀏覽器沒有保證；見 docs/MULTIPLAYER_HANDOFF.md 6.5）。另外持有一個「網頁鎖」，
// 讓 Chrome 的省電模式不要凍結這個分頁。仍然擋不住：電腦休眠、視窗最小化或被完全蓋住、分頁被記憶體回收。
// 呼叫者：src/net/mp_boot.js（只有多人房主用；單人維持原本的畫面驅動）。

const WORKER_SOURCE = `
  let last = performance.now(), acc = 0;
  setInterval(() => {
    const now = performance.now();
    acc += now - last; last = now;
    const n = Math.floor(acc / (1000 / 60));
    if (n > 0) { acc -= n * (1000 / 60); postMessage(n); }
  }, 4);
`;

/** onTicks(n)：該推進 n 個 tick 了（落後太多時一次最多 maxCatchUp 個，其餘丟掉）。回傳 { stop(), rate() }。 */
export function startHostClock(onTicks, { maxCatchUp = 12 } = {}) {
  const worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" })));
  let count = 0, windowStart = performance.now(), rate = 60;
  worker.onmessage = (ev) => {
    const n = Math.min(maxCatchUp, ev.data);
    count += n;
    const now = performance.now();
    if (now - windowStart >= 1000) { rate = (count * 1000) / (now - windowStart); count = 0; windowStart = now; }
    onTicks(n);
  };
  // 網頁鎖：一直不放開（分頁關掉時瀏覽器會自己釋放）
  navigator.locks?.request("dreambound-host", () => new Promise(() => {})).catch(() => {});
  return { stop: () => worker.terminate(), rate: () => rate }; // rate＝最近一秒實際跑了幾個 tick（畫面上顯示給房主看）
}
