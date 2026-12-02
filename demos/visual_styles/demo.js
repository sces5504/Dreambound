// 外觀樣板演示頁的邏輯：建立「目前遊戲＋三種樣板」四列舞台，照上方按鈕選的動作與朝向，每幀重畫四個對象。
// 只是展示用，不接遊戲、不碰模擬。呼叫者：index.html。
import { PROFILES } from "./profiles.js";
import { valkyrie, rivetshade } from "./fig_heroes.js";
import { bristlefoot, riftcrown } from "./fig_enemies.js";
import { paintHero, paintHound, paintRiftcrown } from "../../src/render/sprites/characters.js";
import { paintHeroFigure, HERO_LOOKS } from "../../src/render/sprites/heroes.js";
import { hash2 } from "../../src/render/pixel.js";

const W = 250, H = 124, GROUND = 108; // 舞台的像素大小（放大前）
const SLOTS = [
  { key: "valkyrie", x: 30, label: "女武神", paint: valkyrie, shadow: 7 },
  { key: "rivetshade", x: 76, label: "鉚影", paint: rivetshade, shadow: 7 },
  { key: "bristlefoot", x: 126, label: "棘足（小怪）", paint: bristlefoot, shadow: 11 },
  { key: "riftcrown", x: 198, label: "裂冠（首領）", paint: riftcrown, shadow: 20 },
];

// 每種「動作」按鈕＝一串狀態，循環播放。秒數抓遊戲裡常見的長度（蓄勢 0.45、出手 0.14、收回 0.4）。
const ATTACK = [["windup", 0.45], ["attack", 0.14], ["recover", 0.4]];
const MODES = {
  auto: { label: "自動輪播", seq: [["idle", 1.6], ["walk", 2.2], ...ATTACK, ["idle", 0.5], ...ATTACK, ["idle", 0.4], ["hit", 0.3], ["idle", 0.5]] },
  idle: { label: "待機", seq: [["idle", 4]] },
  walk: { label: "走路", seq: [["walk", 4]] },
  attack: { label: "攻擊", seq: [["idle", 0.5], ...ATTACK] },
  hit: { label: "受擊", seq: [["idle", 0.7], ["hit", 0.3]] },
};
const STATE_NAME = { idle: "待機", walk: "走路", windup: "蓄勢", attack: "出手", recover: "收回", hit: "受擊" };
const FACINGS = { down: "正面", side: "側面" };

const ui = { mode: "auto", facing: "down", zoom: 3 };

/** 現在時間 → 這一刻的狀態與進度。 */
function poseAt(time) {
  const seq = MODES[ui.mode].seq, total = seq.reduce((a, [, d]) => a + d, 0);
  let t = time % total;
  for (const [state, d] of seq) {
    if (t < d) return { state, t: t / d, time };
    t -= d;
  }
  return { state: "idle", t: 0, time };
}

/** 「目前遊戲」那一列：用現在的繪製器畫同樣四個對象，當作比較基準。 */
function paintCurrent(key, pose) {
  const walk = Math.floor(pose.time * 10) % 4, moving = pose.state === "walk";
  const heroPose = { facing: pose.facing, walk, moving, action: pose.state === "attack" || pose.state === "windup" ? "attack" : "idle" };
  const enemyPose = { action: pose.state === "windup" ? "windup" : pose.state === "attack" ? "dash" : "idle", moving, frame: Math.floor(pose.time * 8) % 4, facingLeft: false };
  if (key === "valkyrie") return paintHero(heroPose);
  if (key === "rivetshade") return paintHeroFigure(heroPose, HERO_LOOKS["hero.0004"]);
  if (key === "bristlefoot") return paintHound(enemyPose);
  return paintRiftcrown({ ...enemyPose, action: pose.state === "windup" ? "windup" : "idle" });
}

/** 暗色林地的地面（畫一次）。 */
function makeGround() {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = hash2(x >> 2, y >> 2, 3) * 0.6 + hash2(x, y, 9) * 0.4;
    const v = 20 + n * 12;
    g.fillStyle = `rgb(${v * 0.85 | 0},${v * 1.15 | 0},${v * 0.95 | 0})`;
    g.fillRect(x, y, 1, 1);
  }
  const pool = g.createRadialGradient(W * 0.5, GROUND - 10, 10, W * 0.5, GROUND - 10, W * 0.6); // 暖色光
  pool.addColorStop(0, "rgba(255,196,120,0.16)"); pool.addColorStop(1, "rgba(255,196,120,0)");
  g.fillStyle = pool; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) { // 草
    const x = hash2(i, 1, 5) * W | 0, y = 40 + hash2(i, 2, 5) * (H - 44) | 0;
    g.fillStyle = i % 3 ? "#35553a" : "#4f7a44";
    g.fillRect(x, y, 1, 3); g.fillRect(x + 2, y + 1, 1, 2);
  }
  return cv;
}
const ground = makeGround();

function whiteOf(canvas) {
  const cv = document.createElement("canvas");
  cv.width = canvas.width; cv.height = canvas.height;
  const g = cv.getContext("2d");
  g.drawImage(canvas, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
  return cv;
}

/** 畫一列舞台。profile＝null 表示「目前遊戲」。 */
function drawStage(ctx, profile, time) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground, 0, 0);
  const base = poseAt(time);
  for (const slot of SLOTS) {
    const pose = { ...base, facing: ui.facing };
    const r = profile ? slot.paint(pose, profile) : paintCurrent(slot.key, pose);
    const cv = r.buf.toCanvas();
    const hit = pose.state === "hit" ? 1 - pose.t : 0;
    const sq = profile ? (r.squash ?? 0) * profile.squash : 0;
    const sx = 1 + sq, sy = 1 - sq;
    const x = slot.x - hit * 2, y = GROUND;
    ctx.fillStyle = "rgba(4,6,8,0.4)"; // 影子（跟著腳底，不跟著圖的邊界）
    ctx.beginPath(); ctx.ellipse(slot.x, y + 1, slot.shadow, slot.shadow * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    const dw = Math.round(cv.width * sx), dh = Math.round(cv.height * sy);
    const dx = Math.round(x - r.ax * sx), dyy = Math.round(y - r.ay * sy);
    ctx.drawImage(cv, dx, dyy, dw, dh);
    if (hit > 0) { ctx.globalAlpha = 0.85 * hit; ctx.drawImage(whiteOf(cv), dx, dyy, dw, dh); ctx.globalAlpha = 1; }
    if (r.glow?.length) { // 發光點（遊戲裡畫在發光層）
      ctx.globalCompositeOperation = "lighter";
      const pulse = (pose.state === "windup" ? 0.75 : 0.45) + 0.08 * Math.sin(time * 4);
      for (const L of r.glow) {
        ctx.fillStyle = `rgba(${L.c[0]},${L.c[1]},${L.c[2]},${pulse})`;
        ctx.beginPath(); ctx.arc(dx + L.x * sx, dyy + L.y * sy, L.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    }
  }
  return base;
}

// ── 版面 ──
const rowsEl = document.getElementById("rows");
const stages = [];
function addRow(profile) {
  const row = document.createElement("section");
  row.className = "row" + (profile ? "" : " current");
  const title = profile ? profile.name : "目前遊戲（比較用）";
  const tag = profile ? profile.tagline : "現在遊戲裡的畫法。棘足與裂冠是舊造型，新造型照你的描述重畫。";
  const points = profile ? profile.points : ["角色畫布 32×40", "動作：走路 4 格、出手 1 個姿勢", "敵人：待機／蓄勢／衝刺 3 個姿勢"];
  row.innerHTML = `<div class="stage"><canvas width="${W}" height="${H}"></canvas><div class="labels">${SLOTS.map((s) => `<span style="left:${(s.x / W) * 100}%">${s.label}</span>`).join("")}</div></div>
    <div class="info"><h2>${title}</h2><p class="tag">${tag}</p><ul>${points.map((p) => `<li>${p}</li>`).join("")}</ul></div>`;
  rowsEl.appendChild(row);
  stages.push({ profile, ctx: row.querySelector("canvas").getContext("2d"), canvas: row.querySelector("canvas") });
}
for (const p of PROFILES) addRow(p);
addRow(null);

function buttons(hostId, options, key) {
  const host = document.getElementById(hostId);
  for (const [value, label] of options) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => { ui[key] = value; refresh(); };
    b.dataset.value = value; b.dataset.key = key;
    host.appendChild(b);
  }
}
buttons("modes", Object.entries(MODES).map(([k, m]) => [k, m.label]), "mode");
buttons("facings", Object.entries(FACINGS), "facing");
buttons("zooms", [[2, "×2"], [3, "×3"], [4, "×4"]], "zoom");
function refresh() {
  for (const b of document.querySelectorAll("button[data-key]")) b.classList.toggle("on", String(ui[b.dataset.key]) === b.dataset.value);
  for (const s of stages) s.canvas.style.width = W * ui.zoom + "px";
  rowsEl.style.setProperty("--stage", W * ui.zoom + "px");
  for (const r of document.querySelectorAll(".row")) r.style.gridTemplateColumns = `${W * ui.zoom}px minmax(220px, 1fr)`;
  for (const l of document.querySelectorAll(".labels")) l.style.width = W * ui.zoom + "px";
  document.querySelector("main").style.maxWidth = document.querySelector("header").style.maxWidth = Math.max(1180, W * ui.zoom + 380) + "px";
}
refresh();

const nowEl = document.getElementById("now");
let frozen = null; // 截圖用：window.__demo.at(秒) 固定時間
window.__demo = { at: (t) => { frozen = t; }, play: () => { frozen = null; }, ui, refresh };
function tick(ms) {
  const time = frozen ?? ms / 1000;
  let base = null;
  for (const s of stages) base = drawStage(s.ctx, s.profile, time);
  nowEl.textContent = "目前動作：" + STATE_NAME[base.state];
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
