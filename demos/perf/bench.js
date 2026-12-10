// 幀時間量測（demos/perf/index.html 載入）：用固定的場景比較「畫一幀要多久」，HD-2D 每個階段都跟 1.10 的基準對照。
// 做法：真的模擬＋自動駕駛（固定種子 → 每次跑的內容一樣）；每個 tick 畫一幀，畫完強制等顯示卡做完（gl.finish＋讀一個像素）再計時。
// 量到的是「模擬一步」「畫一幀」「進房間建畫面」三個數字（毫秒）；結果放在 window.__perf，也印在頁面上。
// 換畫面：?view=hd2d 量 HD-2D 的新畫面（跟遊戲同一個建立畫面的入口 src/render/create_view.js），場景不動。
// HD-2D 另外拆開一幀（docs/hd2d/S3_ATLAS.md「效能拆解」）：貼圖（畫新格＋上傳）、立牌（場景描述＋填實例）、場景（three.js render 送指令＋等顯示卡）、其他（更新、事件、鏡頭），
// 以及 WebGL 層的貼圖上傳次數（每幀、量測期間、最後 300 幀）。&res=full＝內部解析度用裝置的全解析度（不給＝RENDER_W：全解析度、最寬 2480）；&res=1240＝指定寬度（S13 之前的預設）。
// &dof=0、&shadows=0＝關掉 HD-2D 的景深、影子（不給＝預設都開；#36）。
// &scene=stress＝只量壓力場景（大量敵人＋技能連發同時，scenes.js 的 STRESS；不在過關標準裡）。
// &fxhold=0＝HD-2D 的一次性特效每幀都畫（不給＝預設照 30 fps 畫；票 #53，對照用）。
// &zone=zone.inkcourt&room=room.spec_0183＝只量指定的那一間（#39：各區的場景；不給 room＝那一區第一間戰鬥房）；再加 &look=1＝不量、只把那一間畫出來（英雄站著，
//   window.__look.at(x, y) 把英雄搬過去、__look.frames(n) 推幾幀；給截圖看場景用）。
// 拆解不在中間插 gl.finish：顯示卡的時間全算在「場景」那一段（畫完之後的 settle），各段加起來就是畫一幀的時間。

import { createContent } from "../../src/content/index.js";
import { ASSET_SETS } from "../../src/content/assets_alt.js";
import { stepWorld, drainEvents, DT } from "../../src/sim/world.js";
import { createView, loadView } from "../../src/render/create_view.js";
import { autopilot } from "../../src/bot/autopilot.js";
import { SCENES, STRESS, stressTick, buildWorld, stat, sceneFromParams } from "./scenes.js"; // 固定場景（HD-2D 試作也用同一份）；壓力場景 &scene=stress

const TICKS = 900, WARMUP = 120; // 前 120 個 tick 不算（第一次用到的精靈與特效在建快取）
const content = createContent({ assets: ASSET_SETS.default });
const canvas = document.getElementById("game");
const out = document.getElementById("out");
const params = new URLSearchParams(location.search);
const viewParam = params.get("view");
const resParam = params.get("res"), fullRes = resParam === "full", resW = Number(resParam) > 0 ? Number(resParam) : null; // &res=full＝裝置全解析度；&res=1240＝指定內部解析度的寬
const fxHold = params.get("fxhold") !== "0"; // HD-2D 的一次性特效照 30 fps 畫（票 #53；&fxhold=0＝每幀都畫，對照用）
const quality = { dof: params.get("dof") !== "0", shadows: params.get("shadows") !== "0" }; // HD-2D 的景深、影子（&dof=0&shadows=0＝都關；不給＝預設都開，過關標準用這個）
await loadView(viewParam);
const renderer = createView(canvas, { assets: ASSET_SETS.default, content, view: viewParam, quality, fxHold, ...(fullRes ? { renderW: Infinity } : resW ? { renderW: resW } : {}) });
const parts = !!renderer.stats; // HD-2D 才有每一段的時間
const gl = renderer.gl ?? canvas.getContext("webgl") ?? canvas.getContext("webgl2"); // 新畫面自己給（three.js 的 WebGL2）；舊畫面拿後製那一個
const px = new Uint8Array(4);
/** 等顯示卡把這一幀真的畫完（不然只量到「把指令排進去」的時間）。 */
const settle = () => { if (gl) { gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };

function runScene(s) {
  const w = buildWorld(content, s);
  let t0 = performance.now();
  renderer.setWorld(w);
  renderer.render(w, DT, "game");
  settle();
  const build = performance.now() - t0;
  const sim = [], draw = [];
  const split = { atlas: [], billboards: [], fx: [], scene: [], other: [] }, ups = [], bytes = [];
  let enemies = 0, shots = 0, cards = 0, cells0 = 0, fxCount = 0, fxPixels = 0;
  for (let i = 0; i < TICKS; i++) {
    t0 = performance.now();
    const cmd = autopilot(w);
    if (w.cutscene && !w.cutscene.skipped) cmd.dodge = true; // 首領登場演出略過
    if (s.stress) stressTick(w, cmd, i); // 壓力場景：補敵人、技能連發
    stepWorld(w, cmd);
    w.hero.hp = w.hero.maxHp;
    const events = drainEvents(w);
    const t1 = performance.now();
    renderer.tickCamera(w);
    renderer.handleEvents(events, w);
    renderer.render(w, DT, "game");
    const tr = performance.now();
    settle();
    const t2 = performance.now();
    if (i === WARMUP - 1 && parts) cells0 = renderer.atlas.stats.cells;
    if (i >= WARMUP && parts) {
      const st = renderer.stats, total = t2 - t1;
      const fxp = st.fxPaint ?? 0; // 特效（#34）：畫進特效頁（在場景描述裡面，從立牌那一段扣出來）；特效頁的上傳在顯示卡那邊，算在「場景」
      const atlas = st.paint + st.upload, bb = st.describe - st.paint - fxp + st.billboards, sc = st.submit + (t2 - tr);
      split.atlas.push(atlas); split.billboards.push(bb); split.fx.push(fxp); split.scene.push(sc); split.other.push(total - atlas - bb - fxp - sc);
      ups.push(st.uploads); bytes.push(st.uploadBytes ?? 0); cards += st.cards; fxCount += st.fx ?? 0; fxPixels += st.fxPixels ?? 0;
    }
    if (i >= WARMUP) { sim.push(t1 - t0); draw.push(t2 - t1); enemies += w.entities.filter((e) => e.alive && e.type === "enemy").length; shots += w.entities.filter((e) => e.alive && e.type === "projectile").length; }
  }
  const n = TICKS - WARMUP;
  const r = { scene: s.key, label: s.label, room: w.roomId, buildMs: Math.round(build * 10) / 10, draw: stat(draw), sim: stat(sim), avgEnemies: Math.round(enemies / n * 10) / 10, avgProjectiles: Math.round(shots / n * 10) / 10 };
  if (parts) {
    r.parts = Object.fromEntries(Object.entries(split).map(([k, v]) => [k, stat(v)]));
    const last = ups.slice(-300);
    r.uploads = { total: ups.reduce((a, b) => a + b, 0), newCells: renderer.atlas.stats.cells - cells0, framesWithUpload: ups.filter((x) => x > 0).length, last300: last.reduce((a, b) => a + b, 0), frames: ups.length, kbPerFrame: Math.round(bytes.reduce((a, b) => a + b, 0) / n / 102.4) / 10 };
    r.avgCards = Math.round(cards / n * 10) / 10;
    r.avgFx = Math.round(fxCount / n * 10) / 10; r.avgFxPixels = Math.round(fxPixels / n);
    r.atlas = { cells: renderer.atlas.size, pages: renderer.atlas.pages.length };
  }
  return r;
}

const custom = sceneFromParams(content, params); // 網址指定的房間（&zone=…&room=…）

async function run() {
  await renderer.preloadAllFx();
  const results = [];
  for (const s of custom ? [custom] : params.get("scene") === "stress" ? [STRESS] : SCENES) { // &scene=stress＝只量壓力場景
    out.textContent = `量測中：${s.label}…`;
    await new Promise((r) => setTimeout(r, 30));
    results.push(runScene(s));
  }
  const info = { view: viewParam ?? "2d", res: fullRes ? "full" : resW ?? "default", dof: quality.dof, shadows: quality.shadows, fxHold, window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, canvas: `${canvas.width}x${canvas.height}`, gpu: gpuName() };
  window.__perf = { info, results };
  const partLine = (r) => (r.parts ? `\n  拆解（平均 ms）：貼圖 ${r.parts.atlas.mean}  立牌 ${r.parts.billboards.mean}  特效 ${r.parts.fx.mean}  場景 ${r.parts.scene.mean}  其他 ${r.parts.other.mean}` +
    `\n  貼圖上傳（WebGL 呼叫）：量測期間 ${r.uploads.total} 次（新格 ${r.uploads.newCells} 個，其餘是特效頁；${r.uploads.framesWithUpload}/${r.uploads.frames} 幀有）、最後 300 幀 ${r.uploads.last300} 次、平均每幀 ${r.uploads.kbPerFrame} KB；格 ${r.atlas.cells}、頁 ${r.atlas.pages}；平均立牌 ${r.avgCards}、特效 ${r.avgFx}（${r.avgFxPixels} 像素）` : "");
  out.textContent = `${info.view}${info.view === "hd2d" ? `（解析度 ${info.res}、景深 ${info.dof ? "開" : "關"}、影子 ${info.shadows ? "開" : "關"}${info.fxHold ? "" : "、特效每幀都畫"}）` : ""}  視窗 ${info.window}（dpr ${info.dpr}）、畫布 ${info.canvas}\n${info.gpu}\n\n` + results.map((r) =>
    `${r.label}  ${r.room}\n  畫一幀  平均 ${r.draw.mean}  中位 ${r.draw.p50}  95% ${r.draw.p95}  最慢 ${r.draw.max} ms\n  模擬一步 平均 ${r.sim.mean}  最慢 ${r.sim.max} ms   進房建畫面 ${r.buildMs} ms\n  平均敵人 ${r.avgEnemies}、投射物 ${r.avgProjectiles}${partLine(r)}`).join("\n\n");
  return window.__perf;
}
function gpuName() {
  const ext = gl?.getExtension("WEBGL_debug_renderer_info");
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "（顯示卡名稱讀不到）";
}
/** &look=1：不量，只把指定的房間畫出來（英雄站著、敵人不動）。 */
function look(s) {
  const w = buildWorld(content, s);
  w.entities = w.entities.filter((e) => e.type !== "enemy");
  renderer.setWorld(w);
  const frames = (n = 1) => { for (let i = 0; i < n; i++) { renderer.tickCamera(w); renderer.render(w, DT, "game"); } };
  window.__look = { world: w, renderer, frames, at(x, y) { w.hero.x = x; w.hero.y = y; renderer.setWorld(w); frames(30); } };
  out.textContent = `${s.label}  ${w.roomId}（只畫、不量）`;
  const loop = () => { frames(1); requestAnimationFrame(loop); };
  if (params.get("still") !== "1") requestAnimationFrame(loop);
  else frames(30);
}

window.__bench = run;
document.getElementById("run").onclick = run;
if (custom && params.get("look") === "1") look(custom);
else if (params.get("auto") === "1") run();
