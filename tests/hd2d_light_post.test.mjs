// HD-2D 的光影與後製（issue #36）：交給繪製後端之前的純資料。
//   1. 畫面回饋跟 1.10 一樣有力：同樣的事件，新畫面的白閃、色差、推近、衝擊波、褪色、鏡頭震動、暫時光源跟舊畫面每個 tick 都一樣（多人時隊友的也一樣調輕）。
//   2. 光源清單（場景描述的 lights）：從模擬狀態（英雄、投射物、首領、出口…）與事件（暫時光源）來，跟舊畫面光照圖用的是同一份。
//   3. 景深：焦點在英雄（多人觀看隊友時跟著鏡頭跟的那一位）；戰鬥範圍（可走的地板）以內不糊。
// 房間一律從 tests/arena.mjs 搭；新畫面用假的繪製後端（tests/hd2d_rig.mjs），舊畫面用 tests/render_rig.mjs。

import { stepWorld, drainEvents, DT } from "../src/sim/world.js";
import { autopilot } from "../src/bot/autopilot.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createRenderer } from "../src/render/renderer.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { eachWorldLight } from "../src/render/light_sources.js";
import { cameraPose } from "../src/render/hd2d/camera.js";
import { cocAt, footOf, lightSpot, DOF } from "../src/render/hd2d/post_desc.js";
import { zoneScenery } from "./hd2d_zone_rules.mjs";
import { withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { createRenderRig } from "./render_rig.mjs";
import { frozen1_10, write1_10 } from "./hd2d_1_10.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { sharedContent, enemyArena, bossArena, skillArena, advance, idle } from "./arena.mjs";

const content = sharedContent();
const zone = content.get("zone.duskhusk");
const r4 = (n) => Math.round(n * 1e4) / 1e4;
const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === "number" ? r4(x) : x)));

const SCENES = {
  combat: () => enemyArena(["enemy.mossbladder", "enemy.buttonback", "enemy.mossbladder", "enemy.slatepincer", "enemy.bristlefoot"], { heroId: "hero.flinttrail", room: zone.params.roomPools.combat[0], seed: 4101, scale: { hp: 0.6, damage: 0.2 } }),
  boss: () => bossArena("enemy.riftcrown", { room: zone.params.roomPools.boss[0], seed: 4102, scale: { hp: 0.05, damage: 0.2 } }),
};

/** 兩份一樣的房間：一份給舊畫面、一份給新畫面，同樣的自動駕駛。每個 tick 記下兩邊的畫面回饋。who＝多人的 who（假裝每個事件都是隊友的）。
 *  inject(i, world)＝第 i 個 tick 另外塞進去的事件（兩邊一樣；例：首領倒下——自動駕駛不一定打得倒）。 */
async function feedbackRun(name, scene, ticks, who = null, inject = () => []) {
  const rig = createRenderRig();
  rig.install();
  const fake = installFakeWindow();
  try {
    const A = { world: SCENES[scene]() }, B = { world: SCENES[scene]() };
    A.view = createRenderer(rig.makeCanvas(), { assets: ASSETS_DEFAULT, content, box: true, post: rig.post });
    await A.view.preloadAllFx();
    B.view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend: fakeBackend() });
    return withFixedRandom(() => {
      const out = [], seen = { flash: 0, aberration: 0, shake: 0, lights: 0, wave: 0 };
      for (const s of [A, B]) s.view.setWorld(s.world);
      for (let i = 0; i < ticks; i++) {
        for (const s of [A, B]) {
          const cmd = autopilot(s.world);
          if (s.world.cutscene && !s.world.cutscene.skipped) cmd.dodge = true;
          stepWorld(s.world, cmd);
          s.world.hero.hp = s.world.hero.maxHp;
          const events = [...drainEvents(s.world), ...inject(i, s.world)];
          s.view.tickCamera(s.world);
          s.view.handleEvents(events, s.world, who ? { ...who, localId: s.world.hero.id } : null);
          s.view.update(s.world, DT, "game");
        }
        const { rc } = A.view.internals;
        const old = plain({ juice: { ...rc.juice, time: undefined }, shake: rc.cam.shake, lights: rc.transientLights });
        const now = plain({ juice: { ...B.view.feedback.juice, time: undefined }, shake: B.view.camera.shake, lights: B.view.feedback.transientLights });
        out.push({ tick: i, old, now });
        seen.flash = Math.max(seen.flash, old.juice.flash); seen.aberration = Math.max(seen.aberration, old.juice.aberration);
        seen.shake = Math.max(seen.shake, old.shake); seen.lights = Math.max(seen.lights, old.lights.length); seen.wave += old.juice.wave ? 1 : 0;
      }
      // G 段（#50）：舊畫面的答案凍結成 tests/hd2d_1_10/<name>.json（WRITE_1_10=1 時重寫），之後新畫面只跟這份比
      if (process.env.WRITE_1_10) write1_10(name, out.map((o) => o.old));
      const want = frozen1_10(name);
      for (const o of out) if (JSON.stringify(o.old) !== JSON.stringify(want[o.tick])) throw new Error(`${name} 第 ${o.tick} tick：舊畫面跟凍結的答案不一樣`);
      return { out, seen };
    }, { always: true });
  } finally { fake.restore(); rig.restore(); }
}

/** 新畫面畫幾幀，回傳 { view, desc }。 */
function hd2dFrames(world, ticks, input = () => idle(), { follow = null } = {}) {
  const fake = installFakeWindow();
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend });
    view.setWorld(world);
    if (follow) view.setFollow(follow);
    for (let i = 0; i < ticks; i++) {
      advance(world, 1, input(world, i));
      world.hero.hp = world.hero.maxHp;
      view.tickCamera(world);
      view.handleEvents(drainEvents(world), world);
      view.render(world, DT, "game");
    }
    return { view, desc: backend.last };
  } finally { fake.restore(); }
}

export default {
  "構件（橋、階梯、木樁）不被景深弄糊：靛痕庭 0007、0008 墨池上的拱橋離地板 15–20 單位，地形照景深最糊，橋照舊清楚（橋面、欄杆、橋墩看得出是橋；審查修正 R9 #7）": (t) => {
    for (const room of ["room.spec_0007", "room.spec_0008"]) {
      const { sc } = zoneScenery(room, 4100), ter = sc.terrain, pose = cameraPose({ focus: { x: 20, y: 30 }, aspect: 16 / 9 });
      const decks = sc.structures.filter((b) => b.mat === 0 && b.cx == null && ter.dist[Math.round((b.y - ter.y0) / ter.cell) * ter.cols + Math.round((b.x - ter.x0) / ter.cell)] > 12);
      t.ok(decks.length >= 3, `${room} 離地板遠的拱橋 ${decks.length} 段`);
      for (const b of decks.slice(0, 4)) {
        const g = { x: b.x, y: b.y, h: b.z1 };
        t.ok(cocAt({ ...DOF, on: true }, ter, pose, { ground: g }) > 0.5, `${room} (${b.x.toFixed(1)}, ${b.y.toFixed(1)}) 那裡的地形是糊的`);
        t.eq(cocAt({ ...DOF, on: true }, ter, pose, { ground: g, structure: true }), 0, `${room} (${b.x.toFixed(1)}, ${b.y.toFixed(1)}) 的橋是清楚的`);
      }
    }
  },

  "光與影子取哪一點：地形自己的像素就取自己那一點（高的大石頂不會去拿南邊很遠的地板的光：寂鐘原商人房 0150 的大石被出口的青光照到；審查修正 R9 #12）；立牌照舊取腳底": (t) => {
    const { sc, world } = zoneScenery("room.spec_0150", 4100), ter = sc.terrain, up = cameraPose({ focus: { x: 14, y: 30 }, aspect: 16 / 9 }).up;
    let far = 0, n = 0;
    for (let x = 7; x <= 12; x += 0.5) for (let y = 27.5; y <= 29.5; y += 0.5) {
      const h = ter.heightAt(x, y);
      if (h < 3) continue;
      n++;
      const p = [x, h, y], f = footOf(ter, up, p, DOF), l = lightSpot(ter, up, p, DOF, true);
      if (Math.hypot(f.x - x, f.y - y) > 4) far++;
      t.ok(l.x === x && l.y === y, `(${x}, ${y}) 高 ${h.toFixed(1)} 的地形取自己那一點的光（拿到 (${l.x.toFixed(1)}, ${l.y.toFixed(1)})）`);
    }
    t.ok(n >= 10 && far >= 1, `大石頂 ${n} 點，景深的腳底跑到 4 單位外的有 ${far} 點（這就是之前拿錯光的原因）`);
    const hero = world.hero, head = [hero.x + up[0] * 1.2, up[1] * 1.2, hero.y + up[2] * 1.2], l = lightSpot(ter, up, head, DOF, false);
    t.ok(Math.hypot(l.x - hero.x, l.y - hero.y) < 0.3, "立牌（英雄的頭）照舊取腳底的光");
  },

  async "畫面回饋跟 1.10 一樣：暮穗林一般戰鬥（白閃、色差、震動、暫時光源每個 tick 都一樣）"(t) {
    const { out, seen } = await feedbackRun("feedback_combat", "combat", 600);
    t.ok(seen.shake > 0 && seen.lights > 0, `這個場景應該有震動與暫時光源（${JSON.stringify(seen)}）`);
    for (const { tick, old, now } of out) t.eq(now, old, `第 ${tick} tick 的畫面回饋跟舊畫面不一樣`);
  },
  async "畫面回饋跟 1.10 一樣：裂冠首領戰（打倒首領的大白閃、色差、衝擊波）"(t) {
    const bossDown = (i, w) => { const b = w.entities.find((e) => e.boss); return i === 500 && b ? [{ kind: "death", team: "enemy", targetId: b.id, x: b.x, y: b.y, boss: true }] : []; };
    const { out, seen } = await feedbackRun("feedback_boss", "boss", 700, null, bossDown);
    t.ok(seen.flash > 0.3 && seen.aberration > 0 && seen.wave > 0, `應該出現首領倒下的白閃、色差、衝擊波（${JSON.stringify(seen)}）`);
    for (const { tick, old, now } of out) t.eq(now, old, `第 ${tick} tick 的畫面回饋跟舊畫面不一樣`);
  },
  async "多人：隊友造成的回饋一樣只留一點點"(t) {
    const { out, seen } = await feedbackRun("feedback_mate", "boss", 600, { mate: true });
    t.ok(seen.shake > 0, "應該有震動");
    for (const { tick, old, now } of out) t.eq(now, old, `第 ${tick} tick 的畫面回饋跟舊畫面不一樣`);
  },

  "光源清單：英雄身上的光、投射物、出口——跟舊畫面光照圖同一份（同一個函式、同樣的數字）"(t) {
    const world = SCENES.combat();
    const { desc } = hd2dFrames(world, 240, (w) => autopilot(w));
    const expect = [];
    eachWorldLight(world, { time: 0, props: [] }, (x, y, r, color, intensity) => expect.push({ x, y, r, color, intensity }));
    const hero = desc.lights.find((l) => l.source === "world" && l.x === world.hero.x && l.y === world.hero.y - 0.5);
    t.ok(hero && hero.r === 6.5, "英雄身上 6.5 單位的暖光");
    const shots = world.entities.filter((e) => e.alive && e.type === "projectile");
    for (const p of shots) t.ok(desc.lights.some((l) => l.x === p.x && l.y === p.y), `投射物 ${p.id} 有光`);
    t.eq(desc.lights.filter((l) => l.source === "world").length, expect.length, "模擬狀態來的光源數量跟舊畫面一樣");
  },

  "光源清單：事件來的暫時光源（打倒敵人的火光）會出現、照壽命變暗、時間到就沒了"(t) {
    const world = SCENES.combat();
    const fake = installFakeWindow();
    try {
      const backend = fakeBackend();
      const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend });
      view.setWorld(world);
      const foe = { id: 4242, x: world.hero.x + 3, y: world.hero.y }; // 已經不在場上的敵人（死亡事件只看位置）
      view.handleEvents([{ kind: "death", team: "enemy", targetId: foe.id, x: foe.x, y: foe.y }], world);
      view.render(world, DT, "game");
      const first = backend.last.lights.find((l) => l.source === "event");
      t.ok(first && first.x === foe.x && first.r === 3.5, "敵人倒下的地方有一個暫時光源（同 1.10：半徑 3.5）");
      for (let i = 0; i < 12; i++) view.render(world, DT, "game");
      const later = backend.last.lights.find((l) => l.source === "event");
      t.ok(later && later.intensity < first.intensity, "照壽命變暗");
      for (let i = 0; i < 30; i++) view.render(world, DT, "game");
      t.ok(!backend.last.lights.some((l) => l.source === "event"), "0.4 秒之後沒了");
    } finally { fake.restore(); }
  },

  "景物的影子：進房算一次；樹與土坡的影子落在地板邊上、地板中間照得到太陽；關掉影子不算、打開才算"(t) {
    const world = skillArena({ room: zone.params.roomPools.combat[0], seed: 4101, heroId: "hero.verdedge" });
    const fake = installFakeWindow();
    try {
      const backend = fakeBackend();
      const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend, quality: { shadows: false } });
      view.setWorld(world);
      view.render(world, DT, "game");
      t.eq(backend.last.sceneShadow, null, "影子關著：不算");
      view.setQuality({ shadows: true });
      view.render(world, DT, "game");
      const baked = backend.last.sceneShadow;
      t.ok(baked && baked.key === view.scenery.key, "打開影子：這間房的影子算好了");
      for (let i = 0; i < 5; i++) view.render(world, DT, "game");
      t.ok(backend.last.sceneShadow === baked, "之後每一幀都是同一份（不重算）");
      const ter = view.scenery.terrain;
      let floor = 0, shaded = 0, open = 0;
      for (let i = 0; i < ter.walk.length; i++) {
        if (!ter.walk[i]) continue;
        floor++;
        if (baked.lit[i] < 0.6) shaded++;
        if (baked.lit[i] === 1) open++;
      }
      t.ok(shaded > 0, "地板邊上有影子（樹、土坡投下來的）");
      t.ok(open / floor > 0.7, `地板大部分照得到太陽（${open}/${floor}）`);
    } finally { fake.restore(); }
  },

  "景深：焦點在英雄；多人觀看隊友時焦點跟著鏡頭跟的那一位"(t) {
    const world = skillArena({ room: zone.params.roomPools.combat[0], seed: 4101, heroId: "hero.verdedge" });
    const { desc } = hd2dFrames(world, 30, () => idle({ mx: 1 }));
    t.eq(desc.post.dof.focus, { x: r4(world.hero.x), y: r4(world.hero.y) }, "焦點＝英雄腳底");
    const mate = { ...world.hero, id: 777, x: world.hero.x + 4, y: world.hero.y + 1, alive: true };
    world.heroes = [world.hero, mate];
    const spect = hd2dFrames(world, 2, () => idle(), { follow: mate }).desc;
    t.eq(spect.post.dof.focus, { x: r4(mate.x), y: r4(mate.y) }, "觀看隊友：焦點＝隊友");
  },

  "景深：可走的地板上（戰鬥範圍）的立牌不管多高、離英雄多遠都不糊；斷崖下面、離地板遠的景物會糊"(t) {
    const world = skillArena({ room: zone.params.roomPools.combat[0], seed: 4101, heroId: "hero.verdedge" });
    const { view, desc } = hd2dFrames(world, 5);
    const ter = view.scenery.terrain, dof = desc.post.dof;
    const pose = cameraPose({ focus: world.hero, aspect: 4 / 3 });
    // 地板上每一個可走點：腳底在那裡、高 0／4／13 單位（首領）的立牌，每一點都清楚
    let floor = 0;
    for (let r = 0; r < ter.rows; r += 3) for (let c = 0; c < ter.cols; c += 3) {
      if (!ter.walk[r * ter.cols + c]) continue;
      const x = ter.x0 + c * ter.cell, y = ter.y0 + r * ter.cell;
      for (const h of [0, 4, 13]) t.eq(cocAt(dof, ter, pose, { foot: { x, y }, height: h }), 0, `地板上 (${x}, ${y}) 高 ${h} 的立牌應該清楚`);
      floor++;
    }
    t.ok(floor > 50, "取樣到很多地板點");
    // 斷崖下（低於地面 3 單位以上）與土坡深處（離地板 8 單位以上）的景物：會糊
    let pit = 0, deep = 0;
    for (let i = 0; i < ter.heights.length; i++) {
      const x = ter.x0 + (i % ter.cols) * ter.cell, y = ter.y0 + Math.floor(i / ter.cols) * ter.cell;
      // #60：暮穗林的架子（−5、緊貼地板）照場景主題的景深數字不糊，離地板遠的才糊
      if (ter.heights[i] < -3 && ter.dist[i] > 9 && !pit) { t.ok(cocAt(dof, ter, pose, { ground: { x, y, h: ter.heights[i] } }) > 0.5, `斷崖下 (${x}, ${y}) 應該糊`); pit++; }
      if (ter.heights[i] > 0.5 && ter.dist[i] > 8 && !deep) { t.ok(cocAt(dof, ter, pose, { foot: { x, y }, footH: ter.heights[i], height: 4 }) > 0.5, `土坡深處 (${x}, ${y}) 的樹應該糊`); deep++; }
    }
    t.ok(deep && (pit || ter.measured), "房間裡找得到斷崖下與土坡深處"); // 第六輪：0156 量到的地形沒有低於地板 3 單位的斷崖（最低 −1.6），只看土坡深處
  },
};
