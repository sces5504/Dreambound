// 標題畫面閒置（使用者 2026-11-30）：10 秒沒有任何操作 → 介面「化成灰」消失（灰燼粒子從每個按鈕、標題飄起，元素本身褪成灰再淡出），
// 讓玩家欣賞示範戰鬥，底下顯示「按任意鍵開始」；按任何鍵或點滑鼠 → 介面浮回來（這一下不會觸發按鈕）。
// 純介面層（DOM＋一張 2D 畫布的灰燼），用 Math.random 沒關係。呼叫者：main.js（syncUi 每幀 update(view === "title")）。

import { t } from "../content/locale.js";

const IDLE_SECONDS = 10;

export function createTitleIdle(root) {
  let last = performance.now(), hidden = false, active = false;
  const prompt = document.createElement("div");
  prompt.className = "title-idle-prompt hidden";
  prompt.textContent = t("ui.title.pressAnyKey");
  document.body.appendChild(prompt);
  const canvas = document.createElement("canvas");
  canvas.className = "title-ash";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  let ash = [], raf = 0;

  /** 從每個看得到的介面元素的範圍撒出灰燼（化灰）。 */
  function burst() {
    canvas.width = innerWidth; canvas.height = innerHeight;
    const els = [...root.querySelectorAll(".title-logo, .title-menu .btn, .title-screen > div:not(.title-logo):not(.title-menu)")].filter((e) => e.offsetParent !== null);
    for (const e of els) {
      const r = e.getBoundingClientRect();
      const n = Math.min(160, Math.round((r.width * r.height) / 140));
      for (let i = 0; i < n; i++) {
        ash.push({ x: r.left + Math.random() * r.width, y: r.top + Math.random() * r.height, vx: (Math.random() - 0.3) * 18, vy: -(12 + Math.random() * 30), life: 1.2 + Math.random() * 1.4, t: -Math.random() * 0.5, s: Math.random() < 0.3 ? 2 : 1, c: Math.random() < 0.25 ? "255,190,120" : Math.random() < 0.5 ? "150,140,130" : "90,84,80" });
      }
    }
    if (!raf) { let prev = performance.now(); const tick = (now) => { const dt = Math.min(0.05, (now - prev) / 1000); prev = now; step(dt); raf = ash.length ? requestAnimationFrame(tick) : 0; }; raf = requestAnimationFrame(tick); }
  }
  function step(dt) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ash = ash.filter((p) => (p.t += dt) < p.life);
    for (const p of ash) {
      if (p.t < 0) continue;
      p.x += (p.vx + Math.sin(p.t * 3 + p.y * 0.05) * 8) * dt; p.y += p.vy * dt; p.vy -= 4 * dt;
      const a = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = `rgba(${p.c},${a})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
  }

  function hide() {
    hidden = true;
    burst();
    root.classList.add("idle-ash");
    prompt.classList.remove("hidden");
  }
  function show() {
    hidden = false;
    root.classList.remove("idle-ash");
    prompt.classList.add("hidden");
  }

  // 任何操作：重新計時；介面藏起來時這一下只用來叫回介面（擋掉，不要誤按到按鈕）
  const wake = (ev) => {
    last = performance.now();
    if (active && hidden) { show(); ev.preventDefault(); ev.stopPropagation(); }
  };
  for (const type of ["keydown", "mousedown", "wheel", "touchstart"]) window.addEventListener(type, wake, { capture: true, passive: false });
  window.addEventListener("mousemove", () => { if (!hidden) last = performance.now(); }, { passive: true }); // 滑鼠移動只延後計時，不會叫回介面

  return {
    /** 每幀呼叫：onTitle＝目前在標題畫面。 */
    update(onTitle) {
      if (!onTitle) { active = false; if (hidden) show(); last = performance.now(); return; }
      if (!active) { active = true; last = performance.now(); }
      if (!hidden && performance.now() - last > IDLE_SECONDS * 1000) hide();
    },
    get hidden() { return hidden; },
  };
}
