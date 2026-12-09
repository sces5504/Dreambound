// 區域包：風桅群島（Zone_Sky，tier 2）的畫面——敵人繪製器（painters，素材清單的 painter 名稱）與地面主題（themes，房間 params.theme）。
// 規則見 docs/ZONE_PACK_GUIDE.md。繪製器在 zone_sky_sprites.js，地面主題與場景物件在 zone_sky_props.js；HD-2D 的場景主題（scenes）在 zone_sky_scene.js。
// painter 名稱一律加 sky 前綴（ZONE_PAINTERS 會蓋過同名的共用繪製器，例如英雄召喚物 littleBaam）。
import { paintSkyPrismrunner, paintSkyLumenhulk, paintSkyVinehulk, paintSkyGustling, paintSkyStarseed, paintSkyDuskweaver, SKY_STYLED } from "./zone_sky_sprites.js";
import { SKY_THEME } from "./zone_sky_props.js";
import { SKY_SCENE } from "./zone_sky_scene.js";

export default {
  painters: {
    skyPrismrunner: paintSkyPrismrunner, skyLumenhulk: paintSkyLumenhulk, skyVinehulk: paintSkyVinehulk,
    skyGustling: paintSkyGustling, skyStarseed: paintSkyStarseed, skyDuskweaver: paintSkyDuskweaver,
  },
  styled: SKY_STYLED, // 新風格（外觀翻新）：這幾個繪製器會拿到動畫姿勢
  scenes: { sky: SKY_SCENE }, // HD-2D 的場景主題（只給新畫面；舊畫面不讀；zone_sky_scene.js）
  themes: { sky: SKY_THEME },
};
