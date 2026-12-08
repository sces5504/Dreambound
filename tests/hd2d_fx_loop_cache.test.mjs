// HD-2D 特效頁的循環特效畫面快取（src/render/hd2d/fx_loop_cache.js，效能優化 docs/hd2d/S13_PERF_PASS.md）：
// 抄回來的格跟直接畫的一模一樣（每個遊戲會用到的循環特效都檢查）；同一格同一幀的第二個實例直接抄；淡出中的照畫、不記；有狀態的特效不進快取。
// 看的是特效橋接（fx_store.js）＋特效頁（fx_paint.js）這個接縫：真的特效模組、真的畫法，只比特效頁上的像素。

import { createFxStore } from "../src/render/hd2d/fx_store.js";
import { createFxPage, PAGE_W } from "../src/render/hd2d/fx_paint.js";
import { SEED_CLASSES } from "../src/render/hd2d/fx_loop_cache.js";
import { loadFxModules } from "../tools/fx_compare/recorder.mjs";
import { sharedContent } from "./arena.mjs";
import { ROOM_FX_NAMES } from "../src/render/room_fx.js";
import { loadFxModule } from "../src/render/pixelfx_cores.js";

const content = sharedContent();
const modules = await loadFxModules(content);
for (const name of ROOM_FX_NAMES) if (!modules.has(name)) modules.set(name, await loadFxModule(name)); // 房門、出口的特效（room_fx.js 直接用名字）

/** 這一塊（顏色、光兩半）的像素，拿來比。 */
function pixelsOf(page, s) {
  const W = new Uint32Array(page.data.buffer), out = [];
  for (let r = 0; r < s.h; r++) { const row = (s.y + r) * PAGE_W + s.x; out.push(...W.subarray(row, row + s.w), ...W.subarray(row + PAGE_W / 2, row + PAGE_W / 2 + s.w)); }
  return out;
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
let keySeq = 0;
const paint = (page, list) => page.paint(list, `k${++keySeq}`);

export default {
  "遊戲會用到的每個循環特效：抄回來的格＝直接畫的格（同一格時間、同一種花紋；兩個時間點）"(t) {
    const pure = [...modules].filter(([name, mod]) => !mod.create && !mod.update && mod.meta?.loop && !name.startsWith("ext/") && !mod.meta?.actor).map(([name]) => name);
    t.ok(pure.includes("arcane/rune-circle") && pure.includes("arcane/portal"), `房門的符文圈、傳送門算循環特效（共 ${pure.length} 個）`);
    let checked = 0;
    for (const name of pure) {
      const store = createFxStore({ modules });
      const a = store.spawn(name, 0, 0, {}, {});
      t.ok(a.pure, `${name} 標成循環特效`);
      const page = createFxPage();
      for (const dt of [0.37, 1.13]) {
        store.update(dt);
        const s1 = paint(page, [a]).get(a.id);
        if (!s1) continue; // 這一刻什麼都沒畫
        const first = pixelsOf(page, s1), hits = page.loops.stats.hits;
        const s2 = paint(page, [a]).get(a.id);
        t.eq(page.loops.stats.hits, hits + 1, `${name}：同一格第二次是抄的`);
        const replayed = pixelsOf(page, s2);
        t.ok(s2.w === s1.w && s2.h === s1.h && s2.ox === s1.ox && s2.oy === s1.oy && same(replayed, first), `${name}：抄回來的跟畫的一樣`);
        // 全新的實例（同一個編號＝同一種花紋）在全新的特效頁上、同一個時間直接畫：跟抄回來的一樣＝畫面真的只看時間＋選項（模組沒有藏著的狀態）
        const fresh = createFxStore({ modules }), b = fresh.spawn(name, 0, 0, {}, {}), page2 = createFxPage();
        b.fx.update(a.fx.t);
        const s3 = paint(page2, [b]).get(b.id);
        t.ok(page2.loops.stats.hits === 0 && s3 && same(pixelsOf(page2, s3), replayed), `${name}：全新實例直接畫＝抄回來的`);
        checked++;
      }
    }
    t.ok(checked > pure.length, `比了 ${checked} 格`);
  },

  "同一格、同一種花紋的兩個實例（門線上隔一個的符文圈）：同一幀第二個直接抄、像素一樣；相鄰的花紋不同"(t) {
    const store = createFxStore({ modules });
    const list = [0, 1, 2].map((i) => store.spawn("arcane/rune-circle", i * 50, 0, {}, {}));
    store.update(0.5);
    const page = createFxPage();
    const slots = paint(page, list);
    t.eq(page.stats.cached, 1, "三個裡面只有隔一個的那個是抄的（花紋 2 種，照實例編號輪流）");
    t.eq(SEED_CLASSES, 2);
    const [p0, p1, p2] = list.map((inst) => pixelsOf(page, slots.get(inst.id)));
    t.ok(same(p0, p2), "隔一個的像素一樣");
    t.ok(!same(p0, p1), "相鄰的花紋不同");
  },

  "時間切成特效自己的 30 格／秒：同一格裡的兩個時間畫同一張，跨格才換"(t) {
    const store = createFxStore({ modules });
    const a = store.spawn("arcane/rune-circle", 0, 0, {}, {});
    const page = createFxPage();
    store.update(1 / 30 * 10 + 0.002);
    const p1 = pixelsOf(page, paint(page, [a]).get(a.id));
    store.update(0.01); // 還在同一格
    const p2 = pixelsOf(page, paint(page, [a]).get(a.id));
    store.update(1 / 30); // 下一格
    const p3 = pixelsOf(page, paint(page, [a]).get(a.id));
    t.ok(same(p1, p2), "同一格一樣");
    t.ok(!same(p1, p3), "下一格不一樣");
  },

  "淡出中的照樣畫、不記進快取，也不會拿亮著的格頂替"(t) {
    const store = createFxStore({ modules });
    const a = store.spawn("arcane/rune-circle", 0, 0, {}, {});
    const page = createFxPage();
    store.update(0.5);
    paint(page, [a]);
    const entries = page.loops.stats.entries;
    a.fx.stop(); // 播放器、事件特效直接叫 inst.fx.stop() 也要算
    t.ok(a.stopped, "停了有標記");
    store.update(0.1);
    const s = paint(page, [a]).get(a.id);
    t.eq(page.stats.cached, 0, "淡出中不抄");
    t.eq(page.loops.stats.entries, entries, "淡出的幀不記");
    const fading = pixelsOf(page, s);
    t.ok(fading.some((c) => c !== 0), "淡出中還畫得到");
    // 同一格、同一種花紋、沒停的那一個：直接畫（記下來）跟淡出中的不一樣＝淡出那一幀沒有拿亮著的格頂替
    const twin = store.spawn("arcane/rune-circle", 0, 0, {}, {}); // 編號差 1
    const live = store.spawn("arcane/rune-circle", 0, 0, {}, {}); // 編號差 2＝同一種花紋
    void twin;
    live.fx.update(a.fx.t);
    const sl = paint(page, [live]).get(live.id);
    t.ok(!same(pixelsOf(page, sl), fading), "亮著的格跟淡出的不同");
  },

  "有自己狀態的特效（create）、一次性的特效、擴充特效庫不進快取"(t) {
    const store = createFxStore({ modules });
    const withCreate = [...modules].find(([, mod]) => mod.create && mod.meta?.loop)?.[0] ?? [...modules].find(([, mod]) => mod.create)?.[0];
    const oneShot = [...modules].find(([, mod]) => !mod.meta?.loop)?.[0];
    t.ok(withCreate && oneShot, "找得到例子");
    t.ok(!store.spawn(withCreate, 0, 0, {}, {}).pure, `${withCreate}（有 create）不算`);
    t.ok(!store.spawn(oneShot, 0, 0, {}, {}).pure, `${oneShot}（不循環）不算`);
  },
};
