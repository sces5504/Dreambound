// 幻膚的畫面（只讀模擬）：mirage.* 事件的 pixelfx 特效（披上、破碎、迷惘飛彈、命中、迷惘／封語提示；配方 MIRAGE_FX，經 fx_player 播放），
// 以及頭上菱形、護盾條的畫法與顏色（怪物染色、腳下色環、聖庇、迷惘的畫面邊緣：HD-2D 在 hd2d/marks_special.js）。
// 忘語之球（投射物 style mirageOrb）的本體在 fx_recipes.js PROJECTILE_FX。
// 規則（docs/CONTENT_RULES.md）：不用光柱、不擋視野；特效短、亮度低。
// 呼叫者：hd2d/fx_layer.js 建立（rc.mirage）、event_fx.js（handle、areaHit）；hd2d/marks_special.js、hd2d/overlay_events.js（畫法與顏色）。

import { PX } from "./ground.js";
import { t } from "../content/locale.js";
import { MIRAGE_FX as FX } from "../content/fx_recipes.js";

const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
/** 由幻膚顏色做一組 pixelfx 色盤（暗 → 本色 → 白）。 */
function paletteOf(hex) {
  const c = hexRgb(hex);
  const mix = (k, to) => c.map((v, i) => Math.round(v + (to[i] - v) * k));
  const toHex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
  return [mix(0.85, [8, 4, 16]), mix(0.6, [8, 4, 16]), mix(0.3, [8, 4, 16]), c, mix(0.5, [255, 255, 255]), [255, 255, 255]].map(toHex);
}

/** 幻膚菱形記號（頭上）：(x, top)＝菱形中心；rgb＝幻膚顏色（hd2d/marks_special.js）。 */
export function paintMirageDiamond(ctx, em, x, top, rgb) {
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(Math.round(x) - 2, Math.round(top) - 2, 5, 5);
  em.fillStyle = rgba(rgb, 0.95);
  em.fillRect(Math.round(x), Math.round(top) - 2, 1, 5); em.fillRect(Math.round(x) - 2, Math.round(top), 5, 1);
  em.fillRect(Math.round(x) - 1, Math.round(top) - 1, 3, 3);
}

/** 幻膚護盾條：(x, y)＝條的中心上緣；left＝還剩多少護盾；color＝幻膚顏色（hd2d/marks_special.js）。 */
export function paintMirageShield(octx, x, y, e, left, color) {
  const w = Math.round(12 + e.r * 10);
  octx.fillStyle = "rgba(0,0,0,0.7)"; octx.fillRect(x - w / 2 - 1, y - 1, w + 2, 4);
  octx.fillStyle = color;
  octx.fillRect(x - w / 2, y, Math.max(1, Math.round((w * left) / Math.max(1, e.mirage.shieldMax))), 2);
}

/** 這個幻膚 id 的顏色（沒有＝粉紅）。 */
export const mirageColor = (world, id) => (id && world.content.has(id) ? world.content.get(id).color : "#ff7ab8");
export const mirageRgb = hexRgb;

export function createMirageFx(rc) {
  const { fx, juice, markers, addLight, shake } = rc;

  const skinColor = (world, id) => (id && world.content.has(id) ? world.content.get(id).color : "#ff7ab8");

  const text = (key, x, y, color) => markers.push({ kind: "text", text: t(key), x, y: y - 1, t: 0, life: 0.9, color });
  const looping = new Map();
  /** 英雄身上的狀態圖示（迷惘：粉紅暈眩圈；封語：紫色咒印），狀態結束就停。 */
  function heroLoop(world, status, name, palette) {
    const h = world.hero; // 每幀讀 world.hero（房內換配裝會換掉英雄物件）
    looping.get(status)?.fx.stop();
    looping.set(status, fx.spawn(name, h.x * PX, h.y * PX, { palette, light: 0.25 }, {
      follow: () => (world.hero.alive ? { x: world.hero.x * PX, y: world.hero.y * PX - 20 } : null),
      until: () => !world.hero.alive || !world.hero.statuses?.[status],
    }));
  }

  /** 幻膚的特效配方（pixelfx，經 fx_player 播放；顏色＝幻膚顏色）。 */
  const play = (list, ev, world, color) => rc.fxp.play(list, ev, world, color ? hexRgb(color) : null, "mirage");

  /** event_fx：mirage.* 事件與 style "mirage" 的命中。 */
  function handle(ev, world) {
    switch (ev.kind) {
      case "mirage.apply": play(FX.apply, ev, world, skinColor(world, ev.skin)); break;
      case "mirage.break": {
        const color = skinColor(world, ev.skin), rgb = hexRgb(color);
        play(FX.break, ev, world, color);
        addLight(ev.x, ev.y, 3, rgb.map((v) => v / 255), 0.6, 0.3);
        text("fx.mirage.break", ev.x, ev.y, color);
        shake(0.15);
        break;
      }
      case "mirage.missile": {
        // 規格飛彈的高度曲線：中段 3.5 格（拋物線，跟著時間移動）
        const t0 = juice.time;
        const follow = () => {
          const k = Math.min(1, (juice.time - t0) / ev.seconds), z = 3.5 * 4 * k * (1 - k);
          return k >= 1 ? null : { x: (ev.x + (ev.tx - ev.x) * k) * PX, y: (ev.y + (ev.ty - ev.y) * k - z * 0.55) * PX - 8 };
        };
        play(FX.missile, { ...ev, follow }, world, skinColor(world, ev.skin));
        break;
      }
      case "mirage.charge": play(FX.charge, ev, world); break;
      case "mirage.stomp": play(FX.stomp, ev, world); break;
      case "mirage.protect": play(FX.protect, ev, world); break;
      case "mirage.protectedHit": play(FX.protectedHit, ev, world, "#ffe9a0"); break;
      case "mirage.delusional":
        if (ev.first) { text("fx.mirage.delusional", ev.x, ev.y, "#ff8ac4"); heroLoop(world, "delusional", "status/confused", paletteOf("#ff7ab8")); }
        play(FX.delusional, ev, world, "#ff7ab8");
        break;
      case "mirage.healReduced": text("fx.mirage.healReduced", ev.x, ev.y - 0.6, "#ff7a5a"); break;
      case "mirage.delusionIgnored":
        text("fx.mirage.ignored", ev.x, ev.y, "#d8ccff");
        play(FX.ignored, ev, world, "#d8ccff");
        break;
      case "mirage.silenced":
        if (!looping.get("silenced") || looping.get("silenced").fx.done()) { text("fx.mirage.silenced", ev.x, ev.y, "#b8a8ff"); heroLoop(world, "silenced", "status/cursed", paletteOf("#9a8cff")); }
        play(FX.silenced, ev, world, "#9a8cff");
        break;
      case "mirage.heroStun": play(FX.heroStun, ev, world); break;
      case "mirage.shieldBreak":
        text("fx.mirage.shieldBreak", ev.x, ev.y, "#ffc090");
        play(FX.shieldBreak, ev, world, "#96dcff");
        shake(0.3);
        break;
      default: break;
    }
  }

  /** event_fx 的 area.hit（style "mirage"）：依招式挑特效。 */
  function areaHit(ev, world) {
    const s = ev.shape;
    const skin = ev.tag;
    const color = skinColor(world, skin), rgb = hexRgb(color);
    const list = FX[`area.${String(skin).replace("mirage.", "")}`];
    if (list) play(list, { shape: s }, world, color);
    if (skin === "mirage.oppression") { addLight(s.x, s.y, s.r * 1.3, rgb.map((v) => v / 255), 0.6, 0.25); shake(0.25); }
    else if (skin === "mirage.pulverization") shake(0.3);
  }

  return { handle, areaHit };
}
