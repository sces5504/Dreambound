// HD-2D 特效頁的「一次性特效照 30 fps 畫」（票 #53，使用者同意的效能選項；docs/hd2d/F3_QUAKE_FX_PERF.md）：
// 打開 hold 的特效頁，一次性特效畫好的一塊留兩個畫面幀（照畫面時間切成 1/30 秒一格），同一格裡直接抄回來、不叫 pixelfx；
// 新的實例第一幀一定畫；編號單雙錯開半格（不會同一幀全部重畫）；沒打開（舊畫面不用這張頁、測試的預設）每幀都畫。
// 看的是特效橋接（fx_store.js）＋特效頁（fx_paint.js）這個接縫：真的特效模組、真的畫法，數 pixelfx 被叫了幾次、比特效頁上的像素。

import { createFxStore } from "../src/render/hd2d/fx_store.js";
import { createFxPage, PAGE_W, HOLD_FPS } from "../src/render/hd2d/fx_paint.js";
import { loadFxModules } from "../tools/fx_compare/recorder.mjs";
import { sharedContent, skillArena } from "./arena.mjs";
import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();
const modules = await loadFxModules(content);
const FRAME = 1 / 60; // 畫面幀

function pixelsOf(page, s) {
  const W = new Uint32Array(page.data.buffer), out = [];
  for (let r = 0; r < s.h; r++) { const row = (s.y + r) * PAGE_W + s.x; out.push(...W.subarray(row, row + s.w), ...W.subarray(row + PAGE_W / 2, row + PAGE_W / 2 + s.w)); }
  return out;
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
/** 數這個實例被 pixelfx 畫了幾次。 */
function counted(inst) {
  const draw = inst.fx.draw.bind(inst.fx);
  inst.draws = 0;
  inst.fx.draw = (f, l) => { inst.draws++; return draw(f, l); };
  return inst;
}
/** 推進一個畫面幀並畫：回傳 slots。 */
function frame(store, page, clock, list = store.live) {
  clock.t += FRAME;
  store.update(FRAME);
  return page.paint(list, `k${clock.t.toFixed(5)}`, 1, clock.t);
}

export default {
  "打開 hold：一次性特效同一個 1/30 秒裡只畫一次，第二個畫面幀抄回同樣的像素；跨格才重畫"(t) {
    t.eq(HOLD_FPS, 30);
    const store = createFxStore({ modules }), page = createFxPage({ hold: true }), clock = { t: 10 };
    const a = counted(store.spawn("impacts/hit-spark", 0, 0, { seed: 5 }, {}));
    let prev = null, repaint = 0, held = 0, heldStat = 0, pattern = "";
    for (let i = 0; i < 12; i++) {
      const before = a.draws, s = frame(store, page, clock).get(a.id);
      if (!s) continue;
      const px = pixelsOf(page, s);
      heldStat += page.stats.held;
      if (a.draws > before) { repaint++; pattern += "P"; }
      else { pattern += "h"; held++; t.ok(prev && same(px, prev), `第 ${i} 幀沒重畫＝跟上一幀一樣的像素`); }
      prev = px;
    }
    t.ok(/^P?(Ph)+P?$/.test(pattern), `60 Hz 的畫面幀：畫一幀、抄一幀輪流（${pattern}；重畫 ${repaint}、抄 ${held}）`);
    t.eq(heldStat, held, "特效頁的 stats.held＝抄回來的塊數（量測頁看）");
  },

  "新的實例第一幀一定畫；兩個編號單雙的實例錯開重畫（不會同一幀全部一起畫）"(t) {
    const store = createFxStore({ modules }), page = createFxPage({ hold: true }), clock = { t: 3 };
    const a = counted(store.spawn("impacts/hit-spark", 0, 0, { seed: 1 }, {}));
    frame(store, page, clock);
    t.eq(a.draws, 1, "第一幀畫");
    const b = counted(store.spawn("impacts/hit-spark", 40, 0, { seed: 2 }, {}));
    t.ok(a.id % 2 !== b.id % 2, "編號一單一雙");
    frame(store, page, clock);
    t.eq(b.draws, 1, "新的實例出現的那一幀就畫");
    let both = 0;
    for (let i = 0; i < 10; i++) { const da = a.draws, db = b.draws; frame(store, page, clock); if (a.draws > da && b.draws > db) both++; }
    t.eq(both, 0, "單雙錯開半格：沒有一幀兩個一起重畫");
  },

  "沒打開 hold（預設）：每個畫面幀都畫"(t) {
    const store = createFxStore({ modules }), page = createFxPage(), clock = { t: 0 };
    const a = counted(store.spawn("impacts/hit-spark", 0, 0, { seed: 5 }, {}));
    for (let i = 0; i < 6; i++) frame(store, page, clock);
    t.eq(a.draws, 6);
  },

  "抄回來的那一塊不留給不見了的實例：播完的實例收掉後記的東西也清掉"(t) {
    const store = createFxStore({ modules }), page = createFxPage({ hold: true }), clock = { t: 0 };
    store.spawn("impacts/hit-spark", 0, 0, { seed: 5 }, {});
    frame(store, page, clock);
    t.ok(page.stats.stashed > 0, "畫過的一次性特效記著");
    for (let i = 0; i < 240 && store.count(); i++) frame(store, page, clock);
    t.eq(store.count(), 0, "播完了");
    frame(store, page, clock, []);
    t.eq(page.stats.stashed, 0, "記的也清掉");
  },

  "新畫面預設打開 hold（fxHold: false 才每幀都畫）：真的新畫面播一個打擊特效，有一半的畫面幀是抄的"(t) {
    for (const fxHold of [undefined, false]) {
      const fake = installFakeWindow();
      try {
        const world = skillArena({ heroId: "hero.verdedge" });
        const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend: fakeBackend(), fxModules: modules, ...(fxHold === undefined ? {} : { fxHold }) });
        view.setWorld(world);
        view.effects.rc.fxp.play([{ fx: "impacts/hit-spark" }], { x: world.hero.x + 1, y: world.hero.y }, world);
        let held = 0;
        for (let i = 0; i < 10; i++) { view.tickCamera(world); view.render(world, DT, "game"); held += view.effects.page.stats.held; }
        if (fxHold === false) t.eq(held, 0, "fxHold: false＝每幀都畫");
        else t.ok(held >= 4, `預設：10 幀裡抄了 ${held} 次`);
      } finally { fake.restore(); }
    }
  },
};
