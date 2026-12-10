// 詛咒與清醒夢的畫面（只讀模擬）：心錨（錨＋錨鍊；離太遠時錨鍊變紅）、curse.*／lucid.* 事件的特效與浮字（配方在 fx_recipes.js EVENT_FX）。
// 呼叫者：hd2d/fx_layer.js 建立（rc.curseFx）；event_fx.js 的 default 分支把 curse.*／lucid.* 事件交給 handle；心錨的畫法（anchorPulse、paintAnchor*）給 hd2d/marks_special.js。
// 模擬：src/sim/curses.js（curseAnchors：每位英雄的心錨）、src/sim/lucid_dreams.js。

import { t } from "../content/locale.js";
import { EVENT_FX } from "../content/fx_recipes.js";
import { CURSES } from "../content/batches/curses.js";
import { curseAnchors } from "../sim/curses.js";

/** 心錨的拉扯程度：k＝英雄離錨多遠（0–1，1＝到上限）；pulse＝錨鍊閃爍（越遠越快）（hd2d/marks_special.js）。 */
export function anchorPulse(a, h, time) {
  const d = Math.hypot(a.x - h.x, a.y - h.y), k = Math.min(1, d / CURSES.anchor_of_mind.radius);
  return { k, pulse: 0.5 + 0.5 * Math.sin(time * (4 + 10 * k)) };
}
/** 錨鍊：從 (x0, y0)（錨）到 (x1, y1)（英雄身上）的虛線，越遠越紅。 */
export function paintAnchorChain(em, x0, y0, x1, y1, k, pulse) {
  em.strokeStyle = `rgba(${Math.round(150 + 105 * k)},${Math.round(90 - 60 * k)},${Math.round(160 - 120 * k)},${0.35 + 0.35 * k * pulse})`;
  em.lineWidth = 1;
  em.setLineDash([3, 2]);
  em.beginPath(); em.moveTo(x0, y0); em.lineTo(x1, y1); em.stroke();
  em.setLineDash([]);
}
/** 錨本體：(ax, ay)＝錨的腳底；暗紫小菱形＋亮點。 */
export function paintAnchorBody(ctx, em, ax, ay, pulse) {
  ctx.fillStyle = "rgba(40,16,40,0.85)";
  ctx.beginPath(); ctx.moveTo(ax, ay - 12); ctx.lineTo(ax + 4, ay - 6); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay - 6); ctx.closePath(); ctx.fill();
  em.fillStyle = `rgba(220,120,200,${0.4 + 0.3 * pulse})`;
  em.fillRect(Math.round(ax) - 1, Math.round(ay) - 7, 2, 2);
}

export function createCurseFx(rc) {
  const { markers, addLight, shake } = rc;
  const run = (key, ev, world) => rc.fxp.play(EVENT_FX[key], ev, world, null, key);
  const text = (str, x, y, color, life = 1) => markers.push({ kind: "text", text: str, x, y: y - 1.6, t: 0, life, color });
  const banner = (str, color) => markers.push({ kind: "banner", text: str, t: 0, life: 1.8, color });

  function handle(ev, world) {
    switch (ev.kind) {
      case "curse.anchorSnap":
        run("curse.anchorSnap", ev, world); shake(0.35); addLight(ev.x, ev.y, 3, [0.9, 0.3, 0.7], 0.6, 0.3);
        text(t("fx.curse.anchorSnap"), ev.x, ev.y, "#ff8ad0");
        break;
      case "curse.smite": run("curse.smite", ev, world); shake(0.3); addLight(ev.x, ev.y, 4, [1, 0.95, 0.7], 0.8, 0.3); break;
      case "curse.seal": {
        const name = t(`ui.slot.${ev.slot}`) === `ui.slot.${ev.slot}` ? ev.slot.toUpperCase() : t(`ui.slot.${ev.slot}`);
        run("curse.seal", ev, world); text(t("fx.curse.sealed").replace("{name}", name), ev.x, ev.y, "#c4b8ff");
        break;
      }
      case "curse.silence": run("curse.seal", ev, world); break;
      case "curse.sleepwalk": run("curse.sleepwalk", ev, world); text(t("fx.curse.sleepwalk"), ev.x, ev.y, "#b8c8ff", 0.8); break;
      case "lucid.levelUp": run("lucid.levelUp", ev, world); text(`Lv ${ev.level + 1}`, ev.x, ev.y, "#ffb0a0", 0.8); break;
      case "lucid.marsh":
        run("lucid.marsh", ev, world); banner(t("fx.lucid.marshChosen"), "#ffa59e");
        if (ev.curse) banner(t("fx.rmm.curse").replace("{name}", t(`rmm.curse.${ev.curse.id}`)), "#ff8a9a");
        if (ev.gold) text(`+${ev.gold}`, ev.x, ev.y, "#ffd36a");
        if (ev.dust) text(`+${ev.dust}`, ev.x, ev.y, "#9adfff");
        break;
      default: if (EVENT_FX[ev.kind]) run(ev.kind, ev, world); break; // 預設查表：只要播同名配方的事件（curse.zap、lucid.lifeline…）不用寫分支，EVENT_FX 加一筆就好
    }
  }

  return { handle };
}
