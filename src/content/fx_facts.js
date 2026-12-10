// 特效事實：每個特效（特效庫 pixelfx、擴充特效庫 ext/ 與自製模組 custom/）「自己的事」只寫在這裡——怎麼照判定縮放、原始大小、方向偏移、手的位置、
// 亮度上限、聲音家族、會不會畫身體、能不能當技能特效、是不是不經配方直接用的。跟哪個記憶用它無關的才放這裡；配方（哪一招播什麼）在
// src/content/fx_recipes.js 與 skill_fx_recipes.js。新增或換一個特效：只在這個檔登記（docs/FX_PIPELINE.md「特效事實」）。
// 呼叫者：src/render/fx_player.js（播放）、src/render/hd2d/fx_store.js（預載）、src/audio/fx_sounds.js（聲音家族）、
//   src/content/content_rules.js（內容規約）、tools/fx_compare/（錄製與對照）、tests/fx_facts.test.mjs。
// 只有資料與純函式：不碰畫面、不載入特效模組（node 測試與內容檢查都會載入它）。模擬不讀它。

import { fxFromExt, fxFile } from "./fx_files.js";
import { FX_MEASURED } from "./fx_measured.js"; // 量測工具產生的：有哪些特效、大小選項的預設值、實際畫到的範圍
import { FX_PLACEMENT, FX_MIXED, FX_SPLIT, FX_FLATTEN, FX_PAINT_PLACE } from "./fx_placement.js"; // 擺法（HD-2D 新畫面：貼地／立起來；混合型；拆成兩層；貼地時自己壓平）

/**
 * 每個特效的事實（沒列的特效＝全部用預設）。欄位：
 *   size＝照判定縮放時設定的選項（特效自己有大小選項的）；width＝長方形判定的寬另外交給哪個選項；arc＝扇形判定的半角另外交給哪個選項（配方 opts 寫死的優先）；k＝預設倍率（配方的 k 優先）；
 *   raw＝原始半徑（像素）：沒有大小選項的特效，整個照「判定大小 ÷ raw」縮放（src/render/pixelfx_scale.js）。
 *     數字來自量測（fx_measured.js 的 box 左右較大的那邊）或看圖調過的（有註明）。size 與 raw 都沒有＝這個特效不能照判定縮放；
 *     rise＝圖樣的中心浮在原點上方幾像素（只給「整體縮放」用）：照判定縮放時往下補 rise × 倍率，圖樣的中心才會落在判定的中心；
 *   配方只寫 fit: true（怎麼縮放由這裡決定）；換算在最下面的 fxFit。
 *   flat＝特效腳下那個圓環「前後 ÷ 左右」的比例（特效庫畫得很扁，像一條線；數字抄自特效庫的程式）：播放時把貼地的那一層
 *     前後拉開到 GROUND_TILT（斜視角看地上的圓；往上噴的煙、石頭、閃電不跟著拉長）。見最下面的 fxGround；
 *     flatR＝那個圓環最大的半徑（像素；只有沒有大小選項、而且量到的寬度比圓環大很多的特效要寫，用來算「貼地那一層」多厚）；
 *   angleOffset＝原圖方向偏移（特效庫的刀光是側視「面向右」、弧形偏上，轉一點才對準）；
 *   hand＝側視人物「手上」的發射點（特效庫程式裡的 HX/HY，相對原點的像素）；lift＝補正後往上抬幾像素（配方沒寫 dy 時用）；
 *   turnOnly＝只在旋轉時補手的位置（不旋轉的用法本來就是側視的手高，例：燼角伏獸抓住）；見 handShift；
 *   maxLight＝亮度上限；float＝「漂浮型」特效的本體畫在原點（地面）上方幾像素：當投射物本體時往下補回來，本體才會對準真正的投射物；
 *   family＝聲音家族（沒寫的看分類 FAMILY_BY_CATEGORY）；命中震動的輕重也看它（src/render/skill_fx.js）；
 *   body＝會畫出「身體」（把角色藏起來、自己畫一個會抖動／燃燒／消散的身體）：配方一定要寫 actor，不然特效庫畫它自己的灰色替身人形；
 *   direct＝不經配方、直接用名稱產生的環境／介面特效（營火、火盆、祭壇光柱、幻膚狀態圖示）：要預先載入；
 *   tilt＝特效自己把地上的圓畫成前後壓扁的橢圓（假斜視）的比例「前後 ÷ 左右」（抄自自製模組的 SQ／SQUASH 常數）：HD-2D 的新畫面貼地時前後拉回 1 ÷ tilt，
 *     地上的圓才是真的圓（舊畫面照舊；見 fxTilt）。擺法（貼地／立起來）在 src/content/fx_placement.js。
 */
const FACTS = {
  // ---- 近戰（側視的刀光：方向偏移、手的位置） ----
  "melee/sword-slash": { size: "radius", k: 0.85, angleOffset: 0.75, hand: [6, -26], lift: -6 },
  // 交叉斬、爪擊、連刺：只補「垂直於方向」的那段高度（交叉點／爪痕／大斬在原點前方 24–39 像素：配方把這段當成往前的打擊距離，保留）。
  //   槌擊（hammer-smash）不補：它砸在地面線上、碎石往下掉，旋轉後重力方向也跟著轉，偏移補不回來 → 配方改用 face（只左右鏡像）。
  "melee/double-slash": { angleOffset: 0.4, hand: [0, -23], lift: -6, turnOnly: true },
  "melee/claw-swipe": { hand: [0, -21], lift: -6, turnOnly: true },
  "melee/dagger-flurry": { hand: [0, -26], lift: -6, turnOnly: true },
  "melee/spin-slash": { size: "radius", k: 0.9 },
  "melee/thrust": { size: "reach", k: 1, hand: [9, -20], lift: -6 },
  "melee/whip-crack": { size: "length", k: 1, hand: [11, -21], lift: -6 },
  "melee/uppercut": { family: "blunt" },
  "fire/flamethrower": { size: "reach" },
  // ---- 手上的蓄力 ----
  "arcane/spell-charge": { hand: [15, -22], lift: -10 },
  "lightning/charge-up": { hand: [15, -21], lift: -10 },
  // ---- 漂浮的球（當投射物本體時往下補） ----
  "water/water-orb": { size: "radius", float: 52 },
  "arcane/arcane-orb": { float: 52 },
  "shadow/void-orb": { float: 62, family: "implosion" },
  "lightning/ball-lightning": { float: 42 },
  // ---- 以身體或落點為中心的圓 ----
  "fire/fire-ring": { size: "reach", k: 1 },
  "lightning/thunderclap": { size: "reach", k: 1, flat: 0.18 }, // flat：地上的衝擊波環（特效庫 band 的 sy）
  "impacts/ground-slam": { size: "reach", k: 1, raw: 60, flat: 0.16, family: "slam" }, // raw 是看圖調的（屠場重斬的遠端砸地用整體縮放 fit: "scale"）
  "nature/quake": { size: "reach", k: 1, family: "slam" },
  "holy/heal-aoe": { size: "reach", k: 1, family: "heal" },
  "ice/frost-nova": { size: "reach", k: 1 },
  "holy/divine-shield": { size: "radius", k: 1, maxLight: 0.1, family: "holy" }, // 護盾泡泡：太亮會變成白團蓋住英雄
  "scifi/force-field": { size: "radius", k: 1, maxLight: 0.15 },
  "explosions/implosion": { raw: 85, family: "implosion" },
  "shadow/dark-explosion": { raw: 105 }, // 看圖調的（量到的最外緣是 124，外圈很淡）
  "scifi/emp-blast": { size: "radius", family: "lightning" },
  "nature/toxic-puddle": { size: "width", family: "nature" }, // width＝水窪的半寬
  "holy/sunburst": { raw: 47 }, "arcane/rune-circle": { raw: 50 }, "nature/leaf-storm": { raw: 50 },
  "shadow/hex-sigil": { raw: 28, rise: 50 }, // 符環的半徑與圓心高度（特效庫程式的 RO、CY；量到的 56 含往內收的光線）
  "shadow/shadow-flames": { raw: 20 }, "ice/snowflake-burst": { raw: 51 },
  // 爆炸類的 raw 是看圖量的「火球／光球本體」的半徑（量測的 box 含飛出去的碎屑與煙，會大一倍）
  "explosions/small-explosion": { raw: 48 }, "explosions/plasma-explosion": { raw: 48 }, "arcane/mana-burst": { raw: 48 }, "shadow/grasping-hands": { raw: 50 },
  // ---- 投射物 ----
  "projectiles/plasma-shot": { size: "size" },
  "projectiles/laser-bolt": { size: "length", family: "beam" },
  // ---- 只有聲音家族跟分類不同的 ----
  "impacts/heavy-landing": { family: "slam", flat: 0.18 }, // flat：往外滾的兩圈塵土（特效庫的塵環 sy 0.2、塵土的前後速度 0.16）
  "explosions/dirt-explosion": { family: "slam" },
  "shadow/shadow-tendrils": { flat: 0.17, flatR: 47, raw: 47 }, // flat：觸手冒出來的那一灘暗池（特效庫 floorPool 的 0.17、半徑 40 加外緣）
  "nature/earth-spike": { family: "slam" },
  "impacts/hit-spark": { family: "blunt" }, "impacts/blunt-hit": { family: "blunt" }, "impacts/crit-hit": { family: "blunt" }, "impacts/bullet-impact": { family: "blunt" },
  "impacts/ricochet": { family: "blunt" }, "impacts/hit-flash": { family: "blunt" }, "impacts/parry": { family: "blunt" },
  "shadow/black-hole": { family: "implosion" }, "shadow/eclipse": { family: "implosion" }, "water/whirlpool": { family: "implosion" },
  "holy/heal": { family: "heal" }, "nature/healing-bloom": { family: "heal" },
  // ---- 會畫身體的（配方要寫 actor） ----
  "status/rage": { body: true }, "status/haste": { body: true }, "status/frozen": { body: true }, "status/poisoned": { body: true },
  "status/petrified": { body: true }, "status/slowed": { body: true }, "lightning/electrified": { body: true },
  "arcane/blink-in": { body: true }, "arcane/blink-out": { body: true }, "scifi/warp-in": { body: true }, "scifi/warp-out": { body: true }, "scifi/glitch": { body: true },
  "spawn/disintegrate": { body: true }, "spawn/soul-rise": { body: true }, "spawn/dissolve-burn": { body: true }, "spawn/shatter-death": { body: true },
  "status/burning": { body: true, direct: true },
  "status/bleeding": { family: "blunt" },
  // ---- 不經配方直接用的 ----
  "fire/campfire": { direct: true }, "fire/brazier": { direct: true }, "pickups/loot-beam": { direct: true },
  "status/confused": { direct: true }, "status/cursed": { direct: true }, "status/stunned": { direct: true },
  // ---- 自製模組（src/render/fx_custom/） ----
  "custom/energy-beam": { size: "length", k: 1, family: "beam" },
  "custom/bolt-link": { size: "length", k: 1, family: "lightning" },
  "custom/blade-cyclone": { size: "radius", k: 1, family: "blade" },
  "custom/ground-zone": { tilt: 0.8, size: "radius", k: 1, family: "arcane" },
  "custom/guard-arc": { size: "radius", k: 1, family: "holy" },
  "custom/guard-wall": { tilt: 0.6, size: "radius", arc: "halfArc", k: 1, family: "holy" }, // 格擋的盾牆（照 impacts/shield-block 的格紋改寫，票 #15；取代 guard-arc 與手寫的弧線）
  "custom/crescent-wave": { family: "blade" },
  "custom/sword-wave": { size: "radius", family: "blade" }, "custom/arc-sweep": { size: "radius", arc: "halfArc", family: "blade" }, "custom/crescent-slash": { size: "radius", arc: "halfArc", family: "blade" },
  "custom/claw-rake": { size: "length", width: "width", family: "blade" }, "custom/cleave-crack": { size: "length", width: "width", family: "slam" },
  // 俯視的地面特效（照特效庫同名的側視特效改寫，票 #20）：地上的東西攤在一個橢圓上，radius＝左右的半寬；家族跟原本的一樣
  "custom/toxic-pool": { tilt: 0.6, size: "radius", family: "nature" }, "custom/poison-fog": { tilt: 0.6, size: "radius", family: "nature" }, "custom/thorn-ring": { tilt: 0.6, size: "radius", family: "nature" },
  "custom/earth-spike": { tilt: 0.6, size: "radius", family: "slam" }, "custom/icicle-drop": { tilt: 0.6, size: "radius", family: "ice" }, "custom/dirt-burst": { tilt: 0.6, size: "radius", family: "slam" }, // radius＝碎石／碎冰散多遠（石刺、冰錐本身的大小不跟著變）
  "custom/quake-ring": { tilt: 0.6, size: "radius", family: "slam" }, // 俯視的地裂（照 nature/quake 改寫）：家族跟它一樣
  "custom/jaw-chomp": { size: "radius", family: "blunt" }, "custom/spark-pop": { tilt: 0.8, size: "radius", family: "blunt" },
  "custom/ice-spike-ring": { tilt: 0.6, size: "radius", family: "ice" }, "custom/frost-cone": { size: "radius", arc: "halfArc", family: "ice" }, "custom/cone-wave": { size: "radius", arc: "halfArc", family: "shadow" },
  "custom/fire-cone": { size: "radius", arc: "halfArc", family: "fire" }, // 火焰錐（烈焰霰彈；照 fire/fire-breath 改寫，票 #14）
  "custom/flame-trail": { size: "distance" },
  // ---- 擴充特效庫（src/vendor/pixelfx_ext/，名稱開頭 ext/）：分類的家族不對的個別寫 ----
  "ext/ninjutsu/chidori-rush": { family: "lightning" }, "ext/ninjutsu/kirin": { family: "lightning" }, "ext/ninjutsu/lightning-blade": { family: "lightning" },
  "ext/ninjutsu/great-fireball": { family: "fire" }, "ext/ninjutsu/phoenix-flower": { family: "fire" }, "ext/ninjutsu/amaterasu": { family: "fire" },
  "ext/ninjutsu/water-dragon": { family: "water" }, "ext/ninjutsu/water-wall": { family: "water" }, "ext/ninjutsu/earth-wall": { family: "blunt" },
  "ext/kami/susanoo-thunder": { family: "lightning" }, "ext/fanren/evil-warding-thunder": { family: "lightning" }, "ext/senjutsu/wind-shuriken": { family: "blade" },
  "ext/miku/leek-smash": { family: "blunt" }, "ext/dnf/launcher-volley": { family: "explosion" },
};

/**
 * 分類（名稱「/」前面那段；擴充特效庫先去掉 "ext/"）→ 聲音家族。沒列的分類（status、projectiles、custom…）＝沒有家族，除非上面個別寫了。
 * 第二行是擴充特效庫才有的分類（2026-12-08 看過每個特效的圖之後定的；分類裡混了別種元素的，個別寫在 FACTS 最後一段）。
 * weapons（武器擺設）、world（整張地圖）、mobs（小怪本體）沒有家族：它們不能當技能特效。
 */
const FAMILY_BY_CATEGORY = {
  melee: "blade", impacts: "blunt", explosions: "explosion", fire: "fire", ice: "ice", lightning: "lightning", holy: "holy",
  shadow: "shadow", arcane: "arcane", nature: "nature", water: "water", scifi: "beam", critters: "nature", spawn: "arcane",
  dnf: "blade", thrown: "blade", dragonball: "beam", konosuba: "explosion", kami: "holy", fanren: "arcane", miku: "arcane", ninjutsu: "arcane", senjutsu: "arcane",
};

/**
 * 不能當技能特效的（名稱開頭符合就算，所以可以寫整個分類 "moves/"）：光柱類（擋視野）、側視人物動作、天氣、轉場、介面（使用者回饋 2026-11-27）；
 * 第二行起是 2026-11-27 夜間檢查：高聳／漏斗擋視野、畫的是道具或把角色變成石頭冰塊、側視槍口。
 * ice-shatter／pickups 畫的是物件（冰磚、寶石），不是特效；impact-frame 整個畫面閃白（亮度檢查最高）。
 * 最後一行是擴充特效庫（2026-12-08；規則先去掉 "ext/" 再比，所以上面的 moves/、ui/、pickups/… 對擴充的同名分類也有效）：
 *   weapons/＝武器擺設、world/＝整張戰鬥地圖、mobs/＝小怪本體與牠的動作；個別的＝畫物件或人物（武器、火砲、角色、瓶子、分身）、
 *   整個畫面閃白或蓋滿（爆裂的最後一擊、太陽閃光）、帶數字與舞台燈（安可）。
 * 禁用只管「不能寫進記憶／精華的配方」：檔案都留在庫裡，場景、介面、過場可以直接用（標 direct 或寫在場景事件的配方）。
 */
const BANNED = ["holy/holy-pillar", "arcane/magic-circle-cast", "spawn/respawn-beam", "pickups/loot-beam", "holy/blessing", "holy/resurrection", "moves/", "weather/", "transitions/", "ui/", "explosions/nuke", "ice/ice-shatter", "pickups/",
  "fire/torch", "lightning/plasma-ball", "scifi/energy-core", "explosions/barrel-explosion", "arcane/portal", "water/rain-splash", "scifi/tractor-beam", "projectiles/flare", "status/petrified", "spawn/shatter-death", "explosions/firework-burst", "nature/tornado", "fire/fire-tornado", "ice/blizzard-vortex", "shadow/soul-drain", "water/bubbles", "explosions/smoke-bomb", "projectiles/muzzle-shotgun", "fire/campfire", "fire/brazier", "fire/candle", "lightning/tesla-coil", "lightning/spark-arc", "water/fountain", "water/waterfall", "water/geyser", "water/drip", "projectiles/muzzle-pistol", "projectiles/muzzle-smg", "nature/spore-burst", "impacts/impact-frame",
  "weapons/", "world/", "mobs/", "dnf/blood-cleaver", "dnf/chain-blade", "dnf/hell-cannon", "dnf/dust-gunner", "dnf/ghost-slayer", "fanren/palm-heaven-bottle", "ninjutsu/shadow-clone", "konosuba/explosion-strike", "konosuba/explosion-ritual", "dragonball/solar-flash", "miku/encore"];

const NONE = Object.freeze({});

export { fxFromExt, fxFile }; // 名稱 → 檔案的對應（src/content/fx_files.js）：從這裡一起拿

/** 去掉來源開頭之後的名稱（"ext/melee/x" → "melee/x"）：分類的規則（聲音家族、禁用）兩個特效庫共用。 */
const bare = (name) => (fxFromExt(name) ? name.slice(4) : name);

/** 這個名稱是不是真的有這個特效（特效庫或自製模組裡有檔案）。 */
export const fxKnown = (name) => typeof name === "string" && Object.hasOwn(FX_MEASURED, name);

/** 一個特效的事實（沒登記的＝空物件，全部用預設）。播放時每個配方項目都會問，所以不認得的名稱不在這裡報錯——由 unknownFx 在載入與測試時擋。 */
export const fxFacts = (name) => FACTS[name] ?? NONE;

/** 清單裡不存在的特效名稱（內容規約與測試用：配方寫錯名字要馬上知道，不是播的時候靜靜不見）。 */
export const unknownFx = (names) => [...new Set(names)].filter((n) => !fxKnown(n));

/** 量到的東西：{ opts: 大小選項的預設值, box: [左, 右, 上, 下] 實際畫到的範圍（像素）, loop }；不存在的特效＝null。 */
export const fxMeasured = (name) => (fxKnown(name) ? FX_MEASURED[name] : null);

/** 全部特效的名稱（特效庫＋自製模組）。 */
export const allKnownFx = () => Object.keys(FX_MEASURED);

/** 一個特效名稱的聲音家族（不認得＝null）。custom/buff-aura 等「身上的光」不算（另有增益聲）。 */
export function fxFamily(name) {
  if (typeof name !== "string") return null;
  return FACTS[name]?.family ?? FAMILY_BY_CATEGORY[bare(name).split("/")[0]] ?? null;
}

/** 這個特效不能當技能特效（遮擋視野、側視人物動作、畫的是物件…）。 */
export const fxBanned = (name) => typeof name === "string" && BANNED.some((b) => name.startsWith(b) || bare(name).startsWith(b));

/** 這個配方項目會不會畫出替身人形（會畫身體的特效卻沒寫 actor）。英雄身上的持續增益不要用這些，用 src/content/buff_fx.js 的零件。 */
export const drawsDummy = (it) => !!fxFacts(it?.fx).body && !it.actor;

/** 不經配方、直接用名稱產生的特效（預先載入用）。 */
export const directFx = () => Object.keys(FACTS).filter((name) => FACTS[name].direct);

/**
 * 側視「手上」特效的位置補正（2026-11-30 稽核 C0）：特效庫把手放在原點右 hx、上 hy 像素，先鏡像再旋轉，
 * 所以這段偏移會跟著角度轉（朝左時掛到腳下、朝上下時偏到側邊）。回傳要加到產生位置的像素位移：
 * 把手轉到同樣的角度後扣掉 → 發射點正好落在錨點（判定形狀的起點／中心），再由 lift／dy 統一往上抬到手的高度。
 */
export function handShift(name, angle = 0, flip = false, turned = true) {
  const f = fxFacts(name), h = f.hand;
  if (!h || (f.turnOnly && !turned)) return { x: 0, y: 0 };
  const hx = (flip ? -1 : 1) * h[0], c = Math.cos(angle), s = Math.sin(angle);
  return { x: -(hx * c - h[1] * s), y: -(hx * s + h[1] * c) };
}

// ---------- 判定形狀 → 特效大小（全遊戲只有這一份；記憶、精華、敵人範圍攻擊、投射物本體都經過這裡） ----------

/** 整體縮放的倍率上下限（太小看不見、太大糊成一片）。 */
const SCALE_MIN = 0.25, SCALE_MAX = 2.5;

/**
 * 這次判定「多大」（單位：格）。reach＝代表大小：圓形、扇形＝半徑；橢圓＝橫向的半徑（形狀的 r；上下比較扁的部分由配方的 stretchY 處理）；
 * 長方形＝長；沒有形狀就看事件的 r、length，最後才是配方的 size。模擬的判定形狀只有這四種（circle／arc／rect／ellipse），沒有環形。
 * 配方寫 fitTo: "欄位" 時改看事件的那個欄位（例：衝刺的 distance）。width＝長方形的寬（其他形狀沒有）。
 * halfArc＝扇形的半角（弧度；先看事件自己帶的，再看判定形狀；沒有＝不是扇形）：登記了張角選項的特效（事實的 arc）寫 fit 就一起帶。
 */
export function hitSize(it, ev) {
  const s = ev.shape;
  const reach = it.fitTo ? ev[it.fitTo] ?? 1 : s?.kind === "rect" ? s.length : s?.r ?? ev.r ?? ev.length ?? it.size ?? 1;
  return { reach, width: s?.width, halfArc: ev.halfArc ?? s?.halfArc };
}

/** 這個配方項目要求的縮放做不做得到（fit: true＝有大小選項或原始半徑；fit: "scale"＝一定要有原始半徑）。內容規約與測試用。 */
export function fxFittable(it) {
  const f = fxFacts(it?.fx);
  return it?.fit === "scale" ? f.raw > 0 : it?.fit === true ? !!f.size || f.raw > 0 : false;
}

/**
 * 配方項目寫了 fit 時，這個特效該畫多大。hit＝hitSize 的結果（格），px＝一格幾像素，min＝選項的下限（像素）。
 * 回傳 { opts, scale, dy }：opts＝要設定的特效選項（有大小選項的特效）；scale＝整體縮放倍率（沒有大小選項的，或配方寫 fit: "scale" 指定用整體縮放）；
 *   dy＝整體縮放時要往下補的像素（圖樣浮在原點上方的特效，事實的 rise）。
 * 沒寫 fit，或這個特效不能縮放＝null。倍率：配方的 k → 事實的 k → 1。
 */
export function fxFit(it, hit, px, min = 4) {
  if (!it.fit) return null;
  const f = fxFacts(it.fx), size = hit.reach * px * (it.k ?? f.k ?? 1);
  if (f.size && it.fit !== "scale") {
    const opts = { [f.size]: Math.max(min, size) };
    if (f.width && hit.width) opts[f.width] = hit.width * px; // 長方形判定的寬也交給特效（斬擊的寬度）
    if (f.arc && hit.halfArc !== undefined && it.opts?.[f.arc] === undefined) opts[f.arc] = hit.halfArc; // 扇形判定的張角也交給特效；配方 opts 寫死的優先（巨顎吞噬、開卷斬）
    return { opts };
  }
  if (!(f.raw > 0)) return null;
  const scale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, size / f.raw));
  return { opts: {}, scale, ...(f.rise ? { dy: f.rise * scale } : {}) };
}

// ---------- 腳下的圓環：前後拉開一點（使用者 2026-12-08：「本身就有一個圓而不是一條線的，只要把圓的垂直軸稍微拉大就可以…
//            可以想像遊戲本身並不是垂直往下看，而是斜視角」） ----------

/** 地上的圓「前後 ÷ 左右」要畫成多少（使用者說好的對照組：聖土庇護的治療圈約 0.21、迴響法陣約 0.31）。 */
const GROUND_TILT = 0.3;

/**
 * 這個特效腳下的圓環要不要前後拉開。opts＝最後交給特效的選項（讀它的大小選項，沒設就用預設值）。
 * 回傳 { ky, band }：ky＝貼地那一層上下要乘的倍率；band＝「貼地那一層」的厚度（特效自己的像素，原點上下各 band）——
 * 圓環最大的時候剛好在裡面，比它高的部分只是跟著往上移，不拉長（src/render/pixelfx_scale.js 的 setPaintScale）。沒登記 flat＝null。
 */
export function fxGround(name, opts = {}) {
  const f = fxFacts(name);
  if (!(f.flat > 0) || f.flat >= GROUND_TILT) return null;
  const reach = (f.size && typeof opts[f.size] === "number" ? opts[f.size] : null) ?? fxMeasured(name)?.opts?.[f.size] ?? f.flatR ?? Math.max(...(fxMeasured(name)?.box ?? [60]).slice(0, 2));
  return { ky: GROUND_TILT / f.flat, band: reach * f.flat * 1.2 };
}

// ---------- 擺法（HD-2D，票 #34）：新畫面裡特效貼在地上，還是立起來（資料在 src/content/fx_placement.js；舊畫面不讀） ----------

/** 擺法的值：ground＝平鋪在地面上；stand＝面向鏡頭的立牌。 */
export const PLACES = ["ground", "stand"];

const PLACE_OF = new Map();
for (const place of PLACES) for (const name of FX_PLACEMENT[place] ?? []) PLACE_OF.set(name, place);
for (const [name, place] of Object.entries(FX_MIXED)) if (!PLACE_OF.has(name)) PLACE_OF.set(name, place);

/** 拆成兩層的做法（票 #35）：band＝特效庫的特效照地上那一層的厚度切；part＝自製模組自己分開畫。 */
export const SPLIT_HOW = ["band", "part"];

/** 這個特效在新畫面要不要拆成兩層：{ how }，沒拆＝null（docs/hd2d/S12_FX_COMPARE.md）。 */
export const fxSplit = (name) => FX_SPLIT[name] ?? null;

/** 貼地時模組自己壓平（票 #53）：新畫面畫的時候給 part: "ground"＋sq: 1，不再前後拉長 1 ÷ tilt（docs/hd2d/F3_QUAKE_FX_PERF.md）。 */
export const fxFlatten = (name) => FX_FLATTEN.includes(name);
/** 新畫面整張的擺法覆寫（不拆兩層、照這裡擺；沒有＝null，照播放器記的擺法）。fx_placement.js 的 PAINT_PLACE。 */
export const fxPaintPlace = (name) => FX_PAINT_PLACE[name] ?? null;

/** 一個特效的擺法（沒登記＝null）。混合型回傳暫時的那一種。 */
export const fxPlace = (name) => PLACE_OF.get(name) ?? null;

/** 一個配方項目的擺法：配方寫了 place 就用它（蓋掉單一用法），不然看特效事實。 */
export const placeOf = (it) => it?.place ?? fxPlace(it?.fx);

/** 特效自己畫進去的假斜視壓扁「前後 ÷ 左右」（沒有＝1）。HD-2D 貼地時前後乘 1 ÷ tilt 拉回真的圓（src/render/hd2d/fx_paint.js）。 */
export const fxTilt = (name) => fxFacts(name).tilt ?? 1;

/** 這個特效是不是混合型（地上一層＋往上長的一層，要拆兩層：票 #35）。 */
export const fxMixed = (name) => Object.hasOwn(FX_MIXED, name);

/**
 * 擺法登記的問題（測試與載入時檢查用；空陣列＝沒問題）。table＝{ 擺法: [名稱…] }、mixed＝{ 名稱: 暫時的擺法 }、used＝會用到的特效名稱（給了才檢查漏寫）。
 * 每一條訊息都寫出是哪一個特效。
 */
export function placementProblems(table = FX_PLACEMENT, mixed = FX_MIXED, used = null, split = FX_SPLIT, flatten = FX_FLATTEN) {
  const out = [], seen = new Map();
  for (const name of flatten) {
    if (!(table.ground ?? []).includes(name)) out.push(`貼地時自己壓平的 ${name} 要登記在貼地（GROUND）`);
    if (!name.startsWith("custom/")) out.push(`貼地時自己壓平的 ${name} 只給自製模組（custom/…；模組要認得 part "ground" 與 sq）`);
    if (!(fxFacts(name).tilt > 0)) out.push(`貼地時自己壓平的 ${name} 要有特效事實 tilt（模組自己壓扁多少）`);
  }
  for (const [name, s] of Object.entries(split)) {
    if (!Object.hasOwn(mixed, name)) out.push(`拆兩層的 ${name} 不是混合型（先登記在 FX_MIXED）`);
    if (!SPLIT_HOW.includes(s?.how)) out.push(`拆兩層的 ${name} 做法「${s?.how}」不認得（只有 ${SPLIT_HOW.join("、")}）`);
    if (s?.how === "band" && !(fxFacts(name).flat > 0)) out.push(`拆兩層的 ${name} 用 band 要有特效事實 flat（地上那一層多扁）`);
    if (s?.how === "part" && !name.startsWith("custom/")) out.push(`拆兩層的 ${name} 用 part 只給自製模組（custom/…；特效庫的檔案不能改）`);
  }
  for (const [name, place] of Object.entries(FX_PAINT_PLACE)) {
    if (!PLACES.includes(place)) out.push(`新畫面整張擺法 ${name} 的「${place}」不認得（只有 ${PLACES.join("、")}）`);
    if (split[name]) out.push(`${name} 同時登記了拆兩層與整張擺法（只能選一種）`);
  }
  for (const [place, names] of Object.entries(table)) {
    if (!PLACES.includes(place)) out.push(`擺法「${place}」不認得（只有 ${PLACES.join("、")}）：${names.join("、")}`);
    for (const name of names) {
      if (!fxKnown(name)) out.push(`擺法登記了不存在的特效 ${name}`);
      if (seen.has(name)) out.push(`${name} 登記了兩種擺法（${seen.get(name)}、${place}）`);
      seen.set(name, place);
    }
  }
  for (const [name, place] of Object.entries(mixed)) {
    if (!fxKnown(name)) out.push(`混合型登記了不存在的特效 ${name}`);
    if (!PLACES.includes(place)) out.push(`混合型 ${name} 的暫時擺法「${place}」不認得（只有 ${PLACES.join("、")}）`);
    if (seen.has(name)) out.push(`${name} 同時登記在擺法表（${seen.get(name)}）與混合型：只留一處`);
  }
  if (used) for (const name of used) if (!seen.has(name) && !Object.hasOwn(mixed, name)) out.push(`${name} 沒有擺法（在 src/content/fx_placement.js 登記）`);
  return out;
}

// 載入時自我檢查：登記了不存在的特效（打錯字、特效庫改名）就直接失敗。
{
  const bad = unknownFx(Object.keys(FACTS));
  if (bad.length) throw new Error(`fx_facts.js 登記了不存在的特效：${bad.join("、")}（新的自製模組要先跑 node tools/fx_measure.mjs）`);
  const places = placementProblems();
  if (places.length) throw new Error(`fx_placement.js 的擺法登記有問題：${places.join("；")}`);
}
