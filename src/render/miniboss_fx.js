// 小頭目隨機特技的畫面（只讀模擬；特技在 src/sim/miniboss_effects.js，配方在 src/content/fx_recipes.js EVENT_FX 的 miniboss.*）：
//   handle   miniboss.cast（蓄力／放出）、miniboss.orb（法球拋物線）、miniboss.thornFly（小刺飛出去）、miniboss.zone（冰區的地面）、miniboss.bleed（英雄流血）
//   areaHit  特技的範圍命中（area.hit 的 tag＝miniboss.<特技>）；沒有專屬配方回傳 false，由一般的命中特效接手
//   drawName 小頭目頭上的特技名稱（標記，不是特效）
// 呼叫者：renderer.js 建立（rc.miniboss）；event_fx.js（事件）、overlay.js（名稱）。

import { PX } from "./ground.js";
import { t } from "../content/locale.js";
import { EVENT_FX } from "../content/fx_recipes.js";

/** 小頭目頭上的特技名稱（(x, y)＝血條的位置；字在它上面 8–9 像素）。overlay.js 經 rc.miniboss.drawName 呼叫；HD-2D：hd2d/marks_enemy.js。 */
export function paintMiniBossName(octx, e, x, y) {
  if (!e.mbEffect) return;
  const text = t(`miniboss.effect.${e.mbEffect.id}.name`);
  octx.font = '10px "PingFang TC","Noto Sans TC",sans-serif';
  octx.textAlign = "center";
  octx.fillStyle = "rgba(0,0,0,0.75)"; octx.fillText(text, x + 1, y - 8);
  octx.fillStyle = "#ffcf7a"; octx.fillText(text, x, y - 9);
}

export function createMiniBossFx(rc) {
  const { juice, vfx, addLight, shake } = rc;
  const bleeds = new Map(); // 英雄 id → 進行中的流血特效
  const run = (key, ev, world) => (EVENT_FX[key] ? rc.fxp.play(EVENT_FX[key], ev, world, null, key) : null);

  /** 從 (x, y) 拋到 (tx, ty) 的位置函式（height＝中段離地幾格）；飛完回傳 null（特效結束）。 */
  function arcFollow(ev, height) {
    const t0 = juice.time;
    return () => {
      const k = Math.min(1, (juice.time - t0) / ev.seconds), z = height * 4 * k * (1 - k);
      return k >= 1 ? null : { x: (ev.x + (ev.tx - ev.x) * k) * PX, y: (ev.y + (ev.ty - ev.y) * k - z * 0.55) * PX - 8 };
    };
  }

  function handle(ev, world) {
    switch (ev.kind) {
      case "miniboss.cast": {
        run(`miniboss.${ev.phase}.${ev.effect}`, ev, world);
        if (ev.phase === "release" && ev.effect === "unstable_explosive") { shake(0.6); addLight(ev.x, ev.y, (ev.r ?? 4) * 1.5, [1, 0.6, 0.3], 1.2, 0.4); }
        break;
      }
      case "miniboss.orb": run("miniboss.orb", { ...ev, follow: arcFollow(ev, 3) }, world); break;
      case "miniboss.thornFly": run("miniboss.thornFly", { ...ev, follow: arcFollow(ev, 1.2) }, world); break;
      case "miniboss.bleed": { // 再被刺到＝重新計時：先停掉上一個
        bleeds.get(ev.targetId)?.fx.stop();
        const [inst] = run("miniboss.bleed", ev, world) ?? [];
        if (inst) bleeds.set(ev.targetId, inst);
        break;
      }
      case "miniboss.zone": run("miniboss.zone", { ...ev, until: () => !vfx.telegraphs.has(ev.areaId) }, world); break; // 外框（持續區域的預警）還在＝冰區還在
      default: break;
    }
  }

  function areaHit(ev, world) {
    const id = ev.tag.slice("miniboss.".length);
    const key = `miniboss.hit.${id}${id === "blood_thorn" && ev.style === "danger" ? ".sub" : ""}`; // 血棘：主刺 heavy、小刺 danger
    if (!EVENT_FX[key]) return false;
    run(key, { shape: ev.shape, x: ev.shape.x, y: ev.shape.y, r: ev.shape.r }, world);
    if (id === "blood_thorn" && ev.style !== "danger") shake(0.2);
    return true;
  }

  return { handle, areaHit, drawName: paintMiniBossName };
}
