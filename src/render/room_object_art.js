// 房間物件的畫法（兩套畫面共用）：遺魂與房間修飾器的不動實體、房間修飾器的祭壇、燃燒的樹。從 draw_world.js 原樣搬出來（只把畫面時間、位置改成參數）。
// 呼叫者：draw_world.js（舊畫面：畫在場景層 ctx 與發光層 em）、hd2d/room_objects.js（新畫面：經 hd2d/canvas_cell.js 畫進貼圖集的一格）。
// 只畫、不改任何狀態；(x, y) 一律是腳底在畫布上的像素位置。

import { PX } from "./ground.js";

/** 地上的影子（同 draw_world.js 的 shadow）。 */
export function paintShadow(ctx, x, y, rx, ry, a = 0.38) {
  ctx.fillStyle = `rgba(4,6,8,${a})`;
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

/** 房間修飾器的不動實體（模擬裡的敵方／道具實體）：遺魂、夢魘之石、伏擊召喚陣、夢塵石。(x, y)＝腳底（畫面像素）；t＝畫面時間；ox＝受擊搖晃的位移。 */
export function paintModLookArt(ctx, em, e, x, y, t, ox = 0) {
  const cracks = e.maxHp > 0 ? 1 - e.hp / e.maxHp : 0;
  if (e.look === "soul") { // 遺魂（多人：倒地隊友留下的魂火，在旁邊按 F 救起；src/sim/knockout.js）
    paintShadow(ctx, x, y + 2, 8, 3);
    const k = 0.6 + 0.4 * Math.sin(t * 3 + e.id), bob = Math.round(Math.sin(t * 2 + e.id) * 2);
    em.fillStyle = `rgba(150,220,255,${0.10 * k})`; em.beginPath(); em.arc(x, y - 10 + bob, 13, 0, Math.PI * 2); em.fill();
    em.fillStyle = `rgba(190,235,255,${0.55 + 0.3 * k})`; em.beginPath(); em.moveTo(x, y - 20 + bob); em.lineTo(x + 5, y - 9 + bob); em.lineTo(x, y - 4 + bob); em.lineTo(x - 5, y - 9 + bob); em.closePath(); em.fill();
    em.fillStyle = "rgba(255,255,255,0.9)"; em.fillRect(Math.round(x - 1), Math.round(y - 13 + bob), 2, 4);
    ctx.strokeStyle = `rgba(150,220,255,${0.35 + 0.25 * k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y + 1, 10, 4, 0, 0, Math.PI * 2); ctx.stroke();
    return;
  }
  if (e.look === "nightmareStone") { // 暗紅裂石，裂縫隨受擊變多
    paintShadow(ctx, x, y + 2, 12, 4);
    ctx.fillStyle = "#3a1a1c"; ctx.beginPath(); ctx.moveTo(x - 11 + ox, y); ctx.lineTo(x - 7 + ox, y - 16); ctx.lineTo(x + 2 + ox, y - 21); ctx.lineTo(x + 10 + ox, y - 11); ctx.lineTo(x + 9 + ox, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#6a2a28"; ctx.beginPath(); ctx.moveTo(x - 7 + ox, y - 16); ctx.lineTo(x + 2 + ox, y - 21); ctx.lineTo(x + 1 + ox, y - 14); ctx.closePath(); ctx.fill(); // 受光面
    ctx.fillStyle = "#8a3a34"; ctx.fillRect(Math.round(x - 5 + ox), Math.round(y - 15), 7, 2);
    em.fillStyle = `rgba(255,90,70,${0.6 + 0.3 * Math.sin(t * 3)})`; em.fillRect(Math.round(x - 1 + ox), Math.round(y - 12), 2, 2); // 核心
    const k = 0.5 + 0.4 * Math.sin(t * 2.2);
    em.fillStyle = `rgba(230,60,50,${0.35 + 0.4 * cracks * k})`;
    for (let i = 0; i < Math.ceil(cracks * 8); i++) em.fillRect(Math.round(x - 7 + ((i * 5) % 14) + ox), Math.round(y - 4 - ((i * 7) % 14)), 1, 4);
    em.fillStyle = `rgba(200,40,40,${0.08 * k})`; em.beginPath(); em.arc(x + ox, y - 10, 12, 0, Math.PI * 2); em.fill();
    return;
  }
  if (e.look === "ambushSpawner") { // 旋轉的靛紫召喚陣＋中央尖碑
    paintShadow(ctx, x, y + 2, 14, 5);
    const a = t * 0.45;
    ctx.strokeStyle = "#3a3d6a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 15, 6, 0, 0, Math.PI * 2); ctx.stroke();
    em.fillStyle = "rgba(140,150,230,0.55)";
    for (let i = 0; i < 6; i++) { const q = a + (i / 6) * Math.PI * 2; em.fillRect(Math.round(x + Math.cos(q) * 13), Math.round(y + Math.sin(q) * 5), 2, 2); }
    ctx.fillStyle = "#23254a"; ctx.beginPath(); ctx.moveTo(x - 5 + ox, y); ctx.lineTo(x + ox, y - 24); ctx.lineTo(x + 5 + ox, y); ctx.closePath(); ctx.fill();
    em.fillStyle = `rgba(170,180,255,${0.6 + 0.3 * Math.sin(t * 5)})`; em.fillRect(Math.round(x - 1 + ox), Math.round(y - 18), 2, 6);
    // 生命條（規格 IForceHeroicHealthbar）
    ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(Math.round(x) - 14, Math.round(y) - 30, 28, 3);
    ctx.fillStyle = "#9aa2ff"; ctx.fillRect(Math.round(x) - 14, Math.round(y) - 30, Math.round(28 * (1 - cracks)), 3);
    return;
  }
  // 夢塵石：青藍結晶簇
  paintShadow(ctx, x, y + 1, 7, 3);
  ctx.fillStyle = "#1c3a55";
  for (const [dx, h, w] of [[-4, 9, 4], [0, 13, 5], [4, 8, 4]]) { ctx.beginPath(); ctx.moveTo(x + dx - w / 2 + ox, y); ctx.lineTo(x + dx + ox, y - h); ctx.lineTo(x + dx + w / 2 + ox, y); ctx.closePath(); ctx.fill(); }
  em.fillStyle = `rgba(90,210,255,${0.45 + 0.3 * Math.sin(t * 3 + e.id)})`; em.fillRect(Math.round(x + ox), Math.round(y - 11), 1, 6);
  for (let i = 0; i < e.maxHp - e.hp; i++) { ctx.fillStyle = "#0a1420"; ctx.fillRect(Math.round(x - 3 + i * 3 + ox), Math.round(y - 6), 1, 3); }
}

/** 選項珠（混沌祭壇、腐化混沌、憎恨強度、墜星的被動）的顏色。 */
const CHOICE_COLOR = { chaos: [120, 170, 255], corrupted: [220, 70, 90], hatred: [230, 60, 80], identity: [255, 220, 140] };
/** 這批修飾器的祭壇外觀；回傳 true 表示畫好了。 */
function moreRoomPropArt(ctx, em, p, x, y, t) {
  const lit = !p.used, k = 0.6 + 0.4 * Math.sin(t * 2.6 + p.x);
  const dim = p.lockedNow ? 0.35 : 1; // 清房前鎖住：暗一點（session syncLoot 標記）
  const glow = (rgb, a, r, gy = 14) => { em.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * dim})`; em.beginPath(); em.arc(x, y - gy, r, 0, Math.PI * 2); em.fill(); };
  switch (p.kind) {
    case "choice": {
      const col = CHOICE_COLOR[p.source] ?? [200, 200, 255], bob = Math.sin(t * 2.4 + p.x) * 2;
      if (["chaos", "corrupted"].includes(p.source)) { // 混沌漩渦的選項：浮在漩渦下方，沒有台座（漩渦在 interact_marks.js）
        glow(col, 0.3, 7, 16 - bob);
        em.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; em.beginPath(); em.arc(x, y - 16 + bob, 3.5, 0, Math.PI * 2); em.fill();
        em.fillStyle = "rgba(255,255,255,0.9)"; em.fillRect(Math.round(x) - 1, Math.round(y - 18 + bob), 1, 1);
        return true;
      }
      ctx.fillStyle = "#2a2838"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 3, 10, 3);
      glow(col, 0.35, 8, 12 - bob);
      em.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; em.beginPath(); em.arc(x, y - 12 + bob, 3.5, 0, Math.PI * 2); em.fill();
      em.fillStyle = "rgba(255,255,255,0.9)"; em.fillRect(Math.round(x) - 1, Math.round(y - 14 + bob), 1, 1);
      return true;
    }
    case "pot": // 金色大壺
      ctx.fillStyle = "#5a3a18"; ctx.beginPath(); ctx.ellipse(x, y - 6, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#8a6024"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 14, 10, 3);
      if (lit) glow([255, 200, 90], 0.5 * k, 5, 15);
      return true;
    case "disintegration": // 碎裂的紅石台
      ctx.fillStyle = "#3a2420"; ctx.fillRect(Math.round(x) - 7, Math.round(y) - 12, 14, 12);
      ctx.fillStyle = "#6a3a30"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 13, 16, 2);
      if (lit) { em.fillStyle = `rgba(255,110,80,${0.7 * k})`; for (let i = 0; i < 4; i++) em.fillRect(Math.round(x - 5 + i * 3), Math.round(y - 10 + ((i * 3) % 5)), 1, 4); }
      return true;
    case "backpack": // 商人撤離留下的背包（獵人佔領的商人房，src/run/hunted_room.js）
      ctx.fillStyle = "#4a3020"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 10, 12, 10);
      ctx.fillStyle = "#6e4a2c"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 12, 10, 3);
      ctx.fillStyle = "#2e1c12"; ctx.fillRect(Math.round(x) - 4, Math.round(y) - 6, 8, 1);
      ctx.fillStyle = "#c8a070"; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 8, 2, 2);
      if (lit) glow([255, 210, 140], 0.3 * k, 6, 8);
      return true;
    case "stash": // 上鎖的寶箱
      ctx.fillStyle = "#4a3418"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 9, 16, 9);
      ctx.fillStyle = "#6a4a20"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 12, 16, 4);
      ctx.fillStyle = "#d8b060"; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 9, 2, 3);
      if (lit) glow([255, 220, 120], 0.35 * k, 6, 8);
      return true;
    case "destiny": { // 藍色石碑，上方漂著展示中的精華
      ctx.fillStyle = "#1e2a44"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 18, 10, 18);
      ctx.fillStyle = "#33507e"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 20, 12, 3);
      if (p.offer) { glow([90, 160, 255], 0.5 * k, 5, 26); em.fillStyle = "#cfe2ff"; em.fillRect(Math.round(x) - 1, Math.round(y) - 28, 2, 3); }
      return true;
    }
    case "maw": // 紫色巨口
      ctx.fillStyle = "#26143a"; ctx.beginPath(); ctx.ellipse(x, y - 7, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0a0410"; ctx.beginPath(); ctx.ellipse(x, y - 7, 7, 3 + 2 * Math.abs(Math.sin(t * 1.5)), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e8e0f0"; for (let i = -2; i <= 2; i++) ctx.fillRect(Math.round(x + i * 2.5), Math.round(y - 10), 1, 2);
      glow([150, 90, 255], 0.3 * k, 12, 7);
      return true;
    case "ascension": // 金色台座＋上升的光點
      ctx.fillStyle = "#4a3a1a"; ctx.fillRect(Math.round(x) - 7, Math.round(y) - 6, 14, 6);
      ctx.fillStyle = "#8a6a28"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 10, 10, 4);
      if (lit) { for (let i = 0; i < 3; i++) { const h = ((t * 12 + i * 7) % 20); em.fillStyle = `rgba(255,200,80,${0.8 * (1 - h / 20)})`; em.fillRect(Math.round(x - 3 + i * 3), Math.round(y - 12 - h), 1, 2); } }
      return true;
    case "hatred": case "hatredReward": { // 暗紅荊棘碑／獎賞光球
      if (p.kind === "hatred") {
        ctx.fillStyle = "#2a0e14"; ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x - 2, y - 20); ctx.lineTo(x + 2, y - 20); ctx.lineTo(x + 7, y); ctx.closePath(); ctx.fill();
        if (lit) glow([230, 50, 70], 0.45 * k, 5, 22);
      } else {
        ctx.fillStyle = "#3a2430"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 4, 10, 4);
        if (lit) { const col = [[200, 200, 200], [120, 200, 255], [190, 120, 255], [255, 170, 60]][p.strength ?? 0]; glow(col, 0.55 * k, 6, 11); }
      }
      return true;
    }
    case "strayMemory": case "fallenStar": { // 淡藍迷憶石／金色墜星殘片
      const col = p.kind === "strayMemory" ? [170, 190, 255] : [255, 220, 150];
      ctx.fillStyle = p.kind === "strayMemory" ? "#28304a" : "#4a3a22";
      ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 3, y - 11); ctx.lineTo(x + 4, y - 13); ctx.lineTo(x + 6, y); ctx.closePath(); ctx.fill();
      if (lit) glow(col, 0.5 * k, 5, 16);
      return true;
    }
    default: return false;
  }
}

/**
 * 房間修飾器的祭壇：指引祭壇（綠光、用過就暗）、升級之井（石井＋青光水面）、靛痕庭的祠、roommods_more 的祭壇（moreRoomPropArt）。
 * (x, y)＝腳底（畫面像素）；t＝畫面時間。商人的貓不在這裡（它是新風格的精靈：draw_world.js、hd2d/room_objects.js 各自貼圖）。
 */
export function paintRoomPropArt(ctx, em, p, x, y, t) {
  paintShadow(ctx, x, y + 2, 10, 4);
  if (moreRoomPropArt(ctx, em, p, x, y, t)) return; // 批次 roommods_more 的祭壇
  if (p.kind === "well") {
    ctx.fillStyle = "#3c444b"; ctx.beginPath(); ctx.ellipse(x, y - 2, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#5d666c"; ctx.beginPath(); ctx.ellipse(x, y - 4, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#143a48"; ctx.beginPath(); ctx.ellipse(x, y - 4, 7, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    em.fillStyle = `rgba(120,220,255,${0.55 + 0.25 * Math.sin(t * 2.5)})`; em.beginPath(); em.ellipse(x, y - 4, 6, 2.6, 0, 0, Math.PI * 2); em.fill();
    return;
  }
  if (p.kind === "anitya" || p.kind === "smallSoul") {
    // 靛痕庭的祠：祈願祠＝深墨石碑＋紫色燭光；小魂祠＝低矮石龕，裡面浮著淡白魂火
    const lit = !p.used, k = 0.6 + 0.4 * Math.sin(t * 2.6 + p.x);
    if (p.kind === "anitya") {
      ctx.fillStyle = "#23203a"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 22, 12, 22);
      ctx.fillStyle = "#3a3560"; ctx.fillRect(Math.round(x) - 7, Math.round(y) - 24, 14, 3);
      ctx.fillStyle = "#4a4478"; ctx.fillRect(Math.round(x) - 3, Math.round(y) - 18, 6, 10);
      if (lit) { em.fillStyle = `rgba(190,150,255,${0.85 * k})`; em.beginPath(); em.arc(x, y - 28, 3, 0, Math.PI * 2); em.fill(); em.fillStyle = "rgba(190,150,255,0.18)"; em.fillRect(Math.round(x) - 1, Math.round(y) - 44, 2, 16); }
    } else {
      ctx.fillStyle = "#2a2838"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 12, 16, 12);
      ctx.fillStyle = "#14121e"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 10, 10, 8);
      if (lit) { em.fillStyle = `rgba(230,225,255,${0.9 * k})`; em.beginPath(); em.arc(x, y - 7 - 2 * Math.sin(t * 3), 2.5, 0, Math.PI * 2); em.fill(); }
    }
    return;
  }
  const lit = !p.used;
  ctx.fillStyle = "#4b5a48"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 14, 10, 14);
  ctx.fillStyle = "#6f8e5f"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 15, 12, 2);
  if (lit) {
    const k = 0.6 + 0.4 * Math.sin(t * 3);
    const g = p.blessed ? "255,225,140" : "150,255,170"; // 祝福指引：金色
    em.fillStyle = `rgba(${g},${0.85 * k})`; em.beginPath(); em.arc(x, y - 19, 3.5, 0, Math.PI * 2); em.fill();
    em.fillStyle = `rgba(${g},0.25)`; em.fillRect(Math.round(x) - 1, Math.round(y) - 34, 2, 16);
  }
}

/** 燃燒的樹（林火）：樹根周圍的火苗。(x, y)＝樹根（畫面像素）；r＝樹的半徑（世界單位）；time＝畫面時間。 */
export function paintTreeFireArt(em, x, y, r, time) {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + time * 0.6;
    const fx = x + Math.cos(a) * r * PX * 0.9, fy = y + Math.sin(a) * r * PX * 0.45;
    const h = 4 + 3 * Math.abs(Math.sin(time * 7 + i * 1.7));
    em.fillStyle = `rgba(255,${120 + (i % 3) * 30},40,0.85)`; em.fillRect(Math.round(fx), Math.round(fy - h), 2, h);
    em.fillStyle = "rgba(255,230,150,0.9)"; em.fillRect(Math.round(fx), Math.round(fy - 2), 1, 2);
  }
}
