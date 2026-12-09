// 暮穗林（Zone_Forest，主題 "forest"）的 HD-2D 場景主題：土坡與斷崖底下密密種一層像素立牌樹（#32、#52），地形貼圖、草叢、光與霧都用預設。
// 呼叫者：zone_forest.js（區域包的 scenes 表）→ zone_packs/index.js 的 ZONE_SCENES → src/render/hd2d/scene_theme.js 的 sceneOf。
// 介面見 scene_theme.js 檔頭；新增一區照 docs/hd2d/D1_ZONE_RECIPE.md。#39 從 scenery.js 搬過來，畫面一個像素都沒變（場景描述快照每個鍵都一樣）。

import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintTree, treeKey, TREE_VARIANTS } from "../hd2d/tree_sprites.js";

/** 樹的格：8 種（tree_sprites.js；舊畫面現成的樹幹＋樹冠拼起來）。 */
const TREES = Array.from({ length: TREE_VARIANTS }, (_, v) => ({ key: treeKey(v), paint: () => paintTree(v), kind: "tree" }));

export const FOREST_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "暮穗林",
    text: "暗色森林。地板外的土坡升高、長滿像素樹；鏡頭那一側往下掉成土崖，崖下只露出樹頂。草叢會隨風擺、英雄走過會被推開。",
    notes: [
      "被地板包在中間的那一塊不是懸崖，而是升高的坡、種窄一點的樹。",
      "樹擋到英雄時會淡掉（擋到敵人淡得少一點）。",
    ],
  },
  plant(ctx) { fillScenery(ctx, TREES); },
};
