// 玩法提示層（顯示層）：地面預警（形狀＝實際判定形狀）與傷害數字。
// 戰鬥特效（刀光、衝擊、粒子、光束、焦痕…）一律是 pixelfx 配方（src/content/fx_recipes.js → src/render/fx_player.js），
// 這裡刻意不提供畫特效的函式（docs/FX_PIPELINE.md）。呼叫者：renderer.js、event_fx.js。

import { PX } from "./ground.js";

// 3×5 像素數字字型（傷害數字用）
const DIGITS = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001",
  5: "111100111001111", 6: "111100111101111", 7: "111001001010010", 8: "111101111101111", 9: "111101111001111",
  "!": "010010010000010", "+": "000010111010000",
};

export const TELEGRAPH_COLORS = {
  danger: { fill: [255, 70, 50], edge: [255, 120, 90] },
  heavy: { fill: [255, 130, 40], edge: [255, 180, 90] },
  boss: { fill: [255, 60, 40], edge: [255, 200, 120] },
  aim: { fill: [255, 90, 70], edge: [255, 150, 120] },
  hero: { fill: [120, 230, 255], edge: [200, 250, 255] },
  ink: { fill: [150, 80, 255], edge: [200, 160, 255] }, // 靛痕庭：暗屬性招式
  holy: { fill: [255, 220, 120], edge: [255, 245, 200] }, // 光屬性招式
  safe: { fill: [90, 255, 160], edge: [180, 255, 210] }, // 安全圈（站進去才不會被打）
  mirage: { fill: [255, 100, 190], edge: [255, 170, 220] }, // 幻膚的特殊攻擊（src/sim/mirage_skin.js）
  frost: { fill: [110, 180, 255], edge: [190, 230, 255] }, // 冰地（持續區域）
};

/** 持續區域（ink.zone 事件的 style）→ 整段時間的外框用哪個預警顏色；null＝模擬自己有持續範圍（lasting 區域），不重複畫。舊畫面 event_fx.js 與 HD-2D 的預警共用。 */
export const ZONE_TELEGRAPH_STYLE = { ink: "ink", rain: "ink", hole: null, light: "holy", fire: "heavy", frost: "frost" };

// 預警圓在畫面上前後壓扁的比例（舊的 2D 畫面假裝斜視＝0.8）。HD-2D 的畫面有真的鏡頭，預警畫在地面上要是真的形狀＝1（docs/HD2D.md）。
let groundSquash = 0.8;
export function setGroundSquash(k) { groundSquash = k; }

/** 一筆傷害數字（opts＝{ crit, color }；r＝0..1 的亂數，決定往旁邊飄的速度）。兩套畫面共用：舊畫面用 Math.random，HD-2D 的覆蓋層用自己的固定亂數（快照每次一樣）。 */
export function numberRecord(x, y, amount, opts, r) {
  return { x, y, text: String(amount) + (opts.crit ? "!" : ""), t: 0, life: opts.crit ? 0.95 : 0.7, crit: !!opts.crit, color: opts.color ?? (opts.crit ? "#ffd75a" : "#ffffff"), vx: (r - 0.5) * 1.5, scale: opts.crit ? 2 : 1 };
}
/** 傷害數字往前走 dt 秒：到期的拿掉、往旁邊飄。 */
export function stepNumbers(numbers, dt) {
  for (let i = numbers.length - 1; i >= 0; i--) { numbers[i].t += dt; if (numbers[i].t >= numbers[i].life) numbers.splice(i, 1); }
  for (const n of numbers) n.x += n.vx * dt;
}

export function createVfx() {
  const numbers = [];
  const telegraphs = new Map();

  const api = {
    telegraphs,

    addTelegraph(ev) {
      telegraphs.set(ev.areaId, { ...ev, shape: { ...ev.shape }, born: performance.now() });
    },
    removeTelegraph(id) { telegraphs.delete(id); },
    /**
     * 後援：預警對應的範圍「曾經在世界裡、現在不在了」超過 0.6 秒、卻還沒被收掉 → 收掉。
     * 正常是 telegraph.cancel／area.hit 事件來收；這裡接住「事件沒送到」的情況（多人掉事件、同步出錯），預警才不會一直留在地上。
     * 只管對得到範圍實體的預警（tele.seen）：有些預警不是範圍實體發的（詛咒、房間修飾器的落雷用自訂編號；畫面自己加的持續區域是字串 zone…），
     * 它們有自己的收法，這裡不碰。renderer.js 每幀呼叫。
     */
    reconcile(world, time) {
      if (!telegraphs.size) return;
      const alive = new Set();
      for (const e of world.entities) if (e.alive && e.type === "area") alive.add(e.id);
      for (const [id, tele] of telegraphs) {
        if (alive.has(id)) { tele.seen = true; tele.goneAt = null; continue; }
        if (!tele.seen) continue; // 從來沒對到過範圍實體：不是這裡管的
        tele.goneAt ??= time;
        if (time - tele.goneAt > 0.6) telegraphs.delete(id);
      }
    },
    /** 追蹤踩踏的預警會移動：每幀從模擬實體同步形狀。 */
    syncTelegraph(id, shape) { const t = telegraphs.get(id); if (t) t.shape = { ...shape }; },

    number(x, y, amount, opts = {}) {
      numbers.push(numberRecord(x, y, amount, opts, Math.random()));
    },

    update(dt) { stepNumbers(numbers, dt); },

    /** 地面層：預警（在角色下面）。progressOf(tele) 回傳 0..1。 */
    drawGround(ctx, em, cam, progressOf) {
      // 持續範圍（zone）先畫，一般預警與安全圈畫在上面（例：裂冠地龍咆哮的全房危險色上看得到綠色安全影）
      for (const tele of telegraphs.values()) if (tele.zone) drawTelegraph(ctx, em, cam, tele, 0);
      for (const tele of telegraphs.values()) if (!tele.zone) drawTelegraph(ctx, em, cam, tele, Math.max(0, Math.min(1, progressOf(tele))));
    },

    /** 不受光照影響的覆蓋層：傷害數字。 */
    drawOverlay(octx, cam) {
      for (const n of numbers) paintFloatingNumber(octx, n, Math.round(n.x * PX - cam.x), n.y * PX - cam.y);
      octx.globalAlpha = 1;
    },

    clear() { numbers.length = 0; telegraphs.clear(); },
  };
  return api;
}

/**
 * 一個傷害數字（n＝{ text, t, life, crit, color, scale }）：(sx, gy)＝打中那一點在畫面上的位置（gy 不取整數）；往上浮、暴擊先彈一下、最後三成淡出。
 * 兩套畫面共用：舊畫面 drawOverlay、HD-2D 的覆蓋層（hd2d/overlay_marks.js，位置是投影過的）。會改 globalAlpha，畫完一批由呼叫者設回 1。
 */
export function paintFloatingNumber(octx, n, sx, gy) {
  const k = n.t / n.life;
  const rise = (1 - Math.pow(1 - Math.min(1, k * 2.2), 3)) * 14 + (n.crit ? 4 : 0);
  const pop = n.crit && k < 0.12 ? 1.5 : 1;
  octx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
  drawNumber(octx, n.text, sx, Math.round(gy - 22 - rise), Math.round(n.scale * pop), n.color);
}

export function drawNumber(ctx, text, cx, cy, scale, color) {
  const w = text.length * 4 * scale - scale;
  let x = Math.round(cx - w / 2);
  for (const ch of text) {
    const g = DIGITS[ch];
    if (g) {
      for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass === 0 ? "#120c10" : color;
        for (let i = 0; i < 15; i++) {
          if (g[i] !== "1") continue;
          const gx = x + (i % 3) * scale, gy = cy + Math.floor(i / 3) * scale;
          if (pass === 0) ctx.fillRect(gx - 1, gy - 1, scale + 2, scale + 2);
          else ctx.fillRect(gx, gy, scale, scale);
        }
      }
    }
    x += 4 * scale;
  }
}

function rgba(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

/**
 * 蓄力記憶的放出範圍（src/sim/skills/charge_preview.js 算形狀）：英雄色的預警，內層隨蓄力填滿、快滿時外框閃白。
 * 只是索敵範圍的（暮雨）只畫淡淡的外框。renderer.js 每幀呼叫（只畫自己的英雄）。
 */
export function drawChargePreview(ctx, em, cam, preview) {
  for (const shape of preview.shapes) drawTelegraph(ctx, em, cam, { shape, style: "hero" }, preview.range ? 0 : Math.max(0.04, Math.min(1, preview.k)));
}

/** 預警：外框＋隨時間填滿（填滿＝命中瞬間）。 */
function drawTelegraph(ctx, em, cam, tele, p) {
  const s = tele.shape;
  if (tele.zone) p = 0.3; // 持續區域的外框（event_fx 的 ink.zone）：固定淡底、不填滿、不閃白（不像要爆炸）
  const col = TELEGRAPH_COLORS[tele.style] ?? TELEGRAPH_COLORS.danger;
  const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 60);
  const x = s.x * PX - cam.x, y = s.y * PX - cam.y;
  const fillA = tele.style === "aim" ? 0.18 : 0.16 + p * 0.22;
  const edgeA = (0.55 + p * 0.45) * pulse;
  ctx.save();
  em.save();
  const paths = (c) => {
    c.beginPath();
    if (s.kind === "circle") c.ellipse(x, y, s.r * PX, s.r * PX * groundSquash, 0, 0, Math.PI * 2);
    else if (s.kind === "rect") {
      c.translate(x, y); c.rotate(s.dir);
      c.rect((s.offset - s.length / 2) * PX, (-s.width / 2) * PX, s.length * PX, s.width * PX);
    } else if (s.kind === "arc") {
      c.moveTo(x, y);
      c.ellipse(x, y, s.r * PX, s.r * PX * groundSquash, 0, s.dir - s.halfArc, s.dir + s.halfArc);
      c.closePath();
    }
  };
  // 底色
  paths(ctx);
  ctx.fillStyle = rgba(col.fill, fillA * 0.6);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // 逐漸填滿的內層（持續區域沒有）
  if (tele.zone) ctx.globalAlpha = 0;
  ctx.beginPath();
  if (s.kind === "circle") ctx.ellipse(x, y, s.r * PX * p, s.r * PX * groundSquash * p, 0, 0, Math.PI * 2);
  else if (s.kind === "rect") {
    ctx.translate(x, y); ctx.rotate(s.dir);
    ctx.rect((s.offset - s.length / 2) * PX, (-s.width / 2) * PX, s.length * PX * p, s.width * PX);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (s.kind === "arc") {
    ctx.moveTo(x, y);
    ctx.ellipse(x, y, s.r * PX * p, s.r * PX * groundSquash * p, 0, s.dir - s.halfArc, s.dir + s.halfArc);
    ctx.closePath();
  }
  ctx.fillStyle = rgba(col.fill, tele.style === "aim" ? 0.1 : 0.32);
  ctx.fill();
  ctx.globalAlpha = 1;
  // 發光外框（進 emissive 會 bloom）
  paths(em);
  em.strokeStyle = rgba(col.edge, edgeA * (tele.style === "aim" ? 0.5 : 0.85));
  em.lineWidth = tele.style === "boss" ? 2 : 1;
  em.stroke();
  // 即將命中時外框閃白
  if (p > 0.82 && tele.style !== "aim" && !tele.zone) {
    em.strokeStyle = rgba([255, 255, 255], (p - 0.82) * 4);
    em.stroke();
  }
  ctx.restore();
  em.restore();
}
