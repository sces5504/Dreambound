// 首領登場鏡頭要對到首領（2026-12-03 使用者：幕星織者一開始鏡頭位置不對）。
// 首領改在原版房間的場地中心出生後，寫死房間座標的登場鏡頭全部對歪了；現在 params.intro.shots 的焦點只能寫 "hero" 或 { boss: true, dx?, dy? }
// （src/sim/encounter.js bossRelativeShot → { entityId, dx, dy }，src/render/camera_director.js 跟著首領再偏一點）。
// HD-2D 畫面（issue #47）：同一段登場演出交給新畫面（src/render/hd2d/view.js，three.js 那一層換成假的），畫出來的鏡頭把首領放在畫面正中、照腳本拉近、有黑邊；
// 演完或略過，鏡頭回到英雄、縮放回 1、黑邊收掉。房間從 tests/arena.mjs 搭。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";
import { DT, drainEvents } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { groundToScreen } from "../src/render/hd2d/camera.js";
import { sharedContent, bossArena, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = createContent();
const bosses = () => content.all("enemy").filter((e) => e.boss);

/**
 * 首領房＋新畫面：往前走到登場演出開始，之後站著（skipAt＝演出開始後第幾個 tick 按閃避略過）。
 * 每個 tick 照 main.js 的順序：模擬一步 → 鏡頭跟一下 → 事件交給畫面 → 畫一幀；frame(i, 資料) 收到演出開始後每一幀的鏡頭與首領。
 */
function hd2dIntro(bossId, room, { skipAt = -1, after = 60, frame }) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  try {
    const world = bossArena(bossId, { room, seed: 7, scale: { hp: 1, damage: 0 } });
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content: sharedContent(), backend });
    view.setWorld(world);
    let cut = null, start = 0, end = null;
    for (let i = 0; i < 1200; i++) {
      const n = i - start;
      advance(world, 1, idle({ my: cut ? 0 : -1, dodge: !!cut && n === skipAt }));
      world.hero.hp = world.hero.maxHp;
      view.tickCamera(world);
      const events = drainEvents(world);
      if (!cut && (cut = events.find((ev) => ev.kind === "cutscene.start" && ev.id === "boss.intro") ?? null)) start = i;
      if (cut && end === null && events.some((ev) => ev.kind === "cutscene.end")) end = i - start;
      view.handleEvents(events, world);
      view.render(world, DT, "game");
      if (cut) frame(i - start, { world, view, cam: backend.last.camera, boss: world.entities.find((e) => e.boss && e.alive) });
      if (end !== null && i - start > end + after) break;
    }
    return { cut, end };
  } finally { fake.restore(); }
}
const offCenter = (cam, x, y) => { const p = groundToScreen(cam, x, y); return Math.hypot(p.nx - 0.5, p.ny - 0.5); };

export default {
  "每位首領的登場鏡頭：焦點只有英雄或相對首領（不寫死房間座標），偏移不超過 10 格"(t) {
    const bad = [];
    for (const def of bosses()) {
      for (const s of def.params.intro?.shots ?? []) {
        const f = s.focus;
        if (f === "hero") continue;
        if (!f?.boss) { bad.push(`${def.id}：${JSON.stringify(f)}`); continue; }
        if (Math.hypot(f.dx ?? 0, f.dy ?? 0) > 10) bad.push(`${def.id}：偏太遠 ${JSON.stringify(f)}`);
      }
    }
    t.eq(bad, [], "寫死座標或偏太遠的登場鏡頭");
  },

  "幕星織者實戰：登場演出的鏡頭跟著首領本人"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 3, heroId: "hero.verdedge" });
    t.ok(s.dev({ type: "fight", id: "enemy.duskweaver" }).ok, "進首領房");
    let cut = null;
    for (let i = 0; i < 60 * 40 && !cut; i++) {
      s.step(autopilot(s.world, {}));
      cut = s.world.events.find((ev) => ev.kind === "cutscene.start" && ev.id === "boss.intro") ?? null;
      s.world.events.length = 0;
    }
    t.ok(cut, "有登場演出");
    const boss = s.world.entities.find((e) => e.boss);
    const away = cut.shots.filter((sh) => sh.focus !== "hero");
    t.ok(away.length > 0, "有看首領的鏡頭");
    for (const sh of away) t.eq(sh.focus.entityId, boss.id, "焦點是首領");
  },

  "HD-2D：登場演出畫出來的鏡頭把首領放在畫面正中、照腳本拉近、有黑邊；演完回到英雄"(t) {
    const cases = [["enemy.riftcrown", sharedContent().get("zone.duskhusk").params.roomPools.boss[0]], ["enemy.duskweaver", "room.sky_mastring"]];
    for (const [bossId, room] of cases) {
      const seen = [];
      let last = null;
      const { cut, end } = hd2dIntro(bossId, room, { frame: (n, f) => { last = f; seen[n] = { cam: f.cam, boss: f.boss && { x: f.boss.x, y: f.boss.y }, zoom: f.view.director.zoom, bars: f.view.director.letterbox, active: f.view.director.active }; } }); // 首領之後會移動：當下的位置要先記下來
      t.ok(cut && end !== null, `${bossId}：有登場演出、有演完`);
      const shots = cut.shots;
      shots.forEach((sh, k) => {
        if (sh.focus === "hero") return;
        const n = Math.round((shots[k + 1]?.t ?? cut.seconds) * 60) - 2; // 這個鏡頭的最後一刻（已經追上）
        const f = seen[n];
        const d = offCenter(f.cam, f.boss.x + (sh.focus.dx ?? 0), f.boss.y + (sh.focus.dy ?? 0));
        t.ok(d < 0.03, `${bossId} 第 ${k + 1} 個鏡頭：首領（加上腳本的偏移）應該在畫面正中，偏了 ${d.toFixed(3)}`);
        t.ok(Math.abs(f.zoom - sh.zoom) < 0.05, `${bossId} 第 ${k + 1} 個鏡頭：拉近到 ${sh.zoom}，實際 ${f.zoom.toFixed(3)}`);
        t.ok(f.cam.zoom >= f.zoom - 1e-9, "畫出來的鏡頭用了運鏡的縮放");
        t.ok(f.active && f.bars > 0.9, `${bossId}：演出中有黑邊（${f.bars.toFixed(2)}）`);
      });
      t.ok(!last.view.director.active && last.view.director.letterbox < 0.02, `${bossId}：演完黑邊收掉（${last.view.director.letterbox}）`);
      t.ok(Math.abs(last.view.director.zoom - 1) < 1e-9, `${bossId}：縮放回 1`);
      t.ok(offCenter(last.cam, last.world.hero.x, last.world.hero.y - 0.5) < 0.03, `${bossId}：鏡頭回到英雄`);
    }
  },

  "HD-2D：略過登場演出 → 黑邊收掉、縮放回 1、鏡頭回到英雄"(t) {
    const room = sharedContent().get("zone.duskhusk").params.roomPools.boss[0];
    let last = null, beforeSkip = null;
    const { end } = hd2dIntro("enemy.riftcrown", room, { skipAt: 70, after: 45, frame: (n, f) => { last = f; if (n === 69) beforeSkip = { zoom: f.view.director.zoom, bars: f.view.director.letterbox }; } });
    t.ok(beforeSkip.zoom > 1.2 && beforeSkip.bars > 0.9, `略過之前正在演（縮放 ${beforeSkip.zoom.toFixed(2)}、黑邊 ${beforeSkip.bars.toFixed(2)}）`);
    t.ok(end !== null && end < 3.2 * 60 - 30, `提早結束（第 ${end} 個 tick；整段 192）`);
    t.ok(!last.view.director.active && last.view.director.letterbox < 0.02, "黑邊收掉");
    t.ok(Math.abs(last.view.director.zoom - 1) < 0.01, `縮放回 1（${last.view.director.zoom}）`);
    t.ok(offCenter(last.cam, last.world.hero.x, last.world.hero.y - 0.5) < 0.03, "鏡頭回到英雄");
  },
};
