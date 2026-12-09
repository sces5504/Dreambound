// HD-2D 的特效橋接（介面跟舊畫面的 src/render/fx_bridge.js 一樣：has、meta、paletteSize、spawn、stop、update、clear）：
// 特效播放器（src/render/fx_player.js）把 pixelfx 特效交到這裡；這裡只管「還活著的特效實例」——推進時間、跟隨、結束——不畫。
// 畫（每幀把看得到的特效畫進共用的特效頁、交給場景描述）在 fx_paint.js。呼叫者：fx_layer.js。
// 跟舊橋接不同的地方：多記擺法（place）與往上抬的像素（lift）；模組要先載好（preload；node 測試直接給 modules），spawn 不會偷偷載入，
// 所以同樣的輸入在 node 裡一定得到同樣的結果。version＝畫面有沒有變（時間前進、多了或少了實例）：沒變就不用重畫、不用上傳。
// 循環特效標 pure、停了標 stopped（特效頁的循環畫面快取 fx_loop_cache.js 看）。

import "../pixelfx_guard.js"; // vendor Painter.line 遇到 NaN 座標時不再無限迴圈
import { loadFxModule, createFxFor } from "../pixelfx_cores.js";
import { fxPlace } from "../../content/fx_facts.js";

/** 畫面只看「循環裡的時間＋選項」的特效：模組沒有自己的狀態（create／update）、會循環、不是擴充特效庫、沒有身體精靈。 */
const isPureLoop = (name, mod, o) => !mod.create && !mod.update && !!mod.meta?.loop && !name.startsWith("ext/") && !o.actor;

/**
 * modules＝名稱 → 已載入的特效模組（Map；測試給）；autoLoad＝spawn 遇到還沒載的模組時開始載入、這次先不播（瀏覽器用，同舊橋接；node 測試關掉）。
 */
export function createFxStore({ modules = new Map(), autoLoad = false } = {}) {
  const live = [];
  const loading = new Map();
  let seq = 0, version = 0;

  const loadOne = (name) => {
    if (modules.has(name)) return Promise.resolve();
    if (!loading.has(name)) loading.set(name, loadFxModule(name).then((m) => { modules.set(name, m); }).catch((err) => console.warn("pixelfx 載入失敗", name, err)));
    return loading.get(name);
  };

  return {
    has: (name) => modules.has(name),
    meta: (name) => modules.get(name)?.meta ?? null,
    paletteSize: (name) => modules.get(name)?.meta?.options?.palette?.length ?? 6,
    /** 預先載入一批特效（讀取畫面、測試）。 */
    preload: (names) => Promise.all([...new Set(names)].map(loadOne)),

    /**
     * 播放特效（介面同 fx_bridge.spawn）。x、y＝世界像素（1 格 16 像素，y 已經含 lift）；opts 交給 pixelfx；
     * extra：follow、until、layer、scale、scaleY、band、speed、skip（同舊橋接），place（擺法；沒給看特效事實）、lift（y 裡往上抬的像素；follow 回傳的 lift 會換掉它，例：拋離的刃沿高弧飛）、
     * behind（立起來的特效排前後時當成腳底往北幾個世界單位：畫的位置不變，站在它附近的角色排在它前面；舊畫面 back 層一律在角色後面的大特效用，例：三誓斷界者終局的門檻）。
     */
    spawn(name, x, y, opts = {}, extra = {}) {
      const mod = modules.get(name);
      if (!mod) { if (autoLoad) loadOne(name); return null; }
      const fx = createFxFor(name, mod, { seed: (Math.random() * 1e6) | 0, ...opts });
      if (extra.skip > 0) fx.update(extra.skip);
      const inst = {
        id: ++seq, name, fx, x, y, follow: extra.follow ?? null, until: extra.until ?? null, layer: extra.layer ?? "front",
        scale: extra.scale ?? 1, scaleY: extra.scaleY ?? extra.scale ?? 1, band: extra.band ?? 0, speed: extra.speed ?? 1,
        place: extra.place ?? fxPlace(name) ?? "stand", lift: extra.lift ?? 0, projectileId: extra.projectileId ?? null, behind: extra.behind ?? 0,
        // 循環特效（畫面只看循環裡的時間＋選項）：特效頁可以把畫好的格記下來重用（fx_loop_cache.js）。stopped＝播放器叫了停（開始淡出），淡出的幀不記
        pure: isPureLoop(name, mod, fx.options), stopped: false,
      };
      const stop = fx.stop; // 停的地方很多（這裡的 stop、跟隨結束、until、播放器與事件特效直接叫 inst.fx.stop()）：都經過這一個
      fx.stop = () => { inst.stopped = true; stop.call(fx); };
      live.push(inst);
      version++;
      return inst;
    },

    stop(inst) { inst?.fx.stop(); },

    /** 推進 dt 秒（同 fx_bridge.update：跟隨、結束條件、播完收掉）。dt＝0（暫停）時畫面不變。 */
    update(dt) {
      if (dt > 0 && live.length) version++;
      for (let i = live.length - 1; i >= 0; i--) {
        const inst = live[i];
        if (inst.follow) {
          const p = inst.follow();
          if (p) { inst.x = p.x; inst.y = p.y; if (p.lift !== undefined) inst.lift = p.lift; if (p.angle !== undefined) inst.fx.options.angle = p.angle; if (p.opts) Object.assign(inst.fx.options, p.opts); } else inst.fx.stop();
        }
        if (inst.until?.()) inst.fx.stop();
        inst.fx.update(dt * inst.speed);
        if (inst.fx.done()) { live.splice(i, 1); version++; }
      }
    },

    clear() { if (live.length) version++; live.length = 0; },
    count: () => live.length,
    /** 還活著的實例（fx_paint.js 讀；不要改）。 */
    get live() { return live; },
    /** 畫面有沒有變：時間前進、多了或少了實例就加一。 */
    get version() { return version; },
  };
}
