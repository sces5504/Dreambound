// pixelfx 橋接：把 vendor/pixelfx 的程式特效畫進我們的畫布。
// pixelfx 每個特效畫在一張 frame 上（color：不透明像素；light：加亮光）。
// 我們用一張「螢幕大小」的 frame，所有特效依螢幕座標畫上去，最後：
//   color → 貼到 scene 畫布；light → 以加法貼到 emissive 畫布（會被 bloom 放大）。
// 純顯示層：特效自己的隨機數不影響模擬。呼叫者：renderer.js（rc.fx），播放一律經過 fx_player.js。

import { createFrame } from "../vendor/pixelfx/core/index.js";
import "./pixelfx_guard.js"; // 擋下 vendor Painter.line 遇到 NaN 座標時的無限迴圈
import { setPaintScale } from "./pixelfx_scale.js"; // 通用縮放（配方的 scale，或 fit 算出來的倍率 → extra.scale）
import { loadFxModule, createFxFor } from "./pixelfx_cores.js"; // 兩套特效庫（原本的＋擴充版 "ext/…"）各用自己的核心
import { makeCanvas } from "./pixel.js";
import { allFxNames } from "../content/fx_recipes.js";
import { directFx } from "../content/fx_facts.js";

// 預先載入的特效：所有配方表（src/content/fx_recipes.js、skill_fx_recipes.js）用到的名稱，由 fx_recipes.allFxNames() 自動列出。
// 名稱 "custom/<名>" 是專案自製、介面同 pixelfx 的模組（src/render/fx_custom/，規則見 docs/FX_PIPELINE.md）；
// "ext/<分類>/<名>" 是擴充特效庫（src/vendor/pixelfx_ext/）。名稱 → 檔案的對應在 src/content/fx_facts.js 的 fxFile。
// 另外幾個不經配方、直接用名稱產生的環境／介面特效（營火、火盆、祭壇光柱、幻膚狀態圖示；特效事實標 direct 的），以及素材清單（assets.js）的特效由 renderer 預載。
const FX_NAMES = [...new Set([...allFxNames(), ...directFx()])];
export function createFxBridge() {
  const modules = new Map();
  let ready = false;
  const live = [];
  let frame = null, colorCanvas = null, lightCanvas = null, lightBytes = null;

  const loading = new Map();
  /** 載入特效模組（同名只載一次）。技能配方用到的特效在建立畫面時由 preload 預先載入。 */
  const loadOne = (name) => {
    if (!loading.has(name)) loading.set(name, loadFxModule(name).then((m) => modules.set(name, m)).catch((err) => console.warn("pixelfx 載入失敗", name, err)));
    return loading.get(name);
  };
  const load = Promise.all(FX_NAMES.map(loadOne)).then(() => { ready = true; });

  function ensure(w, h) {
    if (frame && frame.w === w && frame.h === h) return;
    frame = createFrame(w, h, 0, 0);
    colorCanvas = makeCanvas(w, h);
    lightCanvas = makeCanvas(w, h);
    lightBytes = new Uint32Array(w * h);
  }

  return {
    load,
    get ready() { return ready; },
    has: (name) => modules.has(name),
    /** 特效的 meta（duration、loop…）。 */
    meta: (name) => modules.get(name)?.meta ?? null,
    /** 預先載入一批特效（例如 skill_fx.fxNamesIn(content) 列出的配方特效）。 */
    preload: (names) => Promise.all([...new Set(names)].map(loadOne)),
    /** 這座橋預設會載入的全部特效名稱（配方表＋直接用名稱的環境特效）。 */
    allNames: () => [...FX_NAMES],
    /** 特效預設色盤的長度（重新上色時用）。 */
    paletteSize: (name) => modules.get(name)?.meta?.options?.palette?.length ?? 6,

    /**
     * 播放特效。x,y 為世界像素座標（腳底）。opts 交給 pixelfx（palette、angle、flip、seed…）。
     * follow：每幀回傳新座標的函式（跟著角色）；until：何時停止（回傳 true 就淡出）。
     */
    spawn(name, x, y, opts = {}, extra = {}) {
      const mod = modules.get(name);
      if (!mod) { loadOne(name); return null; } // 還沒載入：開始載入，這次先不播
      const fx = createFxFor(name, mod, { seed: (Math.random() * 1e6) | 0, ...opts });
      if (extra.skip > 0) fx.update(extra.skip); // 略過開頭（讓有前搖的特效在命中瞬間就到主要畫面）
      const inst = { fx, x, y, follow: extra.follow ?? null, until: extra.until ?? null, layer: extra.layer ?? "front", scale: extra.scale ?? 1, scaleY: extra.scaleY ?? extra.scale ?? 1, band: extra.band ?? 0, speed: extra.speed ?? 1 };
      live.push(inst);
      return inst;
    },

    stop(inst) { inst?.fx.stop(); },

    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const inst = live[i];
        if (inst.follow) {
          const p = inst.follow();
          if (p) { inst.x = p.x; inst.y = p.y; if (p.angle !== undefined) inst.fx.options.angle = p.angle; if (p.opts) Object.assign(inst.fx.options, p.opts); } else inst.fx.stop(); // opts：每幀改特效選項（例：長出來的光束 length）
        }
        if (inst.until?.()) inst.fx.stop();
        inst.fx.update(dt * inst.speed); // speed：加快太長的特效（戰鬥節奏）
        if (inst.fx.done()) live.splice(i, 1);
      }
    },

    /** 畫到 scene / emissive。camX/camY：鏡頭左上角（世界像素）。 */
    draw(sceneCtx, emissiveCtx, camX, camY, w, h, layer = "front") {
      if (!(w > 0 && h > 0)) return; // 預覽窗格隱藏時畫布可能是 0 大小
      ensure(w, h);
      let any = false;
      frame.color.fill(0);
      frame.light.fill(0);
      for (const inst of live) {
        if (inst.layer !== layer) continue;
        const sx = Math.round(inst.x - camX), sy = Math.round(inst.y - camY);
        if (sx < -260 || sy < -260 || sx > w + 260 || sy > h + 260) continue;
        inst.fx.options.x = sx;
        inst.fx.options.y = sy;
        const scaled = inst.scale !== 1 || inst.scaleY !== 1;
        if (scaled) setPaintScale(inst.scale, inst.scaleY, inst.band); // band：只拉開貼地的那一層（腳下的圓環）
        inst.fx.draw(frame);
        if (scaled) setPaintScale(1);
        any = true;
      }
      if (!any) return;
      colorCanvas.ctx.putImageData(new ImageData(new Uint8ClampedArray(frame.color.buffer), w, h), 0, 0);
      sceneCtx.drawImage(colorCanvas.canvas, 0, 0);
      const L = frame.light;
      for (let i = 0; i < L.length; i++) lightBytes[i] = L[i] & 0xffffff ? (L[i] | 0xff000000) >>> 0 : 0;
      lightCanvas.ctx.putImageData(new ImageData(new Uint8ClampedArray(lightBytes.buffer), w, h), 0, 0);
      emissiveCtx.globalCompositeOperation = "lighter";
      emissiveCtx.drawImage(lightCanvas.canvas, 0, 0);
      emissiveCtx.globalCompositeOperation = "source-over";
    },

    clear() { live.length = 0; },
    count: () => live.length,
  };
}
