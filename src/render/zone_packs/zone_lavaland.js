// 區域包：熔脊（Zone_LavaLand，tier 1）的畫面——敵人繪製器（painters，素材清單的 painter 名稱）與地面主題（themes，房間 params.theme）。
// 規則見 docs/ZONE_PACK_GUIDE.md。繪製器在 zone_lavaland_sprites.js，主題（地面色、場景物件、邊界崖）在 zone_lavaland_theme.js；HD-2D 的場景主題在 zone_lavaland_scene.js。
import { paintCinderwalker, paintRiftspider, paintLavaPillar, paintForgefist, paintScorchtracker, paintCinderTitan, LAVA_STYLED } from "./zone_lavaland_sprites.js";
import { LAVALAND_THEME } from "./zone_lavaland_theme.js";
import { LAVALAND_SCENE } from "./zone_lavaland_scene.js";

export default {
  painters: {
    lavaCinderwalker: paintCinderwalker,
    lavaRiftspider: paintRiftspider,
    lavaPillar: paintLavaPillar,
    lavaForgefist: paintForgefist,
    lavaScorchtracker: paintScorchtracker,
    lavaCinderTitan: paintCinderTitan,
  },
  styled: LAVA_STYLED, // 新風格（外觀翻新）：這幾個繪製器會拿到動畫姿勢
  themes: { lavaland: LAVALAND_THEME },
  scenes: { lavaland: LAVALAND_SCENE }, // HD-2D 的場景主題（#41；zone_lavaland_scene.js）
};
