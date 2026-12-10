// HD-2D 的區域場景主題：一間房的「樣子」由它的地面主題（world.room.theme）決定——每區一份，登記在區域包的畫面總表（src/render/zone_packs/ 各區的 scenes 欄位 → ZONE_SCENES）。
// 呼叫者：scenery.js（景物立牌、地面小物）、three_scenery.js（地形貼圖）、post_desc.js（環境光、霧）、view.js（景物的光）、tests/hd2d_scene.mjs（每區的快照房間）。
// 新增一區的場景：docs/hd2d/D1_ZONE_RECIPE.md（寫一個 zone_<區>_scene.js，在那一區的區域包加一行 scenes）。一份主題有哪些欄位：見下面的 THEME_FIELDS 註解。

import { ZONE_SCENES } from "../zone_packs/index.js";
import { hash2 } from "../pixel.js";

/* THEME_FIELDS ──────────
 * 一份主題（每一欄都可以省略；省略＝跟 #32 的暮穗林以外的區域一樣：只有地形與草叢）：
 * about           給人看的說明 { title（區名）, text（這一區新畫面長什麼樣子，一兩句）, notes（代理自己決定、還沒給使用者看過的，一條一句） }：
 *                   區域場景對照頁 /demos/hd2d_zones/ 與它的截圖集直接讀（#62；每個主題都要有，tests/hd2d_zones_page.test.mjs）。
 * plant(ctx)      進房時種景物立牌（純資料、不碰畫布）：ctx＝{ world, room, seed, terrain（terrain.js）, atlas（貼圖集）, trees（推進去）, frames（格的鍵 → { w, h, ax, ay }）, px（1 單位幾像素） }。
 *                   立牌的欄位同 scenery.js 的樹（id、kind、frame、foot、footH、size、anchor、flipX、lean、fade、shade、sortY）；選用 light＝{ r, color: [r, g, b], intensity, lift }（會發光的景物，例：石燈籠）。
 *                   常用的做法：scenery_fill.js（照地形密密種一層）、placed.js（照規格包碰撞物件的擺放資料放）。
 * terrainPixel(T, kind, x, y)  地形貼圖 64×64 圖樣的一個像素 → [r, g, b]：kind＝"deep"（外圍深處）、"moss"（升高的土坡）、"cliff"（鏡頭那一側往下掉的斷崖）；T＝ground.js 的 themeOf(room)。
 * clutter         地面小物：{ tufts（草叢 4 組 × 3 階的顏色，只給新畫面；不給＝tuft_look.js 的區域主題顏色）, extra(ctx)（其他小物：回傳 clutter.js 那種 { id, kind, frame, … } 的陣列；亂數用自己的種子） }。
 * ambient         環境粒子（只給新畫面）：{ rays: false＝不放陽光的光柱（舊畫面照舊；審查修正 R9 #11） }。
 * light           光與霧（只給新畫面）：{ ambient, ambientBoss（環境光 "rgb(r,g,b)"；不給＝light_sources.js 的 ambientStyle）, fog: { color（[r, g, b] 0–1）, max, belowMax }, dof?（改 post_desc.js DOF 的幾個數字，例 { pitNear, pitFar }；issue #60） }。
 *                   也可以是 (room) → 那樣的物件（同一區量測地形的房間用另一組，舊房間照舊；礦潮穴）。
 * measured        量測地形（第六輪，three_measured.js）的樣子：{ faceNy（法線高度分量小於這個貼崖面）, kinds: { ground, rock, low, deep, face }（每種頂點用 terrainPixel 的哪一個 kind）, deepBelow, floorTile()（地板乘的明暗圖） }。
 *                   不給＝預設（moss／rock／cliff／face）。給量測地形自己的 kind 名字，同一區沒有量測資料的舊房間就不會跟著變。
 * relief          高起來的邊緣（issue #60，第五輪決定 24–27；terrain_relief.js）：{ lip, climb, step, drop, shelf, pool（形狀，單位；省略＝預設）, low(x, y, edge)?（真的低處＝墨池）, stamps?（壓進地形的大石） }，
 *                   或 (room) → 那樣的物件（照房間算低處與大石）。不給＝#32 的舊地形（其他區重做之前都是這樣）。
 *                   ragged?（{ reach, far }：離地板遠的岩脊／架子跟水面的交界照雜訊長出參差的岩塊，熔脊）、drown?（true：四周全是水面的小塊高地沉進水裡，靛痕庭）（審查修正 R9 #9、#13）。
 *                   colors（選用；照顏色畫、換色不用改程式）：{ face, rockface（崖面／大石側面：4 階 [r, g, b] 暗 → 亮）, rock（大石頂面：3 階）, pool（水面：2 色）, moss（縫裡的苔：1 色） }。
 *                   有 relief 時 terrainPixel 多四種 kind（relief.colors 有寫的那幾種照顏色畫，不問 terrainPixel）："face"（崖面：x＝沿著崖、y＝往下）、"rock"（大石的頂面）、"rockface"（大石的側面）、"pool"（墨池的水面）。
 *                   逐邊表面分類（issue #63，地形補充包 V2；docs/hd2d/R2_SURFACE_CLASSES.md）：surfaces（src/content/scene_surfaces/<區>.js 裡這間房的那一份，relief_kit.js surfacesOf；有了就照每段邊的分類長地形，沒有＝上面 #60 的做法）、
 *                   basePlane（"down"＝內側也量到同一個低的面的「往下的崖」照往下畫；"unresolved"＝當成沒判定，照決定 24–26 高起來）、open（"pool"＝沒支撐的邊畫成墨池；不給＝往下的霧）、
 *                   flat（"pool"＝「同高不可走」那一圈畫成淺的水面／冰面（深＝pool、貼圖＝pool、鋪到離邊 flatReach 單位）；不給＝平的，issue #42 霜燧峰的冰湖）。
 * structureColors 構件（橋、階梯、木樁、船；structures.js → three_structures.js）的顏色：{ wood, stone（各 4 階 [r, g, b] 暗 → 亮） }；plant 裡呼叫 structures(ctx.terrain, objects, ctx.structures) 才有構件。
 * snapshot        這一區放進場景描述快照的固定房間：{ room（房間 id）, seed, boss? }（tests/hd2d_scene.mjs → tests/hd2d_scene/zone_<主題>.json）。
 */

/** 沒有登記場景的主題：只有地形與草叢（#32 的暮穗林以外的區域）。 */
const NO_SCENE = Object.freeze({});

/** 地面主題 → 場景主題（沒寫主題＝暮穗林 forest）。 */
export const sceneOf = (theme) => ZONE_SCENES[theme ?? "forest"] ?? NO_SCENE;

/** 這間房的 relief（場景主題的 relief 可以是物件或 (room) → 物件；沒有＝null）。scenery.js 與測試用。 */
export const reliefOf = (scene, room) => (typeof scene.relief === "function" ? scene.relief(room) : scene.relief) ?? null;

/**
 * 地形貼圖的預設圖樣（#32；三種都從區域的地面色 T.floor／T.dirt 來）：deep＝跟地面預繪牆的深處一樣暗；moss＝土坡的苔地；cliff＝斷崖的土。
 * x、y＝圖樣裡的像素（0–63）；回傳 [r, g, b]（0–255，可以有小數）。
 */
export function terrainPixel(T, kind, x, y) {
  if (kind === "face") return rockFacePixel(T.dirt.slice(0, 4).map((c) => c.map((v) => v * 0.7)), x, y, 3, T.floor[2]); // 土崖：暗土夾石塊、偶爾一點苔
  if (kind === "rockface") return rockFacePixel([[34, 36, 40], [52, 55, 58], [74, 76, 78], [98, 100, 98]], x, y, 9);
  if (kind === "rock") return rockTopPixel([[52, 55, 58], [74, 76, 78], [98, 100, 98]], x, y, T.floor[2]);
  if (kind === "pool") { const k = 0.8 + hash2(x >> 2, y >> 2, 3) * 0.2; return [14 * k, 18 * k, 22 * k]; }
  const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
  if (kind === "deep") { const b = T.floor[Math.min(2, Math.floor(n * 2.4 + fine * 0.5))], k = 0.2 + (fine - 0.5) * 0.05; return [b[0] * k, b[1] * k, b[2] * k]; }
  if (kind === "moss") return T.floor[Math.min(4, 1 + Math.floor(n * 2.6 + fine * 0.6))];
  const b = T.dirt[Math.min(2, Math.floor(n * 2 + fine * 0.8))], k = 0.62;
  return [b[0] * k, b[1] * k, b[2] * k];
}

/**
 * 崖面／大石側面的像素（issue #60）：一層一層的石塊（每層約 12 像素、塊寬 10–18 像素、上下錯開），塊的上緣亮一排、下緣與縫最暗——粗塊、像素感。
 * ramp＝4 階顏色（暗 → 亮）[r, g, b]；x＝沿著崖、y＝往下（0–63，圖樣 64×64 重複）；salt＝每種圖樣不一樣；moss＝偶爾長在縫裡的苔（選用）。
 */
export function rockFacePixel(ramp, x, y, salt = 0, moss = null) {
  const off = Math.floor(hash2(x >> 3, salt, 41) * 4); // 層的高低每 8 像素錯開一點（不是整齊的磚）
  const yy = y + off, band = Math.floor(yy / 13), ry = yy % 13;
  const w = 14 + Math.floor(hash2(band, salt, 43) * 12), bx = Math.floor((x + band * 9) / w), rx = (x + band * 9) % w;
  const joint = rx === 0 && hash2(bx, band, salt + 3) > 0.35; // 直的縫不是每塊都有
  if (ry === 0 || joint) return moss && hash2(x, y, salt + 5) > 0.86 ? moss : ramp[0]; // 縫
  const tone = 1 + Math.floor(hash2(bx, band, salt + 7) * 2); // 這一塊亮或暗
  if (ry === 1) return ramp[Math.min(3, tone + 1)]; // 上緣受光
  if (ry >= 11 || (rx === w - 1 && joint)) return ramp[Math.max(0, tone - 1)]; // 下緣的影子
  return hash2(x >> 1, y >> 1, salt + 11) > 0.9 ? ramp[Math.max(0, tone - 1)] : ramp[tone];
}

/** 大石頂面的像素（issue #60）：三階的石面，夾幾塊苔（moss＝顏色；選用）。 */
export function rockTopPixel(ramp, x, y, moss = null) {
  const n = hash2(x >> 3, y >> 3, 51), fine = hash2(x >> 1, y >> 1, 53);
  if (moss && hash2(x >> 4, y >> 4, 55) > 0.62 && fine > 0.35) return moss;
  return ramp[Math.min(2, Math.floor(n * 2 + fine * 0.8))];
}

/**
 * 大石側面「斜斜碎開的岩塊」（礦潮穴、熔脊）：一層 8 像素、一塊 16 像素，塊的縫斜斜的（64 像素接得起來）；上緣亮一排、下緣暗一排。
 * ramp＝4 階（暗 → 亮）；toneSalt／fleckSalt＝塊的明暗與亮點的雜湊；seam(x, y)＝縫的顏色（選用：縫裡夾一點灰）。
 */
export function slantBlockPixel(ramp, x, y, { toneSalt, fleckSalt, seam = null }) {
  const band = y >> 3, ry = y & 7, u = (x + band * 5 + (ry >> 1) + 64) & 63, bx = u >> 4, rx = u & 15;
  if (ry === 0 || rx === 0) return seam ? seam(x, y) : ramp[0];
  const tone = 1 + Math.floor(hash2(bx, band, toneSalt) * 2);
  if (ry === 1) return ramp[Math.min(3, tone + 1)];
  if (ry === 7) return ramp[Math.max(0, tone - 1)];
  return hash2(x >> 1, y >> 1, fleckSalt) > 0.93 ? ramp[3] : ramp[tone];
}

/** relief.colors 有寫 kind 那一種的顏色 → 畫那一種的像素函式 (T, kind, x, y)；沒寫＝null（照 terrainPixel）。 */
export function reliefPixel(colors, kind) {
  const c = colors?.[kind];
  if (!c) return null;
  const moss = colors.moss ?? null;
  if (kind === "face") return (T, k, x, y) => rockFacePixel(c, x, y, 3, moss);
  if (kind === "rockface") return (T, k, x, y) => rockFacePixel(c, x, y, 9);
  if (kind === "rock") return (T, k, x, y) => rockTopPixel(c, x, y, moss);
  if (kind === "pool") return (T, k, x, y) => { const wave = Math.sin(x * 0.35 + Math.sin(y * 0.5) * 1.6 + y * 0.12); return wave > 0.93 && hash2(x >> 1, y >> 1, 13) > 0.4 ? c[1] : c[0].map((v) => v * (0.8 + hash2(x >> 3, y >> 3, 7) * 0.25)); };
  return null;
}
