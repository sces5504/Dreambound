// HD-2D 畫面（issue #30）的對外行為：經過真的畫面（src/render/hd2d/view.js，只把 three.js 那一層換成假的）。
//   1. 滑鼠指到的地面點就是送進模擬的瞄準點（真的 createInput、真的模擬）；
//   2. 鏡頭震動時瞄準不跟著抖（跟 1.10 一樣：瞄準與名牌用不含震動的鏡頭），畫出來的鏡頭有震動；
//   3. 畫出來的鏡頭（交給 three.js 的）把英雄放在畫面上 worldToScreen 說的位置；three.js 的鏡頭投影跟純函式一致；
//   4. 建立畫面的介面：?view=hd2d 拿到新畫面，其他拿到舊畫面；兩者對外的函式一樣。
// 房間一律從 tests/arena.mjs 搭（暮穗林原版房間 room.spec_0156）。

import { DT } from "../src/sim/world.js";
import { aimAngle } from "../src/sim/hero.js";
import { quantize } from "../src/sim/geometry.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createInput } from "../src/input/input.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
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

  async "建立畫面：?view=hd2d 拿到新畫面、其他拿到舊畫面；對外的函式一樣"(t) {
    const { viewKind } = await import("../src/render/create_view.js");
    t.eq(viewKind("hd2d"), "hd2d");
    t.eq(viewKind(null), "2d");
    t.eq(viewKind("bogus"), "2d");
    t.eq(viewKind("hd2d", { box: true }), "2d", "小框預覽（圖鑑、大廳）到 #48 之前都用舊畫面");
    const { view, fake } = setup({ ticks: 1 });
    try {
      for (const k of ["setWorld", "render", "update", "drawFrame", "handleEvents", "screenToWorld", "worldToScreen", "resize", "tickCamera", "setShakeScale", "setHoldMarker", "setAssets", "preloadAllFx", "setFollow"]) t.ok(typeof view[k] === "function", `新畫面少了 ${k}`);
      for (const k of ["size", "camera", "fxReady"]) t.ok(k in view, `新畫面少了 ${k}`);
    } finally { fake.restore(); }
  },
};
