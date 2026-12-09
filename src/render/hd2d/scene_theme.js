// HD-2D 的區域場景主題：一間房的「樣子」由它的地面主題（world.room.theme）決定——每區一份，登記在區域包的畫面總表（src/render/zone_packs/ 各區的 scenes 欄位 → ZONE_SCENES）。
// 呼叫者：scenery.js（景物立牌、地面小物）、three_scenery.js（地形貼圖）、post_desc.js（環境光、霧）、view.js（景物的光）、tests/hd2d_scene.mjs（每區的快照房間）。
// 新增一區的場景：docs/hd2d/D1_ZONE_RECIPE.md（寫一個 zone_<區>_scene.js，在那一區的區域包加一行 scenes）。
//
// 一份主題（每一欄都可以省略；省略＝跟 #32 的暮穗林以外的區域一樣：只有地形與草叢）：
//   about           給人看的說明 { title（區名）, text（這一區新畫面長什麼樣子，一兩句）, notes（代理自己決定、還沒給使用者看過的，一條一句） }：
//                   區域場景對照頁 /demos/hd2d_zones/ 與它的截圖集直接讀（#62；每個主題都要有，tests/hd2d_zones_page.test.mjs）。
//   plant(ctx)      進房時種景物立牌（純資料、不碰畫布）：ctx＝{ world, room, seed, terrain（terrain.js）, atlas（貼圖集）, trees（推進去）, frames（格的鍵 → { w, h, ax, ay }）, px（1 單位幾像素） }。
//                   立牌的欄位同 scenery.js 的樹（id、kind、frame、foot、footH、size、anchor、flipX、lean、fade、shade、sortY）；選用 light＝{ r, color: [r, g, b], intensity, lift }（會發光的景物，例：石燈籠）。
//                   常用的做法：scenery_fill.js（照地形密密種一層）、placed.js（照規格包碰撞物件的擺放資料放）。
//   terrainPixel(T, kind, x, y)  地形貼圖 64×64 圖樣的一個像素 → [r, g, b]：kind＝"deep"（外圍深處）、"moss"（升高的土坡）、"cliff"（鏡頭那一側往下掉的斷崖）；T＝ground.js 的 themeOf(room)。
//   clutter         地面小物：{ tufts（草叢 4 組 × 3 階的顏色，只給新畫面；不給＝tuft_look.js 的區域主題顏色）, extra(ctx)（其他小物：回傳 clutter.js 那種 { id, kind, frame, … } 的陣列；亂數用自己的種子） }。
//   light           光與霧（只給新畫面）：{ ambient, ambientBoss（環境光 "rgb(r,g,b)"；不給＝light_sources.js 的 ambientStyle）, fog: { color（[r, g, b] 0–1）, max, belowMax } }。
//   snapshot        這一區放進場景描述快照的固定房間：{ room（房間 id）, seed, boss? }（tests/hd2d_scene.mjs → tests/hd2d_scene/zone_<主題>.json）。

import { ZONE_SCENES } from "../zone_packs/index.js";
import { hash2 } from "../pixel.js";

/** 沒有登記場景的主題：只有地形與草叢（#32 的暮穗林以外的區域）。 */
const NO_SCENE = Object.freeze({});

/** 地面主題 → 場景主題（沒寫主題＝暮穗林 forest）。 */
export const sceneOf = (theme) => ZONE_SCENES[theme ?? "forest"] ?? NO_SCENE;

/**
 * 地形貼圖的預設圖樣（#32；三種都從區域的地面色 T.floor／T.dirt 來）：deep＝跟地面預繪牆的深處一樣暗；moss＝土坡的苔地；cliff＝斷崖的土。
 * x、y＝圖樣裡的像素（0–63）；回傳 [r, g, b]（0–255，可以有小數）。
 */
export function terrainPixel(T, kind, x, y) {
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "deep") { const b = T.floor[Math.min(2, Math.floor(n * 2.4 + fine * 0.5))], k = 0.2 + (fine - 0.5) * 0.05; return [b[0] * k, b[1] * k, b[2] * k]; }
  if (kind === "moss") return T.floor[Math.min(4, 1 + Math.floor(n * 2.6 + fine * 0.6))];
  const b = T.dirt[Math.min(2, Math.floor(n * 2 + fine * 0.8))], k = 0.62;
  return [b[0] * k, b[1] * k, b[2] * k];
}
