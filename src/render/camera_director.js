// 運鏡導演（只在顯示層）：讀模擬的 cutscene.start／cutscene.skip／cutscene.end 與 camera.cue 事件，
// 決定鏡頭要看哪裡、拉多近，並畫電影黑邊與首領名稱字卡（DOM 疊層，不受後製縮放影響）。
// 時間跟著模擬 tick 走（tickCamera 每 tick 呼叫 tick()），所以同一段演出在任何螢幕更新率下鏡頭路徑都一樣。
// 鏡頭腳本 shots：[{ t 秒, focus: "hero" | { entityId, dx?, dy? } | { x, y }, zoom, ease 秒（追上需要的大約時間） }]，由 src/sim/cutscene.js 的呼叫者提供。
// 呼叫者：renderer.js（handle、tick、target、zoom、reset）、hd2d/view.js 與 hd2d/camera_rig.js（新畫面同一個導演）。

import { t as tr } from "../content/locale.js";

const DT = 1 / 60;

/** 遊戲裡用到的縮放範圍（運鏡腳本與推鏡的 zoom；平常 1）：最遠 0.8、最近 2.1。HD-2D 的地形與景物要在整個範圍、16:9 與 21:9 都沒有破洞（tests/hd2d_zone_rules.mjs；地形補充包 ACCEPTANCE 第 5 條）。 */
export const ZOOM_RANGE = Object.freeze([0.8, 2.1]);

export function createCameraDirector({ dom = true } = {}) {
  let scene = null; // { shots, time, letterbox, ending }
  let cue = null; // { focus, zoom, time, seconds }
  let zoom = 1;
  let bars = 0; // 黑邊 0..1
  let el = null, titleEl = null, skipEl = null;

  function ensureDom() {
    if (!dom || el || typeof document === "undefined") return;
    el = document.createElement("div");
    el.className = "cinema";
    el.innerHTML = `<div class="cinema-bar top"></div><div class="cinema-bar bottom"></div><div class="cinema-title"><div class="ct-sub"></div><div class="ct-name"></div><div class="ct-line"></div></div><div class="cinema-skip"></div>`;
    document.body.appendChild(el);
    titleEl = el.querySelector(".cinema-title");
    skipEl = el.querySelector(".cinema-skip");
  }

  function handle(ev) {
    if (ev.kind === "cutscene.start") {
      ensureDom();
      scene = { shots: ev.shots ?? [], time: 0, letterbox: ev.letterbox !== false, ending: false, seconds: ev.seconds };
      if (el) {
        el.classList.toggle("on", scene.letterbox);
        if (ev.title?.nameKey) {
          titleEl.querySelector(".ct-name").textContent = tr(ev.title.nameKey);
          const sub = ev.title.subKey ? tr(ev.title.subKey) : ""; titleEl.querySelector(".ct-sub").textContent = sub === ev.title.subKey ? "" : sub;
          titleEl.classList.remove("show"); void titleEl.offsetWidth; titleEl.classList.add("show");
        }
        skipEl.textContent = ev.skippable ? tr("ui.cutscene.skip") : "";
      }
    } else if (ev.kind === "cutscene.skip" || ev.kind === "cutscene.end") {
      if (scene) scene.ending = true;
      if (ev.kind === "cutscene.end") scene = null;
      if (el) { el.classList.remove("on"); titleEl.classList.remove("show"); skipEl.textContent = ""; }
    } else if (ev.kind === "camera.cue") {
      cue = { focus: ev.focus ?? "hero", zoom: ev.zoom ?? 1.15, time: 0, seconds: ev.seconds ?? 0.6, shape: ev.shape ?? "bump" }; // shape：bump 推近後回彈、hold 停在 zoom、out 從 zoom 以 EaseInOutQuad 回到 1
    }
  }

  /** 每個模擬 tick 推進演出時間。 */
  function tick() {
    if (scene) scene.time += DT;
    if (cue && (cue.time += DT) > cue.seconds) cue = null;
    bars += ((scene?.letterbox && !scene.ending ? 1 : 0) - bars) * 0.12;
  }

  /** 目前這一刻的鏡頭腳本（最後一個 t ≤ 現在的 shot）。 */
  function currentShot() {
    if (scene && !scene.ending && scene.shots.length) {
      let s = scene.shots[0];
      for (const x of scene.shots) if (x.t <= scene.time) s = x;
      return s;
    }
    if (cue) {
      const k = Math.min(1, cue.time / cue.seconds);
      if (cue.shape === "hold") return { focus: cue.focus, zoom: cue.zoom, ease: 0.3 };
      if (cue.shape === "out") { const q = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; return { focus: cue.focus, zoom: 1 + (cue.zoom - 1) * (1 - q), ease: 0.15 }; }
      return { focus: cue.focus, zoom: 1 + (cue.zoom - 1) * Math.sin(Math.PI * k), ease: 0.15 }; // 推近後回彈
    }
    return null;
  }

  /** 鏡頭目標（世界座標）與追上的速度；沒有演出時回傳 null（照常跟隨英雄）。 */
  function target(world) {
    const s = currentShot();
    const wantZoom = s?.zoom ?? 1;
    zoom += (wantZoom - zoom) * (s ? Math.min(1, DT / Math.max(0.05, (s.ease ?? 0.6) * 0.45)) : 0.08);
    if (Math.abs(zoom - 1) < 0.002 && !s) zoom = 1;
    if (!s) return null;
    let p = null;
    if (s.focus === "hero" || !s.focus) p = world.hero;
    else if (s.focus.entityId !== undefined) {
      const e = world.entities.find((en) => en.id === s.focus.entityId);
      p = e ? { x: e.x + (s.focus.dx ?? 0), y: e.y + (s.focus.dy ?? 0) } : world.hero; // dx／dy：跟著實體、再偏一點（首領登場的遠景）
    } else p = s.focus;
    return { x: p.x, y: p.y, k: Math.min(1, DT / Math.max(0.05, (s.ease ?? 0.6) * 0.45)) };
  }

  function reset() {
    scene = null; cue = null; zoom = 1; bars = 0;
    if (el) { el.classList.remove("on"); titleEl.classList.remove("show"); skipEl.textContent = ""; }
  }

  /** letterbox＝電影黑邊拉出來多少（0..1；DOM 的黑邊照 CSS 動畫，這個數字給測試與除錯看）。 */
  return { handle, tick, target, reset, get zoom() { return zoom; }, get active() { return !!scene; }, get letterbox() { return bars; } };
}
