// 暮穗林（Zone_Forest，主題 "forest"）的 HD-2D 場景主題：土坡與斷崖底下密密種一層像素立牌樹（#32、#52），地形貼圖、草叢、光與霧都用預設；
// 第六輪量測地形的房間：很深的谷底與被地板包住的坑放苔石與發光的菇、往下的霧淡一點（樹、南邊的規則、草照舊）。
// 呼叫者：zone_forest.js（區域包的 scenes 表）→ zone_packs/index.js 的 ZONE_SCENES → src/render/hd2d/scene_theme.js 的 sceneOf。
// 介面見 scene_theme.js 檔頭；新增一區照 docs/hd2d/D1_ZONE_RECIPE.md。#39 從 scenery.js 搬過來，畫面一個像素都沒變（場景描述快照每個鍵都一樣）。

import { fillScenery } from "../hd2d/scenery_fill.js";
import { paintTree, treeKey, TREE_VARIANTS } from "../hd2d/tree_sprites.js";
import { surfacesOf, vertexAt } from "../hd2d/relief_kit.js";
import { placeObjects } from "../hd2d/placed.js";
import { paintPlant, FOREST_PLANTS } from "../hd2d/plant_sprites.js";
import { hash2 } from "../pixel.js";
import SURFACES from "../../content/scene_surfaces/duskhusk.js";

/** 樹的格：8 種（tree_sprites.js；舊畫面現成的樹幹＋樹冠拼起來）。 */
const TREES = Array.from({ length: TREE_VARIANTS }, (_, v) => ({ key: treeKey(v), paint: () => paintTree(v), kind: "tree" }));

const LIGHT = { dof: { pitNear: 3, pitFar: 10 } }; // 架子（−5）上的樹冠頂端接近地板：低於地面 3 單位以內不糊（預設 0.5），從上面看是一片清楚的森林
/**
 * 量測地形的房間（第六輪）：往下很深的地方（0163 西北、0164 東邊、0176 東南、0181、0162 的谷底，低 7–14）原本被 0.7 的霧整片吃掉＝一大片灰藍、看不出形狀。
 * 低處的霧最多 0.45：谷底的苔地、苔石與發光的菇看得出來，越深越朦朧。霧的顏色、遠處的霧照舊（0156 使用者看過，不動）。
 */
const MEASURED_LIGHT = { fog: { belowMax: 0.45 }, dof: LIGHT.dof };

/** 谷底從這麼低（單位，跟地板比）開始、離地板至少這麼遠才放東西；每 DEEP_STEP 單位一個候選點；發光的菇一間房最多 DEEP_LIGHTS 叢。 */
const DEEP_BELOW = -7, DEEP_DIST = 3, DEEP_STEP = 3, DEEP_LIGHTS = 6;
/** 被地板包住的坑：比地板低這麼多以上才放；候選點每 PIT_STEP 單位一個（谷底隔一個用一個＝DEEP_STEP），PIT_ROCKS 成放苔石（再 6% 發光的菇）。 */
const PIT_BELOW = -1.5, PIT_STEP = DEEP_STEP / 2, PIT_ROCKS = 0.4;
/** 谷底發光的菇：淡青綠的傘；苔石：長滿苔的暗石（森林的色盤換掉菇傘、岩的顏色；灰石在霧裡會變成一顆顆淡色的泡泡）。 */
const GLOW_CAPS = Object.freeze({ ...FOREST_PLANTS, cap: ["#2f5a4a", "#4f8f74", "#9ad8b0"] });
const MOSS_STONE = Object.freeze({ ...FOREST_PLANTS, rock: ["#161d18", "#212d23", "#2e4130", "#46603f"] });
const MOSS_ROCK = { kind: "rock", key: "fo|deeprock", paint: (w, h, v) => paintPlant("rock", w / 16, h / 16, v, MOSS_STONE), minW: 1, maxW: 2.4, minH: 0.4, maxH: 1, top: 0.3, center: true };
const GLOW_SHROOM = { kind: "fungus", key: "fo|glowcap", paint: (w, h, v) => paintPlant("fungus", w / 16, h / 16, v, GLOW_CAPS), minW: 0.7, maxW: 1.3, minH: 0.7, maxH: 1.2, top: 0.2, center: true, light: { r: 2.4, color: [0.55, 1, 0.75], intensity: 0.35, lift: 0.6 } };
/**
 * 量測地形的谷底（低 7 以上、離地板 3 以上）：照雜湊稀稀放苔石（2 成）與發光的菇（6%，最多 DEEP_LIGHTS 叢）——擺放資料的物件格式（placeObjects 用）。
 * 不是植物（視覺包範圍裡的植物照視覺包；空的谷底是原作本來空的，不補樹）；只是裝飾，不碰模擬、不改地形。礦潮穴的谷底（石筍、礦晶）同一個做法。
 */
function deepGround(ter, seed) {
  const out = [], { cell, x0, y0, cols, rows } = ter;
  let lights = 0;
  for (let gy = y0 + 1, j = 0; gy < y0 + (rows - 1) * cell - 1; gy += PIT_STEP, j++) for (let gx = x0 + 1, i = 0; gx < x0 + (cols - 1) * cell - 1; gx += PIT_STEP, i++) {
    const x = gx + (hash2(i, j, seed + 81) - 0.5) * PIT_STEP * 0.8, y = gy + (hash2(i, j, seed + 82) - 0.5) * PIT_STEP * 0.8, k = vertexAt(ter, x, y);
    if (k < 0 || ter.walk[k]) continue;
    const pit = ter.enclosed[k] && ter.heights[k] < PIT_BELOW; // 被地板包住的坑（0171 中間低 3 的坑）：密一點的苔石，看得出是石坑、不是一個暗色的方盒
    const deep = (i % 2 === 0 && j % 2 === 0) && ter.heights[k] <= DEEP_BELOW && ter.dist[k] >= DEEP_DIST; // 谷底：每 DEEP_STEP 單位一個候選點
    if (!pit && !deep) continue;
    const r = hash2(i, j, seed + 83);
    if (r < (pit ? PIT_ROCKS : 0.2)) out.push({ k: "rock", n: "DeepMossRock", x, y, w: 1 + hash2(j, i, seed + 84) * 1.4, d: 1, a: 0, h: 0.4 + hash2(i, j, seed + 85) * 0.6, b: 0 }); // 扁扁的（不是一顆顆蛋）
    else if (r < (pit ? PIT_ROCKS : 0.2) + 0.06 && lights < DEEP_LIGHTS) { lights++; out.push({ k: "fungus", n: "DeepGlowCap", x, y, w: 0.8 + hash2(j, i, seed + 86) * 0.5, d: 0.6, a: 0, h: 0.7 + hash2(i, j, seed + 87) * 0.5, b: 0 }); }
  }
  return out;
}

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
  plant(ctx) {
    fillScenery(ctx, TREES, { shelf: true });
    if (ctx.terrain.measured) placeObjects(ctx, deepGround(ctx.terrain, ctx.seed), (o) => (o.k === "rock" ? MOSS_ROCK : GLOW_SHROOM), { idPrefix: "fill" }); // 量測地形：很深的谷底看得出形狀（不是一片灰霧）；id 開頭 fill＝scenery.js 照樣檢查頂端不蓋進地板、不蓋出口（不是植物，不會被視覺包取代）
  },
  // 高起來的邊緣（issue #60）：預設的形狀；鏡頭那一側是架子＋樹冠（暮穗林・戰鬥 7 的樣子）。
  // 逐邊表面分類（issue #63，地形補充包 V2）：每一段邊照補充包長；暮穗林九成是「往下的崖」（大多是內側也量到同一個低的面＝基準面），
  // basePlane: "down" 照補充包畫成往下（低一層的森林地面、樹長上來高過地板）；改成 "unresolved" 就照沒判定（決定 24–26：北、東、西高起來）。
  relief: (room) => ({ surfaces: surfacesOf(SURFACES, room), basePlane: "down" }),
  light: (room) => (room.specRoom ? MEASURED_LIGHT : LIGHT),
  // 量測地形（three_measured.js）：谷底（低 7 以上）用苔地的圖樣（原本是斷崖的暗土，加上霧整片灰）；崖面門檻照預設——0156 的 45° 土坡是苔地（使用者看過），不換成崖面
  measured: { deepBelow: 7, kinds: { deep: "moss" } },
};
