// HD-2D 五位特殊首領的首領房（手做的矩形房間：曙光囚庭、噬回燼場、星軌庭、殼巢、無星之庭）的場景（issue #45；src/render/zone_packs/zone_special_arena_scene.js、筆記 docs/hd2d/E6_PIVOTLIGHT.md、R8_PIVOTLIGHT.md）：
//   1. 房間的碰撞障礙（光牢稜柱、甲骨肋、燼牙、星軌碑、殼、脊、星柱…）每一個都畫成立牌（腳底＝佔地底邊中點，同舊畫面），不會被看不見的東西擋住；
//   2. 補滿的岩石不站在地板上、腳底貼地形；鏡頭那一側沒有冒出地面的東西（決定 18）；同一個種子結果一樣；
//   3. 會發光的地標帶光源；霧是暗的；
//   4. 首領在自己的房間畫得出來（首領是立牌）；
//   5. 清房、出口開了以後，出口（房間北邊的缺口外）有傳送門（新畫面的房門與出口特效只處理原版房間，這五間另外接），站在平的地上、不被北邊升高的地形埋住；
//   6. 地形照決定 24–26（2026-12-09 重做，docs/hd2d/R8_PIVOTLIGHT.md）：北、東、西升高，南邊架子塞岩塊。
// 紅燈時：訊息寫哪一間房、哪一個立牌。

import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { describeLights } from "../src/render/hd2d/lights.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { ZONE_THEMES } from "../src/render/zone_packs/index.js";
import { sceneOf } from "../src/render/hd2d/scene_theme.js";
import { sharedContent, emptyRoom, bossArena, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { loadFxModules } from "../tools/fx_compare/recorder.mjs";
import { loadFxModule } from "../src/render/pixelfx_cores.js";

const content = sharedContent();
const ROOMS = content.all("room").filter((r) => r.params.specialBoss).map((r) => r.id);
const vertexOf = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);
const sceneryOf = (room, seed = 4145) => { const atlas = createAtlas(), world = emptyRoom({ room, seed, encounter: "none" }); return { atlas, world, sc: buildScenery(world, { atlas }) }; };

function describe(world, ticks = 1) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
    view.setWorld(world);
    for (let i = 0; i < ticks; i++) { view.tickCamera(world); view.render(world, DT, "game"); }
    return backend.last;
  } finally { fake.restore(); }
}

const modules = await loadFxModules(content);
if (!modules.has("arcane/portal")) modules.set("arcane/portal", await loadFxModule("arcane/portal")); // 出口的傳送門（room_fx.js 用，不在配方表裡）

export default {
  "五間特殊首領房都有場景主題（掛在區域包 zone_special.js 的 scenes）": (t) => {
    t.eq(ROOMS.length, 5, `特殊首領房 ${ROOMS.join(", ")}`);
    for (const id of ROOMS) t.ok(sceneryOf(id).sc.trees.length >= 20, `${id}：景物立牌 ${sceneryOf(id).sc.trees.length} 個`);
  },

  "地形照決定 24–26（手做房間沒有補充包資料）：北、東、西比地板明顯高（3D 的崖面＋台地），南邊（鏡頭那一側）往下一層架子、塞頂端接近地板的岩塊": (t) => {
    for (const id of ROOMS) {
      const { world, sc } = sceneryOf(id), ter = sc.terrain, W = world.room.w, H = world.room.h;
      t.ok(ter.cap && ter.mat, `${id}：有 relief（高起來的地形）`);
      const sample = (pts) => pts.map(([x, y]) => ter.heightAt(x, y));
      const north = sample(Array.from({ length: 9 }, (_, i) => [W * (0.1 + i * 0.1), -3])), side = sample([[-3, H * 0.3], [-3, H * 0.5], [W + 3, H * 0.3], [W + 3, H * 0.5]]);
      t.ok(north.filter((h) => h >= 1.6).length >= 7, `${id}：北邊離地板 3 單位 ${north.map((h) => h.toFixed(1))}`);
      t.ok(side.every((h) => h >= 0.8), `${id}：東西兩側 ${side.map((h) => h.toFixed(1))}`);
      let shelf = 0, filled = 0;
      for (let k = 0; k < ter.dist.length; k++) {
        if (ter.rise[k] || ter.walk[k] || ter.dist[k] < 3 || ter.dist[k] > 8) continue;
        shelf++;
        const c0 = k % ter.cols, r0 = (k / ter.cols) | 0;
        let near = false;
        for (let dr = -3; dr <= 3 && !near; dr++) for (let dc = -3; dc <= 3; dc++) { const j = (r0 + dr) * ter.cols + c0 + dc; if (ter.mat[j] && ter.heights[j] > -0.95 && ter.heights[j] < 0) { near = true; break; } }
        if (near) filled++;
        if (ter.heights[k] > 0) { t.ok(false, `${id}：鏡頭那一側 (${k}) 高出地板`); break; }
      }
      t.ok(shelf > 50 && filled / shelf > 0.5, `${id}：南邊架子 1.5 單位內有頂端接近地板的岩塊 ${filled}/${shelf}`);
    }
  },

  "房間的碰撞障礙每一個都畫成立牌（舊畫面主題的畫法、腳底在佔地底邊中點）": (t) => {
    for (const id of ROOMS) {
      const { world, sc } = sceneryOf(id), props = ZONE_THEMES[world.room.theme].props;
      const obs = world.room.rectObstacles.filter((o) => props[o.type]);
      t.ok(obs.length >= 4 && obs.length === world.room.rectObstacles.length, `${id}：障礙 ${obs.length}／${world.room.rectObstacles.length} 有畫法`);
      for (const o of obs) {
        const b = sc.trees.find((c) => c.kind === o.type && Math.hypot(c.foot.x - (o.x + o.w / 2), c.foot.y - (o.y + o.h)) < 0.01);
        t.ok(b && sc.frames.has(b.frame), `${id}：${o.type} @(${o.x}, ${o.y}) 沒有畫出來`);
      }
    }
  },

  "補滿的岩石不站在地板上、腳底貼著地形；鏡頭那一側沒有冒出地面的立牌；同一個種子結果一樣": (t) => {
    const bad = [];
    for (const id of ROOMS) {
      const { sc } = sceneryOf(id), ter = sc.terrain;
      for (const b of sc.trees) {
        const k = vertexOf(ter, b.foot.x, b.foot.y);
        if (Math.abs(b.footH - ter.heightAt(b.foot.x, b.foot.y)) > 0.01) bad.push(`${id}：${b.id} 腳底沒貼地形`);
        if (b.id.startsWith("land:")) continue; // 障礙本來就站在地板上（模擬的碰撞擋住角色）
        if (ter.walk[k]) bad.push(`${id}：${b.id} 站在地板上`);
        if (!ter.rise[k] && !ter.walk[k] && b.footH + b.size.h * b.anchor.y * Math.cos((b.lean * Math.PI) / 180) > -0.2) bad.push(`${id}：鏡頭那一側的 ${b.id} 冒出地面`);
      }
      t.eq(JSON.stringify(sceneryOf(id).sc.trees), JSON.stringify(sc.trees), `${id}：同一個種子`);
    }
    t.ok(!bad.length, bad.slice(0, 8).join("\n    "));
  },

  "會發光的地標帶光源（光牢稜柱、星柱…）；霧是暗的": (t) => {
    for (const id of ROOMS) {
      const { world, sc } = sceneryOf(id);
      const lights = describeLights(world, { time: 1, scenery: sc }).filter((l) => l.source === "scenery");
      t.ok(lights.length >= 2, `${id}：地標的光 ${lights.length} 盞`);
      const fog = describe(world, 1).post.fog;
      t.ok(Math.max(...fog.color) < 0.3, `${id}：霧 ${fog.color}`);
    }
  },

  "草叢照主題的顏色（不是暮穗林的綠草：綠不比紅、藍都亮一截）": (t) => {
    for (const id of ROOMS) {
      const theme = content.get(id).params.theme, sets = sceneOf(theme).clutter?.tufts;
      t.ok(sets?.length === 4, `${id}：草叢 4 組顏色`);
      for (const c of sets.slice(0, 3).flat()) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); t.ok(g < Math.max(r, b) + 24, `${id}：${c} 太綠`); }
    }
  },

  "首領在自己的房間畫得出來（首領是立牌）": (t) => {
    for (const id of ROOMS) {
      const boss = content.get(id).params.specialBoss;
      const w = bossArena(boss, { room: id, seed: 4145, scale: { hp: 1, damage: 0 } });
      advance(w, 240, idle({ my: -1 }));
      const e = w.entities.find((x) => x.alive && x.contentId === boss);
      t.ok(e, `${id}：${boss} 出場了`);
      const d = describe(w, 3);
      t.ok(d.billboards.some((b) => b.frame.startsWith(`${boss}|`)), `${id}：${boss} 是立牌`);
      t.ok(d.scenery.trees.some((b) => b.id.startsWith("land:")), `${id}：有地標`);
    }
  },

  "清房、出口開了以後，出口的觸發區裡（靠房間那一邊、平的地上）有傳送門；出口關著沒有": (t) => {
    for (const id of ROOMS) {
      const w = emptyRoom({ room: id, seed: 4145, encounter: "none" });
      const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
      try {
        const backend = fakeBackend();
        const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend, fxModules: modules, fxHold: false });
        const tr = w.room.exitTrigger, at = { x: tr.x + tr.w / 2, y: tr.y + tr.h / 2 };
        w.hero.x = at.x; w.hero.y = at.y + 6;
        view.setWorld(w);
        const frame = (n) => { for (let i = 0; i < n; i++) { view.tickCamera(w); view.render(w, DT, "game"); } return backend.last; };
        w.flags.exitOpen = false;
        t.ok(!frame(30).effects.some((e) => e.fx === "arcane/portal"), `${id}：出口關著沒有傳送門`);
        w.flags.exitOpen = true;
        const portal = frame(3).effects.filter((e) => e.fx === "arcane/portal");
        const inTrigger = (f) => f.x >= tr.x && f.x <= tr.x + tr.w && f.y >= tr.y && f.y <= tr.y + tr.h && Math.abs(f.x - at.x) < 0.05;
        t.ok(portal.length === 1 && inTrigger(portal[0].foot), `${id}：出口 (${at.x}, ${at.y}) 的傳送門在觸發區裡 ${JSON.stringify(portal.map((e) => e.foot))}`);
        const foot = portal[0]?.foot;
        if (foot) t.ok(Math.abs(backend.last.scenery.terrain.heightAt(foot.x, foot.y)) < 0.05, `${id}：傳送門站在平的地上（沒被北邊升高的地形埋住），地形高 ${backend.last.scenery.terrain.heightAt(foot.x, foot.y).toFixed(2)} @(${foot.x.toFixed(2)}, ${foot.y.toFixed(2)})`);
        w.flags.exitOpen = false;
        frame(90);
        t.ok(!view.effects.store.live.some((i) => i.name === "arcane/portal" && !i.stopped), `${id}：出口關了收掉`);
      } finally { fake.restore(); }
    }
  },
};
