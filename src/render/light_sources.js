// 光源清單：從模擬狀態算出「這一幀哪裡有光」——英雄身上的光、營火／火盆／祭壇晶核、投射物、首領、
// 準備好的祭壇、回復球、房間道具、礦石、燃燒的樹、商人、地上物品、打開的出口、關上的房門。
// 呼叫者：src/render/hd2d/lights.js（變成場景描述的 lights）、hd2d/post_desc.js（ambientStyle）、hd2d/view.js（nextDarkness）、hd2d/room_objects.js（shopFire）。
// 只讀模擬、不碰畫布；畫面自己的狀態（預警、暫時光源、地面圖的光）不在這裡，各畫面自己加。
// 從 1.10 的 lighting.js 原樣搬出來（2026-12-09，issue #36）：順序與數字都沒改；lighting.js 在 G 段（#50）跟舊畫面一起刪了。

import { stoneLights } from "./interact_marks.js";
import { ZONE_THEMES } from "./zone_packs/index.js";

/**
 * 依序對每個光源呼叫 emit(x, y, r, [r,g,b]（0–1）, 強度)（世界座標、半徑單位）。
 * time＝畫面時間（秒，閃爍用）；darkness＝暗場的程度（0–1，礦潮穴首領的熄燈）；props＝房間裡的場景物件（{ kind, x, y }：營火、火盆、祭壇晶核才有光）。
 */
export function eachWorldLight(world, { time: t, darkness = 0, props = [] }, emit) {
  const h = world.hero;
  emit(h.x, h.y - 0.5, 6.5, [1, 0.85, 0.65], 0.42);
  if (darkness > 0.01) emit(h.x, h.y - 0.3, 4.2, [0.9, 0.85, 0.75], 0.5 * darkness); // 暗場時英雄身邊的光圈
  for (const p of props) {
    if (p.kind === "campfire") emit(p.x, p.y, 10 + Math.sin(t * 11) * 0.4 + Math.sin(t * 7.3) * 0.3, [1, 0.55, 0.28], 0.6);
    if (p.kind === "brazier") emit(p.x, p.y - 0.5, 6 + Math.sin(t * 9 + p.x) * 0.3, [1, 0.55, 0.25], 0.85);
    if (p.kind === "shrine") emit(p.x, p.y, 5, [0.45, 0.85, 1], 0.6 + 0.2 * Math.sin(t * 2));
  }
  for (const e of world.entities) {
    if (!e.alive) continue;
    if (e.type === "projectile") emit(e.x, e.y, e.style === "bossBolt" ? 2.6 : 1.8, e.style === "spit" ? [0.6, 1, 0.3] : e.style === "blade" ? [0.6, 0.95, 1] : [1, 0.6, 0.3], 0.7);
    if (e.type === "enemy" && e.boss) emit(e.x, e.y - 2, 6, [1, 0.6, 0.3], e.ai.phase2 ? 0.7 : 0.45);
    if (e.type === "enemy" && e.contentId === "enemy.mossbladder") emit(e.x, e.y - 0.8, 2.2, [0.6, 1, 0.3], 0.35);
  }
  if (world.flags.altarReady) {
    const a = world.loot.shrine ?? world.room.altar;
    emit(a.x, a.y - 0.5, 5.5, world.loot.shrine?.type === "skill" ? [1, 0.82, 0.45] : [0.4, 1, 0.9], 0.75);
  }
  for (const e of world.entities) if (e.type === "pickup" && e.alive) emit(e.x, e.y - 0.4, 1.6, [1, 0.35, 0.35], 0.6);
  for (const p of world.loot.props ?? []) if (!p.used) emit(p.x, p.y - 0.8, 3, p.kind === "well" ? [0.5, 0.85, 1] : [0.55, 1, 0.65], 0.7);
  stoneLights(world, emit, t); // 夢塵石、金礦石
  for (const tr of world.burningTrees ?? []) emit(tr.x, tr.y - 0.5, 4, [1, 0.55, 0.25], 0.9);
  if (world.loot.merchant) emit(world.loot.merchant.x + 0.5, world.loot.merchant.y - 0.6, 4, [1, 0.72, 0.4], 0.9);
  for (const item of world.loot.items) emit(item.x, item.y - 0.5, 2.2, item.kind === "skill" ? [1, 0.85, 0.55] : [0.55, 0.9, 1], 0.5);
  const exitAt = world.room.exitAt ?? { x: world.room.w / 2, y: 0 }; // 原版房間：出口在規格的傳送門位置
  if (world.flags.exitOpen) emit(exitAt.x, exitAt.y, 5, [0.4, 1, 0.9], 0.7);
  if (world.flags.sealed && !world.room.grid) emit(world.room.w / 2, world.room.h, 3.5, [1, 0.4, 0.25], 0.6);
  for (const d of world.room.activeSection?.doors ?? []) { // 原版房間：關上的房門發紅光
    const cx = d.corners.reduce((a, p) => a + p[0], 0) / 4, cy = d.corners.reduce((a, p) => a + p[1], 0) / 4;
    emit(cx, cy, 4, [1, 0.4, 0.25], 0.55);
  }
}

/** 商人房的裝飾營火位置＝房間攤位（前 4 個）的中心；沒有商人或沒有攤位＝null。（hd2d/room_objects.js 放營火、hd2d/lights.js 的光源用） */
export function shopFire(world) {
  if (!world.loot?.merchant) return null;
  const params = world.room?.def?.params?.shopStands ? world.room.def.params : world.content?.get?.(world.roomId)?.params;
  const st = (params?.shopStands ?? []).slice(0, 4);
  if (!st.length) return null;
  return { x: st.reduce((a, p) => a + p.x, 0) / st.length, y: st.reduce((a, p) => a + p.y, 0) / st.length };
}

/** 環境光的顏色（CSS 字串；0.5＝原色的光照圖底色）：區域包主題的 → 靛痕庭的靛紫 → 暮色。首領房另一個顏色。 */
export function ambientStyle(world) {
  const boss = world.room.type === "boss";
  const ink = world.room.theme === "ink"; // 靛痕庭：偏冷的靛紫環境光
  const zt = ZONE_THEMES[world.room.theme]; // 區域包主題的環境光
  return zt?.ambient ? (boss ? zt.ambientBoss ?? zt.ambient : zt.ambient) : ink ? (boss ? "rgb(56,50,82)" : "rgb(62,62,98)") : boss ? "rgb(58,56,72)" : "rgb(66,74,92)";
}

/** 暗場的程度往目標靠一點（每幀一次）：模擬的 world.flags.darkness（例：礦潮穴首領的熄燈獵場）在首領活著時慢慢壓暗、首領倒下就慢慢恢復。 */
export function nextDarkness(world, prev = 0) {
  const want = world.flags.darkness && world.entities.some((e) => e.boss && e.alive) ? world.flags.darkness : 0;
  return prev + (want - prev) * 0.05;
}
