// HD-2D 的地面小物：草叢（issue #58；施工筆記 docs/hd2d/F7_GRASS.md）。
//   1. 不用畫布就能算出地面圖的擺法（ground_plan.js）：草叢、陽光光池跟舊畫面 buildGround 算出來的一模一樣（暮穗林每一間原版房、手做房間、別的區域）；
//      buildGround 現在也照同一份擺法，所以另外把兩間房的數字釘在抽出擺法之前的程式算的值；
//   2. 新畫面的景物列出草叢（scenery.clutter）：位置、大小、陽光下的那一組顏色跟舊畫面一樣；格在貼圖集裡、顏色照區域主題；
//   3. 進房建一次：格在進房時畫進貼圖集，之後每一幀同一份；
//   4. 前後順序（depth_rule.js）：草叢寫腳底地面的深度，比地板前面一點、比站在同一點的角色後面。
// 紅燈時：訊息寫哪一間房、哪一項不一樣。

import { buildGround, themeOf, BORDER } from "../src/render/ground.js";
import { planGround } from "../src/render/ground_plan.js";
import { tuftColors, isSunlit } from "../src/render/tuft_look.js";
import { ZONE_THEMES } from "../src/render/zone_packs/index.js";
import { buildScenery } from "../src/render/hd2d/scenery.js";
import { createAtlas } from "../src/render/hd2d/atlas.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { cameraPose, pointToScreen } from "../src/render/hd2d/camera.js";
import { clutterDepth, cardDepth } from "../src/render/hd2d/depth_rule.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { DT } from "../src/sim/world.js";
import { pack } from "../src/render/pixel.js";
import { createClutterMesh } from "../src/render/hd2d/three_clutter.js";
import { sharedContent, emptyRoom, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { installFakeCanvas } from "./canvas_rig.mjs";

const content = sharedContent();
const duskhusk = content.get("zone.duskhusk");
const kilnRoom = content.get("zone.kilnridge").params.roomPools.combat[0];
const handmadeRoom = content.all("room").find((r) => !r.params?.grid && !r.id.includes("spec"))?.id;

function duskhuskRoomIds() {
  const ids = new Set(Object.values(duskhusk.params.roomPools).flat());
  for (const id of [...ids]) { const ante = content.get(id).params.antechamber; if (ante) ids.add(ante); }
  return [...ids];
}
const worldFor = (id, i = 0) => emptyRoom({ room: id, seed: 5200 + i, encounter: "none" });

/** 地面圖（假的畫布，node 裡跑）：buildGround 的草叢與光（1.10 舊畫面畫地面的那一份；HD-2D 的地面貼圖也是它）。 */
function oldGround(world) {
  const fake = installFakeCanvas();
  try { return buildGround(world); } finally { fake.restore(); }
}

export default {
  "不用畫布算出的地面擺法：草叢與陽光光池跟舊畫面 buildGround 一模一樣（暮穗林每一間、手做房間、熔脊）": (t) => {
    const ids = [...duskhuskRoomIds(), handmadeRoom, kilnRoom];
    t.ok(handmadeRoom, "有手做房間可以測");
    ids.forEach((id, i) => {
      const w = worldFor(id, i), g = oldGround(w);
      const plan = planGround(w.room, w.roomSeed >>> 0, themeOf(w.room), { BORDER });
      t.ok(g.tufts.length > 0, `${id}：舊畫面有草叢`);
      t.eq(plan.tufts, g.tufts, `${id}：草叢`);
      t.eq(plan.lights, g.lights, `${id}：光（陽光光池、發光菇）`);
    });
  },

  "擺法釘在改之前的數字（1.10 的 buildGround 算出來的，種子 5300）：在擺法的亂數裡插一次抽籤，草叢、陽光光池就全部移位、舊畫面也跟著變": (t) => {
    // 這些數字是抽出 ground_plan.js 之前的程式（hd2d c0fb167 的 buildGround）算的，不是照現在的程式抄的：上面那一項現在兩邊共用同一份擺法，釘不住
    const PINNED = {
      "room.spec_0182": { n: 119, first: { x: 7.419212525244802, y: 17.46740143338684, size: 2, phase: 4.59055825425312, tint: 2 }, last: { x: 17.525092836935073, y: 28.447875975631177, size: 2, phase: 2.849568292470649, tint: 0 }, sun: { x: 16.75, y: 16.25, r: 7.061086780857295 } },
      "room.grove_crossing": { n: 766, first: { x: 4.94130696170032, y: 8.892791657475755, size: 0, phase: 5.481770761245862, tint: 0 }, last: { x: 14.680282642599195, y: 26.27332022599876, size: 0, phase: 3.9825388567335906, tint: 0 }, sun: { x: 16.048470954410732, y: 9.122887393832206, r: 7.1818227036856115 } },
    };
    for (const [id, want] of Object.entries(PINNED)) {
      const w = emptyRoom({ room: id, seed: 5300, encounter: "none" });
      const p = planGround(w.room, w.roomSeed >>> 0, themeOf(w.room), { BORDER });
      const sun = p.lights.find((l) => l.sun);
      t.eq({ n: p.tufts.length, first: p.tufts[0], last: p.tufts.at(-1), sun: { x: sun.x, y: sun.y, r: sun.r } }, want, `${id}（${w.room.grid ? "原版房間" : "手做房間"}）`);
    }
  },

  "新畫面的景物列出草叢：位置、大小、陽光下變亮跟舊畫面一樣，格在貼圖集裡": (t) => {
    let sunlitSeen = 0;
    for (const [i, id] of duskhuskRoomIds().slice(0, 6).entries()) {
      const w = worldFor(id, i), g = oldGround(w), atlas = createAtlas();
      const sc = buildScenery(w, { atlas });
      const tufts = sc.clutter.items.filter((c) => c.kind === "tuft");
      t.eq(tufts.length, g.tufts.length, `${id}：數量`);
      const suns = g.lights.filter((l) => l.sun);
      tufts.forEach((c, k) => {
        const old = g.tufts[k];
        t.ok(c.foot.x === old.x && c.foot.y === old.y && c.tuft.size === old.size && c.tuft.phase === old.phase, `${id}：第 ${k} 叢的位置／大小／擺動相位`);
        t.eq(c.tuft.sunlit, isSunlit(old, suns), `${id}：第 ${k} 叢在不在陽光下`);
        t.eq(c.tuft.set, c.tuft.sunlit ? 3 : old.tint, `${id}：第 ${k} 叢用哪一組顏色`);
        t.ok(atlas.peek(c.frame) && sc.clutter.frames.has(c.frame), `${id}：第 ${k} 叢的格在貼圖集`);
        t.eq(c.footH, sc.terrain.heightAt(c.foot.x, c.foot.y), `${id}：腳底貼著地形`);
      });
      sunlitSeen += tufts.filter((c) => c.tuft.sunlit).length;
    }
    t.ok(sunlitSeen > 0, "六間房裡至少有一叢在陽光下（才驗得到亮色那一組）");
  },

  "草叢的顏色照區域主題：熔脊用它自己的 4 組顏色，暮穗林用預設": (t) => {
    const check = (id, theme) => {
      const w = worldFor(id), atlas = createAtlas(), sc = buildScenery(w, { atlas });
      const cols = tuftColors(theme), tufts = sc.clutter.items.filter((c) => c.kind === "tuft");
      t.ok(tufts.length > 0, `${id}：有草叢`);
      for (const c of tufts.slice(0, 40)) {
        const cell = atlas.peek(c.frame), page = atlas.pages[cell.page], seen = new Set();
        for (let y = 0; y < cell.h; y++) for (let x = 0; x < cell.w; x++) { const v = page.words[(cell.y + y) * page.size + cell.x + x]; if (v) seen.add(v); }
        const want = new Set(cols[c.tuft.set].map((h) => pack(h)));
        t.ok(seen.size > 0 && [...seen].every((v) => want.has(v)), `${id}：${c.frame} 的像素都是第 ${c.tuft.set} 組顏色`);
      }
    };
    t.ok(ZONE_THEMES[content.get(kilnRoom).params.theme]?.tufts, "熔脊主題有自己的草叢顏色");
    check(kilnRoom, content.get(kilnRoom).params.theme);
    check(duskhuskRoomIds()[0], undefined);
    t.eq(tuftColors(undefined)[3][2], "#b4c25a", "預設（暮穗林）陽光下最亮的那一階");
  },

  "進房時建一次：草叢的格進房就畫進貼圖集，之後每一幀同一份": (t) => {
    const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
    try {
      const backend = fakeBackend();
      const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
      const w = worldFor(duskhuskRoomIds()[1]);
      view.setWorld(w);
      const built = view.scenery.clutter;
      t.ok(built.items.length > 0, "有草叢");
      t.ok([...built.frames.keys()].every((k) => view.atlas.peek(k)), "進房（setWorld）就把草叢的格畫進貼圖集，不等到畫第一幀");
      view.render(w, DT, "game");
      const first = backend.last.scenery.clutter;
      t.ok(first === built, "第一幀用的就是進房建好的那一份");
      for (let i = 0; i < 60; i++) { advance(w, 1, idle()); view.tickCamera(w); view.render(w, DT, "game"); t.ok(backend.last.scenery.clutter === first, `第 ${i} 幀同一份`); }
    } finally { fake.restore(); }
  },

  "前後順序：草叢比腳下的地板前面一點、比站在同一點的角色後面，南邊的草叢在北邊的角色前面": (t) => {
    const pose = cameraPose({ focus: { x: 20, y: 15 }, aspect: 16 / 9 });
    const floor = pointToScreen(pose, 20, 0, 15).depth;
    t.ok(clutterDepth(pose, 20, 15) < floor, "比同一點的地板近（畫在地板上）");
    t.ok(clutterDepth(pose, 20, 15) > cardDepth(pose, 20, 15), "比站在同一點的角色遠（角色蓋住草）");
    t.ok(clutterDepth(pose, 20, 15.3) < cardDepth(pose, 20, 15), "南邊 0.3 的草叢在角色前面");
    t.ok(clutterDepth(pose, 20, 14.7) > cardDepth(pose, 20, 15), "北邊 0.3 的草叢在角色後面");
  },

  "three.js 那一層：全部草叢一個 InstancedMesh（一次畫完），擺動只改 uniform、不動屬性": (t) => {
    const w = worldFor(duskhuskRoomIds()[2]), atlas = createAtlas(), sc = buildScenery(w, { atlas });
    const layer = createClutterMesh(sc.clutter, atlas);
    const geo = layer.mesh.geometry;
    t.eq(geo.instanceCount, sc.clutter.items.length, "每一叢一個實例");
    const versions = Object.values(geo.attributes).map((a) => a.version);
    layer.setSway(3.2, { x: sc.clutter.items[0].foot.x, y: sc.clutter.items[0].foot.y });
    t.eq(Object.values(geo.attributes).map((a) => a.version), versions, "擺動：屬性一個都沒重傳");
    t.eq(layer.mesh.material.uniforms.uTime.value, 3.2, "畫面時間進 uniform");
    t.eq(layer.mesh.material.uniforms.uHero.value.z, 1, "有英雄＝會被推開");
    t.eq(createClutterMesh({ items: [], frames: new Map() }, atlas), null, "沒有小物＝不建網格");
    layer.dispose();
  },
};
