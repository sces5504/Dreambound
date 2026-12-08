// 幀時間量測（demos/perf/index.html 載入）：用固定的場景比較「畫一幀要多久」，HD-2D 每個階段都跟 1.10 的基準對照。
// 做法：真的模擬＋自動駕駛（固定種子 → 每次跑的內容一樣）；每個 tick 畫一幀，畫完強制等顯示卡做完（gl.finish＋讀一個像素）再計時。
// 量到的是「模擬一步」「畫一幀」「進房間建畫面」三個數字（毫秒）；結果放在 window.__perf，也印在頁面上。
// 換畫面實作時只改 makeRenderer（?view=hd2d 之類），場景不動。

import { createContent } from "../../src/content/index.js";
import { ASSET_SETS } from "../../src/content/assets_alt.js";
import { createWorld, stepWorld, drainEvents, DT } from "../../src/sim/world.js";
import { createRenderer } from "../../src/render/renderer.js";
import { autopilot } from "../../src/bot/autopilot.js";
import { newRun } from "../../src/run/run.js";
import { generateEncounter, withSectionWaves } from "../../src/run/encounters.js";

const TICKS = 900, WARMUP = 120; // 前 120 個 tick 不算（第一次用到的精靈與特效在建快取）
const content = createContent({ assets: ASSET_SETS.default });
const canvas = document.getElementById("game");
const out = document.getElementById("out");
const renderer = createRenderer(canvas, { assets: ASSET_SETS.default, content });
const gl = canvas.getContext("webgl") ?? canvas.getContext("webgl2");
const px = new Uint8Array(4);
/** 等顯示卡把這一幀真的畫完（不然只量到「把指令排進去」的時間）。 */
const settle = () => { if (gl) { gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };

/** 三個固定場景：一般戰鬥、首領戰、敵人多的戰鬥（區域索引高 → 波數與人口多）。 */
const SCENES = [
  { key: "combat", label: "一般戰鬥（暮穗林）", zone: "zone.duskhusk", boss: false, seed: 4101, cleared: 3, zoneIndex: 0 },
  { key: "boss", label: "首領戰（裂冠）", zone: "zone.duskhusk", boss: true, seed: 4102, cleared: 6, zoneIndex: 0 },
  { key: "crowd", label: "敵人多的戰鬥（熔脊）", zone: "zone.kilnridge", boss: false, seed: 4103, cleared: 8, zoneIndex: 5, tough: 12 },
];

function buildWorld(s) {
  const zone = content.get(s.zone), pools = zone.params.roomPools;
  const roomId = s.boss ? pools.boss[0] : pools.combat[0];
  const opts = { nodeType: s.boss ? "boss" : "combat", roomSeed: s.seed, clearedCount: s.cleared, difficulty: "normal", zoneIndex: s.zoneIndex };
  let encounter = generateEncounter(content, zone, opts);
  encounter = withSectionWaves(content, zone, encounter, opts, content.get(roomId).params.combatSections ?? 0);
  if (s.boss) encounter = { ...encounter, initialDelay: 0.2, scale: { ...encounter.scale, bossHp: (encounter.scale.bossHp ?? 1) * 6 } }; // 首領 6 倍血：15 秒內打不完
  if (s.tough) encounter = { ...encounter, scale: { ...encounter.scale, hp: (encounter.scale.hp ?? 1) * s.tough } }; // 敵人變耐打：場上才會累積很多隻
  const equipment = newRun(content, { seed: s.seed, heroId: "hero.verdedge" }).equipment;
  const w = createWorld({ content, roomId, roomSeed: s.seed, nodeType: opts.nodeType, depth: 3, encounter, heroSetup: { heroId: "hero.verdedge", equipment, hp: null, level: 5 } });
  const sec = w.room.sections?.find((x) => x.combat);
  if (sec?.pivot && !s.boss) { w.hero.x = sec.pivot.x; w.hero.y = sec.pivot.y; }
  w.devGod = true;
  return w;
}

const stat = (list) => {
  const a = [...list].sort((x, y) => x - y), n = a.length;
  const r = (v) => Math.round(v * 100) / 100;
  return { mean: r(a.reduce((x, y) => x + y, 0) / n), p50: r(a[n >> 1]), p95: r(a[Math.floor(n * 0.95)]), max: r(a[n - 1]) };
};

function runScene(s) {
  const w = buildWorld(s);
  let t0 = performance.now();
  renderer.setWorld(w);
  renderer.render(w, DT, "game");
  settle();
  const build = performance.now() - t0;
  const sim = [], draw = [];
  let enemies = 0, shots = 0;
  for (let i = 0; i < TICKS; i++) {
    t0 = performance.now();
    const cmd = autopilot(w);
    if (w.cutscene && !w.cutscene.skipped) cmd.dodge = true; // 首領登場演出略過
    stepWorld(w, cmd);
    w.hero.hp = w.hero.maxHp;
    const events = drainEvents(w);
    const t1 = performance.now();
    renderer.tickCamera(w);
    renderer.handleEvents(events, w);
    renderer.render(w, DT, "game");
    settle();
    const t2 = performance.now();
    if (i >= WARMUP) { sim.push(t1 - t0); draw.push(t2 - t1); enemies += w.entities.filter((e) => e.alive && e.type === "enemy").length; shots += w.entities.filter((e) => e.alive && e.type === "projectile").length; }
  }
  const n = TICKS - WARMUP;
  return { scene: s.key, label: s.label, room: w.roomId, buildMs: Math.round(build * 10) / 10, draw: stat(draw), sim: stat(sim), avgEnemies: Math.round(enemies / n * 10) / 10, avgProjectiles: Math.round(shots / n * 10) / 10 };
}

async function run() {
  await renderer.preloadAllFx();
  const results = [];
  for (const s of SCENES) {
    out.textContent = `量測中：${s.label}…`;
    await new Promise((r) => setTimeout(r, 30));
    results.push(runScene(s));
  }
  const info = { view: new URLSearchParams(location.search).get("view") ?? "2d", window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, canvas: `${canvas.width}x${canvas.height}`, gpu: gpuName() };
  window.__perf = { info, results };
  out.textContent = `視窗 ${info.window}（dpr ${info.dpr}）、畫布 ${info.canvas}\n${info.gpu}\n\n` + results.map((r) =>
    `${r.label}  ${r.room}\n  畫一幀  平均 ${r.draw.mean}  中位 ${r.draw.p50}  95% ${r.draw.p95}  最慢 ${r.draw.max} ms\n  模擬一步 平均 ${r.sim.mean}  最慢 ${r.sim.max} ms   進房建畫面 ${r.buildMs} ms\n  平均敵人 ${r.avgEnemies}、投射物 ${r.avgProjectiles}`).join("\n\n");
  return window.__perf;
}
function gpuName() {
  const ext = gl?.getExtension("WEBGL_debug_renderer_info");
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "（顯示卡名稱讀不到）";
}
window.__bench = run;
document.getElementById("run").onclick = run;
if (new URLSearchParams(location.search).get("auto") === "1") run();
