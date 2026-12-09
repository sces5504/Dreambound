// 區域包：暮穗林（Zone_Forest，tier 0）的畫面。暮穗林的敵人繪製器與地面主題在共用的地方（sprites/forest.js、ground.js 的預設），這裡只有 HD-2D 的場景主題（scenes）。
// 規則見 docs/ZONE_PACK_GUIDE.md；HD-2D 的場景主題見 src/render/hd2d/scene_theme.js 與 docs/hd2d/D1_ZONE_RECIPE.md。
import { FOREST_SCENE } from "./zone_forest_scene.js";

export default {
  scenes: { forest: FOREST_SCENE }, // HD-2D 的場景主題（只給新畫面；舊畫面不讀）
};
