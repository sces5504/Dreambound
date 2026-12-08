// 「這裡可以互動」的畫面提示（使用者 2026-11-30：夢塵石、金礦石、祭壇、井這些要看得出來）：
//   drawOre：礦石本體（金礦石＝深色岩塊冒出金晶；夢塵石＝紫色晶簇），受擊搖晃、越打裂越多、會閃光。
//   drawHalos：可互動東西腳下的呼吸光圈（畫在發光層，暗處也看得到），在排序物件之前畫。
//   drawMarkers：沒用過的祭壇／道具頭上浮動的小菱形（遠遠就知道哪裡有東西可以按 F），在排序物件之後畫。
//   drawHoldRing：按住 G 分解的進度圈。
//   paintDiamond／paintHoldRing、interactables／stones／colorOf：HD-2D 的覆蓋層（hd2d/overlay_marks.js）共用的小函式與名單。
//   chaosVortices／drawChaosVortex：混沌獎勵（小頭目、伏擊、遙憶的 3 選 1）上方浮空的混沌漩渦（像傳送門，不是祭壇）。
// 純顯示層，只讀 world。呼叫者：renderer.js（halos、markers、漩渦）、draw_world.js（drawGoldStone → drawOre）、lighting.js（stoneLights）。

import { PX } from "./ground.js";

/** 每種可互動東西的顏色（光圈、標記、光源）。 */
const COLORS = {
  goldStone: [255, 205, 90], dreamStone: [180, 150, 255],
  well: [120, 210, 255], guidance: [150, 255, 170], cat: [255, 220, 140],
  chaos: [210, 120, 255], choice: [210, 160, 255], shrine: [255, 215, 130], default: [170, 235, 255],
};
export const colorOf = (kind) => COLORS[kind] ?? COLORS.default;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** 可以按 F 的東西：沒用過的房間道具、甦醒的祭壇。HD-2D 的覆蓋層（hd2d/overlay_marks.js）也用這一份。 */
export function interactables(world) {
  const out = [];
  for (const p of world.loot.props ?? []) {
    if (p.used && p.kind !== "destiny") continue;
    if (p.locked && !world.flags.cleared) continue;
    out.push({ x: p.x, y: p.y, kind: p.kind, size: p.kind === "choice" ? 0.7 : 1 });
  }
  const a = world.loot.shrine;
  if (a && world.flags.altarReady) out.push({ x: a.x, y: a.y, kind: "shrine", size: 1.25 });
  for (const v of chaosVortices(world)) out.push({ x: v.x, y: v.y, kind: "chaos", size: 1.4, vortex: true });
  return out;
}

const VORTEX_SOURCES = ["chaos", "corrupted"]; // 混沌、腐化混沌（憎恨的「強度選擇」不是混沌獎勵）
/** 還沒選的混沌選項組 → 漩渦的位置（選項珠那一排的中間、往後 1 格）。 */
export function chaosVortices(world) {
  const groups = new Map();
  for (const p of world.loot.props ?? []) {
    if (p.kind !== "choice" || p.used || !VORTEX_SOURCES.includes(p.source)) continue;
    const g = groups.get(p.group) ?? { xs: 0, n: 0, y: p.y, source: p.source };
    g.xs += p.x; g.n++; groups.set(p.group, g);
  }
  return [...groups.entries()].map(([group, g]) => ({ group, x: g.xs / g.n, y: g.y - 1.1, corrupted: g.source !== "chaos" }));
}

/** 浮空的混沌漩渦：直立的橢圓門，三條旋臂往中心捲、被吸進去的光點、閃爍的外圈。 */
export function drawChaosVortex(ctx, em, v, c, t) {
  const cx = v.x * PX - c.x, gy = v.y * PX - c.y, cy = gy - 30 + Math.sin(t * 1.6 + v.x) * 2;
  const RX = 16, RY = 22;
  const hot = v.corrupted ? [255, 80, 110] : [235, 120, 255], cool = v.corrupted ? [120, 20, 40] : [110, 60, 220], pale = v.corrupted ? [255, 190, 200] : [210, 220, 255];
  ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.beginPath(); ctx.ellipse(Math.round(cx), Math.round(gy + 1), 10, 3, 0, 0, Math.PI * 2); ctx.fill();
  // 核心：深色橢圓
  ctx.fillStyle = v.corrupted ? "#14040a" : "#0c0618";
  ctx.beginPath(); ctx.ellipse(Math.round(cx), Math.round(cy), RX * 0.7, RY * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  // 旋臂：從外往內捲，越內越亮
  for (let arm = 0; arm < 3; arm++) {
    for (let s = 0; s < 1; s += 0.035) {
      const a = arm * (Math.PI * 2 / 3) + s * 5.2 - t * 2.6, rr = 1 - s;
      const px = cx + Math.cos(a) * RX * rr, py = cy + Math.sin(a) * RY * rr;
      const col = s < 0.5 ? cool : hot;
      em.fillStyle = rgba(col, 0.25 + 0.7 * s);
      em.fillRect(Math.round(px), Math.round(py), s > 0.6 ? 2 : 1, s > 0.6 ? 2 : 1);
    }
  }
  // 外圈：閃爍的橢圓邊
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, f = 0.5 + 0.5 * Math.sin(t * 6 + i * 1.7);
    em.fillStyle = rgba(i % 3 ? hot : pale, 0.35 + 0.5 * f);
    em.fillRect(Math.round(cx + Math.cos(a) * RX), Math.round(cy + Math.sin(a) * RY), 1, 1);
  }
  // 被吸進去的光點
  for (let i = 0; i < 7; i++) {
    const p = (t * 0.7 + i / 7) % 1, a = i * 2.3 + p * 3;
    const rr = 1.5 - p * 1.4;
    em.fillStyle = rgba(pale, 0.9 * p);
    em.fillRect(Math.round(cx + Math.cos(a) * RX * rr), Math.round(cy + Math.sin(a) * RY * rr), 1, 1);
  }
  // 中心亮點
  em.fillStyle = rgba(pale, 0.6 + 0.3 * Math.sin(t * 5));
  em.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 2, 2);
}
export const stones = (world) => world.entities.filter((e) => e.alive && e.type === "prop" && (e.kind === "goldStone" || e.kind === "dreamStone"));

/** 腳下的呼吸光圈（發光層）。 */
export function drawHalos(em, world, c, t) {
  const ring = (x, y, col, r, phase) => {
    const k = 0.5 + 0.5 * Math.sin(t * 2.4 + phase);
    em.strokeStyle = rgba(col, 0.28 + 0.22 * k);
    em.lineWidth = 1;
    em.beginPath(); em.ellipse(Math.round(x), Math.round(y), r + k * 2, (r + k * 2) * 0.45, 0, 0, Math.PI * 2); em.stroke();
    em.fillStyle = rgba(col, 0.07 + 0.05 * k);
    em.beginPath(); em.ellipse(Math.round(x), Math.round(y), r * 0.8, r * 0.36, 0, 0, Math.PI * 2); em.fill();
  };
  for (const it of interactables(world)) ring(it.x * PX - c.x, it.y * PX - c.y + 1, colorOf(it.kind), 13 * it.size, it.x);
  for (const e of stones(world)) ring(e.x * PX - c.x, e.y * PX - c.y + 1, colorOf(e.kind), 11, e.id);
}

/** 頭上浮動的小菱形（只給 F 互動的東西；礦石用自己的閃光）。 */
export function drawMarkers(em, world, c, t) {
  const h = world.hero;
  for (const it of interactables(world)) {
    if (it.kind === "choice") continue; // 選項珠本身就是發光球
    const near = h && Math.hypot(h.x - it.x, h.y - it.y) < 2.6; // 站在旁邊時 HUD 已經有提示，標記淡一點
    const col = colorOf(it.kind), x = Math.round(it.x * PX - c.x), y = Math.round(it.y * PX - c.y - (it.vortex ? 62 : 30 * it.size) - 3 * Math.sin(t * 3 + it.x));
    paintDiamond(em, x, y, col, near ? 0.35 : 0.95);
  }
}

/** 一個小菱形（中心 (x, y)、顏色 col、透明度 a）。兩套畫面共用（HD-2D：hd2d/overlay_marks.js）。 */
export function paintDiamond(em, x, y, col, a) {
  em.fillStyle = rgba(col, a);
  em.beginPath(); em.moveTo(x, y - 4); em.lineTo(x + 3, y); em.lineTo(x, y + 4); em.lineTo(x - 3, y); em.closePath(); em.fill();
  em.fillStyle = `rgba(255,255,255,${a})`;
  em.fillRect(x, y - 2, 1, 2);
}

/** 礦石的光源（暗色森林裡遠遠看得到）。lightAt(x, y, r, [r,g,b] 0–1, 強度)。 */
export function stoneLights(world, lightAt, t) {
  for (const e of stones(world)) {
    const col = colorOf(e.kind).map((v) => v / 255);
    lightAt(e.x, e.y - 0.6, 2.6, col, 0.55 + 0.15 * Math.sin(t * 3 + e.id));
  }
}

/** 礦石本體。r＝受擊搖晃位移 { ox }。 */
export function drawOre(ctx, em, e, c, t, r = { ox: 0 }) {
  const x = Math.round(e.x * PX - c.x + r.ox), y = Math.round(e.y * PX - c.y);
  const dmg = e.maxHp > 0 ? (e.maxHp - e.hp) / e.maxHp : 0;
  ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.beginPath(); ctx.ellipse(x, y + 1, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
  const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px, y + py) : ctx.moveTo(x + px, y + py))); ctx.closePath(); ctx.fill(); };
  if (e.kind === "goldStone") {
    // 岩塊：兩階明暗＋頂面
    poly([[-11, 0], [-9, -7], [-4, -11], [3, -12], [9, -8], [11, 0]], "#3a3026");
    poly([[-9, -7], [-4, -11], [3, -12], [9, -8], [4, -6], [-3, -6]], "#54473a");
    // 金晶（三根往上冒）
    const shard = (bx, by, w, h, lean) => {
      poly([[bx - w, by], [bx - w * 0.6 + lean, by - h], [bx + lean, by - h - 2], [bx + w * 0.6 + lean, by - h], [bx + w, by]], "#b07a18");
      poly([[bx - w * 0.2, by], [bx + lean * 0.8, by - h - 1], [bx + w * 0.6 + lean, by - h], [bx + w, by]], "#f2c34a");
      ctx.fillStyle = "#fff2b0"; ctx.fillRect(Math.round(bx + lean * 0.6), Math.round(by - h), 1, 2);
    };
    shard(-4, -7, 2.6, 7, -1.5); shard(3, -8, 3, 10, 1); shard(7, -4, 2, 5, 2);
    // 金脈
    ctx.fillStyle = "#c8962a"; for (const [dx, dy] of [[-7, -3], [-2, -4], [5, -2], [-5, -8]]) ctx.fillRect(x + dx, y + dy, 2, 1);
    // 閃光（每顆錯開時間）
    const tw = (t * 1.3 + e.id * 0.37) % 2.2;
    if (tw < 0.35) { const k = 1 - tw / 0.35; em.fillStyle = `rgba(255,240,170,${k})`; em.fillRect(x + 3, y - 21, 1, 5); em.fillRect(x + 1, y - 19, 5, 1); }
    em.fillStyle = `rgba(255,210,100,${0.35 + 0.2 * Math.sin(t * 3 + e.id)})`; em.fillRect(x + 2, y - 17, 2, 6); em.fillRect(x - 5, y - 13, 2, 4);
  } else {
    // 夢塵石：深藍灰底座＋紫色晶簇，晶體內部發光
    poly([[-10, 0], [-8, -5], [8, -5], [10, 0]], "#262236");
    const prism = (bx, h, w, lean, dark, light) => {
      poly([[bx - w, -4], [bx - w + lean, -4 - h], [bx + lean, -6 - h], [bx + w + lean, -4 - h], [bx + w, -4]], dark);
      poly([[bx, -4], [bx + lean, -6 - h], [bx + w + lean, -4 - h], [bx + w, -4]], light);
    };
    prism(-5, 9, 3, -2, "#4a3a88", "#7a64d0");
    prism(5, 8, 3, 2, "#4a3a88", "#7a64d0");
    prism(0, 15, 3.5, 0, "#5a48a8", "#9a84f0");
    const k = 0.55 + 0.35 * Math.sin(t * 2.2 + e.id);
    em.fillStyle = `rgba(190,160,255,${k})`; em.fillRect(x, y - 18, 2, 10); em.fillRect(x - 5, y - 11, 1, 5); em.fillRect(x + 6, y - 10, 1, 4);
    for (let i = 0; i < 3; i++) { // 往上飄的夢塵
      const p = (t * 0.6 + i / 3 + e.id * 0.13) % 1;
      em.fillStyle = `rgba(215,200,255,${0.8 * (1 - p)})`;
      em.fillRect(Math.round(x - 6 + i * 6 + Math.sin(t * 2 + i) * 2), Math.round(y - 14 - p * 16), 1, 1);
    }
  }
  // 裂痕：越打越多
  ctx.fillStyle = "#120e0a";
  const n = Math.round(dmg * 4);
  for (let i = 0; i < n; i++) ctx.fillRect(x - 6 + i * 4, y - 9 + (i % 2) * 3, 1, 4);
}

/** 按住 G 分解的進度圈（物品腳下，金色弧線順時針長滿；快滿時物品周圍冒出碎光）。m：{ x, y, p }。 */
export function drawHoldRing(em, m, c, t) {
  paintHoldRing(em, Math.round(m.x * PX - c.x), Math.round(m.y * PX - c.y - 4), m.p, t);
}
/** 按住分解的進度圈（中心 (x, y)、進度 p 0..1、畫面時間 t）。兩套畫面共用（HD-2D：hd2d/overlay_marks.js）。 */
export function paintHoldRing(em, x, y, p, t) {
  const r = 11, m = { p };
  em.lineWidth = 1;
  em.strokeStyle = "rgba(255,220,150,0.25)";
  em.beginPath(); em.arc(x, y, r, 0, Math.PI * 2); em.stroke();
  em.strokeStyle = `rgba(255,${200 + Math.round(55 * m.p)},${120 + Math.round(100 * m.p)},0.95)`;
  em.lineWidth = 2;
  em.beginPath(); em.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.p); em.stroke();
  const n = Math.round(6 * m.p * m.p);
  for (let i = 0; i < n; i++) { // 快滿時的碎光
    const a = t * 6 + i * 1.7, d = r - 3 + ((t * 20 + i * 5) % 6);
    em.fillStyle = `rgba(255,240,200,${0.4 + 0.5 * m.p})`;
    em.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1);
  }
}
