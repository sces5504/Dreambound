// HD-2D 的覆蓋層（issue #37）：血條、傷害數字、互動提示、頭上的記號畫在後製之後的一張 2D 畫布上，位置用純函式把 3D 的點投影到畫面。
// 驗的是對外行為：
//   1. 鏡頭的純函式：空中的點（立牌上的點）投影＝three.js 的投影；立牌上的點跟腳底同一個深度（往上 up 單位＝畫面上固定的距離）；
//   2. 經過真的畫面（假的後端）：覆蓋層的錨點＝對應立牌的頭頂／腳底投影到畫面的位置——鏡頭移動、縮放、震動時都一樣（不會漂）；
//   3. 傷害數字、互動提示、按住分解的進度圈、頭上記號的接口（其他票只加一筆就能疊在血條上面）。
// 房間一律從 tests/arena.mjs 搭；施工筆記 docs/hd2d/S7_OVERLAY.md。

import { DT, drainEvents } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { createRenderer } from "../src/render/renderer.js";
import { cameraPose, groundToScreen, pointToScreen, liftToScreen } from "../src/render/hd2d/camera.js";
import { PX } from "../src/render/ground.js";
import { HEAD_MARKS, WORLD_MARKS, SCREEN_MARKS } from "../src/render/hd2d/overlay_marks.js";
import { OVERLAY_W } from "../src/render/hd2d/overlay.js";
import { sharedContent, emptyRoom, advance, idle, foesOf } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { createRenderRig } from "./render_rig.mjs";

const content = sharedContent();
const ROOM = content.get("zone.duskhusk").params.roomPools.combat[0];
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const POSES = [{}, { zoom: 1.44 }, { shake: { x: 0.3, y: -0.2 } }, { aspect: 4 / 3, zoom: 0.8, shake: { x: -0.1, y: 0.4 } }];

/** 搭房間（英雄＋幾隻站著不動的敵人）＋新畫面；frame(events) 畫一幀、回傳場景描述。模擬不往前走：敵人一直是待機姿勢。 */
function stage({ enemies = [{ id: "enemy.slatepincer", dx: 3, dy: -1 }, { id: "enemy.mossbladder", dx: -3, dy: 1, miniBoss: true }] } = {}) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  const world = emptyRoom({ room: ROOM, encounter: "none", enemies });
  const backend = fakeBackend();
  const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
  view.setWorld(world);
  const foes = world.entities.filter((e) => e.type === "enemy");
  for (const e of foes) { e.spawning = false; e.moving = false; e.action = null; }
  const frame = (events = []) => { view.tickCamera(world); view.handleEvents(events, world); view.render(world, DT, "game"); return backend.last; };
  return { world, view, backend, foes, frame, done: () => fake.restore() };
}

/** 1.10 舊畫面量的「頭頂離腳下幾像素」（舊的 draw_world.js headTopOf：待機姿勢的精靈高度 × 放大）：獨立的答案。
 *  G 段（#50）刪舊畫面之前量好凍結在這裡（小頭目放大 1.2 倍）。 */
const HEAD_TOPS_1_10 = { "enemy.slatepincer": 30, "enemy.mossbladder": 36 };
/** 舊畫面量的「頭頂離腳下幾像素」（draw_world.js headTopOf：待機姿勢的精靈高度 × 放大）：獨立的答案。 */
function oldHeadTops(world, ids) {
  const rig = createRenderRig();
  rig.install();
  try {
    const r = createRenderer(rig.makeCanvas(), { assets: ASSETS_DEFAULT, content, box: true, post: rig.post });
    return new Map(ids.map((id) => [id, r.internals.draw.headTopOf(world.entities.find((e) => e.id === id))]));
  } finally { rig.restore(); }
}

const marks = (desc, mark) => desc.overlay.items.filter((i) => i.mark === mark);

export default {
  async "空中的點：純函式的投影＝three.js 的投影（縮放、震動、寬高比）"(t) {
    const THREE = await import("../src/vendor/three/three.module.min.js");
    const { applyPose } = await import("../src/render/hd2d/three_scene.js");
    for (const opts of POSES) {
      const pose = cameraPose({ focus: { x: 18, y: 11 }, aspect: 16 / 9, ...opts });
      const cam = new THREE.PerspectiveCamera();
      applyPose(cam, pose);
      for (const [x, h, y] of [[18, 0, 11], [18, 2.5, 11], [5, 1, 3], [30, 4, 19], [10, 0.3, 20]]) {
        const v = new THREE.Vector3(x, h, y).project(cam);
        const p = pointToScreen(pose, x, h, y);
        t.ok(near((v.x + 1) / 2, p.nx, 1e-5) && near((1 - v.y) / 2, p.ny, 1e-5), `${JSON.stringify(opts)} (${x}, ${h}, ${y})：three ${v.x},${v.y} vs ${JSON.stringify(p)}`);
      }
      const g = groundToScreen(pose, 7, 9), q = pointToScreen(pose, 7, 0, 9);
      t.ok(g.nx === q.nx && g.ny === q.ny, "地面點＝高度 0 的空中點");
    }
  },

  "立牌上的點：跟腳底同一直排、往上 up 單位＝畫面上 up ÷（2 × 腳底深度 × tan 半視野）": (t) => {
    for (const opts of POSES) {
      const pose = cameraPose({ focus: { x: 18, y: 11 }, aspect: 16 / 9, ...opts });
      for (const [x, y, up] of [[18, 11, 2], [6, 4, 1.25], [29, 18, 3.5]]) {
        const foot = groundToScreen(pose, x, y), head = liftToScreen(pose, x, y, up);
        const depth = (x - pose.eye[0]) * pose.forward[0] - pose.eye[1] * pose.forward[1] + (y - pose.eye[2]) * pose.forward[2];
        t.ok(near(head.nx, foot.nx, 1e-9), `${JSON.stringify(opts)}：頭頂跟腳底在同一直排`);
        t.ok(near(foot.ny - head.ny, up / (2 * depth * pose.tanY), 1e-9), `${JSON.stringify(opts)} up ${up}：畫面上的高度 ${foot.ny - head.ny}`);
      }
    }
  },

  "血條的錨點＝敵人頭頂（舊畫面量的頭頂高度）沿著立牌投影到畫面：鏡頭移動、縮放、震動都不漂": (t) => {
    const s = stage();
    try {
      for (const e of s.foes) e.hp = Math.round(e.maxHp / 2);
      const live = oldHeadTops(s.world, s.foes.map((e) => e.id));
      for (const e of s.foes) t.eq(live.get(e.id), HEAD_TOPS_1_10[e.contentId], `${e.contentId}：舊畫面跟凍結的頭頂高度一樣`);
      const heads = new Map(s.foes.map((e) => [e.id, HEAD_TOPS_1_10[e.contentId]]));
      const check = (label, desc) => {
        for (const e of s.foes) {
          const bar = marks(desc, "hp").find((i) => i.id === e.id);
          t.ok(bar, `${label}：${e.contentId} 受傷了要有血條`);
          if (!bar) continue;
          const want = liftToScreen(desc.camera, e.x, e.y, heads.get(e.id) / PX); // 畫出來的鏡頭（含震動、縮放）
          t.ok(near(bar.s.nx, want.nx, 1e-9) && near(bar.s.ny, want.ny, 1e-9), `${label}：${e.contentId} 血條 ${JSON.stringify(bar.s)}，頭頂 ${JSON.stringify(want)}`);
          const card = desc.billboards.find((b) => b.id === e.id);
          const foot = groundToScreen(desc.camera, card.foot.x, card.foot.y);
          t.ok(near(bar.s.nx, foot.nx, 1e-9), `${label}：血條跟立牌的腳底在同一直排`);
        }
      };
      check("一開始", s.frame());
      s.view.camera.focus = { x: s.view.camera.focus.x + 4, y: s.view.camera.focus.y - 3 };
      check("鏡頭移動", s.frame());
      s.frame([{ kind: "camera.cue", focus: "hero", zoom: 1.5, seconds: 5, shape: "hold" }]);
      for (let i = 0; i < 40; i++) s.frame();
      const zoomed = s.frame();
      t.ok(zoomed.camera.zoom > 1.3, `推鏡要真的拉近（${zoomed.camera.zoom}）`);
      check("推鏡拉近", zoomed);
      s.view.camera.shake = 1;
      const shaken = s.frame();
      t.ok(shaken.camera.eye[0] !== s.view.camera.focus.x, "震動要真的讓畫出來的鏡頭偏掉");
      check("震動", shaken);
    } finally { s.done(); }
  },

  "血條只畫受傷、出生完、不是首領的敵人（同 1.10）": (t) => {
    const s = stage();
    try {
      const [a, b] = s.foes;
      t.eq(marks(s.frame(), "hp").length, 0, "滿血不畫");
      a.hp -= 1;
      t.eq(marks(s.frame(), "hp").map((i) => i.id), [a.id], "受傷的那隻才有");
      b.hp -= 1; b.spawning = true;
      t.eq(marks(s.frame(), "hp").map((i) => i.id), [a.id], "出生中的不畫");
      b.spawning = false; b.boss = true;
      t.eq(marks(s.frame(), "hp").map((i) => i.id), [a.id], "首領不畫（首領血條在介面 hud.js）");
    } finally { s.done(); }
  },
  "傷害數字：命中事件 → 打中那一點的數字，0.7 秒（暴擊 0.95 秒）後消失；顏色照 1.10": (t) => {
    const s = stage();
    try {
      const [a] = s.foes, h = s.world.hero;
      const hit = (extra) => ({ kind: "hit", targetId: a.id, sourceId: h.id, amount: 12, absorbed: 0, crit: false, dmgType: "physical", x: a.x, y: a.y - 0.4, dir: 0, heavy: false, tag: "basic", targetTeam: "enemy", element: null, slot: "basic", dot: false, ...extra });
      let desc = s.frame([hit(), hit({ amount: 30, crit: true, x: a.x + 1 }), hit({ amount: 5, targetId: h.id, targetTeam: "hero", x: h.x, y: h.y }), { kind: "heal", targetId: h.id, amount: 8, x: h.x, y: h.y, reason: "test" }]);
      t.eq(marks(desc, "number").map((n) => [n.text, n.color]), [["12", "#ffffff"], ["30!", "#ffd75a"], ["5", "#ff6a5a"], ["8", "#8dff9a"]], "數字與顏色");
      const first = marks(desc, "number")[0];
      t.ok(first.at.y === a.y - 0.4 && first.at.up === 0, "數字釘在打中的那一點（地面）");
      const want = groundToScreen(desc.camera, first.at.x, first.at.y);
      t.ok(near(first.s.nx, want.nx, 1e-9) && near(first.s.ny, want.ny, 1e-9), "數字的位置＝打中那一點投影到畫面（畫出來的鏡頭）");
      for (let i = 0; i < 40; i++) desc = s.frame(); // 0.68 秒
      t.eq(marks(desc, "number").length, 4, "0.68 秒時都還在");
      for (let i = 0; i < 3; i++) desc = s.frame(); // 0.73 秒
      t.eq(marks(desc, "number").map((n) => n.text), ["30!"], "過了 0.7 秒只剩暴擊");
      for (let i = 0; i < 14; i++) desc = s.frame(); // 0.96 秒
      t.eq(marks(desc, "number").length, 0, "暴擊 0.95 秒後也消失");
    } finally { s.done(); }
  },

  "覆蓋層每次一樣：同一段真的戰鬥跑兩次，傷害數字（含往旁邊飄的速度）一模一樣": (t) => {
    const run = () => {
      const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
      try {
        const world = emptyRoom({ room: ROOM, seed: 4101, heroId: "hero.verdedge", encounter: "none", enemies: [{ id: "enemy.buttonback", dx: 1.2, dy: 0 }, { id: "enemy.slatepincer", dx: 0, dy: -1.2 }] });
        const backend = fakeBackend();
        const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
        view.setWorld(world);
        const out = [];
        for (let i = 0; i < 120; i++) {
          const foe = foesOf(world)[0];
          advance(world, 1, idle(foe ? { ax: foe.x, ay: foe.y, attack: true } : {}));
          view.tickCamera(world); view.handleEvents(drainEvents(world), world); view.render(world, DT, "game");
          out.push(JSON.stringify(marks(backend.last, "number")));
        }
        return out;
      } finally { fake.restore(); }
    };
    const a = run(), b = run();
    t.ok(a.some((f) => f !== "[]"), "普攻要真的打出數字");
    t.eq(b, a, "兩次跑出來一樣");
  },

  "互動提示：可以按 F 的東西腳下有光圈（地面上）、頭上有小菱形（立牌高度）；站在旁邊淡一點；按住分解有進度圈": (t) => {
    const s = stage({ enemies: [] });
    try {
      const h = s.world.hero;
      s.world.loot.props = [{ kind: "well", x: h.x + 5, y: h.y, uid: 1 }, { kind: "guidance", x: h.x + 1, y: h.y, uid: 2 }, { kind: "well", x: h.x - 4, y: h.y, uid: 3, used: true }];
      s.view.setHoldMarker({ x: h.x + 1, y: h.y, p: 0.4 });
      const desc = s.frame();
      t.eq(marks(desc, "halo").map((m) => m.at.x), [h.x + 5, h.x + 1], "用過的不畫");
      const dia = marks(desc, "diamond");
      t.eq(dia.map((m) => [m.at.x, m.at.up, m.a]), [[h.x + 5, 30 / PX, 0.95], [h.x + 1, 30 / PX, 0.35]], "頭上 30 像素；站在旁邊的淡");
      const want = liftToScreen(desc.camera, h.x + 5, h.y, 30 / PX);
      t.ok(near(dia[0].s.nx, want.nx, 1e-9) && near(dia[0].s.ny, want.ny, 1e-9), "小菱形的位置＝沿著立牌往上 30 像素投影到畫面");
      t.eq(marks(desc, "hold").map((m) => [m.at.x, m.p]), [[h.x + 1, 0.4]], "按住分解的進度圈");
      s.view.setHoldMarker(null);
      t.eq(marks(s.frame(), "hold").length, 0, "放開就不畫");
    } finally { s.done(); }
  },

  "頭上記號的接口：表裡多一筆就疊在血條上面（不改覆蓋層的程式）": (t) => {
    const extra = { key: "test.mark", of: (e) => (e.miniBoss ? { room: 4, label: "x" } : null), paint() {} };
    HEAD_MARKS.push(extra);
    const s = stage();
    try {
      for (const e of s.foes) e.hp -= 1;
      const desc = s.frame();
      const boss = s.foes.find((e) => e.miniBoss), other = s.foes.find((e) => !e.miniBoss);
      const mine = desc.overlay.items.filter((i) => i.id === boss.id);
      // #38 起小頭目頭上有特技名稱（佔 12 像素，marks_special.js 在模組載入時加進表裡）：新的那一筆接在它上面
      t.eq(mine.map((i) => [i.mark, i.slot]), [["hp", 0], ["minibossName", 6], ["test.mark", 18]], "血條佔 6 像素、特技名稱 12 像素，新的那一筆從上面開始");
      const added = mine.find((i) => i.mark === "test.mark");
      t.ok(added.label === "x" && near(added.s.ny, mine[0].s.ny, 1e-12), "資料原樣帶出、錨點同一個頭頂");
      t.eq(desc.overlay.items.filter((i) => i.id === other.id).map((i) => i.mark), ["hp"], "of 回傳 null 的不畫");
    } finally { s.done(); HEAD_MARKS.splice(HEAD_MARKS.indexOf(extra), 1); }
  },

  "接口：三張表各加一筆（其他票的做法），收得到、也真的畫出來": (t) => {
    const painted = [];
    const added = [
      [HEAD_MARKS, { key: "test.head", of: () => ({ room: 3 }), paint: () => painted.push("head") }],
      [WORLD_MARKS, { key: "test.world", order: 45, collect: (world) => [{ at: { x: world.hero.x, y: world.hero.y, up: 1 } }], paint: () => painted.push("world") }],
      [SCREEN_MARKS, { key: "test.screen", collect: () => [{ note: 1 }], paint: () => painted.push("screen") }],
    ];
    for (const [table, entry] of added) table.push(entry);
    const s = stage();
    try {
      s.foes[0].hp -= 1;
      const desc = s.frame();
      t.eq(["test.head", "test.world", "test.screen"].map((k) => desc.overlay.items.some((i) => i.mark === k)), [true, true, true], "三筆都收進場景描述");
      const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
      s.view.overlay.paint(ctx, desc.overlay, { W: OVERLAY_W, H: 349, pose: desc.camera });
      t.eq(painted.sort(), ["head", "head", "screen", "world"], "三筆都畫了（頭上記號每隻敵人一次）");
    } finally { s.done(); for (const [table, entry] of added) table.splice(table.indexOf(entry), 1); }
  },

  "畫到畫布：每一種記號都畫得出來；血條畫在投影的位置（覆蓋層像素）": (t) => {
    const s = stage();
    try {
      const h = s.world.hero;
      for (const e of s.foes) e.hp -= 3;
      s.foes[0].marks = { guardedge: { pips: 2 } };
      s.world.loot.props = [{ kind: "well", x: h.x + 5, y: h.y, uid: 1 }];
      s.view.setHoldMarker({ x: h.x, y: h.y, p: 0.5 });
      const desc = s.frame([{ kind: "parry", x: h.x, y: h.y }, { kind: "room.clear", boss: false }, { kind: "boss.mark", targetId: h.id, seconds: 1 }, { kind: "heal", targetId: h.id, amount: 3, x: h.x, y: h.y, reason: "test" }]);
      t.eq([...new Set(desc.overlay.items.map((i) => i.mark))].sort(), ["banner", "diamond", "guardedge", "halo", "hold", "hp", "minibossName", "number", "reticle", "text"], "這一幀出現的記號（小頭目的特技名稱：#38）");
      const calls = [];
      const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...args) => calls.push([k, ...args])), set: (o, k, v) => { o[k] = v; return true; } });
      const W = OVERLAY_W, H = Math.round(W / (1280 / 720));
      s.view.overlay.paint(ctx, desc.overlay, { W, H, pose: desc.camera, k: 2 });
      const bar = marks(desc, "hp")[0];
      const bx = bar.s.nx * W, by = bar.s.ny * H - 5;
      const rects = calls.filter((c) => c[0] === "fillRect");
      t.ok(rects.some(([, x, y, w]) => Math.abs(x + w / 2 - bx) < 1 && Math.abs(y + 1 - by) < 1), `血條的外框畫在 (${bx.toFixed(1)}, ${by.toFixed(1)}) 附近`);
      t.ok(calls.some((c) => c[0] === "fillText" && c[1] === "清除"), "橫幅");
      t.ok(calls.some((c) => c[0] === "arc"), "準星／進度圈");
    } finally { s.done(); }
  },
};
