// HD-2D 的畫面品質設定（issue #36）：玩家設定的「景深」「影子」兩個開關（src/ui/settings.js）。
//   1. 沒存過＝兩個都開；存過的關掉，重開（重新讀）還是關的；壞掉的值當成開。
//   2. 新畫面收到開關立刻生效：關掉景深 → 場景描述的後製參數裡景深是關的；關掉影子 → 景物的影子強度 0。
// 呼叫者：tests/run_all.mjs。localStorage 用假的（只在測試期間裝上）。

import { loadSettings, saveSettings } from "../src/ui/settings.js";
import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { sharedContent, skillArena } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

/** 裝一個假的 localStorage（記在 Map 裡），回傳還原的函式。 */
function withStorage(fn) {
  const saved = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = new Map();
  const ls = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true, writable: true });
  try { return fn(store); } finally { if (saved) Object.defineProperty(globalThis, "localStorage", saved); else delete globalThis.localStorage; }
}

const content = sharedContent();
const zone = content.get("zone.duskhusk");

/** 暮穗林戰鬥房畫幾幀，回傳最後一幀的場景描述。quality＝畫面品質（{ dof, shadows }）；change＝畫到一半改設定。 */
function frames(quality, change = null) {
  const fake = installFakeWindow();
  try {
    const world = skillArena({ room: zone.params.roomPools.combat[0], seed: 4101, heroId: "hero.verdedge" });
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend, ...(quality ? { quality } : {}) });
    view.setWorld(world);
    for (let i = 0; i < 3; i++) { view.tickCamera(world); view.render(world, DT, "game"); }
    const before = backend.last;
    if (change) { view.setQuality(change); view.render(world, DT, "game"); }
    return { before, after: backend.last };
  } finally { fake.restore(); }
}

export default {
  "沒存過設定：景深與影子都開": (t) => withStorage(() => {
    const s = loadSettings();
    t.eq([s.dof, s.shadows], [true, true]);
  }),

  "關掉景深與影子存起來，重新讀還是關的；其他設定不受影響": (t) => withStorage(() => {
    const s = loadSettings();
    s.dof = false; s.shadows = false; s.shake = "heavy";
    saveSettings(s);
    const again = loadSettings();
    t.eq([again.dof, again.shadows, again.shake], [false, false, "heavy"]);
  }),

  "存檔裡的值不是 false（壞掉、舊版沒有這一項）都當成開": (t) => withStorage((store) => {
    store.set("dreambound.settings", JSON.stringify({ dof: "no", shadows: 0 }));
    const s = loadSettings();
    t.eq([s.dof, s.shadows], [true, true]);
  }),

  "新畫面預設景深與影子都開；建立時給關掉的就是關的": (t) => {
    const on = frames(null).after.post;
    t.eq([on.dof.on, on.shadows], [true, 1]);
    const off = frames({ dof: false, shadows: false }).after.post;
    t.eq([off.dof.on, off.shadows], [false, 0]);
  },

  "畫到一半關掉景深、影子：下一幀就生效": (t) => {
    const { before, after } = frames(null, { dof: false, shadows: false });
    t.eq([before.post.dof.on, before.post.shadows], [true, 1]);
    t.eq([after.post.dof.on, after.post.shadows], [false, 0]);
  },
};
