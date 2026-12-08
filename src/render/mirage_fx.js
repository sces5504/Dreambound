// 幻膚的畫面（只讀模擬）：怪物身上的幻膚光澤與腳下色環、幻膚護盾條、聖庇的連線與庇護光圈（標記，不是特效）、
// mirage.* 事件的 pixelfx 特效（披上、破碎、迷惘飛彈、命中、迷惘／封語提示；配方在下面 FX，經 fx_player 播放）、迷惘時畫面邊緣泛粉紅。
// 忘語之球（投射物 style mirageOrb）的本體在 fx_recipes.js PROJECTILE_FX。
// 規則（docs/CONTENT_RULES.md）：不用光柱、不擋視野；特效短、亮度低。
// 呼叫者：renderer.js 建立（rc.mirage）；draw_world.js drawEnemy、event_fx.js、overlay.js、renderer.js 每幀呼叫。

import { PX } from "./ground.js";
import { t } from "../content/locale.js";
import { makeCanvas } from "./pixel.js";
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

/** 幻膚菱形記號（頭上）：(x, top)＝菱形中心；rgb＝幻膚顏色。兩套畫面共用（HD-2D：hd2d/marks_enemy.js）。 */
export function paintMirageDiamond(ctx, em, x, top, rgb) {
  ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(Math.round(x) - 2, Math.round(top) - 2, 5, 5);
  em.fillStyle = rgba(rgb, 0.95);
  em.fillRect(Math.round(x), Math.round(top) - 2, 1, 5); em.fillRect(Math.round(x) - 2, Math.round(top), 5, 1);
  em.fillRect(Math.round(x) - 1, Math.round(top) - 1, 3, 3);
}

/** 幻膚護盾條：(x, y)＝條的中心上緣；left＝還剩多少護盾；color＝幻膚顏色。兩套畫面共用（HD-2D：hd2d/marks_enemy.js）。 */
export function paintMirageShield(octx, x, y, e, left, color) {
  const w = Math.round(12 + e.r * 10);
  octx.fillStyle = "rgba(0,0,0,0.7)"; octx.fillRect(x - w / 2 - 1, y - 1, w + 2, 4);
  octx.fillStyle = color;
  octx.fillRect(x - w / 2, y, Math.max(1, Math.round((w * left) / Math.max(1, e.mirage.shieldMax))), 2);
}

/** 這個幻膚 id 的顏色（沒有＝粉紅）。兩套畫面共用。 */
export const mirageColor = (world, id) => (id && world.content.has(id) ? world.content.get(id).color : "#ff7ab8");
export const mirageRgb = hexRgb;

export function createMirageFx(rc) {
  const { fx, juice, markers, addLight, shake, entityById } = rc;
  const tintCache = new WeakMap(); // 精靈畫布 → { color → 染色剪影 }
  let delusionLevel = 0; // 畫面邊緣粉紅強度（平滑）

  const skinColor = (world, id) => (id && world.content.has(id) ? world.content.get(id).color : "#ff7ab8");

  /** 染色剪影：把白色剪影換成幻膚顏色（快取）。 */
  function tinted(white, color) {
    let byColor = tintCache.get(white);
    if (!byColor) tintCache.set(white, (byColor = new Map()));
    let c = byColor.get(color);
    if (!c) {
      c = makeCanvas(white.width, white.height);
      c.ctx.drawImage(white, 0, 0);
      c.ctx.globalCompositeOperation = "source-in";
      c.ctx.fillStyle = color;
      c.ctx.fillRect(0, 0, white.width, white.height);
      byColor.set(color, c);
    }
    return c.canvas;
  }

  /** draw_world drawEnemy 畫完身體後呼叫：幻膚光澤（加光層的染色剪影，緩慢起伏）＋腳下色環＋頭上小菱形；庇護中的金色光圈。 */
  function drawEnemy(ctx, em, e, x, y, s, scaleUp, world, head = s.top * scaleUp) { // head：頭上的記號從腳下往上幾像素開始（draw_world.js 算好，避開血條）
    if (e.mirage) {
      const color = skinColor(world, e.mirage.id), rgb = hexRgb(color);
      const pulse = 0.5 + 0.5 * Math.sin(juice.time * 3 + e.id);
      const img = tinted(s.white, color);
      const w = Math.round(img.width * scaleUp), h = Math.round(img.height * scaleUp), ix = Math.round(x - s.ax * scaleUp), iy = Math.round(y - s.ay * scaleUp);
      // 身體染上一層幻膚色（場景層，保留原本的明暗），再加一點點微光（加光層會被 bloom 放大，所以很淡）
      ctx.globalAlpha = 0.24 + 0.1 * pulse;
      ctx.drawImage(img, ix, iy, w, h);
      em.globalAlpha = 0.05 + 0.05 * pulse;
      em.drawImage(img, ix, iy, w, h);
      ctx.globalAlpha = 1; em.globalAlpha = 1;
      // 腳下：細色環（不填滿，避免擋住預警）
      em.strokeStyle = rgba(rgb, 0.55 + 0.25 * pulse);
      em.lineWidth = 1;
      em.beginPath(); em.ellipse(x, y, e.r * PX * 1.5, e.r * PX * 0.65, 0, 0, Math.PI * 2); em.stroke();
      // 頭上：幻膚菱形記號
      paintMirageDiamond(ctx, em, x, y - head - 4 - Math.round(pulse * 1.5), rgb);
    }
    if (e.statuses?.mirageProtected) {
      const k = 0.5 + 0.5 * Math.sin(juice.time * 5 + e.id);
      em.strokeStyle = `rgba(255,230,150,${0.45 + 0.3 * k})`;
      em.lineWidth = 1;
      em.beginPath(); em.ellipse(x, y - s.top * scaleUp * 0.5, e.r * PX * 1.3, s.top * scaleUp * 0.6, 0, 0, Math.PI * 2); em.stroke();
    }
  }

  /** 每幀（前景特效之後）：迷惘飛彈的拋物線、聖庇連線。 */
  function drawTop(ctx, em, c, world) {
    // 聖庇：施放者與被庇護的怪物之間的淡金色連線
    for (const e of world.entities) {
      const s = e.alive && e.statuses?.mirageProtected;
      if (!s) continue;
      const src = entityById(world, s.sourceId);
      if (!src?.alive) continue;
      const a = 0.3 + 0.15 * Math.sin(juice.time * 6 + e.id);
      em.strokeStyle = `rgba(255,225,140,${a})`; em.lineWidth = 1;
      em.beginPath(); em.moveTo(src.x * PX - c.x, src.y * PX - c.y - 12); em.lineTo(e.x * PX - c.x, e.y * PX - c.y - 10); em.stroke();
    }
  }

  /** 更新步驟（renderer.update 每幀呼叫一次）：英雄迷惘時畫面邊緣的粉紅慢慢跟上層數（強度＝層數/90×0.5）。 */
  let lastUpdateTime = 0;
  function update(world) {
    const dt = Math.min(0.1, Math.max(0, juice.time - lastUpdateTime));
    lastUpdateTime = juice.time;
    const d = world.hero?.statuses?.delusional;
    const target = d ? (d.stacks / 90) * 0.5 : 0;
    delusionLevel += Math.sign(target - delusionLevel) * Math.min(Math.abs(target - delusionLevel), 0.3 * dt * 3);
  }

  /** overlay.js：幻膚護盾條（血條上方，幻膚顏色）、英雄迷惘時畫面邊緣泛粉紅（只讀畫面狀態）。 */
  function drawOverlay(octx, world, cam, W, H) {
    for (const e of world.entities) {
      if (!e.alive || !e.mirage || e.spawning || e.boss) continue;
      const left = e.shields.filter((s) => s.mirage).reduce((sum, s) => sum + s.amount, 0);
      const x = Math.round(e.x * PX - cam.x), y = Math.round(e.y * PX - cam.y - rc.headTopOf(e) - 5) - 4; // 血條的上面一格（overlay.js）
      paintMirageShield(octx, x, y, e, left, skinColor(world, e.mirage.id));
    }
    if (delusionLevel > 0.01) {
      const g = octx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.62);
      g.addColorStop(0, "rgba(255,90,170,0)");
      g.addColorStop(1, `rgba(255,90,170,${delusionLevel * 0.7})`);
      octx.fillStyle = g; octx.fillRect(0, 0, W, H);
    }
  }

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

  return { update, drawEnemy, drawTop, drawOverlay, handle, areaHit, paletteOf };
}
