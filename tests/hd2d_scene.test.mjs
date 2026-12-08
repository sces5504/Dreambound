// HD-2D 的場景描述（issue #30）：
//   1. 快照（tests/hd2d_scene.mjs）跟凍結的基準 tests/hd2d_scene/scenes.json 一樣；快照真的涵蓋到該有的東西（運鏡拉近、四個方向、左右翻、敵人替身）；
//   2. 小規則：立牌的前後順序照腳底位置；倒地的隊友半透明；
//   3. 沒有原版可走格的房間（標題的示範戰鬥 room.grove_crossing）、沒有房間（世界是 null）都畫得出來。
// 紅燈時：訊息列出哪幾個鍵變了。畫面本來就該變的票確認差異正好是點名的項目後，用 node tests/hd2d_scene.mjs --write 重寫基準。

import fs from "node:fs";
import { DT } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { buildSceneSnapshot, diffSnapshot, BASELINE_URL } from "./hd2d_scene.mjs";
import { sharedContent, emptyRoom, enemyArena, startingGear, advance } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();
let snap = null;
const snapshot = () => (snap ??= buildSceneSnapshot());

/** 搭好的世界交給新畫面畫一幀，回傳那一幀的場景描述。 */
function describe(world, ticks = 1) {
  const fake = installFakeWindow();
  try {
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend });
    view.setWorld(world);
    for (let i = 0; i < ticks; i++) { view.tickCamera(world); view.render(world, DT, "game"); }
    return backend.last;
  } finally { fake.restore(); }
}

export default {
  "場景描述跟基準完全一樣（暮穗林戰鬥房、裂冠首領房）": (t) => {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_URL, "utf8"));
    const diff = diffSnapshot(baseline, snapshot());
    t.ok(!diff.length, `場景描述跟基準不一樣（${diff.length} 個鍵）：\n    ${diff.slice(0, 10).join("\n    ")}`);
  },

  "快照真的涵蓋到：首領登場的拉近、英雄四個方向（含左右翻）、出手中的姿勢、敵人替身": (t) => {
    const descs = [...snapshot().entries].filter(([k]) => !k.startsWith("frame:") && !k.startsWith("scenery:")).map(([, v]) => v);
    t.ok(descs.some((d) => d.camera.zoom > 1.3), "首領登場的運鏡應該拉近");
    const heroes = descs.flatMap((d) => d.billboards.filter((b) => b.kind === "hero"));
    for (const facing of ["up", "down", "side"]) t.ok(heroes.some((b) => b.frame.includes(`|${facing}|`)), `英雄應該出現 ${facing}`);
    t.ok(heroes.some((b) => b.flipX) && heroes.some((b) => b.frame.includes("|side|") && !b.flipX), "側面朝左（翻）與朝右都要有");
    t.ok(heroes.some((b) => b.frame.endsWith("|0")), "出手中（武器不在手上）的姿勢");
    t.ok(descs.some((d) => d.standIns.some((s) => s.kind === "enemy")), "敵人替身");
    for (const name of ["combat", "boss"]) { // #32：景物立牌（樹）與地形
      const sc = snapshot().entries.get(`scenery:${name}`);
      t.ok(sc && sc.trees.length > 0 && sc.trees.every((b) => b.kind === "tree" && sc.frames[b.frame]), `${name} 的景物立牌`);
      t.ok(sc.terrain.min < 0 && sc.terrain.max > 0, `${name} 的地形有高有低`);
    }
  },

  "立牌的前後順序照腳底位置（遠的先畫）；倒地的隊友半透明": (t) => {
    const setups = ["hero.verdedge", "hero.flinttrail", "hero.rimeforge"].map((heroId) => ({ heroId, equipment: startingGear(heroId), hp: null }));
    const world = emptyRoom({ heroSetups: setups, encounter: "none" });
    const [a, b, c] = world.heroes;
    a.y = b.y + 2; c.y = b.y - 1.5; c.x = b.x + 1; a.x = b.x - 1;
    b.knockedOut = true;
    const d = describe(world);
    t.eq(d.billboards.map((x) => x.id), [c.id, b.id, a.id], "照腳底的 y 由小到大（遠到近）");
    t.eq(d.billboards.map((x) => x.sortY), [c.y, b.y, a.y]);
    t.eq(d.billboards.find((x) => x.id === b.id).fade, 0.35, "倒地的隊友半透明（同 1.10）");
  },

  "沒有原版可走格的房間（標題的示範戰鬥）與沒有房間都畫得出來": (t) => {
    const world = enemyArena(["enemy.bristlefoot", "enemy.buttonback"], { room: "room.grove_crossing" });
    advance(world, 90);
    const d = describe(world, 5);
    t.ok(d && d.room === "room.grove_crossing" && d.billboards.length === 1, "英雄的立牌");
    t.ok(d.ground.w === world.room.w + 14 && d.ground.h === world.room.h + 14, "地面＝房間＋外圍 7 格");
    t.eq(describe(null), null, "沒有房間：交給後端的描述是 null（後端畫底色）");
  },
};
