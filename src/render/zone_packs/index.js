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

const ALL = [zonedarkcave, zonelavaland, zonesnowmountain, zonesky, zonedespair, zonespecial];
export const ZONE_PAINTERS = Object.assign({}, ...ALL.map((p) => p.painters ?? {}));
export const ZONE_THEMES = Object.assign({}, ...ALL.map((p) => p.themes ?? {}));
// 選用：projectiles＝投射物 style → 畫法 (ctx, em, p, c, world)（draw_world.js drawProjectile）；
//   draws＝每幀額外畫的東西 [{ top(sctx, ectx, c, world, rc)?, overlay(octx, world, rc)? }]（renderer.js：top 在前景特效之後、overlay 在覆蓋層最後）。
export const ZONE_PROJECTILES = Object.assign({}, ...ALL.map((p) => p.projectiles ?? {}));
export const ZONE_DRAWS = ALL.flatMap((p) => p.draws ?? []);
