// 玩法提示層（顯示層）：地面預警（形狀＝實際判定形狀）與傷害數字。
// 戰鬥特效（刀光、衝擊、粒子、光束、焦痕…）一律是 pixelfx 配方（src/content/fx_recipes.js → src/render/fx_player.js），
// 這裡刻意不提供畫特效的函式（docs/FX_PIPELINE.md）。畫預警的是 hd2d/telegraphs.js（照判定形狀的貼地網格），這裡只留預警表與數字。
// 呼叫者：event_fx.js、hd2d/fx_layer.js、hd2d/telegraphs.js（createVfx 的預警表）、hd2d/overlay_marks.js（傷害數字的畫法）。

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

/** 持續區域（ink.zone 事件的 style）→ 整段時間的外框用哪個預警顏色；null＝模擬自己有持續範圍（lasting 區域），不重複畫。event_fx.js 與 hd2d/telegraphs.js 用。 */
export const ZONE_TELEGRAPH_STYLE = { ink: "ink", rain: "ink", hole: null, light: "holy", fire: "heavy", frost: "frost" };

/** 一筆傷害數字（opts＝{ crit, color }；r＝0..1 的亂數，決定往旁邊飄的速度）。HD-2D 的覆蓋層用自己的固定亂數（快照每次一樣）。 */
export function numberRecord(x, y, amount, opts, r) {
  return { x, y, text: String(amount) + (opts.crit ? "!" : ""), t: 0, life: opts.crit ? 0.95 : 0.7, crit: !!opts.crit, color: opts.color ?? (opts.crit ? "#ffd75a" : "#ffffff"), vx: (r - 0.5) * 1.5, scale: opts.crit ? 2 : 1 };
}
/** 傷害數字往前走 dt 秒：到期的拿掉、往旁邊飄。 */
export function stepNumbers(numbers, dt) {
  for (let i = numbers.length - 1; i >= 0; i--) { numbers[i].t += dt; if (numbers[i].t >= numbers[i].life) numbers.splice(i, 1); }
  for (const n of numbers) n.x += n.vx * dt;
}

/**
 * 預警表＋傷害數字的出口。onNumber(x, y, amount, opts)＝數字交給誰（新畫面＝覆蓋層 hd2d/overlay.js 的 store.number；
 * 這裡不存數字，免得記兩份）；沒給＝丟掉（例：telegraphs.js 只用預警表）。
 */
export function createVfx({ onNumber = () => {} } = {}) {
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
     * 它們有自己的收法，這裡不碰。hd2d/telegraphs.js 每幀呼叫。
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

    /** event_fx.js 的傷害數字：直接交給 onNumber（顏色、暴擊在 event_fx.js 決定，只有那一份）。 */
    number(x, y, amount, opts = {}) { onNumber(x, y, amount, opts); },

    clear() { telegraphs.clear(); },
  };
  return api;
}

/**
 * 一個傷害數字（n＝{ text, t, life, crit, color, scale }）：(sx, gy)＝打中那一點在畫面上的位置（gy 不取整數）；往上浮、暴擊先彈一下、最後三成淡出。
 * HD-2D 的覆蓋層（hd2d/overlay_marks.js，位置是投影過的）呼叫。會改 globalAlpha，畫完一批由呼叫者設回 1。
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
