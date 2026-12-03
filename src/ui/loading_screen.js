// 讀取畫面（使用者 2026-11-30：開遊戲時先把該載入、該下載的弄好，要有進度條、風格符合遊戲）：
// 畫面本體寫在 index.html（#loading，程式還在下載時就看得到）；這裡負責進度條、狀態文字、輪播小提示與飄起的餘燼，
// runLoading(tasks, { needGesture }) 依權重合計各工作的進度，全部完成後淡出。純介面層（Math.random 沒關係）。呼叫者：main.js。
// needGesture()＝true 時（瀏覽器還不准發聲），載完先停在「點一下或按任意鍵進入」，玩家按下去那一刻聲音就解鎖、標題音樂跟著標題畫面出來（使用者 2026-12-03）。

import { t } from "../content/locale.js";

const TIPS = ["loading.tip1", "loading.tip2", "loading.tip3", "loading.tip4", "loading.tip5", "loading.tip6"];

/**
 * @param {Array<{ label: string, weight: number, run: (progress: (fraction) => void) => Promise }>} tasks 依序執行（各自回報 0–1 進度）
 * @returns {Promise<void>} 全部完成（畫面開始淡出時 resolve）
 */
export async function runLoading(tasks, { needGesture = () => false } = {}) {
  const root = document.getElementById("loading");
  if (!root) { for (const task of tasks) await task.run(() => {}); return; }
  const fill = root.querySelector(".ld-fill"), spark = root.querySelector(".ld-spark");
  const status = root.querySelector(".ld-status"), pct = root.querySelector(".ld-pct"), tip = root.querySelector(".ld-tip");
  const stopEmbers = embers(root.querySelector(".ld-embers"));
  // 小提示輪播
  let tipIndex = Math.floor(Math.random() * TIPS.length);
  const showTip = () => { tip.style.opacity = 0; setTimeout(() => { tip.textContent = t(TIPS[tipIndex++ % TIPS.length]); tip.style.opacity = 1; }, 250); };
  showTip();
  const tipTimer = setInterval(showTip, 3200);

  const total = tasks.reduce((s, x) => s + x.weight, 0) || 1;
  let base = 0;
  const set = (f) => {
    const p = Math.max(0, Math.min(1, f));
    fill.style.width = `${(p * 100).toFixed(1)}%`;
    spark.style.left = `${(p * 100).toFixed(1)}%`;
    pct.textContent = `${Math.round(p * 100)}%`;
  };
  for (const task of tasks) {
    status.textContent = task.label;
    try { await task.run((f) => set((base + task.weight * Math.max(0, Math.min(1, f))) / total)); }
    catch (err) { console.warn("讀取時發生錯誤（略過，進入遊戲時再載）", task.label, err); }
    base += task.weight;
    set(base / total);
  }
  status.textContent = t("loading.ready");
  clearInterval(tipTimer);
  if (needGesture()) {
    status.textContent = t("loading.enter");
    root.classList.add("await-gesture");
    await new Promise((r) => {
      const go = () => { window.removeEventListener("pointerdown", go, true); window.removeEventListener("keydown", go, true); r(); };
      window.addEventListener("pointerdown", go, true); window.addEventListener("keydown", go, true); // main.js 的同一個事件會解鎖聲音
    });
  }
  await new Promise((r) => setTimeout(r, 250));
  root.classList.add("done");
  setTimeout(() => { stopEmbers(); root.remove(); }, 1000);
}

/** 背景飄起的餘燼（低解析像素）。回傳停止函式。 */
function embers(canvas) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext("2d");
  const W = 320, H = 180;
  canvas.width = W; canvas.height = H;
  const motes = Array.from({ length: 46 }, () => spawn(true));
  function spawn(anywhere) {
    return { x: Math.random() * W, y: anywhere ? Math.random() * H : H + 2, vy: 4 + Math.random() * 10, sway: Math.random() * 6.28, life: 0, max: 5 + Math.random() * 6, hot: Math.random() < 0.3 };
  }
  let raf = 0, prev = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.life += dt; m.y -= m.vy * dt; m.x += Math.sin(m.sway + m.life * 1.3) * 4 * dt;
      if (m.y < -2 || m.life > m.max) { motes[i] = spawn(false); continue; }
      const a = Math.min(1, m.life) * (1 - m.life / m.max);
      ctx.fillStyle = m.hot ? `rgba(255,210,140,${a})` : `rgba(220,150,70,${a * 0.7})`;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
