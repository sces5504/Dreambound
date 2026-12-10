// HD-2D 的預警（issue #33）：新畫面的場景描述裡，預警的形狀＝模擬真正的判定形狀（沒有舊畫面假斜視的壓扁），
// 進度與消失的時機跟舊畫面一樣，蓄力記憶的放出範圍預覽＝放開時真正的判定。
// 看的是對外的接縫：真的模擬（tests/arena.mjs 搭房間）→ 事件 → 真的新畫面（src/render/hd2d/view.js＋假的後端）→ 場景描述的 telegraphs。
// 施工筆記：docs/hd2d/S5_TELEGRAPHS.md。

import { DT, drainEvents, stepWorld } from "../src/sim/world.js";
import { spawnArea, shapeHits } from "../src/sim/areas.js";
import { warnRing } from "../src/sim/batches/zone_special_erebos_kit.js"; // 環形的預警（模擬沒有環形，用一圈矩形拼）
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { shapeOutline, telegraphMesh } from "../src/render/hd2d/telegraph_mesh.js";
import { createRenderer } from "../src/render/renderer.js";
import { autopilot } from "../src/bot/autopilot.js";
import { withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { createRenderRig } from "./render_rig.mjs";
import { frozen1_10, write1_10 } from "./hd2d_1_10.mjs";
import { sharedContent, emptyRoom, bossArena, idle, startingGear, placeEnemy } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();

/** 新畫面接上一個世界；step(input) 走一個 tick（模擬 → 事件 → 畫面），回傳那一幀的場景描述。 */
function hd2d(world) {
  const fake = installFakeWindow();
  const backend = fakeBackend();
  const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend });
  view.setWorld(world);
  const frame = () => { view.tickCamera(world); view.handleEvents(drainEvents(world), world); view.render(world, DT, "game"); return backend.last; };
  return {
    view, frame,
    step(input = idle()) { stepWorld(world, input); return frame(); },
    done: () => fake.restore(),
  };
}

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/** 四種形狀各一個（數字直接寫死；扇形朝南、矩形斜放，上下顛倒或左右鏡像都會被抓到）。 */
function literalShapes(x, y) {
  return [
    { kind: "circle", x: x + 3, y: y - 2, r: 2.5 },
    { kind: "arc", x: x - 1, y: y + 1, r: 4, dir: Math.PI / 2, halfArc: 0.6 },
    { kind: "arc", x: x + 2, y: y + 2, r: 3, dir: -2.2, halfArc: 1.9 }, // 超過半圈的扇形
    { kind: "rect", x: x + 1, y: y + 3, dir: 0.3, offset: 2, length: 4, width: 1.5 },
    { kind: "ellipse", x: x - 4, y: y - 3, r: 3, rx: 3, ry: 1.5 },
  ];
}

/** 外框上的每一點：往裡推一點點在判定裡、往外推一點點在判定外（用模擬自己的 shapeHits，目標半徑幾乎是 0）。扇形的頂點（圓心）不算。 */
function outlineMatchesHit(t, shape) {
  const { ring, center } = shapeOutline(shape);
  let checked = 0;
  for (const [px, py] of ring) {
    const dx = px - center[0], dy = py - center[1], d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    const e = 0.02;
    const inside = shapeHits(shape, px - (dx / d) * e, py - (dy / d) * e, 1e-6);
    const outside = shapeHits(shape, px + (dx / d) * e, py + (dy / d) * e, 1e-6);
    t.ok(inside && !outside, `${shape.kind}：外框上的點 (${px.toFixed(2)}, ${py.toFixed(2)}) 應該剛好在判定的邊上（裡 ${inside}、外 ${outside}）`);
    checked++;
  }
  t.ok(checked >= 4, `${shape.kind}：外框有點`);
}

export default {
  "敵人的範圍預警：圓、扇、矩形、橢圓的形狀原樣進場景描述（數字照模擬的判定，不壓扁）"(t) {
    const world = emptyRoom({ encounter: "none" });
    const h = world.hero, x = h.x, y = h.y;
    const literal = literalShapes(x, y);
    const ids = literal.map((shape) => spawnArea(world, { team: "enemy", shape, delay: 1, damage: 0, style: "boss" }).id);
    const v = hd2d(world);
    try {
      const d = v.frame();
      t.ok(Array.isArray(d.telegraphs), "場景描述有 telegraphs");
      for (let i = 0; i < literal.length; i++) {
        const tele = d.telegraphs.find((x) => x.id === ids[i]);
        t.ok(tele, `${literal[i].kind}：有預警`);
        t.eq(tele.shape, literal[i], `${literal[i].kind}：形狀＝判定`);
        t.eq(tele.style, "boss");
      }
    } finally { v.done(); }
  },

  "貼地的網格＝判定：外框剛好在判定的邊上，底色的每個三角形都在判定裡，放在地面 (x, 高度, y)"(t) {
    for (const shape of literalShapes(10, 10)) {
      outlineMatchesHit(t, shape);
      const mesh = telegraphMesh([{ id: 1, source: "area", shape, style: "danger", p: 1, fill: [255, 0, 0, 0.2], inner: null, edge: [255, 255, 255, 0.8], edgeWidth: 1 / 16, flash: 0 }]);
      const pos = mesh.fill.positions;
      t.ok(pos.length >= 9 && pos.length % 9 === 0, `${shape.kind}：底色有三角形`);
      t.eq(mesh.fill.colors.length / 4, pos.length / 3, "每個頂點一個顏色");
      for (let i = 0; i < pos.length; i += 9) {
        const cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
        const area = Math.abs((pos[i + 3] - pos[i]) * (pos[i + 8] - pos[i + 2]) - (pos[i + 6] - pos[i]) * (pos[i + 5] - pos[i + 2]));
        if (area < 1e-9) continue; // 退化的三角形（扇形頂點）不畫東西
        t.ok(shapeHits(shape, cx, cz, 1e-6), `${shape.kind}：三角形的重心 (${cx.toFixed(2)}, ${cz.toFixed(2)}) 在判定裡`);
        t.ok(pos[i + 1] > 0 && pos[i + 1] < 0.1, "貼地（稍微高出地面一點）");
      }
      const edge = mesh.edge.positions;
      t.ok(edge.length > 0, `${shape.kind}：有外框`);
      for (let i = 0; i < edge.length; i += 3) t.ok(shapeHits(shape, edge[i], edge[i + 2], 0.02), `${shape.kind}：外框畫在判定的邊上往內`);
    }
  },

  "預警的進度跟模擬的時鐘：剛出現 0、過一半 0.5、命中那一下收掉；被取消也收掉"(t) {
    const world = emptyRoom({ encounter: "none" });
    const h = world.hero;
    const a = spawnArea(world, { team: "enemy", shape: { kind: "circle", x: h.x + 4, y: h.y, r: 2 }, delay: 1, damage: 0 }); // 60 tick 後命中
    const b = spawnArea(world, { team: "enemy", shape: { kind: "rect", x: h.x, y: h.y - 4, dir: 0, offset: 1, length: 3, width: 1 }, delay: 2, damage: 0 });
    const v = hd2d(world);
    try {
      const p = (d, id) => d.telegraphs.find((x) => x.id === id)?.p;
      let d = v.frame();
      t.eq([p(d, a.id), p(d, b.id)], [0, 0], "剛出現：進度 0");
      for (let i = 0; i < 30; i++) d = v.step();
      t.ok(near(p(d, a.id), 0.5) && near(p(d, b.id), 0.25), `過 30 tick：0.5／0.25（實際 ${p(d, a.id)}／${p(d, b.id)}）`);
      const look = d.telegraphs.find((x) => x.id === a.id);
      t.ok(look.inner && look.flash === 0, "一般預警有長大的內層；還沒快命中不閃白");
      for (let i = 0; i < 29; i++) d = v.step();
      t.ok(p(d, a.id) > 0.95 && d.telegraphs.find((x) => x.id === a.id).flash > 0, "快命中：進度接近 1、外框閃白");
      d = v.step();
      t.eq(p(d, a.id), undefined, "命中那一下（area.hit）收掉");
      world.entities.find((e) => e.id === b.id).alive = false; // 跟 cancelArea 一樣，但不 import 模擬的取消（只看畫面怎麼收）
      v.view.handleEvents([{ kind: "telegraph.cancel", areaId: b.id }], world);
      d = v.step();
      t.eq(d.telegraphs.length, 0, "被取消的收掉");
    } finally { v.done(); }
  },

  async "出現與收掉的時機跟舊畫面一模一樣：曙核守望者的首領戰（每個 tick 的預警編號與形狀）＋持續區域的外框"(t) {
    const rig = createRenderRig();
    rig.install();
    try {
      const world = bossArena("enemy.light_warden", { seed: 4102, scale: { hp: 4, damage: 0 } }); // 圓、扇、矩形都有、同時最多十幾個；打不死、不痛：整段都在出招
      const old = createRenderer(rig.makeCanvas(), { assets: ASSETS_DEFAULT, content, box: true, post: rig.post });
      await old.preloadAllFx();
      const backend = fakeBackend();
      const view = createHd2dView(rig.makeCanvas(), { assets: ASSETS_DEFAULT, content, backend });
      const both = (fn) => { fn(old); fn(view); };
      // G 段（#50）：舊畫面每個 tick 的預警凍結成 tests/hd2d_1_10/telegraphs_warden.json（WRITE_1_10=1 時重寫），之後新畫面只跟這份比
      const key = (l) => JSON.stringify([...l].sort((m, n) => String(m[0]).localeCompare(String(n[0]))));
      const want = process.env.WRITE_1_10 ? null : frozen1_10("telegraphs_warden"), olds = [];
      let step = 0;
      const compare = (tick) => {
        // 持續區域的外框是畫面自己編的號（舊畫面的編號整個行程共用），只比形狀
        const was = [...old.internals.rc.vfx.telegraphs.values()].map((x) => [x.zone ? "zone" : x.areaId, x.shape]);
        olds.push(key(was));
        if (want) t.ok(want[step] === key(was), `第 ${tick} tick：舊畫面跟凍結的答案不一樣`);
        const expect = want ? want[step] : key(was);
        step++;
        const now = backend.last.telegraphs.filter((x) => x.source !== "charge").map((x) => [x.source === "zone" ? "zone" : x.id, x.shape]);
        t.ok(expect === key(now), `第 ${tick} tick：預警不一樣\n      1.10：${expect.slice(0, 300)}\n      新畫面：${key(now).slice(0, 300)}`);
        return JSON.parse(expect).length;
      };
      withFixedRandom(() => {
        both((r) => { r.setWorld(world); r.render(world, DT, "game"); });
        let seen = 0, appeared = 0, prev = new Set();
        const kinds = new Set();
        for (let i = 0; i < 900; i++) {
          const cmd = autopilot(world);
          if (world.cutscene && !world.cutscene.skipped) cmd.dodge = true; // 首領登場演出略過
          stepWorld(world, cmd);
          world.hero.hp = world.hero.maxHp;
          const events = drainEvents(world);
          both((r) => { r.tickCamera(world); r.handleEvents(events, world); r.render(world, DT, "game"); });
          seen = Math.max(seen, compare(i));
          const ids = new Set(backend.last.telegraphs.map((x) => x.id));
          for (const id of ids) if (!prev.has(id)) appeared++;
          for (const x of backend.last.telegraphs) kinds.add(x.shape.kind);
          prev = ids;
        }
        t.ok(seen >= 5 && appeared >= 30, `首領戰應該出現很多預警（同時最多 ${seen}、共出現 ${appeared}）：不然測不到`);
        t.eq([...kinds].sort(), ["arc", "circle", "rect"], "圓、扇、矩形都出現過");
        // 持續區域（箭雨、燃燒地面…）：外框到期的那一幀兩邊一樣
        both((r) => r.handleEvents([{ kind: "ink.zone", x: world.hero.x, y: world.hero.y, r: 3, seconds: 0.5, style: "fire" }], world));
        let ticks = 0;
        for (; ticks < 60; ticks++) {
          stepWorld(world, idle());
          const events = drainEvents(world);
          both((r) => { r.tickCamera(world); r.handleEvents(events, world); r.render(world, DT, "game"); });
          compare(`區域 ${ticks}`);
          if (!backend.last.telegraphs.some((x) => x.source === "zone")) break;
        }
        t.ok(ticks >= 29 && ticks <= 31, `持續 0.5 秒的區域外框大約 30 幀後收掉（${ticks}）`);
        t.eq(backend.last.telegraphs.filter((x) => x.source === "zone").length, 0);
        if (process.env.WRITE_1_10) write1_10("telegraphs_warden", olds);
      }, { always: true });
    } finally { rig.restore(); }
  },

  "蓄力記憶的放出範圍：場景描述裡的形狀＝放開時真正打出去的判定（霜擋扇形、烈陽砸長方形、積霆圓）"(t) {
    const heroFor = (skillId) => content.all("hero").find((h) => Object.values(h.slots ?? {}).some((v) => Array.isArray(v) && v.includes(skillId)))?.id ?? "hero.verdedge";
    for (const id of ["skill.frost_guard", "skill.scorch_slam", "skill.static_discharge"]) {
      const heroId = heroFor(id), eq = startingGear(heroId);
      eq.slots.q = { uid: 91, id, level: 1 };
      const world = emptyRoom({ heroId, equipment: eq, scale: { hp: 1, damage: 0 }, log: true });
      const aim = (extra = {}) => idle({ ax: world.hero.x + 1, ay: world.hero.y - 4, ...extra });
      const v = hd2d(world);
      try {
        let d = v.step(aim({ q: true }));
        for (let i = 0; i < 25; i++) d = v.step(aim());
        const pre = d.telegraphs.filter((x) => x.source === "charge");
        t.ok(pre.length === 1 && pre[0].style === "hero" && pre[0].p > 0 && pre[0].p <= 1, `${id}：蓄力中有一個英雄色的範圍（進度 ${pre[0]?.p}）`);
        world.eventLog = [];
        d = v.step(aim({ q: true }));
        for (let i = 0; i < 20; i++) d = v.step(aim());
        t.eq(d.telegraphs.filter((x) => x.source === "charge").length, 0, `${id}：放開之後範圍收掉`);
        const hit = world.eventLog.find((e) => e.kind === "skill.fx" && e.skillId === id && e.phase === "strike" && e.shape);
        t.ok(hit, `${id}：有打出去`);
        if (!hit || !pre.length) continue;
        const s = hit.shape, shown = pre[0].shape;
        t.eq(shown.kind, s.kind, `${id}：形狀種類`);
        for (const k of ["x", "y", "r", "dir", "halfArc", "length", "width", "offset"].filter((k) => s[k] !== undefined))
          t.ok(Math.abs(s[k] - shown[k]) <= 0.04 * Math.max(1, Math.abs(s[k])), `${id}：${k} 畫的 ${shown[k]?.toFixed(3)}＝打的 ${s[k].toFixed(3)}（差一個 tick 的蓄力以內）`);
        outlineMatchesHit(t, shown);
      } finally { v.done(); }
    }
  },

  "環形的預警（模擬用一圈矩形拼：內半徑 3、外半徑 5）：每一塊照原樣畫，拼起來的環＝真正的環（4 格處都蓋到、2.5 與 5.5 格處都沒有）"(t) {
    const world = emptyRoom({ encounter: "none" });
    const foe = placeEnemy(world, "enemy.bristlefoot", 8, 0);
    const cx = world.hero.x, cy = world.hero.y;
    warnRing(world, foe, cx, cy, 3, 5, 1, "ink");
    const v = hd2d(world);
    try {
      const tiles = v.frame().telegraphs.map((x) => x.shape);
      t.ok(tiles.length >= 12 && tiles.every((s) => s.kind === "rect"), `一圈矩形（${tiles.length} 塊）`);
      for (const s of tiles) {
        const mx = s.x + Math.cos(s.dir) * s.offset, my = s.y + Math.sin(s.dir) * s.offset;
        t.ok(near(Math.hypot(mx - cx, my - cy), 4, 1e-6) && near(s.length, 2, 1e-9), "每一塊的中心在 4 格、徑向長 2（沒有壓扁）");
      }
      const covered = (r, a) => tiles.some((s) => shapeHits(s, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1e-6));
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        t.ok(covered(4, a) && !covered(2.5, a) && !covered(5.5, a), `方向 ${(a * 57.3).toFixed(0)}°：4 格有、2.5 與 5.5 格沒有`);
      }
    } finally { v.done(); }
  },

  "後援：範圍已經不在了、收掉的事件卻沒送到（多人掉事件）→ 0.6 秒後收掉（同舊畫面）"(t) {
    const world = emptyRoom({ encounter: "none" });
    const a = spawnArea(world, { team: "enemy", shape: { kind: "circle", x: world.hero.x + 4, y: world.hero.y, r: 2 }, delay: 5, damage: 0 });
    const v = hd2d(world);
    try {
      v.frame();
      a.alive = false; // 模擬裡已經沒有了，但不送 telegraph.cancel
      let frames = 0;
      while (frames < 120 && v.step().telegraphs.some((x) => x.id === a.id)) frames++;
      t.ok(frames >= 35 && frames <= 38, `大約 0.6 秒（36 幀）後收掉（${frames}）`);
    } finally { v.done(); }
  },
};
