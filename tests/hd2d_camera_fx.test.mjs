// HD-2D 畫面（issue #47）的鏡頭回饋：經過真的畫面（src/render/hd2d/view.js，只把 three.js 那一層換成假的），用真的事件。
//   1. 事件讓鏡頭震動（跟 1.10 同一份事件對應 event_fx.js）；強度跟著玩家設定（輕／正常／重）；隊友造成的只留一點點、首領的照常；
//   2. 震動的大小換算：震動值 1、設定「正常」時，焦點在畫面上最多偏 1.10 的 5 像素（620 寬的內部畫面）——左右、上下都一樣（透視造成的差 < 0.03 像素）；
//   3. 暴擊的畫面推近（zoomKick）只進畫出來的鏡頭；瞄準不含震動與推近、含運鏡的縮放（#30 的決定）；
//   4. 推鏡（camera.cue）、電影黑邊、略過過場；
//   5. 每一種事件交給新畫面都不會出錯（事件樣本 tests/event_snapshots/samples.json）。
// 首領登場的鏡頭對到首領：tests/boss_intro_camera.test.mjs（新畫面的版本也在那裡）。房間一律從 tests/arena.mjs 搭。

import { readFileSync } from "node:fs";
import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { groundToScreen } from "../src/render/hd2d/camera.js";
import { MATE_FEEDBACK } from "../src/render/mate_feedback.js";
import { sharedContent, emptyRoom, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();
const ROOM = content.get("zone.duskhusk").params.roomPools.combat[0];
const ASPECT = 16 / 9;

/** 搭房間＋新畫面（16:9），走 n 個 tick 讓鏡頭停穩。 */
function setup({ ticks = 40 } = {}) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  const world = emptyRoom({ room: ROOM, encounter: "none" });
  const backend = fakeBackend();
  const canvas = new FakeCanvas({ width: 1280, height: 720 });
  const view = createHd2dView(canvas, { assets: ASSETS_DEFAULT, content, backend });
  view.setWorld(world);
  for (let i = 0; i < ticks; i++) { advance(world, 1, idle()); view.tickCamera(world); view.render(world, DT, "game"); }
  return { world, view, backend, canvas, fake };
}

/** 焦點那一點在畫出來的鏡頭裡的位置（換成 1.10 的像素：620 寬、高＝620÷寬高比）。 */
const focusPx = (view, cam) => { const f = view.camera.focus, p = groundToScreen(cam, f.x, f.y); return { x: p.nx * 620, y: p.ny * (620 / ASPECT) }; };

/** 震動值固定在 shake、設定倍率 scale：掃過 10 秒的畫面時間，焦點偏離畫面中心最多幾像素（左右、上下分開）。offsets＝每個時間點的位移（比倍率用）。 */
function shakeSweep(view, { shake = 1, scale = 1 } = {}) {
  const rig = view.camera, saved = { shake: rig.shake, scale: rig.shakeScale, time: rig.time };
  let mx = 0, my = 0;
  const offsets = [];
  rig.shakeScale = scale;
  for (let t = 0; t < 10; t += 0.002) {
    rig.time = t; rig.shake = shake;
    const p = focusPx(view, rig.drawPose());
    const d = { x: p.x - 310, y: p.y - 620 / ASPECT / 2 };
    offsets.push(d);
    mx = Math.max(mx, Math.abs(d.x)); my = Math.max(my, Math.abs(d.y));
  }
  Object.assign(rig, { shake: saved.shake, shakeScale: saved.scale, time: saved.time });
  return { mx, my, offsets };
}

/** 震動歸零 → 事件交給畫面 → 畫一幀（不推進時間、不衰減）→ 鏡頭上的震動值。事件的震動先記在特效那一層（fx_layer.js 的 rc），更新步驟抄給鏡頭。 */
function eventShake(view, world, events, who = null) {
  view.camera.shake = 0; view.feedback.cam.shake = 0;
  view.handleEvents(events, world, who);
  view.render(world, 0, "game");
  return view.camera.shake;
}

const roar = (world) => ({ kind: "boss.roar", x: world.hero.x, y: world.hero.y - 3, entityId: 999 });

export default {
  "事件讓畫出來的鏡頭震動（首領吼叫：跟 1.10 一樣加 0.6）；瞄準的地面點不動": (t) => {
    const { world, view, backend, fake } = setup();
    try {
      const aim0 = view.screenToWorld(500, 300);
      t.eq(view.camera.shake, 0, "沒有事件時不震");
      const v = eventShake(view, world, [roar(world)]);
      t.ok(Math.abs(v - 0.6) < 1e-9, `吼叫之後震動值 0.6（只有一份事件對應：加兩次會變 1.2），實際 ${v}`);
      view.render(world, 1 / 60, "game");
      const p = focusPx(view, backend.last.camera);
      t.ok(Math.hypot(p.x - 310, p.y - 620 / ASPECT / 2) > 0.05, `畫出來的鏡頭應該在震：${JSON.stringify(p)}`);
      const aim1 = view.screenToWorld(500, 300);
      t.eq([aim1.x, aim1.y], [aim0.x, aim0.y], "震動中同一個滑鼠位置瞄到的地面點不變");
    } finally { fake.restore(); }
  },

  "震動的大小跟 1.10 一樣：震動值 1、設定正常時焦點最多偏 5 像素（620 寬的畫面），左右、上下都一樣": (t) => {
    const { view, fake } = setup();
    try {
      const { mx, my } = shakeSweep(view);
      // 透視：上下震的時候焦點離鏡頭遠近差一點點，位移跟著差不到 0.03 像素（1.10 的一像素的三十分之一）
      t.ok(mx > 4.8 && mx < 5.03, `左右最多 5 像素，實際 ${mx}`);
      t.ok(my > 4.8 && my < 5.03, `上下最多 5 像素（地面前後被壓扁的部分補回來），實際 ${my}`);
      const half = shakeSweep(view, { shake: 0.5 });
      t.ok(Math.abs(half.mx - mx / 4) < 0.01, `位移跟震動值的平方成正比（同 1.10）：0.5 → ${half.mx}`);
    } finally { fake.restore(); }
  },

  "震動強度跟著玩家設定（輕 0.4、正常 1、重 1.6；src/ui/settings.js）": (t) => {
    const { view, fake } = setup();
    try {
      const base = shakeSweep(view).offsets;
      for (const k of [0.4, 1.6]) {
        view.setShakeScale(k);
        const got = shakeSweep(view, { scale: view.camera.shakeScale }).offsets;
        const worst = Math.max(...got.map((d, i) => Math.hypot(d.x - base[i].x * k, d.y - base[i].y * k)));
        t.ok(worst < 0.03, `設定 ${k}：每個時間點的位移＝正常的 ${k} 倍（最大誤差 ${worst}）`);
      }
    } finally { fake.restore(); }
  },

  "多人：隊友造成的震動只留一點點；打到自己、首領的招式照常": (t) => {
    const { world, view, fake } = setup();
    try {
      const me = world.hero.id, mates = { localId: me, mate: true };
      const pulse = [{ kind: "enemy.roarPulse", x: 3, y: 3, entityId: 999 }];
      let v = eventShake(view, world, pulse, mates);
      t.ok(Math.abs(v - 0.3 * MATE_FEEDBACK) < 1e-9, `隊友那邊小怪的吼叫：只留 ${MATE_FEEDBACK}，實際 ${v}`);
      v = eventShake(view, world, [roar(world)], mates);
      t.ok(Math.abs(v - 0.6) < 1e-9, `首領的吼叫照常，實際 ${v}`);
      v = eventShake(view, world, pulse, { localId: me, mate: false });
      t.ok(Math.abs(v - 0.3) < 1e-9, `自己這一段的事件照常，實際 ${v}`);
    } finally { fake.restore(); }
  },

  "暴擊的畫面推近只進畫出來的鏡頭；瞄準不含震動與推近、含推鏡的縮放；來回換算不偏": (t) => {
    const { world, view, backend, fake } = setup();
    try {
      const sx = 820, sy = 260;
      const aim0 = view.screenToWorld(sx, sy);
      view.render(world, 0, "game");
      const w0 = backend.last.camera.tanX;
      view.feedback.juice.zoomKick = 0.035; // 暴擊（event_fx.js：最多 0.035）；更新步驟抄給鏡頭的 kick
      view.camera.shake = 1.2;
      view.render(world, 0, "game");
      t.ok(Math.abs(backend.last.camera.zoom - 1.035) < 1e-9, `畫出來的鏡頭推近 1.035，實際 ${backend.last.camera.zoom}`);
      t.ok(backend.last.camera.tanX < w0, "推近：看到的範圍變窄");
      const aim1 = view.screenToWorld(sx, sy);
      t.eq([aim1.x, aim1.y], [aim0.x, aim0.y], "震動＋推近中，同一個滑鼠位置瞄到的地面點不變");
      // 推鏡：運鏡的縮放進瞄準（#30 的決定），指哪裡打哪裡
      view.handleEvents([{ kind: "camera.cue", focus: "hero", zoom: 1.3, seconds: 2, shape: "hold" }], world);
      for (let i = 0; i < 60; i++) { advance(world, 1, idle()); view.tickCamera(world); view.render(world, DT, "game"); }
      t.ok(view.director.zoom > 1.25, `推鏡拉近到 1.3 附近，實際 ${view.director.zoom}`);
      const aim2 = view.screenToWorld(sx, sy);
      t.ok(Math.hypot(aim2.x - aim0.x, aim2.y - aim0.y) > 0.5, "推鏡時同一個滑鼠位置瞄到的點跟著縮放改變");
      for (const [x, y] of [[world.hero.x + 4, world.hero.y - 3], [world.hero.x - 6, world.hero.y + 2]]) {
        const s = view.worldToScreen(x, y), g = view.screenToWorld(s.x, s.y);
        t.ok(Math.hypot(g.x - x, g.y - y) < 1e-6, `推鏡＋震動＋推近中來回換算不偏：(${x}, ${y}) → (${g.x}, ${g.y})`);
      }
    } finally { fake.restore(); }
  },

  "每一種事件交給新畫面都不會出錯（事件樣本：整套測試觀察到的每個名稱一筆＋手寫的）": (t) => {
    const { world, view, fake } = setup();
    try {
      const file = JSON.parse(readFileSync(new URL("./event_snapshots/samples.json", import.meta.url), "utf8"));
      const samples = { ...file.synthetic, ...file.samples };
      const bad = [];
      for (const [name, ev] of Object.entries(samples)) {
        try { view.handleEvents([{ ...ev, kind: ev.kind ?? name }], world); view.render(world, 1 / 60, "game"); }
        catch (err) { bad.push(`${name}：${err.message}`); }
      }
      t.eq(bad, [], "出錯的事件");
      t.ok(Object.keys(samples).length > 150, `樣本夠多（${Object.keys(samples).length}）`);
    } finally { fake.restore(); }
  },
};
