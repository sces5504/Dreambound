// HD-2D 畫面（issue #30）的對外行為：經過真的畫面（src/render/hd2d/view.js，只把 three.js 那一層換成假的）。
//   1. 滑鼠指到的地面點就是送進模擬的瞄準點（真的 createInput、真的模擬）；
//   2. 鏡頭震動時瞄準不跟著抖（跟 1.10 一樣：瞄準與名牌用不含震動的鏡頭），畫出來的鏡頭有震動；
//   3. 畫出來的鏡頭（交給 three.js 的）把英雄放在畫面上 worldToScreen 說的位置；three.js 的鏡頭投影跟純函式一致；
//   4. 建立畫面的介面：只有一套（HD-2D），對外的函式都在。
// 房間一律從 tests/arena.mjs 搭（暮穗林原版房間 room.spec_0156）。

import { DT } from "../src/sim/world.js";
import { aimAngle } from "../src/sim/hero.js";
import { quantize } from "../src/sim/geometry.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createInput } from "../src/input/input.js";
import { createHd2dView, ATLAS_KEEP_PAGES } from "../src/render/hd2d/view.js";
import { cameraPose, groundToScreen } from "../src/render/hd2d/camera.js";
import { sharedContent, emptyRoom, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow, mouse } from "./hd2d_rig.mjs";

const content = sharedContent();
const ROOM = content.get("zone.duskhusk").params.roomPools.combat[0];

/** 搭房間＋新畫面，走 n 個 tick（每 tick：模擬一步 → 鏡頭跟一下 → 畫一幀，跟 main.js 一樣）。 */
function setup({ ticks = 30, canvas = new FakeCanvas({ left: 37, top: 12, width: 1024, height: 768 }) } = {}) {
  const fake = installFakeWindow({ innerWidth: 1061, innerHeight: 780 });
  const world = emptyRoom({ room: ROOM, encounter: "none" });
  const backend = fakeBackend();
  const view = createHd2dView(canvas, { assets: ASSETS_DEFAULT, content, backend });
  view.setWorld(world);
  for (let i = 0; i < ticks; i++) { advance(world, 1, idle({ mx: i < 20 ? 1 : 0 })); view.tickCamera(world); view.render(world, DT, "game"); }
  return { world, view, backend, canvas, fake };
}

const near = (a, b, eps) => Math.abs(a - b) <= eps;

export default {
  "長時間遊玩（#49）：進另一間房時貼圖集已經 ATLAS_KEEP_PAGES 頁就清掉重畫；同一間房不清；清完這間房的景物與角色照樣畫得出來": (t) => {
    const fake = installFakeWindow();
    try {
      const backend = fakeBackend();
      const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend });
      const big = (k) => view.atlas.cell(`test:big|${k}`, () => ({ buf: { w: 1500, h: 1500, data: new Uint32Array(1500 * 1500) }, ax: 0, ay: 0 })); // 一格佔一整頁
      const roomA = emptyRoom({ room: ROOM, seed: 11, encounter: "none" }), roomB = emptyRoom({ room: ROOM, seed: 12, encounter: "none" });
      view.setWorld(roomA); view.render(roomA, DT, "game");
      for (let i = 0; i < ATLAS_KEEP_PAGES; i++) big(i);
      t.ok(view.atlas.pages.length >= ATLAS_KEEP_PAGES, `塞滿之後 ${view.atlas.pages.length} 頁`);
      const gen = view.atlas.generation;
      view.setWorld(roomA); // 同一間房：不清
      t.ok(view.atlas.generation === gen && view.atlas.peek("test:big|0"), "同一間房重設世界不清貼圖集");
      view.setWorld(roomB); view.render(roomB, DT, "game");
      t.ok(view.atlas.generation === gen + 1 && !view.atlas.peek("test:big|0"), "換房時清掉了");
      t.ok(view.atlas.pages.length < ATLAS_KEEP_PAGES, `清完、畫完這間房剩 ${view.atlas.pages.length} 頁`);
      const d = backend.last;
      const lost = [...d.billboards, ...d.scenery.trees].filter((b) => !view.atlas.peek(b.frame));
      t.ok(d.scenery.trees.length > 0 && d.billboards.length > 0 && !lost.length, `立牌 ${d.billboards.length}、景物 ${d.scenery.trees.length} 個，找不到格的 ${lost.length} 個`);
    } finally { fake.restore(); }
  },

  "小框預覽（圖鑑、大廳；#48）：大小跟著畫布元素不是視窗、three.js 不改畫布的 CSS、拉近": (t) => {
    const fake = installFakeWindow({ innerWidth: 1600, innerHeight: 900, devicePixelRatio: 2 });
    try {
      const canvas = Object.assign(new FakeCanvas({ left: 300, top: 200, width: 760, height: 428 }), { clientWidth: 760, clientHeight: 428 });
      const backend = fakeBackend(), world = emptyRoom({ room: ROOM, encounter: "none" });
      const view = createHd2dView(canvas, { assets: ASSETS_DEFAULT, content, backend, box: true });
      view.setWorld(world);
      for (let i = 0; i < 3; i++) { view.tickCamera(world); view.render(world, DT, "preview"); }
      const sz = backend.sizes.at(-1);
      t.ok(sz.width === 760 && sz.height === 428 && sz.keepStyle === true, `交給後端的大小 ${JSON.stringify(sz)}`);
      t.ok(near(sz.pixelRatio, 1240 / 760, 1e-9), `內部解析度最寬 1240（dpr 2 的 760 寬框不畫 1520）：pixelRatio ${sz.pixelRatio}`);
      const pose = backend.last.camera, main = cameraPose({ focus: { x: 0, y: 0 }, aspect: 760 / 428 });
      t.ok(pose.dist < main.dist * 0.6, `小框拉近：鏡頭距離 ${pose.dist.toFixed(2)}（主畫面同樣比例 ${main.dist.toFixed(2)}）`);
      canvas.clientWidth = 400; canvas.clientHeight = 250; // 框變小（換到大廳的小框）：下一幀跟著改
      view.render(world, DT, "preview");
      t.ok(backend.sizes.at(-1).width === 400 && backend.sizes.at(-1).height === 250, `框變小之後 ${JSON.stringify(backend.sizes.at(-1))}`);
    } finally { fake.restore(); }
  },

  "滑鼠指到的地面點＝送進模擬的瞄準點（真的輸入、真的模擬）": (t) => {
    const { world, view, canvas, fake } = setup();
    try {
      const input = createInput(canvas, (x, y) => view.screenToWorld(x, y));
      const h = world.hero;
      const Q = (v) => quantize(v, 1 / 16);
      for (const [dx, dy] of [[3.3, -2.7], [-6.1, 4.2], [0.4, 7.9], [12.2, -6.6]]) {
        const G = { x: Q(h.x + dx), y: Q(h.y + dy) }; // 剛好在 1/16 的格點上：瞄準量化後應該一模一樣
        const s = view.worldToScreen(G.x, G.y);
        t.ok(s.x > s.left && s.x < s.right && s.y > s.top && s.y < s.bottom, `目標點應該在畫面裡：${JSON.stringify(s)}`);
        mouse(fake.win, "mousemove", s.x, s.y);
        advance(world, 1, input.command());
        t.eq([h.input.ax, h.input.ay], [G.x, G.y], "送進模擬的瞄準點＝滑鼠指的地面點");
        const want = Math.atan2(G.y - h.y, G.x - h.x);
        t.ok(Math.abs(Math.atan2(Math.sin(aimAngle(h) - want), Math.cos(aimAngle(h) - want))) < 0.03, `瞄準方向 ${aimAngle(h)}，應該是 ${want}`);
      }
    } finally { fake.restore(); }
  },

  "螢幕 → 地面 → 螢幕：畫面四角與邊緣都不偏（含畫布不在視窗左上角）": (t) => {
    const { view, canvas, fake } = setup();
    try {
      const r = canvas.getBoundingClientRect();
      for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) {
        const cx = r.left + fx * r.width, cy = r.top + fy * r.height;
        const g = view.screenToWorld(cx, cy);
        const s = view.worldToScreen(g.x, g.y);
        t.ok(near(s.x, cx, 1e-6) && near(s.y, cy, 1e-6), `(${cx}, ${cy}) → ${JSON.stringify(g)} → (${s.x}, ${s.y})`);
      }
    } finally { fake.restore(); }
  },

  "鏡頭震動時瞄準不抖；畫出來的鏡頭有震動": (t) => {
    const { world, view, backend, fake } = setup();
    try {
      const h = world.hero;
      const s = view.worldToScreen(h.x + 4, h.y - 3);
      const before = view.screenToWorld(s.x, s.y);
      const steady = backend.last.camera;
      view.camera.shake = 1.2;
      view.render(world, DT, "game");
      view.render(world, DT, "game");
      const after = view.screenToWorld(s.x, s.y);
      t.eq(after, before, "震動中同一個滑鼠位置瞄到的地面點不變");
      const shaken = backend.last.camera;
      t.ok(Math.hypot(shaken.eye[0] - steady.eye[0], shaken.eye[2] - steady.eye[2]) > 0.05, `畫出來的鏡頭應該在震：${JSON.stringify(steady.eye)} → ${JSON.stringify(shaken.eye)}`);
    } finally { fake.restore(); }
  },

  "畫出來的鏡頭把英雄的腳放在 worldToScreen 說的位置（沒震動時）": (t) => {
    const { world, view, backend, canvas, fake } = setup();
    try {
      const h = world.hero, r = canvas.getBoundingClientRect();
      const s = view.worldToScreen(h.x, h.y);
      const p = groundToScreen(backend.last.camera, h.x, h.y);
      t.ok(near(r.left + p.nx * r.width, s.x, 1e-3) && near(r.top + p.ny * r.height, s.y, 1e-3), `${JSON.stringify(p)} vs ${JSON.stringify(s)}`);
      const hero = backend.last.billboards.find((b) => b.kind === "hero");
      t.ok(hero && near(hero.foot.x, h.x, 1e-3) && near(hero.foot.y, h.y, 1e-3), "英雄的立牌站在英雄的位置");
    } finally { fake.restore(); }
  },

  async "three.js 的鏡頭投影跟純函式一致（俯角、視野、縮放、震動都交給 three.js）"(t) {
    const THREE = await import("../src/vendor/three/three.module.min.js");
    const { applyPose } = await import("../src/render/hd2d/three_scene.js");
    for (const opts of [{}, { zoom: 1.3 }, { shake: { x: 0.3, y: -0.2 } }]) {
      const pose = cameraPose({ focus: { x: 18, y: 11 }, aspect: 16 / 9, ...opts });
      const cam = new THREE.PerspectiveCamera();
      applyPose(cam, pose);
      for (const [x, y] of [[18, 11], [5, 3], [30, 19], [10, 20]]) {
        const v = new THREE.Vector3(x, 0, y).project(cam);
        const p = groundToScreen(pose, x, y);
        t.ok(near((v.x + 1) / 2, p.nx, 1e-5) && near((1 - v.y) / 2, p.ny, 1e-5), `${JSON.stringify(opts)} (${x}, ${y})：three ${v.x},${v.y} vs ${JSON.stringify(p)}`);
      }
    }
  },

  async "建立畫面：只有一套（HD-2D；G 段刪了舊畫面與 ?view 參數）、要先載 three.js；對外的函式都在"(t) {
    const mod = await import("../src/render/create_view.js");
    t.eq(Object.keys(mod).sort(), ["createView", "loadView"], "建立畫面的入口只有 createView、loadView（沒有選哪一套的 viewKind）");
    let err = null;
    try { mod.createView({}, { assets: ASSETS_DEFAULT }); } catch (e) { err = e; }
    t.ok(err && /loadView/.test(err.message), "沒先 await loadView() 就建立會說要先載");
    const { view, fake } = setup({ ticks: 1 });
    try {
      for (const k of ["setWorld", "render", "update", "drawFrame", "handleEvents", "screenToWorld", "worldToScreen", "resize", "tickCamera", "setShakeScale", "setHoldMarker", "setAssets", "preloadAllFx", "setFollow"]) t.ok(typeof view[k] === "function", `新畫面少了 ${k}`);
      for (const k of ["size", "camera", "fxReady"]) t.ok(k in view, `新畫面少了 ${k}`);
    } finally { fake.restore(); }
  },
};
