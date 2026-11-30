// 圖鑑的房間俯視小地圖（原版房間）：用遊戲同一套地面畫法（render/ground_grid.js，縮小）畫可走區與邊界，
// 再疊上區段範圍（編號）、房門（紅線）、英雄出生點（綠）、出口（青環）、祭壇／商人（金）、傳送祭壇（紫箭頭）、房內小障礙。
// 呼叫者：ui/screen_codex.js（房間分頁的詳情）。

import { buildRoomLayout } from "../sim/room_build.js";
import { createRng } from "../sim/rng.js";
import { buildGridGround } from "../render/ground_grid.js";
import { themeOf } from "../render/ground.js";

const cache = new Map(); // 房間 id → 畫好的底圖（切換分頁再回來不用重畫）

/** 在 canvas 上畫出房間 roomId 的小地圖（寬度最多 maxW 像素）。 */
export function drawRoomMinimap(canvas, content, roomId, maxW = 420) {
  const def = content.get(roomId);
  const room = buildRoomLayout({ rng: createRng(1) }, def);
  if (!room.grid) return false;
  const px = Math.max(2, Math.min(8, Math.floor(maxW / room.w)));
  if (!cache.has(roomId)) cache.set(roomId, buildGridGround(room, 1, themeOf(room), { PX: px, BORDER: 0, details: false }).canvas);
  const base = cache.get(roomId);
  canvas.width = base.width; canvas.height = base.height;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0);
  const P = (p) => [p.x * px, p.y * px];

  // 區段範圍與編號（戰鬥區段實線、非戰鬥虛線）
  ctx.font = `bold ${Math.max(10, px * 3)}px sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  let k = 0;
  for (const s of room.sections) {
    ctx.beginPath();
    s.poly.forEach(([x, y], i) => (i ? ctx.lineTo(x * px, y * px) : ctx.moveTo(x * px, y * px)));
    ctx.closePath();
    ctx.setLineDash(s.combat ? [] : [4, 3]);
    ctx.strokeStyle = s.combat ? "rgba(255,170,90,0.85)" : "rgba(200,200,220,0.6)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = s.combat ? "rgba(255,150,70,0.10)" : "rgba(200,200,220,0.06)";
    ctx.fill();
    ctx.setLineDash([]);
    if (s.combat) {
      const [gx, gy] = P(s.goal);
      ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.beginPath(); ctx.arc(gx, gy, px * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffcf8a"; ctx.fillText(String(++k), gx, gy + 1);
    }
    // 房門
    for (const d of s.doors) {
      ctx.beginPath();
      d.corners.forEach(([x, y], i) => (i ? ctx.lineTo(x * px, y * px) : ctx.moveTo(x * px, y * px)));
      ctx.closePath();
      ctx.fillStyle = "#e2493a"; ctx.strokeStyle = "#e2493a"; ctx.lineWidth = Math.max(2, px * 0.6);
      ctx.fill(); ctx.stroke();
    }
  }
  // 房內小障礙（樹、石）
  ctx.fillStyle = "rgba(10,14,12,0.85)";
  for (const c of room.circleObstacles) { const [x, y] = P(c); ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, c.r * px), 0, Math.PI * 2); ctx.fill(); }
  // 傳送祭壇
  for (const l of room.links) {
    const [ax, ay] = P(l.from), [bx, by] = P(l.to);
    ctx.strokeStyle = "rgba(190,150,255,0.9)"; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    dot(ctx, ax, ay, px * 1.4, "#b896ff");
    const a = Math.atan2(by - ay, bx - ax);
    ctx.fillStyle = "#b896ff"; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - Math.cos(a - 0.4) * 8, by - Math.sin(a - 0.4) * 8); ctx.lineTo(bx - Math.cos(a + 0.4) * 8, by - Math.sin(a + 0.4) * 8); ctx.fill();
  }
  // 祭壇／商人攤位、出口、英雄
  const [alx, aly] = P(room.altar);
  dot(ctx, alx, aly, px * 1.3, "#f0c060");
  for (const st of def.params.shopStands ?? []) dot(ctx, st.x * px, st.y * px, px * 0.8, "#d9a65f");
  const [ex, ey] = P(room.exitAt);
  ctx.strokeStyle = "#6fe0d0"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(ex, ey, px * 1.8, 0, Math.PI * 2); ctx.stroke();
  const [hx, hy] = P(room.heroSpawn);
  dot(ctx, hx, hy, px * 1.3, "#7be36b");
  return true;
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

/** 小地圖圖例（顏色 → 說明的 locale 鍵）。 */
export const MINIMAP_LEGEND = [
  ["#7be36b", "ui.codex.map.hero"], ["#6fe0d0", "ui.codex.map.exit"], ["#ffcf8a", "ui.codex.map.section"],
  ["#e2493a", "ui.codex.map.door"], ["#f0c060", "ui.codex.map.altar"], ["#b896ff", "ui.codex.map.link"],
];
