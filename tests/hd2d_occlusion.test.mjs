// HD-2D 景物擋住角色時淡出（issue #46；施工筆記 docs/hd2d/S9_OCCLUSION_FADE.md）。
// 驗的是對外行為：
//   1. 判斷（src/render/hd2d/occlusion.js 的 coverTargets，純函式）：景物立牌（不透明的像素）在畫面上蓋到英雄 → 目標淡到 0.22；只蓋到敵人 → 0.45；
//      角色站在景物前面、或離很遠 → 1；多人時每位英雄都算。用手做的一棵樹，不靠房間的運氣。
//   2. 真的畫面（view.js＋假的繪製後端）：英雄走到樹後面 → 場景描述裡那個立牌的淡出值降低、慢慢降（不是一下跳到底）；
//      沒蓋到的立牌不變；離開後慢慢回到 1；敵人走到樹後面淡到 0.45；第二位英雄走到樹後面也一樣。景物本身（scenery）每一幀還是同一個物件、樹的資料不被改。

import { cameraPose } from "../src/render/hd2d/camera.js";
import { coverTargets, FADE_HERO, FADE_ENEMY } from "../src/render/hd2d/occlusion.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { DT } from "../src/sim/world.js";
import { sharedContent, emptyRoom, startingGear } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();
const ROOM = "room.spec_0173", SEED = 4106; // 暮穗林的一間原版房（#63 起 0162 的邊緣照補充包往下、整間房沒有樹蓋得到人，換成中間有一大塊被包住的區塊的 0173）
const BEHIND = { x: 19.25, y: 31.75 }; // 地板上的一格：地板南緣外的樹，樹冠在畫面上蓋住站在這裡的人（第六輪起樹冠不蓋進地板超過 0.5，只有站在地板邊上的人會被蓋到；#52 起只有南邊的樹蓋得到人）
const OPEN = { x: 19.25, y: 27.75 }; // 往北 4 單位：沒有樹蓋得到，跟上面那格在同一個畫面裡

/** 真的畫面＋假的繪製後端；heroes＝幾位英雄；enemies＝另外放的敵人（emptyRoom 的格式）。回傳 { world, view, backend, frames(n), fadeOf(desc) }。 */
function setup(heroes = 1, enemies = []) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  const setups = Array.from({ length: heroes }, () => ({ heroId: "hero.verdedge", equipment: startingGear("hero.verdedge", { content }), hp: null }));
  const world = emptyRoom({ room: ROOM, seed: SEED, encounter: "none", heroSetups: setups, enemies });
  const backend = fakeBackend();
  const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
  const place = (h, p) => { h.x = p.x; h.y = p.y; };
  const frames = (n) => { for (let i = 0; i < n; i++) { view.tickCamera(world); view.render(world, DT, "game"); } return backend.last; };
  /** 場景描述裡每個景物立牌的淡出值（沒列出來的＝1）：Map<樹的序號, 淡出值>。 */
  const fadeOf = (desc) => new Map((desc.sceneryFade ?? []).map((f) => [f.tree, f.fade]));
  return { world, view, backend, frames, fadeOf, place, restore: fake.restore };
}

/** 手做的一棵樹：腳底在 (20, 14)、平地上，4 單位寬 6 單位高，後仰 35°（跟 scenery.js 的樹同樣的欄位）。 */
const TREE = { id: "tree:0", kind: "tree", foot: { x: 20, y: 14 }, footH: 0, size: { w: 4, h: 6 }, anchor: { x: 0.5, y: 0.95 }, lean: 35, fade: 1, shade: 1, sortY: 14 };
const POSE = cameraPose({ focus: { x: 20, y: 13 }, aspect: 16 / 9 });
const unit = (x, y, hero = true) => ({ x, y, w: 1, h: 1.5, hero });

export default {
  "判斷：英雄站在樹後面（畫面上被樹冠蓋到）→ 目標 0.22；站在樹前面或很遠 → 1": (t) => {
    t.eq(FADE_HERO, 0.22);
    t.eq(coverTargets([TREE], [unit(20, 12)], POSE)[0], FADE_HERO, "樹後面 2 單位（樹冠在畫面上蓋住他）");
    t.eq(coverTargets([TREE], [unit(20, 15.5)], POSE)[0], 1, "樹前面（離鏡頭比較近）：不淡");
    t.eq(coverTargets([TREE], [unit(30, 12)], POSE)[0], 1, "旁邊很遠：不淡");
    t.eq(coverTargets([TREE], [], POSE)[0], 1, "沒有角色：不淡");
  },

  "判斷：只蓋到敵人 → 0.45；英雄跟敵人都蓋到 → 照英雄 0.22": (t) => {
    t.eq(FADE_ENEMY, 0.45);
    t.eq(coverTargets([TREE], [unit(20, 12, false)], POSE)[0], FADE_ENEMY);
    t.eq(coverTargets([TREE], [unit(20, 12, false), unit(20.5, 12)], POSE)[0], FADE_HERO);
  },

  "判斷：多人時每位英雄都算——第一位很遠、第二位在樹後面也淡": (t) => {
    t.eq(coverTargets([TREE], [unit(5, 5), unit(20, 12)], POSE)[0], FADE_HERO);
  },

  "判斷：只算景物不透明的像素——碰到格的空角落不算蓋到": (t) => {
    const canopy = (tree, u, v) => (u - 0.5) ** 2 + (v - 0.35) ** 2 < 0.35 ** 2; // 圓的樹冠（樹幹省略）
    const corner = unit(22.2, 11.2); // 在樹的框的右上角附近
    t.eq(coverTargets([TREE], [corner], POSE)[0], FADE_HERO, "只看框：算蓋到");
    t.eq(coverTargets([TREE], [corner], POSE, { solid: canopy })[0], 1, "看像素：那裡是空的");
    t.eq(coverTargets([TREE], [unit(20, 12)], POSE, { solid: canopy })[0], FADE_HERO, "樹冠正後面：還是蓋到");
    t.eq(coverTargets([TREE], [unit(20, 12)], POSE, { solid: () => false })[0], 1, "整格透明：不淡");
  },

  "判斷：畫面左右對稱——樹在畫面右邊跟鏡像到左邊，同樣的站位結果一樣（透視下後仰的立牌是梯形）": (t) => {
    const at = (x) => ({ ...TREE, foot: { x, y: 14 } });
    for (let off = -2.6; off <= 2.6; off += 0.1) for (const y of [11, 12, 13]) {
      const right = coverTargets([at(20 + 14)], [unit(20 + 14 + off, y)], POSE)[0];
      const left = coverTargets([at(20 - 14)], [unit(20 - 14 - off, y)], POSE)[0];
      t.eq(right, left, `樹在焦點右邊 14、角色再往外 ${off.toFixed(1)}、y ${y}`);
    }
  },

  "判斷：前後照畫出來的深度（地面深度，depth_rule.js；issue #52）——樹只蓋得到它北邊的人；土坡上的樹腳底再高也不會蓋到站在它南邊的人": (t) => {
    const tall = { x: 20, y: 15, w: 1, h: 4, hero: true }; // 樹的腳底南邊 1 單位、4 單位高（首領的大小）
    t.eq(coverTargets([TREE], [tall], POSE)[0], 1, "平地的樹：他在樹前面");
    t.eq(coverTargets([{ ...TREE, footH: 3 }], [tall], POSE)[0], 1, "土坡上 3 單位高的樹：還是在他後面（#52 之前用真的深度，會蓋到）");
    t.eq(coverTargets([{ ...TREE, footH: 3 }], [unit(20, 12)], POSE)[0], FADE_HERO, "土坡上的樹南邊……反過來：人在樹的北邊、被樹冠蓋到");
  },

  "畫面：英雄走到樹後面 → 場景描述裡那個立牌的淡出值慢慢降到 0.22；沒蓋到的立牌不變；離開後慢慢回到 1": (t) => {
    const { world, view, frames, fadeOf, place, restore } = setup();
    try {
      place(world.hero, OPEN);
      view.setWorld(world);
      const scenery = view.scenery;
      t.ok(scenery.trees.length > 100, `這間房有很多樹（${scenery.trees.length}）`);
      t.eq(fadeOf(frames(30)).size, 0, "站在房間中間：沒有立牌變淡（場景描述裡沒有 sceneryFade）");

      place(world.hero, BEHIND);
      const first = fadeOf(frames(1));
      t.ok(first.size >= 1 && first.size <= 4, `蓋到他的只有一兩棵（${first.size}）`);
      for (const [i, f] of first) t.ok(f < 1 && f > 0.8, `第一幀只淡一點點（平順，不是一下跳到底）：第 ${i} 棵 ${f}`);
      const later = fadeOf(frames(60));
      for (const i of first.keys()) t.ok(Math.abs(later.get(i) - FADE_HERO) < 0.01, `一秒後淡到 0.22：第 ${i} 棵 ${later.get(i)}`);
      t.eq([...later.keys()].sort(), [...first.keys()].sort(), "其他的立牌一直是 1");

      place(world.hero, OPEN);
      const back = fadeOf(frames(5));
      for (const i of first.keys()) t.ok(back.get(i) > FADE_HERO && back.get(i) < 1, `離開後慢慢回來：第 ${i} 棵 ${back.get(i)}`);
      t.eq(fadeOf(frames(90)).size, 0, "再過一會兒全部回到 1");

      t.ok(view.scenery === scenery, "景物還是進房時建的那一份（同一個物件）");
      t.ok(scenery.trees.every((b) => b.fade === 1), "景物裡的樹的資料沒有被改（淡出值另外放）");
    } finally { restore(); }
  },

  "畫面：敵人走到樹後面（英雄在旁邊）→ 那棵樹淡到 0.45": (t) => {
    const { world, view, frames, fadeOf, place, restore } = setup(1, [{ id: "enemy.buttonback", dx: 3, dy: 0 }]);
    try {
      const foe = world.entities.find((e) => e.type === "enemy");
      place(world.hero, OPEN); place(foe, { x: OPEN.x + 1, y: OPEN.y + 1 });
      view.setWorld(world);
      t.eq(fadeOf(frames(10)).size, 0, "敵人在空地上：沒有立牌變淡");
      place(foe, BEHIND); // 只動畫面，不推進模擬
      const faded = fadeOf(frames(60));
      t.ok(faded.size >= 1, "蓋到敵人的樹變淡");
      for (const f of faded.values()) t.ok(Math.abs(f - FADE_ENEMY) < 0.01, `淡到 0.45：${f}`);
    } finally { restore(); }
  },

  "畫面：多人時第二位英雄走到樹後面，那棵樹一樣變淡": (t) => {
    const { world, view, frames, fadeOf, place, restore } = setup(2);
    try {
      t.eq(world.heroes.length, 2);
      place(world.heroes[0], OPEN); place(world.heroes[1], OPEN);
      view.setWorld(world);
      t.eq(fadeOf(frames(10)).size, 0);
      place(world.heroes[1], BEHIND); // 第一位（鏡頭跟的那位）留在原地；第二位走到樹後面（同一個畫面裡）
      const faded = fadeOf(frames(60));
      t.ok(faded.size >= 1, "第二位英雄被蓋到的樹變淡");
      for (const f of faded.values()) t.ok(Math.abs(f - FADE_HERO) < 0.01, `淡到 0.22：${f}`);
    } finally { restore(); }
  },
};
