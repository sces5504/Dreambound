// HD-2D 特效頁的 node 量測（S13 效能優化用的回饋迴圈，docs/hd2d/S13_PERF_PASS.md）：量測頁三個固定場景（demos/perf/scenes.js）
// 照同樣的自動駕駛跑過新畫面（假的繪製後端、特效模組先載好），量每幀「畫進特效頁」花多久、每個特效名稱各花多久、平均活著幾個、循環快取命中幾次。
// 用法：node tools/hd2d/fx_paint_bench.mjs [combat|boss|crowd|stress] [--nohold]（stress＝壓力場景，只在指名時跑）（約 10 秒；不給＝三個都跑；--nohold＝一次性特效每幀都畫，跟預設的 30 fps 對照，票 #53）。瀏覽器的數字會比這裡大（量測頁才是正式量法），這裡用來比改之前／改之後。

import { createContent } from "../../src/content/index.js";
import { ASSET_SETS } from "../../src/content/assets_alt.js";
import { stepWorld, drainEvents, DT } from "../../src/sim/world.js";
import { autopilot } from "../../src/bot/autopilot.js";
import { SCENES, STRESS, stressTick, buildWorld, stat } from "../../demos/perf/scenes.js";
import { createHd2dView } from "../../src/render/hd2d/view.js";
import { loadFxModules } from "../fx_compare/recorder.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "../../tests/hd2d_rig.mjs";

const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
const fxHold = !process.argv.includes("--nohold");
const TICKS = 900, WARMUP = 120; // 同量測頁
const content = createContent({ assets: ASSET_SETS.default });
const modules = await loadFxModules(content);
const win = installFakeWindow({ innerWidth: 1024, innerHeight: 768, devicePixelRatio: 2 });
let seed = 12345;
Math.random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; // 特效的種子每次一樣（只在這支工具裡）

for (const s of only === "stress" ? [STRESS] : SCENES) {
  if (only && s.key !== only) continue;
  const backend = fakeBackend();
  backend.draw = (desc, atlas) => { atlas.takeUploads(); };
  const view = createHd2dView(new FakeCanvas(), { assets: ASSET_SETS.default, content, backend, fxModules: modules, fxHold });
  const w = buildWorld(content, s);
  view.setWorld(w);
  view.render(w, DT, "game");
  const ms = [], live = new Map(), cost = new Map();
  let n = 0;
  for (let i = 0; i < TICKS; i++) {
    const cmd = autopilot(w);
    if (w.cutscene && !w.cutscene.skipped) cmd.dodge = true;
    if (s.stress) stressTick(w, cmd, i);
    stepWorld(w, cmd);
    w.hero.hp = w.hero.maxHp;
    const events = drainEvents(w);
    view.tickCamera(w);
    view.handleEvents(events, w);
    view.render(w, DT, "game");
    if (i < WARMUP) continue;
    ms.push(view.stats.fxPaint); n++;
    for (const inst of view.effects.store.live) {
      live.set(inst.name, (live.get(inst.name) ?? 0) + 1);
      if (inst.fx.__timed) continue;
      inst.fx.__timed = true; // 包住這個實例的 draw：記下每個名稱畫了多久
      const draw = inst.fx.draw.bind(inst.fx);
      inst.fx.draw = (f, l) => { const t0 = performance.now(); draw(f, l); cost.set(inst.name, (cost.get(inst.name) ?? 0) + performance.now() - t0); };
    }
  }
  const per = (m, d = 2) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${(v / n).toFixed(d)}`).join("、");
  const drawn = [...cost.values()].reduce((a, b) => a + b, 0) / n, L = view.effects.page.loops.stats;
  console.log(`${s.label}：畫進特效頁 ${JSON.stringify(stat(ms))} ms（其中 pixelfx 畫 ${drawn.toFixed(2)}）；循環快取 命中 ${L.hits}、沒中 ${L.misses}、${L.entries} 格 ${(L.bytes / 1048576).toFixed(1)} MB`);
  console.log(`  每幀花最多的：${per(cost)}`);
  console.log(`  平均活著：${per(live, 1)}`);
}
win.restore();
