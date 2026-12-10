// HD-2D 景物擋住角色時淡出（issue #46；施工筆記 docs/hd2d/S9_OCCLUSION_FADE.md）：高的景物立牌（樹）在畫面上蓋到英雄或敵人時慢慢淡掉，離開再慢慢回來。
// 呼叫者：view.js（更新步驟每幀 update；畫的時候把淡出值放進場景描述）、tests/hd2d_occlusion.test.mjs。純資料，不用 three.js，node 裡可以跑。
// 判斷：景物畫在角色前面（深度照著色器的規則 depth_rule.js：地面深度——樹在角色南邊才會在前面），兩者的框投到畫面上（camera.js pointToScreen）有重疊，
//       而且角色身上的取樣點從鏡頭看過去落在景物不透明的像素上（樹冠是圓的、格的四角是空的：只碰到框的角不算；像素從貼圖集讀，atlasMask）。
// 淡到多少、多快照舊畫面的樹冠（draw_world.js fadeCanopies）：蓋到英雄 0.22、只蓋到敵人 0.45，每 1/60 秒追上 18%。
// 景物（scenery.js）進房建一次、不改它；每棵樹這一刻的淡出值另外放一個小陣列（跟 scenery.trees 同順序）。

import { PITCH, pointToScreen } from "./camera.js";
import { treeDepth, cardDepth } from "./depth_rule.js";

/** 蓋到英雄時淡到多少（同舊畫面的樹冠）。 */
export const FADE_HERO = 0.22;
/** 只蓋到敵人時淡到多少（同舊畫面的樹冠）。 */
export const FADE_ENEMY = 0.45;
/** 每 1/60 秒追上目標的比例（同舊畫面的樹冠；這裡照真的經過時間換算，幀數不同也一樣快）。 */
export const FADE_RATE = 0.18;
const RAD = Math.PI / 180;
/** 出口當成要淡出的目標時的大小（世界單位；出口的石環約 2.2 寬、立起來的部分約 1.5 高）。 */
export const EXIT_BODY = Object.freeze({ w: 2.2, h: 1.5 });

/**
 * 立牌在畫面上的框（螢幕比例 { x0, x1, y0, y1 }）：fx／fy＝腳底、h0＝腳底的高度、w／h＝大小、ax／ay＝腳底在格裡的比例（從左上）、
 * lean＝後仰（度）、inset＝左右各縮幾成。四角照著色器的擺法（three_scene.js／three_scenery.js）：沿立牌平面往上 ly＝高度 ly·cos、往北 ly·sin。
 */
function cardRect(pose, fx, fy, h0, w, h, ax, ay, lean, inset) {
  const c = Math.cos(lean * RAD), s = Math.sin(lean * RAD);
  const lx0 = -ax * w + w * inset, lx1 = (1 - ax) * w - w * inset;
  const above = ay * h, below = -(1 - ay) * h; // 立牌平面上腳底以上、以下的長度
  // 四個角都要投：透視下後仰的立牌在畫面上是梯形（上緣離鏡頭近、比較寬），只投兩個對角在畫面右半邊會少算
  const r = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const lx of [lx0, lx1]) for (const ly of [above, below]) {
    const p = pointToScreen(pose, fx + lx, h0 + ly * c, fy - ly * s);
    r.x0 = Math.min(r.x0, p.nx); r.x1 = Math.max(r.x1, p.nx); r.y0 = Math.min(r.y0, p.ny); r.y1 = Math.max(r.y1, p.ny);
  }
  return r;
}

/**
 * 每個景物立牌這一刻的目標淡出值（跟 trees 同順序的陣列）：蓋到英雄 FADE_HERO、只蓋到敵人 FADE_ENEMY、沒蓋到 1。
 * trees＝scenery.js 的景物立牌；units＝角色 [{ x, y（腳底）, w, h（身體大小，世界單位）, hero }]（unitsOf）；pose＝鏡頭姿態（camera.js cameraPose）；
 * solid＝景物格的像素是不是不透明（atlasMask；不給＝整個框都算）。
 */
export function coverTargets(trees, units, pose, { solid = () => true } = {}) {
  const out = new Array(trees.length).fill(1);
  if (!units.length) return out;
  const boxes = units.map((u) => {
    const r = cardRect(pose, u.x, u.y, 0, u.w, u.h, 0.5, 1, PITCH, 0); // 角色的立牌整片面向鏡頭（後仰＝俯角）
    r.depth = cardDepth(pose, u.x, u.y);
    r.unit = u;
    return r;
  });
  const deepest = Math.max(...boxes.map((b) => b.depth));
  trees.forEach((t, i) => {
    const depth = treeDepth(pose, t);
    if (depth >= deepest) return; // 畫在每個角色後面（大部分的樹：遠離鏡頭那一側的土坡）
    const r = cardRect(pose, t.foot.x, t.foot.y, t.footH ?? 0, t.size.w, t.size.h, t.anchor.x, t.anchor.y, t.lean, 0);
    if (r.x1 < 0 || r.x0 > 1 || r.y1 < 0 || r.y0 > 1) return; // 畫面外
    for (const b of boxes) {
      if (depth >= b.depth || r.x1 <= b.x0 || r.x0 >= b.x1 || r.y1 <= b.y0 || r.y0 >= b.y1) continue;
      if (!hidesBody(pose, t, b.unit, solid)) continue;
      out[i] = b.unit.hero ? FADE_HERO : Math.min(out[i], FADE_ENEMY);
      if (b.unit.hero) break;
    }
  });
  return out;
}

/** 角色身體上取樣的點（左中右 × 由下往上 4 排）。 */
const SAMPLE_X = [-0.4, 0, 0.4], SAMPLE_Y = [0.15, 0.4, 0.65, 0.9];
/** 出口那種寬的身體：左右 9 個 × 由下往上 6 排。 */
const WIDE_X = [-0.48, -0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36, 0.48], WIDE_Y = [0.05, 0.2, 0.4, 0.6, 0.8, 0.95];

/**
 * 從鏡頭看角色身上的取樣點，視線穿過景物立牌的平面時落在不透明的像素上嗎？
 * solid(tree, u, v)＝格裡 (u, v)（0–1，從左上，沒翻過的格）是不是不透明。
 */
function hidesBody(pose, t, u, solid) {
  const E = pose.eye, L = t.lean * RAD, cl = Math.cos(L), sl = Math.sin(L);
  const F = [t.foot.x, t.footH ?? 0, t.foot.y]; // 三維：(x, 高度, y)
  const n = [0, sl, cl]; // 立牌平面的法線（平面＝往右 (1,0,0)、往上 (0,cos,−sin)）
  const nf = n[1] * (F[1] - E[1]) + n[2] * (F[2] - E[2]);
  const pc = Math.cos(PITCH * RAD), ps = Math.sin(PITCH * RAD);
  const wide = u.w > 1.5; // 出口（石環）比角色寬：取樣密一點（第六輪的量測樹很大，12 個點會從縫裡漏掉）
  for (const sy of wide ? WIDE_Y : SAMPLE_Y) for (const sx of wide ? WIDE_X : SAMPLE_X) {
    const up = sy * u.h;
    const P = [u.x + sx * u.w, up * pc, u.y - up * ps];
    const d = [P[0] - E[0], P[1] - E[1], P[2] - E[2]];
    const nd = n[1] * d[1] + n[2] * d[2];
    if (Math.abs(nd) < 1e-9) continue;
    const k = nf / nd;
    if (k <= 0) continue;
    const lx = E[0] + d[0] * k - F[0], ly = (E[1] + d[1] * k - F[1]) * cl - (E[2] + d[2] * k - F[2]) * sl;
    let cu = t.anchor.x + lx / t.size.w;
    const cv = t.anchor.y - ly / t.size.h;
    if (t.flipX) cu = 1 - cu;
    if (cu >= 0 && cu < 1 && cv >= 0 && cv < 1 && solid(t, cu, cv)) return true;
  }
  return false;
}

/** 從貼圖集讀景物立牌的像素：格裡 (u, v) 的不透明度 ≥ 一半（同著色器丟掉像素的門檻）＝不透明。atlas＝atlas.js。 */
export function atlasMask(atlas) {
  return (t, u, v) => {
    const c = atlas.peek(t.frame);
    if (!c) return true; // 格不在（不該發生）：照框算
    const page = atlas.pages[c.page];
    const px = c.x + Math.min(c.w - 1, Math.floor(u * c.w)), py = c.y + Math.min(c.h - 1, Math.floor(v * c.h));
    return page.data[(py * page.size + px) * 4 + 3] >= 128;
  };
}

/**
 * 這一刻會被景物擋住的角色：每一位英雄（world.heroes，多人時每位都算；已經離開這一局的不算）＋活著、沒有隱身的敵人＋出口。
 * 身體的大小（假設）：更新步驟還沒有立牌的格，照判定半徑估——寬 max(0.8, 2.4r)、高 max(1.4, 3.6r)（英雄約 1×1.4、首領更大）。
 */
export function unitsOf(world) {
  const out = [];
  const body = (e, hero) => out.push({ x: e.x, y: e.y, w: Math.max(0.8, (e.r ?? 0.4) * 2.4), h: Math.max(1.4, (e.r ?? 0.4) * 3.6), hero });
  for (const h of world.heroes ?? (world.hero ? [world.hero] : [])) if (h.alive !== false && !h.left) body(h, true);
  for (const e of world.entities) if (e.alive && e.type === "enemy" && !e.hidden && !e.look) body(e, false);
  const ex = world.room?.exitAt; // 出口（石環／傳送門，地上到約 1.5 單位高）也不能被高的景物蓋住：跟英雄一樣淡到 FADE_HERO（地形補充包 ACCEPTANCE 第 5 條；審查修正 R9 #4）
  if (ex) out.push({ x: ex.x, y: ex.y, ...EXIT_BODY, hero: true });
  return out;
}

/**
 * 每棵樹這一刻的淡出值（狀態放這裡，不改景物）。view.js 的更新步驟每幀 update 一次；畫的時候拿 faded() 放進場景描述。
 * 換房（景物的鍵變了）就重新從 1 開始。atlas＝立牌的貼圖集（樹的像素在裡面；不給＝只看框）。
 */
export function createSceneryFade({ atlas = null } = {}) {
  let key = null, fades = null;
  const solid = atlas ? atlasMask(atlas) : undefined;
  return {
    /** world＝房間；scenery＝這間房的景物（scenery.js）；pose＝鏡頭姿態（用不含震動的那個，震動不會讓淡出閃）；dt＝經過的秒數。 */
    update(world, scenery, pose, dt) {
      if (!scenery?.trees.length) { key = null; fades = null; return; }
      if (scenery.key !== key || fades?.length !== scenery.trees.length) { key = scenery.key; fades = new Array(scenery.trees.length).fill(1); }
      const target = coverTargets(scenery.trees, unitsOf(world), pose, { solid });
      const k = 1 - Math.pow(1 - FADE_RATE, Math.max(0, dt) * 60);
      for (let i = 0; i < fades.length; i++) {
        if (fades[i] === target[i]) continue;
        const f = fades[i] + (target[i] - fades[i]) * k;
        fades[i] = Math.abs(f - target[i]) < 0.002 ? target[i] : f; // 很接近就到位（回到 1 之後場景描述裡就不再列）
      }
    },
    /** 場景描述用：淡出值不是 1 的樹 [{ tree（scenery.trees 的序號）, fade }]；全部是 1＝null（場景描述裡不放這個鍵）。 */
    faded() {
      if (!fades) return null;
      let out = null;
      for (let i = 0; i < fades.length; i++) if (fades[i] !== 1) (out ??= []).push({ tree: i, fade: Math.round(fades[i] * 1e4) / 1e4 });
      return out;
    },
    clear() { key = null; fades = null; },
  };
}
