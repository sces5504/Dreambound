// 暮穗林（Zone_Forest，主題 "forest"）的 HD-2D 場景主題：土坡與斷崖底下密密種一層像素立牌樹（#32、#52），地形貼圖、草叢、光與霧都用預設。
// 呼叫者：zone_forest.js（區域包的 scenes 表）→ zone_packs/index.js 的 ZONE_SCENES → src/render/hd2d/scene_theme.js 的 sceneOf。
// 介面見 scene_theme.js 檔頭；新增一區照 docs/hd2d/D1_ZONE_RECIPE.md。#39 從 scenery.js 搬過來，畫面一個像素都沒變（場景描述快照每個鍵都一樣）。

import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintTree, treeKey, TREE_VARIANTS } from "../hd2d/tree_sprites.js";
import { surfacesOf } from "../hd2d/relief_kit.js";
import SURFACES from "../../content/scene_surfaces/duskhusk.js";

/** 樹的格：8 種（tree_sprites.js；舊畫面現成的樹幹＋樹冠拼起來）。 */
const TREES = Array.from({ length: TREE_VARIANTS }, (_, v) => ({ key: treeKey(v), paint: () => paintTree(v), kind: "tree" }));

export const FOREST_SCENE = {
  // 給人看的說明（演示頁 /demos/hd2d_zones/ 與截圖集讀；#62）
  about: {
    title: "暮穗林",
    text: "暗色森林。地板是一塊台地：照地形補充包，四周大多是往下的土崖、下面是低一層的森林地面，樹從那裡長上來、樹冠高過地板；鏡頭那一側往下一道崖面，再一層架子，架子上塞滿頂端接近地板的樹冠。草叢會隨風擺、英雄走過會被推開。",
    notes: [
      "補充包把暮穗林九成的邊判成「往下的崖」，其中大多是內外量到同一個低的面（基準面）：照往下畫。想改回北、東、西高起來，把 relief 的 basePlane 換成 \"unresolved\"（截圖對照在 docs/img/hd2d/s63/）。",
      "崖面是暗土夾石塊的像素花紋，明暗分三階（光從左前上方）。",
      "架子上的樹冠不糊（景深照這一區的設定），從上面看是一片清楚的森林。",
      "樹擋到英雄時會淡掉（擋到敵人淡得少一點）。",
    ],
  },
  plant(ctx) { fillScenery(ctx, TREES, { shelf: true }); },
  // 高起來的邊緣（issue #60）：預設的形狀；鏡頭那一側是架子＋樹冠（暮穗林・戰鬥 7 的樣子）。
  // 逐邊表面分類（issue #63，地形補充包 V2）：每一段邊照補充包長；暮穗林九成是「往下的崖」（大多是內側也量到同一個低的面＝基準面），
  // basePlane: "down" 照補充包畫成往下（低一層的森林地面、樹長上來高過地板）；改成 "unresolved" 就照沒判定（決定 24–26：北、東、西高起來）。
  relief: (room) => ({ surfaces: surfacesOf(SURFACES, room), basePlane: "down" }),
  light: { dof: { pitNear: 3, pitFar: 10 } }, // 架子（−5）上的樹冠頂端接近地板：低於地面 3 單位以內不糊（預設 0.5），從上面看是一片清楚的森林
};
