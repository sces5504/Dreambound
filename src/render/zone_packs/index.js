// 區域包的畫面總表：各區域的敵人繪製器與地面主題，合併進 draw_world.js 的 PAINTERS 與 ground.js／lighting.js 的主題。
// 主題欄位（都可省略，省略＝森林預設）：floor／dirt（5 階 RGB 陣列）、litter／grass／flowers（色碼）、tiles（石板縫）、
//   canopy（6 階樹冠色）或 paintCanopy、ambient／ambientBoss（環境光 "rgb(r,g,b)"）、props（場景物件畫法）、tufts（草叢 4×3 色）、
//   sun（光池 { color, intensity }）、glow（發光點 { stem, cap, light } 或 null）、motes（飄浮光點 { colors, density, rise }）、
//   falling（飄落物色碼陣列或 null）、fallSpeed、fallCount、rays（false＝沒有光柱）、rayColor。
import zonedarkcave from "./zone_darkcave.js";
import zonelavaland from "./zone_lavaland.js";
import zonesnowmountain from "./zone_snowmountain.js";
import zonesky from "./zone_sky.js";
import zonedespair from "./zone_despair.js";
import zonespecial from "./zone_special.js";
import zoneforest from "./zone_forest.js";
import zoneink from "./zone_ink.js";

const ALL = [zonedarkcave, zonelavaland, zonesnowmountain, zonesky, zonedespair, zonespecial, zoneforest, zoneink];
export const ZONE_PAINTERS = Object.assign({}, ...ALL.map((p) => p.painters ?? {}));
// 新風格（外觀翻新，docs/VISUAL_STYLE.md）的繪製器：區域包在 styled 列出「繪製器名稱 → 設定」，draw_world.js 才會給它動畫姿勢（state／t／cycle／move）。
//   設定＝{ moves: 招式名稱 → 動作樣式（選用）, phases: 這隻自己的階段分類（選用，見 enemy_anim.js）, looks: 外觀旗標的所有值（選用，檢查工具逐一畫） }
export const ZONE_STYLED = Object.assign({}, ...ALL.map((p) => p.styled ?? {}));
export const ZONE_THEMES = Object.assign({}, ...ALL.map((p) => p.themes ?? {}));
// 選用：projectiles＝投射物 style → 畫法 (ctx, em, p, c, world)（draw_world.js drawProjectile）；
//   draws＝每幀額外的東西 [{ update(world, rc)?, top(sctx, ectx, c, world, rc)?, overlay(octx, world, rc)? }]（renderer.js：update 在更新步驟裡（生成特效、加光源；不能畫）、top 在前景特效之後、overlay 在覆蓋層最後；top／overlay 只能畫、不能改畫面狀態）；
//   HD-2D 新畫面（hd2d/view.js、hd2d/zone_marks.js）照樣呼叫 update（rc＝特效層的 rc，spawn 的 extra 給 lift＝y 裡往上抬的像素），top／overlay 不用，覆蓋層改給 marks＝{ screen, world }（記號表 hd2d/overlay_marks.js 的格式）；選用 hd2d(world, rc)＝只給新畫面的更新步驟。
export const ZONE_PROJECTILES = Object.assign({}, ...ALL.map((p) => p.projectiles ?? {}));
export const ZONE_DRAWS = ALL.flatMap((p) => p.draws ?? []);
// 選用：scenes＝HD-2D 的場景主題（地面主題名稱 → 主題：地形貼圖、景物立牌、地面小物、光與霧），只給新畫面（src/render/hd2d/scene_theme.js 的 sceneOf）。
//   新增一區的場景：寫 zone_<區>_scene.js、在那一區的區域包加 scenes 一行（docs/hd2d/D1_ZONE_RECIPE.md）。
export const ZONE_SCENES = Object.assign({}, ...ALL.map((p) => p.scenes ?? {}));
