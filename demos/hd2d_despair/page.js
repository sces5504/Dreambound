// 絕望首領環形預警的對照頁（票 #54、#57；demos/hd2d_despair/index.html 載入；做法 docs/hd2d/F4_DESPAIR_PAGE.md、docs/hd2d/F6_DESPAIR_STOMP.md）。
// 真的模擬（scene.js：寂鐘原首領房＋裂冠地龍，直接放環弧踐踏、固定一個圖案）→ 事件交給一個真的新畫面（src/render/hd2d/view.js＋three.js 後端），
// 新畫面畫的預警＝模擬放出來的那一圈小矩形（照原樣）。上面另一張 2D 畫布（同一個鏡頭）畫：真正判定的外框（hitsArcDonut 的形狀）、
// 「會被打但沒畫／畫了但打不到」的格點、半徑標示。#57 起預警＝真正的判定、這一招把英雄當成一個點（腳在環裡才算）；
// 「看改之前的預警」＝把這一頁世界裡那幾塊預警（只畫圖、不判定）的形狀換成 #57 之前壓扁 0.8 的擺法。
// 給 Claude 驗證用（分頁藏起來時 requestAnimationFrame 不跑）：window.__despair.show(圖案, tick) 同步跑到那個 tick 並畫一幀，回傳這一刻的數字。

import { sharedContent } from "../../tests/arena.mjs";
import { ASSETS_DEFAULT } from "../../src/content/assets.js";
import { DT, stepWorld, drainEvents } from "../../src/sim/world.js";
import { shapeHits } from "../../src/sim/areas.js";
import { screenAngle } from "../../src/sim/batches/zone_despair_kit.js";
import { idle } from "../../tests/arena.mjs";
import { t } from "../../src/content/locale.js";
import { createHd2dView } from "../../src/render/hd2d/view.js";
import { createThreeBackend } from "../../src/render/hd2d/three_scene.js";
import { createOverlayCanvas } from "../../src/render/hd2d/overlay_canvas.js";
import { cameraPose, groundToScreen, screenToGround } from "../../src/render/hd2d/camera.js";
import { despairWorld, castPattern, castTimes, patternHits, BOSS_ID } from "./scene.js";
import { ringPieces, legacyRingPieces, trueOutline, patternFacts, directionName } from "./data.js";

const content = sharedContent();
const PATTERNS = content.get(BOSS_ID).params.moves.stompGlobal.patterns;
// 這一招的命中把英雄當成一個點（使用者決定 2026-12-09，票 #57；資料 stompGlobal.heroAsPoint）
const HERO_AS_POINT = !!content.get(BOSS_ID).params.moves.stompGlobal.heroAsPoint;
const heroR = (h) => (HERO_AS_POINT ? 0 : h.r);
const FACTS = PATTERNS.map((p) => patternFacts(p));
const $ = (id) => document.getElementById(id);
const f1 = (x) => x.toFixed(1);

// ---- 新畫面（特效模組先全部載好：首領落地、命中的特效） ----
const canvas = $("game");
const view = createHd2dView(canvas, { assets: ASSETS_DEFAULT, content, backend: createThreeBackend(canvas), overlayLayer: createOverlayCanvas(canvas), fxModules: new Map() });
$("status").textContent = "載入特效…";
await view.preloadAllFx((done, total) => { $("status").textContent = `載入特效 ${done}/${total}`; });

// 鏡頭：「看整個場地」＝頁面自己的鏡頭（對準首領、拉遠到看得到 23–29 格的外圈）；關掉＝遊戲本來的鏡頭（跟著英雄）
const gameDrawPose = view.camera.drawPose;
const ui = { trueLine: true, diff: true, labels: true, legacy: false, wide: true };
view.camera.drawPose = () => (ui.wide && run.boss ? cameraPose({ focus: { x: run.boss.x, y: run.boss.y + 3 }, aspect: view.camera.aspect, zoom: 0.47 }) : gameDrawPose());

// ---- 一次放招 ----
const run = { idx: 2, world: null, boss: null, t: 0, times: null, pattern: null, hero: null, areas: new Map(), diff: null, lastHit: null, playing: true, speed: 1, acc: 0 };

/**
 * 預設英雄站的位置（#57）：沿南、再沿每一塊扇環的中心方向，由內往外找第一個「身體蓋到環 0.6 個半徑、腳在環外」的點
 * （規格算英雄半徑會被打；現在當成一個點，不會被打）。找不到＝站南邊 10 格。
 */
function defaultHeroSpot(idx, r) {
  const pattern = PATTERNS[idx];
  const dirs = [Math.PI / 2, ...FACTS[idx].parts.filter((p) => p.ring).map((p) => p.dirs.at(-1).th)];
  const center = { x: 0, y: 0 };
  for (const th of dirs) for (let d = 1; d < 28; d += 0.05) {
    const x = Math.cos(th) * d, y = Math.sin(th) * d;
    if (patternHits(center, pattern, x, y, r * 0.6) && !patternHits(center, pattern, x, y, 0)) return { dx: x, dy: y };
  }
  return { dx: 0, dy: 10 };
}

/** 從頭：新的世界（首領在中央閒著）→ 放這個圖案的環弧踐踏。 */
function start(idx, { keepHero = false } = {}) {
  const old = keepHero && run.hero && run.boss ? { dx: run.hero.x - run.boss.x, dy: run.hero.y - run.boss.y } : null;
  const { world, boss } = despairWorld();
  const spot = old ?? defaultHeroSpot(idx, world.hero.r);
  Object.assign(run, { idx, world, boss, t: 0, areas: new Map(), diff: null, lastHit: null, acc: 0 });
  run.hero = { x: boss.x + spot.dx, y: boss.y + spot.dy };
  placeHero();
  drainEvents(world);
  view.setWorld(world);
  run.pattern = castPattern(world, boss, idx);
  run.times = castTimes(boss);
  view.tickCamera(world);
  location.replace(`#${idx}`);
  paintList();
  paintInfo(true);
}

function placeHero() { const h = run.world.hero; h.x = run.hero.x; h.y = run.hero.y; }

/** 這一刻模擬裡首領放出來、還在的預警（只畫圖、不判定的那幾塊）。 */
const liveTelegraphs = () => run.world.entities.filter((e) => e.type === "area" && e.alive && e.visualOnly && e.sourceId === run.boss.id);

/** 預警剛出現：記下每一塊「模擬的形狀」與「#57 之前壓扁的形狀」（照抄的擺法，順序跟模擬放的一樣；data.js 的測試保證現在那份一模一樣）。 */
function noteTelegraphs() {
  const fresh = liveTelegraphs().filter((a) => !run.areas.has(a.id));
  if (!fresh.length) return;
  const { boss, pattern } = run;
  const now = [], legacy = [];
  for (const [base, arc, inner, outer] of pattern) { now.push(...ringPieces(boss.x, boss.y, inner, outer, screenAngle(base), arc)); legacy.push(...legacyRingPieces(boss.x, boss.y, inner, outer, screenAngle(base), arc)); }
  run.mismatch = now.length !== fresh.length;
  fresh.forEach((a, i) => run.areas.set(a.id, { orig: { ...a.shape }, legacy: legacy[i] ?? a.shape }));
  applyLegacy();
}

/** 「看改之前」開關：換這一頁世界裡那幾塊預警的形狀（只畫圖的區域，不影響命中；新畫面每幀照模擬的形狀畫）。 */
function applyLegacy() {
  for (const a of liveTelegraphs()) { const m = run.areas.get(a.id); if (m) a.shape = { ...(ui.legacy ? m.legacy : m.orig) }; }
  computeDiff();
}

/** 場地上每 0.5 格一個點：真正打得到（hitsArcDonut）但預警沒畫到＝紅；預警畫到但打不到＝橘。 */
function computeDiff() {
  const shapes = liveTelegraphs().map((a) => a.shape);
  if (!shapes.length) { run.diff = null; return; }
  const miss = [], extra = [];
  const { w, h } = run.world.room;
  for (let y = 0.25; y < h; y += 0.5) for (let x = 0.25; x < w; x += 0.5) {
    const real = patternHits(run.boss, run.pattern, x, y, 0), drawn = shapes.some((s) => shapeHits(s, x, y, 0));
    if (real && !drawn) miss.push([x, y]); else if (drawn && !real) extra.push([x, y]);
  }
  run.diff = { miss, extra };
}

/** 走一個 tick：模擬 → 英雄放回選的位置 → 事件交給新畫面 → 更新（不畫）。 */
function stepOnce() {
  if (run.t >= run.times.end) { start(run.idx, { keepHero: true }); return; }
  stepWorld(run.world, idle());
  placeHero();
  const evs = drainEvents(run.world);
  noteTelegraphs();
  if (evs.some((e) => e.kind === "boss.land")) run.lastHit = evs.some((e) => e.kind === "hit" && e.targetId === run.world.hero.id);
  if (!liveTelegraphs().length) run.diff = null;
  view.tickCamera(run.world);
  view.handleEvents(evs, run.world);
  view.update(run.world, DT, "game");
  run.t++;
}

function draw() {
  view.drawFrame(run.world);
  drawOverlay();
  paintInfo();
}

// ---- 上面那一張 2D 畫布：真正判定的外框、差異的點、半徑標示（同一個鏡頭） ----
const oc = $("outline"), octx = oc.getContext("2d");
function drawOverlay() {
  const W = Math.round(innerWidth * devicePixelRatio), H = Math.round(innerHeight * devicePixelRatio);
  if (oc.width !== W || oc.height !== H) { oc.width = W; oc.height = H; }
  octx.clearRect(0, 0, W, H);
  const pose = view.camera.drawPose();
  const P = (x, y) => { const q = groundToScreen(pose, x, y); return [q.nx * W, q.ny * H]; };
  const { boss, pattern } = run;
  const showing = run.t >= run.times.telegraph - 1 && run.t <= run.times.hit + 20;
  if (ui.diff && run.diff) {
    const s = Math.max(2, Math.abs(P(boss.x + 0.5, boss.y)[0] - P(boss.x, boss.y)[0]) * 0.55);
    for (const [list, color] of [[run.diff.miss, "rgba(255,64,64,0.6)"], [run.diff.extra, "rgba(255,176,48,0.55)"]]) {
      octx.fillStyle = color;
      for (const [x, y] of list) { const [sx, sy] = P(x, y); octx.fillRect(sx - s / 2, sy - s / 2, s, s); }
    }
  }
  if (ui.trueLine && showing) {
    octx.strokeStyle = "#ffffff"; octx.lineWidth = 1.6 * devicePixelRatio; octx.setLineDash([6 * devicePixelRatio, 4 * devicePixelRatio]);
    for (const [base, arc, inner, outer] of pattern) for (const ring of trueOutline(boss.x, boss.y, inner, outer, screenAngle(base), arc)) {
      octx.beginPath(); ring.forEach(([x, y], i) => { const [sx, sy] = P(x, y); i ? octx.lineTo(sx, sy) : octx.moveTo(sx, sy); }); octx.closePath(); octx.stroke();
    }
    octx.setLineDash([]);
  }
  if (ui.labels && showing) drawLabels(P);
  // 英雄的位置：小十字＋判定半徑
  const h = run.world.hero, [hx, hy] = P(h.x, h.y), [rx] = P(h.x + h.r, h.y);
  octx.strokeStyle = "#7fffd0"; octx.lineWidth = 2 * devicePixelRatio;
  octx.beginPath(); octx.arc(hx, hy, Math.abs(rx - hx), 0, Math.PI * 2); octx.stroke();
}

/** 每一塊小矩形拼的環：沿量的方向標真正的外緣（白）與畫出來的外緣（金）。 */
function drawLabels(P) {
  const { boss } = run, dpr = devicePixelRatio;
  octx.font = `${11 * dpr}px ui-monospace, Menlo, monospace`;
  octx.textBaseline = "middle";
  for (const part of FACTS[run.idx].parts) {
    if (!part.ring) continue;
    for (const d of part.dirs) {
      const tHi = d.true.at(-1)?.[1], dHi = (ui.legacy ? d.legacy : d.drawn).at(-1)?.[1];
      if (tHi == null || dHi == null) continue;
      const c = Math.cos(d.th), s = Math.sin(d.th);
      const side = Math.abs(s) > 0.7 ? [1, 0] : [0, -1]; // 南北向的標在右邊、東西向的標在上面
      for (const [r, color, text, off] of [[tHi, "#ffffff", `真 ${f1(tHi)}`, 1], [dHi, "#ffd34d", `畫 ${f1(dHi)}`, -1]]) {
        const [x0, y0] = P(boss.x + c * r - side[0] * 0.5, boss.y + s * r - side[1] * 0.5), [x1, y1] = P(boss.x + c * r + side[0] * 0.5, boss.y + s * r + side[1] * 0.5);
        octx.strokeStyle = color; octx.lineWidth = 2 * dpr;
        octx.beginPath(); octx.moveTo(x0, y0); octx.lineTo(x1, y1); octx.stroke();
        const [tx, ty] = P(boss.x + c * r + side[0] * 0.7, boss.y + s * r + side[1] * 0.7 * off);
        octx.fillStyle = "rgba(0,0,0,0.6)"; const tw = octx.measureText(text).width; octx.fillRect(tx - 2, ty - 7 * dpr, tw + 4, 14 * dpr);
        octx.fillStyle = color; octx.fillText(text, tx, ty);
      }
    }
  }
}

// ---- 左邊的清單：14 個圖案 ----
function describePattern(p) {
  const disc = p.filter(([, arc, a, b]) => Math.min(a, b) <= 0.01).length, rings = p.filter(([, arc, a, b]) => arc >= 359 && Math.min(a, b) > 0.01).length, fans = p.filter(([, arc]) => arc < 359).length;
  return [disc ? "中心實心圓" : "", rings ? `${rings} 圈環` : "", fans ? `${fans} 塊扇環` : ""].filter(Boolean).join("＋");
}
/** 這個圖案裡「真正外緣 − 畫出來外緣」最多差幾格（只看小矩形拼的環）。 */
function worstGap(facts) {
  let worst = 0;
  for (const part of facts.parts) if (part.ring) for (const d of part.dirs) worst = Math.max(worst, (d.true.at(-1)?.[1] ?? 0) - (d.drawn.at(-1)?.[1] ?? 0));
  return worst;
}
function paintList() {
  $("list").innerHTML = PATTERNS.map((p, i) => {
    const gap = worstGap(FACTS[i]);
    return `<div class="it${i === run.idx ? " sel" : ""}" data-i="${i}"><span class="n">${i}</span><span class="d">${describePattern(p)}</span><span class="f${gap < 0.3 ? " ok" : ""}">${gap < 0.3 ? "對得上" : `外緣最多短 ${f1(gap)} 格`}</span></div>`;
  }).join("");
}

// ---- 右下：這個圖案的數字、英雄現在的狀況 ----
let infoKey = "";
function paintInfo(force = false) {
  const { t: tk, times } = run;
  const phase = tk < times.telegraph ? "首領蓄力（還沒有預警）" : tk < times.hit ? `預警中 ${Math.round(((tk - times.telegraph) / (times.hit - times.telegraph)) * 100)}%` : tk <= times.hit + 1 ? "命中" : "收招";
  $("status").textContent = `tick ${tk}/${times.end}　${phase}${run.playing ? "" : "（暫停）"}　預警 ${liveTelegraphs().length} 塊${run.mismatch ? "　⚠ 塊數跟照抄的擺法對不上" : ""}`;
  const h = run.world.hero, b = run.boss;
  const dist = Math.hypot(h.x - b.x, h.y - b.y), ang = ((Math.atan2(h.y - b.y, h.x - b.x) * 180) / Math.PI + 90 + 360) % 360;
  const real = patternHits(b, run.pattern, h.x, h.y, heroR(h)), realWithRadius = patternHits(b, run.pattern, h.x, h.y, h.r);
  const shapes = liveTelegraphs().map((a) => a.shape);
  const drawn = shapes.length ? shapes.some((s) => shapeHits(s, h.x, h.y, heroR(h))) : null;
  const key = `${run.idx}|${ui.legacy}|${f1(h.x)},${f1(h.y)}|${drawn}|${run.lastHit}|${run.diff ? run.diff.miss.length : -1}`;
  if (key === infoKey && !force) return;
  infoKey = key;
  const rows = [];
  for (const part of FACTS[run.idx].parts) {
    for (const d of part.dirs) {
      const tHi = d.true.at(-1)?.[1] ?? 0, tLo = d.true[0]?.[0] ?? 0, dr = ui.legacy ? d.legacy : d.drawn;
      const dHi = dr.at(-1)?.[1] ?? 0, dLo = dr[0]?.[0] ?? 0, gap = tHi - dHi;
      rows.push(`<tr><td>${part.arc >= 359 ? "整圈" : `${part.arc}° 扇`} ${f1(part.inner)}–${f1(part.outer)}</td><td>${d.name}</td><td>${f1(tLo)}–${f1(tHi)}</td><td class="${Math.abs(gap) > 0.3 ? "bad" : "good"}">${f1(dLo)}–${f1(dHi)}</td><td>${part.ring ? `${f1(dHi / tHi)}` : "原生圓"}</td></tr>`);
    }
  }
  const yes = (v, a, b) => (v == null ? "—" : v ? `<span class="${a}">${"是"}</span>` : `<span class="${b}">否</span>`);
  $("info").innerHTML = `<h2>環弧踐踏・圖案 ${run.idx}（${describePattern(run.pattern)}）</h2>
    <div class="sub">${t("enemy.despair_azurak.name")}・普通難度的招式池・預警 ${f1(times.hit / 60 - times.telegraph / 60)} 秒後命中（每一塊都碰到就算）・半徑單位：格（離首領中心）</div>
    <div id="hero">英雄：離首領 ${f1(dist)} 格、${f1(ang)}°（0°＝畫面上方）　真正判定打得到${HERO_AS_POINT ? "（英雄當成一個點）" : ""}：${yes(real, "bad", "good")}${HERO_AS_POINT ? `（照規格算英雄半徑的話：${yes(realWithRadius, "bad", "good")}）` : ""}　預警有畫到他的腳：${yes(drawn, "good", "bad")}　上一次命中：${run.lastHit == null ? "（還沒命中）" : run.lastHit ? '<span class="bad">被打到了（模擬的命中事件）</span>' : '<span class="good">沒被打到</span>'}</div>
    <table><tr><th>這一塊</th><th>方向</th><th>真正打到</th><th>${ui.legacy ? "#57 之前的預警" : "畫出來的預警"}</th><th>外緣比</th></tr>${rows.join("")}</table>
    <div class="note">「方向」：整圈的量東（左右）與南（前後，#57 之前壓扁的方向）；扇形量它的中心方向。預警是一圈小矩形拼的，量出來的邊緣有 ±0.2 格的鋸齒。
    ${run.diff ? `這一刻：會被打但沒畫 ${f1(run.diff.miss.length * 0.25)} 平方格、畫了但打不到 ${f1(run.diff.extra.length * 0.25)} 平方格。` : ""}
    頁面做的三件事（只改這一頁的世界，不改模擬的程式）：圖案固定、只打一波；英雄固定站在選的位置；拿掉這一招開頭推鏡給英雄的無敵（3 秒；第一波 2.9 秒命中，遊戲裡英雄沒打出停頓時第一波打不到他——已知的設計）。</div>`;
}

// ---- 操作 ----
$("list").addEventListener("click", (e) => { const row = e.target.closest(".it"); if (row) { start(Number(row.dataset.i)); draw(); } });
const setPlaying = (on) => { run.playing = on; $("play").textContent = on ? "暫停" : "繼續"; };
$("play").onclick = () => setPlaying(!run.playing);
$("step").onclick = () => { setPlaying(false); stepOnce(); draw(); };
$("restart").onclick = () => { start(run.idx, { keepHero: true }); draw(); };
$("mid").onclick = () => { show(run.idx, Math.round((run.times.telegraph + run.times.hit) / 2), { keepHero: true }); setPlaying(false); };
$("hitnow").onclick = () => { show(run.idx, run.times.hit - 2, { keepHero: true }); setPlaying(false); };
$("speed").onchange = (e) => { run.speed = Number(e.target.value); };
const toggle = (id, key, after = () => {}) => { $(id).onclick = () => { ui[key] = !ui[key]; $(id).classList.toggle("on", ui[key]); after(); infoKey = ""; draw(); }; };
toggle("tTrue", "trueLine");
toggle("tDiff", "diff");
toggle("tLabels", "labels");
toggle("tLegacy", "legacy", applyLegacy);
toggle("tCam", "wide");
canvas.addEventListener("click", (e) => {
  const g = screenToGround(view.camera.drawPose(), e.clientX / innerWidth, e.clientY / innerHeight);
  if (!g) return;
  run.hero = { x: Math.max(0.6, Math.min(run.world.room.w - 0.6, g.x)), y: Math.max(0.6, Math.min(run.world.room.h - 0.6, g.y)) };
  placeHero(); draw();
});
addEventListener("keydown", (e) => {
  if (e.key === " ") { setPlaying(!run.playing); e.preventDefault(); }
  else if (e.key === ".") $("step").onclick();
  else if (e.key === "r") $("restart").onclick();
  else if (e.key === "m") $("mid").onclick();
  else if (e.key === "h") $("hitnow").onclick();
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") { start((run.idx + (e.key === "ArrowDown" ? 1 : PATTERNS.length - 1)) % PATTERNS.length, { keepHero: false }); draw(); e.preventDefault(); }
});

// ---- 迴圈 ----
let lastT = 0;
function frame(now) {
  const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0;
  lastT = now;
  if (run.playing) { run.acc += (dt / DT) * run.speed; while (run.acc >= 1) { run.acc -= 1; stepOnce(); } }
  draw();
  requestAnimationFrame(frame);
}

/**
 * 同步從頭跑到第 tick 個 tick（從施放那一刻算）並畫一幀（不靠 requestAnimationFrame）。
 * 回傳這一刻的數字：預警塊數、英雄真正會不會被打／預警有沒有畫到他、差異的格點數、這個圖案每一塊的真正與畫出來的半徑。
 */
function show(idx = run.idx, tick = null, { keepHero = false, legacy = ui.legacy } = {}) {
  if (legacy !== ui.legacy) { ui.legacy = legacy; $("tLegacy").classList.toggle("on", legacy); }
  start(idx, { keepHero });
  const target = tick ?? Math.round((run.times.telegraph + run.times.hit) / 2);
  while (run.t < target) stepOnce();
  draw();
  const h = run.world.hero;
  return {
    idx, tick: run.t, times: run.times, telegraphs: liveTelegraphs().length, mismatch: !!run.mismatch,
    hero: { dx: +(h.x - run.boss.x).toFixed(2), dy: +(h.y - run.boss.y).toFixed(2), realHit: patternHits(run.boss, run.pattern, h.x, h.y, heroR(h)), realHitWithRadius: patternHits(run.boss, run.pattern, h.x, h.y, h.r), lastHit: run.lastHit },
    diff: run.diff ? { miss: run.diff.miss.length, extra: run.diff.extra.length } : null,
    parts: FACTS[idx].parts.map((p) => ({ part: [p.base, p.arc, p.inner, p.outer], ring: p.ring, dirs: p.dirs.map((d) => ({ name: d.name, true: d.true, drawn: d.drawn, legacy: d.legacy })) })),
  };
}

/** 截圖用：三張畫布（新畫面、覆蓋層、框線）疊成一張 JPEG 的 data URL（剛畫完的同一個工作裡讀，WebGL 的內容還在）。 */
function snapshot(quality = 0.85) {
  draw();
  const c = document.createElement("canvas");
  c.width = oc.width; c.height = oc.height;
  const g = c.getContext("2d");
  for (const el of [canvas, document.querySelector(".hd2d-overlay"), oc]) if (el) g.drawImage(el, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
}

window.__despair = { show, snapshot, run, view, facts: FACTS, patterns: PATTERNS, directionName };

start(Number(location.hash.slice(1)) >= 0 && Number(location.hash.slice(1)) < PATTERNS.length && location.hash ? Number(location.hash.slice(1)) : 2);
draw();
requestAnimationFrame(frame);
