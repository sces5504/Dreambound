// 「畫成一條水平線」的地面特效清單（票 #18）：使用者點名的冰環、地震之外，同一類還有誰、哪些招在用。
// 清單本身是看圖挑的（FLAT；量測分不出「橢圓的地面」與「一條線」），這支工具負責：把每個特效用預設大小離線畫成連續圖
// （白圈＝同樣寬度的圓形判定會蓋到的地面，對照用）、從配方表找出誰在用，寫成對照頁「其他同類」那一區讀的清單。
// 用法：node tools/fx_compare/flat_list.mjs → docs/img/fx_compare/flat/＋demos/fx_compare/flat.json。只讀配方，不改任何東西。
// 12 個都改了（票 #18–#20；使用者 2026-12-08：「也換成新版本」），每個畫出改之前／改之後兩張：
// 腳下本來就有一個圓環的（特效事實登記 flat）＝「前後拉開一點」（fxGround）；真的沿一條線排開的＝換成俯視的自製模組（to）。

import fs from "node:fs";
import * as RECIPES from "../../src/content/fx_recipes.js";
import { SKILL_FX, ESSENCE_FX } from "../../src/content/skill_fx_recipes.js";
import { sharedContent } from "../../tests/arena.mjs";
import { fxMeasured, fxFamily, fxGround, fxFacts } from "../../src/content/fx_facts.js";
import { loadFxModule } from "../../src/render/pixelfx_cores.js";
import { renderStrip, writePng, PX } from "./render.mjs";
import { t } from "../../src/content/locale.js";

/** 看圖挑出來的：地面上的範圍特效，但圖樣沿一條水平線排開（看不出前後打到哪）。why＝它畫的是什麼。 */
const FLAT = [
  { fx: "ice/frost-nova", why: "冰刺沿水平線往左右爆開", to: "custom/ice-spike-ring", radius: 104 },
  { fx: "nature/quake", why: "一道水平的裂縫＋震起的石板", to: "custom/quake-ring", radius: 118 },
  { fx: "impacts/ground-slam", why: "砸地：腳下有一個很扁的衝擊波環，塵土沿地面往左右衝、碎石往上噴" },
  { fx: "lightning/thunderclap", why: "雷鳴：腳下有一個很扁的衝擊波環往外推開" },
  { fx: "impacts/heavy-landing", why: "落地：兩圈塵土貼著地面往外滾（很扁，看起來像往左右滾）" },
  { fx: "explosions/dirt-explosion", why: "土石爆炸：土柱往上，土塊與塵土落在一條水平線上，炸開的那一圈與坑很扁", to: "custom/dirt-burst", radius: 110 },
  { fx: "shadow/shadow-tendrils", why: "觸手從一灘很扁的暗池伸出來" },
  { fx: "nature/earth-spike", why: "石刺往上冒，碎石與塵土沿一條水平線散開", to: "custom/earth-spike", radius: 90 },
  { fx: "nature/thorns", why: "一排荊棘沿水平線往右長出來（區段房門沿門線長的荊棘照舊用它：門本來就是一條線）", to: "custom/thorn-ring", radius: 60 },
  { fx: "ice/icicle-fall", why: "冰錐落下，碎冰與霜氣沿一條水平線散開", to: "custom/icicle-drop", radius: 64 },
  { fx: "nature/poison-cloud", why: "毒雲貼著一條地面線飄", to: "custom/poison-fog", radius: 100 },
  { fx: "nature/toxic-puddle", why: "毒池：側視的一條，幾乎沒有前後", to: "custom/toxic-pool", radius: 42 },
];

const content = sharedContent();
const nameOf = (id) => { const s = t(`${id}.name`); return s && s !== `${id}.name` ? s : null; };
/** 配方表裡誰用了哪個特效：特效 → [{ where, fit }]。 */
function usage() {
  const uses = new Map();
  const walk = (v, where) => {
    if (Array.isArray(v)) return v.forEach((x) => walk(x, where));
    if (!v || typeof v !== "object") return;
    if (typeof v.fx === "string") { if (!uses.has(v.fx)) uses.set(v.fx, new Map()); uses.get(v.fx).set(where, !!v.fit || uses.get(v.fx).get(where) === true); }
    for (const [k, x] of Object.entries(v)) if (k !== "fx" && k !== "actor") walk(x, where);
  };
  for (const [id, r] of [...Object.entries(SKILL_FX), ...Object.entries(ESSENCE_FX)]) if (content.has?.(id) ?? content.get(id)) walk(r, nameOf(id) ? `${nameOf(id)} ${id}` : id);
  for (const [tbl, v] of Object.entries(RECIPES)) if (/_FX$/.test(tbl) && v && typeof v === "object") for (const [k, r] of Object.entries(v)) walk(r, k.startsWith("enemy.") && nameOf(k) ? `${nameOf(k)} ${k}` : `${tbl} ${k}`);
  return uses;
}

const imgDir = new URL("../../docs/img/fx_compare/flat/", import.meta.url);
fs.mkdirSync(imgDir, { recursive: true });
const uses = usage(), out = [];
for (const { fx, why, to, radius } of FLAT) {
  const mod = await loadFxModule(fx), box = fxMeasured(fx).box, half = Math.max(box[0], box[1]);
  const shapes = [{ kind: "circle", x: 0, y: 0, r: half / PX }];
  const draw = (name, m, opts, extra) => renderStrip(new Map([[name, m]]), [{ name, x: 0, y: 0, opts, extra }], { shapes, hero: { x: 0, y: 0, dir: 0 }, view: { x: -150, y: -150, w: 300, h: 300 } });
  const strip = draw(fx, mod, {}, {}), file = `${fx.replace("/", "_")}.png`;
  writePng(new URL(file, imgDir), strip.img);
  // 改之後：腳下的圓環前後拉開（特效事實的 flat），或換成俯視的自製模組（to；radius＝畫這張圖用的半徑）
  const ground = fxGround(fx), after = ground || to ? `${fx.replace("/", "_")}_after.png` : null;
  if (to) writePng(new URL(after, imgDir), draw(to, await loadFxModule(to), { radius }, {}).img);
  else if (ground) writePng(new URL(after, imgDir), draw(fx, mod, {}, { scaleY: ground.ky, band: ground.band }).img);
  const flat = fxFacts(fx).flat;
  const fixed = to ? `換成俯視的 ${to}（照特效庫的 ${fx} 改寫；地上的東西攤在一個橢圓上，前後 ÷ 左右 0.6）。原本用它的招都換了，下面列的是現在用新版本的`
    : ground ? `腳下的圓環前後拉開（前後 ÷ 左右從特效庫的 ${flat} 變成 0.3）；只拉貼地的那一層，往上噴的部分沒有拉長。所有用到它的招都一起變` : null;
  const where = [...(uses.get(to ?? fx) ?? new Map())].map(([w, fit]) => ({ where: w, fit }));
  out.push({ fx, why, family: fxFamily(fx), box, image: `docs/img/fx_compare/flat/${file}`, cell: strip.cell, frames: strip.times.length, where, ...(after ? { after: `docs/img/fx_compare/flat/${after}`, fixed, ...(to ? { to, toFamily: fxFamily(to) } : {}) } : {}) });
  console.log(fx, to ? `→ ${to}` : ground ? "拉開" : "沒改", `；${where.length} 處在用`);
}
fs.writeFileSync(new URL("../../demos/fx_compare/flat.json", import.meta.url), JSON.stringify({ note: "node tools/fx_compare/flat_list.mjs 產生", items: out }, null, 1) + "\n");
