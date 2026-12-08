// HD-2D 第 1 階段（issue #29）：舊畫面的「更新狀態」（renderer.update）跟「畫一幀」（renderer.drawFrame）分開。
// 驗的是對外行為：
//   1. 跳過畫一幀（只更新）再畫，畫出來的東西跟每幀都畫一模一樣（四張畫布上的每一筆呼叫、特效庫畫出的像素、後製參數）；
//   2. 畫一幀不改畫面狀態：同一個狀態連畫兩次，兩次畫出來一樣，畫面狀態也沒變。
// 假的畫布與後製：tests/render_rig.mjs；房間一律從 tests/arena.mjs 搭。施工筆記：docs/hd2d/S1_UPDATE_DRAW_SPLIT.md。

import { stepWorld, drainEvents, DT } from "../src/sim/world.js";
import { autopilot } from "../src/bot/autopilot.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createRenderer } from "../src/render/renderer.js";
import { withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { createRenderRig } from "./render_rig.mjs";
import { sharedContent, enemyArena, bossArena } from "./arena.mjs";

const content = sharedContent();
const zone = content.get("zone.duskhusk");

/** 兩個固定場景：暮穗林原版房間的一般戰鬥（區段房門關上又打開、投射物、預警、擊殺）、裂冠首領戰（預警、登場運鏡）。 */
const SCENES = {
  combat: () => enemyArena(["enemy.mossbladder", "enemy.buttonback", "enemy.mossbladder", "enemy.slatepincer", "enemy.bristlefoot"], { heroId: "hero.flinttrail", room: zone.params.roomPools.combat[0], seed: 4101, scale: { hp: 0.6, damage: 0.2 } }),
  boss: () => bossArena("enemy.riftcrown", { room: zone.params.roomPools.boss[0], seed: 4102, scale: { hp: 0.15, damage: 0.2 } }),
};

/** 畫面狀態的純資料摘要（畫面程式自己的狀態；不含快取）。 */
function viewState(renderer) {
  const { rc } = renderer.internals;
  const r = (n) => (Number.isFinite(n) ? Math.round(n * 1e4) / 1e4 : n);
  const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === "number" ? r(x) : typeof x === "function" ? "fn" : k === "born" && typeof x === "number" ? undefined : x)));
  return plain({
    juice: rc.juice, cam: rc.cam, fxCount: rc.fx.count(), markers: rc.markers, lights: rc.transientLights, sustains: rc.sustains.map((s) => s.until),
    corpses: rc.corpses.map((c) => ({ id: c.contentId, x: c.x, y: c.y, born: c.born })), ghosts: rc.ghosts.map((g) => ({ x: g.x, y: g.y, t: g.born })),
    recoil: [...rc.recoil], flashUntil: [...rc.flashUntil], looping: [...rc.looping].map(([k, v]) => [k, v?.fx?.done?.() ?? null]),
    telegraphs: [...rc.vfx.telegraphs].map(([id, t]) => [id, { ...t, born: undefined }]),
    canopies: rc.ground?.canopies.map((c) => c.alpha ?? null), darkness: rc.darkness ?? 0,
  });
}

/**
 * 搭兩份一樣的房間、兩個畫面：A 每個 tick 都更新＋畫，B 只更新、每 every 個 tick 才畫一幀。
 * B 畫的那幾個 tick，兩邊畫出來的呼叫與畫面狀態都記下來：回傳 [{ tick, a, b }]，以及這段時間真的出現過的東西（seen）。
 */
async function skipDrawRun(scene, ticks, every) {
  const rig = createRenderRig();
  rig.install();
  try {
    const make = () => {
      const world = SCENES[scene]();
      const renderer = createRenderer(rig.makeCanvas(), { assets: ASSETS_DEFAULT, content, box: true, post: rig.post });
      return { world, renderer };
    };
    const A = make(), B = make();
    await A.renderer.preloadAllFx();
    await B.renderer.preloadAllFx();
    return withFixedRandom(() => {
      for (const s of [A, B]) { s.renderer.setWorld(s.world); s.renderer.update(s.world, DT, "game"); s.renderer.drawFrame(s.world); }
      const checks = [], seen = { telegraphs: 0, fx: 0, projectiles: 0, doorClosed: 0, ghosts: 0 };
      for (let i = 0; i < ticks; i++) {
        for (const s of [A, B]) {
          const cmd = autopilot(s.world);
          if (s.world.cutscene && !s.world.cutscene.skipped) cmd.dodge = true; // 首領登場演出略過
          stepWorld(s.world, cmd);
          s.world.hero.hp = s.world.hero.maxHp;
          const events = drainEvents(s.world);
          s.renderer.tickCamera(s.world);
          s.renderer.handleEvents(events, s.world);
          s.renderer.update(s.world, DT, "game");
        }
        const { rc } = A.renderer.internals;
        seen.telegraphs = Math.max(seen.telegraphs, rc.vfx.telegraphs.size); seen.fx = Math.max(seen.fx, rc.fx.count()); seen.ghosts = Math.max(seen.ghosts, rc.ghosts.length);
        seen.projectiles = Math.max(seen.projectiles, A.world.entities.filter((e) => e.alive && e.type === "projectile").length);
        if (A.world.room.activeSection) seen.doorClosed++;
        if (i % every !== every - 1) { A.renderer.drawFrame(A.world); continue; }
        const a = { frame: rig.captureFrame(() => A.renderer.drawFrame(A.world)), state: viewState(A.renderer) };
        const b = { frame: rig.captureFrame(() => B.renderer.drawFrame(B.world)), state: viewState(B.renderer) };
        checks.push({ tick: i, a, b });
      }
      return { checks, seen };
    }, { always: true });
  } finally { rig.restore(); }
}

/** 第一筆不一樣的地方（訊息用）。 */
function firstDiff(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return `第 ${i} 筆（共 ${a.length}／${b.length}）：\n      每幀都畫：${a[i]}\n      只更新　：${b[i]}`;
  return "";
}

const skipDrawCase = (scene, { ticks = 600, every = 60, expect = {} } = {}) => async (t) => {
  const { checks, seen } = await skipDrawRun(scene, ticks, every);
  for (const [what, min] of Object.entries(expect)) t.ok(seen[what] >= min, `這個場景應該出現過 ${what}（至少 ${min}，實際 ${seen[what]}）：不然測不到它`);
  for (const { tick, a, b } of checks) {
    t.ok(a.frame.length > 200, `第 ${tick} tick：畫一幀應該有很多筆呼叫（只有 ${a.frame.length} 筆）`);
    t.eq(b.state, a.state, `第 ${tick} tick：只更新、不畫的畫面狀態跟每幀都畫的不一樣`);
    t.ok(a.frame.join("\n") === b.frame.join("\n"), `第 ${tick} tick：只更新再畫的那一幀跟每幀都畫的不一樣：${firstDiff(a.frame, b.frame)}`);
  }
};

export default {
  "跳過畫一幀（只更新）再畫，跟每幀都畫一樣：暮穗林一般戰鬥": skipDrawCase("combat", { expect: { telegraphs: 1, fx: 10, projectiles: 1, doorClosed: 60 } }),
  "跳過畫一幀（只更新）再畫，跟每幀都畫一樣：裂冠首領戰": skipDrawCase("boss", { expect: { telegraphs: 1, fx: 5 } }),

  async "畫一幀不改畫面狀態：同一個狀態連畫兩次，畫出來一樣、狀態不變"(t) {
    const rig = createRenderRig();
    rig.install();
    try {
      const world = SCENES.combat();
      const renderer = createRenderer(rig.makeCanvas(), { assets: ASSETS_DEFAULT, content, box: true, post: rig.post });
      await renderer.preloadAllFx();
      withFixedRandom(() => {
        renderer.setWorld(world);
        renderer.update(world, DT, "game");
        renderer.drawFrame(world);
        for (let i = 0; i < 300; i++) {
          const cmd = autopilot(world);
          stepWorld(world, cmd);
          world.hero.hp = world.hero.maxHp;
          renderer.tickCamera(world);
          renderer.handleEvents(drainEvents(world), world);
          renderer.update(world, DT, "game");
          if (i % 50 !== 49) continue;
          const before = viewState(renderer);
          const first = rig.captureFrame(() => renderer.drawFrame(world));
          t.eq(viewState(renderer), before, `第 ${i} tick：畫一幀改了畫面狀態`);
          const second = rig.captureFrame(() => renderer.drawFrame(world));
          t.ok(first.join("\n") === second.join("\n"), `第 ${i} tick：同一個狀態畫兩次結果不一樣：${firstDiff(first, second)}`);
        }
      }, { always: true });
    } finally { rig.restore(); }
  },
};
