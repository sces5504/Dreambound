// 新風格（樣板 A）預覽頁的邏輯：一個舞台放八位角色＋暮穗林的棘足、裂冠，照上方按鈕選的動作、朝向、裂冠招式，每幀重畫。
// 全部用遊戲裡的繪製器（角色 src/render/sprites/hero_styled.js、敵人 forest.js）。角色的「攻擊」這裡是武器拿在手上揮的示意；
// 遊戲裡出手時武器另外畫、跟著瞄準方向（混合武器，見 docs/VISUAL_STYLE.md）。只是展示用，不碰模擬。呼叫者：index.html。
import { paintStyledHero } from "../../src/render/sprites/hero_styled.js";
import { paintBristlefoot, paintRiftcrown } from "../../src/render/sprites/forest.js";
import { hash2 } from "../../src/render/pixel.js";

const hero = (look) => (p) => paintStyledHero({ ...p, look });

const W = 356, H = 124, GROUND = 108; // 舞台的像素大小（放大前）
const HEROES = [["hero.verdedge", "女武神"], ["hero.flinttrail", "硝徑"], ["hero.rimeforge", "寒鑄"], ["hero.rivetshade", "鉚影"], ["hero.leafstitch", "綴頁"], ["hero.mosswhisper", "輕語"], ["hero.emberanvil", "赤鐵"], ["hero.cinderloom", "星屑"]];
const SLOTS = [
  ...HEROES.map(([look, label], i) => ({ x: 22 + i * 29, label, paint: hero(look), shadow: 7 })),
  { x: 262, label: "棘足", paint: paintBristlefoot, shadow: 11 },
  { x: 318, label: "裂冠（首領）", paint: paintRiftcrown, shadow: 20 },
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
const FACINGS = { down: "正面", up: "背面", side: "側面" };
const MOVES = { slam: "砸地", claw: "爪擊", cast: "施法" }; // 裂冠的三種動作樣式（forest.js 的 RIFT_MOVES）

const ui = { mode: "auto", facing: "down", move: "slam", zoom: 3 };

/** 現在時間 → 這一刻的姿勢。進度與循環格數照遊戲的方式切格（每秒 8 格；src/render/enemy_anim.js）。 */
function poseAt(time) {
  const seq = MODES[ui.mode].seq, total = seq.reduce((a, [, d]) => a + d, 0);
  const cycle = Math.floor(time * 8) % 16;
  let t = time % total;
  for (const [state, d] of seq) {
    if (t < d) return { state, t: Math.round((t / d) * 6) / 6, cycle, facing: ui.facing, move: ui.move, facingLeft: false };
    t -= d;
  }
  return { state: "idle", t: 0, cycle, facing: ui.facing, move: ui.move, facingLeft: false };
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

/** 畫舞台：四個對象、影子、受擊白閃、發光點。 */
function drawStage(ctx, time) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground, 0, 0);
  const pose = poseAt(time);
  for (const slot of SLOTS) {
    const r = slot.paint(pose);
    const cv = r.buf.toCanvas();
    const hit = pose.state === "hit" ? 1 - pose.t : 0;
    ctx.fillStyle = "rgba(4,6,8,0.4)"; // 影子（跟著腳底，不跟著圖的邊界）
    ctx.beginPath(); ctx.ellipse(slot.x, GROUND + 1, slot.shadow, slot.shadow * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    const dx = Math.round(slot.x - hit * 2 - r.ax), dy = Math.round(GROUND - r.ay);
    ctx.drawImage(cv, dx, dy);
    if (hit > 0) { ctx.globalAlpha = 0.85 * hit; ctx.drawImage(whiteOf(cv), dx, dy); ctx.globalAlpha = 1; }
    if (r.lights?.length) { // 發光點（遊戲裡畫在發光層）
      ctx.globalCompositeOperation = "lighter";
      const pulse = (pose.state === "windup" ? 0.75 : 0.45) + 0.08 * Math.sin(time * 4);
      for (const L of r.lights) {
        ctx.fillStyle = `rgba(${L.c[0]},${L.c[1]},${L.c[2]},${pulse})`;
        ctx.beginPath(); ctx.arc(dx + L.x, dy + L.y, L.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    }
  }
  return pose;
}

// ── 版面 ──
const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
canvas.width = W; canvas.height = H;
const labels = document.getElementById("labels");
labels.innerHTML = SLOTS.map((s) => `<span style="left:${(s.x / W) * 100}%">${s.label}</span>`).join("");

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
buttons("moves", Object.entries(MOVES), "move");
buttons("zooms", [[2, "×2"], [3, "×3"], [4, "×4"]], "zoom");
function refresh() {
  for (const b of document.querySelectorAll("button[data-key]")) b.classList.toggle("on", String(ui[b.dataset.key]) === b.dataset.value);
  canvas.style.width = labels.style.width = W * ui.zoom + "px";
}
refresh();

const nowEl = document.getElementById("now");
let frozen = null; // 截圖用：window.__demo.at(秒) 固定時間
window.__demo = { at: (t) => { frozen = t; }, play: () => { frozen = null; }, ui, refresh };
function tick(ms) {
  const pose = drawStage(ctx, frozen ?? ms / 1000);
  nowEl.textContent = "目前動作：" + STATE_NAME[pose.state];
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
