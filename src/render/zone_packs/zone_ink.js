// 區域包：靛痕庭（Zone_Ink，tier 2）的畫面。靛痕庭的敵人繪製器在 sprites/ink.js、舊畫面的地面主題在 ground.js（THEMES.ink），這裡只有 HD-2D 的場景主題（scenes）。
// 規則見 docs/ZONE_PACK_GUIDE.md；HD-2D 的場景主題見 src/render/hd2d/scene_theme.js 與 docs/hd2d/D1_ZONE_RECIPE.md。
import { INK_SCENE } from "./zone_ink_scene.js";

export default {
  scenes: { ink: INK_SCENE }, // HD-2D 的場景主題（只給新畫面；舊畫面不讀）
};
