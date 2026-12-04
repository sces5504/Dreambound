// 全遊戲戰鬥特效的配方表（記憶／精華以外）：事件、英雄普攻、敵方投射物、敵方範圍攻擊、個別敵人與區域的覆寫。
// 使用者指示（2026-11-30）：所有特效同一套作法、只用 pixelfx（src/vendor/pixelfx）；依招式／事件的名稱與說明挑特效，
// 不要全部長一樣（換色、大小、速度、兩個特效搭配）；pixelfx 沒有合適的才用 src/render/fx_custom/ 的自製模組（介面同 pixelfx）。
// 規則：docs/FX_PIPELINE.md。播放：src/render/fx_player.js（event_fx.js、area_hit_fx.js、mirage_fx.js、draw_world.js 呼叫）。
//
// 配方＝陣列，每項 { fx, at, turn, fit, k, speed, skip, light, layer, follow, hold, life, once, native, pal, color, opts, … }：
//   格式同 skill_fx_recipes.js（欄位說明在那個檔頭），另外：
//   at：entity（事件的實體）、target（目標）、from／to（閃現的起點／終點）；ahead：沿方向往前幾格；dy：垂直位移（像素，負＝往上）
//   follow："entity"／"target" 跟著實體、"event" 跟著事件給的位置函式；hold："seconds"＝事件的秒數、"alive"＝實體活著／狀態還在、"event"＝事件給的結束條件
//   aim：把方向交給特效的 aim 選項（hit-spark、crit-hit 的噴濺方向）；actor："entity"／"target"／"required"＝用該敵人自己的精靈當特效的身體
//     （死亡、閃現、狀態；required＝沒有精靈就不播，避免畫出 pixelfx 的假人）；pal：指定色盤；color：指定顏色（重新上色）；chance：機率播放
//   顏色：native 原色 → pal → color → 呼叫者給的顏色（事件、元素、技能顏色）。

import { SKILL_FX, ESSENCE_FX } from "./skill_fx_recipes.js";
import { brief, riseAura, glintAura } from "./buff_fx.js"; // 英雄身上的提示：不能用會畫出替身人形的 status/rage、status/haste、status/burning

const e = (fx, o = {}) => ({ fx, ...o });

// ---- 色盤 ----
export const PAL = {
  ink: ["#0e0a1c", "#2a1f50", "#5a46a0", "#9a86e0", "#d8ccff", "#ffffff"], // 靛痕庭：墨紫
  ember: ["#2a0e08", "#6a2410", "#c0601a", "#ffb050", "#fff0c0"], // 燼橙
  holy: ["#2a1a06", "#7a4e12", "#d49a3a", "#ffd27a", "#fff4d0", "#ffffff"], // 白金光
  teal: ["#0a2a30", "#1b6a72", "#43c7c0", "#bdfcf2", "#ffffff"], // 女武神（凜決）
  gold: ["#2a1a06", "#7a4e12", "#d49a3a", "#ffd27a", "#fff4d0"],
  cyan: ["#06202a", "#145a6a", "#3fb7d0", "#a8f0ff", "#ffffff"],
  lava: ["#14060a", "#380a10", "#6e1210", "#ac2410", "#e8501a", "#ff8c2a", "#ffd25a"],
  dust: ["#1c1610", "#33281c", "#4f3f2c", "#6e5a40", "#927a58", "#b89f78", "#dcc8a2"],
  ice: ["#0c1430", "#162c5c", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"],
  violet: ["#0a0614", "#2a1650", "#6a3ab0", "#b890ff", "#f0e4ff"],
  sap: ["#0d1a0c", "#173a14", "#265e18", "#3f8a1e", "#6cb82a", "#a8e04a", "#e0ff8a"],
  mist: ["#0e0c16", "#22203a", "#4a4670", "#8a86b8", "#cfcaf0", "#ffffff"],
  prism: ["#101830", "#28407a", "#5a8ad8", "#a8d8ff", "#fff4fa", "#ffffff"],
  star: ["#100a24", "#2a1f60", "#5a4ab0", "#a89aff", "#fff0b0", "#ffffff"],
  blood: ["#14040a", "#3a0a14", "#6a101c", "#a01824", "#d42a30", "#ff5a50", "#ff9a8a"],
  ash: ["#100c0e", "#2a2428", "#4a4248", "#7a7078", "#b0a6aa", "#e8e0e0"],
};

// =====================================================================
// 英雄：普攻（swing 揮擊、shot 射擊的槍口）、命中敵人、閃避、受擊。依角色 id 覆寫，"*" 是通用。
// =====================================================================
export const HERO_FX = {
  "*": {
    swing: [e("melee/sword-slash", { turn: true, fit: true, k: 0.9, light: 0.4 })],
    "swing.heavy": [e("melee/sword-slash", { turn: true, fit: true, k: 1.0, light: 0.5 }), e("impacts/blunt-hit", { at: "tip", speed: 1.5, light: 0.3 })],
    "shot.bullet": [e("impacts/hit-spark", { aim: true, dy: -6, speed: 2, light: 0.45, color: "#ffd890", opts: { height: 4 } }), e("spawn/poof", { dy: -6, speed: 2.6, life: 0.4, light: 0.15, pal: PAL.ash })], // 槍口火花＋硝煙（dy -6＝子彈本體的高度，稽核 C1）
    "shot.iceShard": [e("ice/snowflake-burst", { dy: -6, speed: 3, light: 0.25, color: "#aae6ff", opts: { count: 5 } })],
    "shot.skill": [e("pickups/collect-burst", { dy: -6, speed: 2, light: 0.3 })],
    shot: [e("impacts/hit-spark", { aim: true, dy: -6, speed: 1.5, opts: { height: 4 } })],
    "shot.crit": [e("impacts/crit-hit", { aim: true, dy: -6, speed: 1.8, light: 0.3, opts: { height: 6 } })],
    hit: [e("impacts/hit-spark", { aim: true, light: 0.4, opts: { height: 12 } })],
    "hit.color": "#7ff0e0",
    dodge: [e("spawn/poof", { at: "hero", speed: 2.6, life: 0.4, light: 0.1, pal: PAL.dust })], // 迴避：起步的一小團塵（原本的 status/haste 會在英雄身上畫出替身人形的殘影）
    hurt: [e("impacts/blunt-hit", { speed: 1.6, light: 0.3, color: "#ff6a5a" }), e("impacts/hit-spark", { aim: true, speed: 1.2, color: "#ff7a60", opts: { height: 14 } })],
  },
  // 女武神：青綠刀光、命中火花（原本素材清單的配色）
  "hero.verdedge": { "hit.color": "#43c7c0", swing: [e("melee/sword-slash", { turn: true, fit: true, k: 0.92, light: 0.4, color: "#7ff0e0" })] },
  // 鉚影：快斬（偏紫鋼）。刀光照打擊範圍縮放（fit；射程 3.8 格、80°，2026-12-04 加大），重擊再加一道交叉雙斬
  "hero.rivetshade": {
    "hit.color": "#c8b8ff",
    swing: [e("melee/sword-slash", { turn: true, fit: true, k: 1.12, speed: 1.6, light: 0.4, color: "#c8c0ff" })],
    "swing.heavy": [e("melee/sword-slash", { turn: true, fit: true, k: 1.2, speed: 1.2, light: 0.45, color: "#d8d0ff" }), e("melee/double-slash", { turn: true, at: "mid", light: 0.45, color: "#d8d0ff" })],
  },
  // 硝跡：火藥槍，命中是彈著點火花
  "hero.flinttrail": { "hit.color": "#ffc070", hit: [e("impacts/bullet-impact", { speed: 2, light: 0.3, opts: { height: 10 } })] },
  // 赤鐵：鍛錘，橘紅色（使用者指示 2026-12-02「顏色改成橘紅色，貼合角色外觀」：紅髮、紅披風、錘面的餘燼光）；命中是鈍擊＋火星
  "hero.emberanvil": {
    "hit.color": "#ff7038",
    swing: [e("melee/sword-slash", { turn: true, fit: true, k: 0.95, light: 0.45, color: "#ff7038" })],
    "swing.heavy": [e("melee/sword-slash", { turn: true, fit: true, k: 1.0, light: 0.5, color: "#ff5a24" }), e("impacts/blunt-hit", { at: "tip", speed: 1.5, light: 0.35, color: "#ffa050" })],
    hit: [e("impacts/blunt-hit", { speed: 1.6, light: 0.35 }), e("impacts/hit-spark", { aim: true, light: 0.35, opts: { height: 10 } })],
  },
  // 霜鑄：冰杖，命中結霜
  "hero.rimeforge": { "hit.color": "#aae6ff", hit: [e("impacts/hit-spark", { aim: true, light: 0.35, opts: { height: 12 } }), e("ice/snowflake-burst", { speed: 3.2, light: 0.15, opts: { count: 4 }, dy: -10 })] },
};

// =====================================================================
// 事件 → 配方（event_fx.js 依事件種類與細分查表；顏色由事件決定）
// =====================================================================
export const EVENT_FX = {
  // ---- 命中 ----
  "hit.enemy.crit": [e("impacts/crit-hit", { aim: true, light: 0.35, opts: { height: 14 } })],
  "hit.enemy.magic": [e("lightning/zap-hit", { speed: 1.6, light: 0.35, dy: -10, color: "#9adfff" })],
  "hit.enemy.other": [e("impacts/hit-spark", { aim: true, speed: 1.3, light: 0.3, color: "#ffd8a0", opts: { height: 10 } })], // 召喚物、精華、持續傷害
  "hit.enemy.heavy": [e("impacts/blunt-hit", { speed: 1.5, light: 0.3, color: "#ffe6b4" })],
  "hit.summon": [e("impacts/hit-spark", { aim: true, speed: 1.5, light: 0.25, color: "#ffb0a0", opts: { height: 8 } })],
  // ---- 英雄的舊事件（女武神的招式、常見技能）----
  thrust: [e("melee/thrust", { turn: true, fit: "reach", light: 0.4, color: "#fff0c8" })],
  "thrust.hit": [e("impacts/hit-spark", { at: "tip", aim: true, speed: 1.4, opts: { height: 10 } })],
  "cast.lunge": [e("impacts/heavy-landing", { speed: 2.2, light: 0.15, pal: PAL.dust })], // 躍起的塵土
  "cast.resolve": [e("arcane/rune-circle", { at: "hero", follow: true, layer: "back", hold: "event", pal: PAL.teal })], // 凜決：持續期間腳下符文
  "area.resolve": [e("explosions/implosion", { light: 0.5, pal: PAL.teal }), e("lightning/thunderclap", { fit: "reach", k: 0.9, speed: 1.4, light: 0.3, pal: PAL.teal })],
  "area.resolveEcho": [e("lightning/zap-hit", { speed: 1.6, light: 0.3, pal: PAL.teal })],
  "area.meteor": [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.35, pal: PAL.lava }), e("fire/fire-ring", { skip: 0.25, fit: "reach", k: 0.8, speed: 2.2, light: 0.3 })],
  "area.windTrail": [e("nature/leaf-storm", { life: 0.5, speed: 1.6, light: 0.2, color: "#aae6c8" })],
  parry: [e("impacts/parry", { at: "hero", follow: true, ahead: 0.6, light: 0.45, native: true })], // 跟著英雄（迎刃不鎖移動，反擊閃光不留在原地）
  block: [e("impacts/shield-block", { at: "entity", follow: "entity", face: true, ahead: 0.6, speed: 1.6, light: 0.3, color: "#e8e0c8" })], // 跟著格擋者（事件帶 entityId：迎刃期間可以自由移動，閃光不留在原地；敵人也會發 block，沒帶 entityId 的照事件位置）
  stagger: [e("impacts/blunt-hit", { native: true, light: 0.35 }), e("status/stunned", { dy: -18, life: 0.8, native: true })],
  "vanguard.finish": [e("impacts/crit-hit", { light: 0.4, pal: ["#3a2408", "#8a5a16", "#d49a3a", "#ffd27a", "#fff4d0", "#ffffff", "#ffffff"] })],
  phantom: [e("melee/thrust", { turn: true, fit: "reach", light: 0.35, color: "#aae6ff" })], // 幻影突刺
  windTrail: [e("melee/whip-crack", { turn: true, fit: "length", light: 0.35, color: "#b4ffdc" })], // 風痕
  chain: [e("custom/bolt-link", { at: "from", turn: true, fit: "length", light: 0.45 }), e("lightning/zap-hit", { at: "to", speed: 1.4, light: 0.35 })], // 連鎖閃電
  heroBurn: [e("fire/spirit-flame", { at: "target", follow: "target", hold: "alive", light: 0.35 })], // 英雄身上的燃燒狀態（event_fx.js 的 status）：英雄沒有把精靈交給特效，status/burning 會畫出替身人形 → 換成一小團火
  empower: [...glintAura(brief(0.45), { color: "#ff9a6a", light: 0.25 }), ...riseAura(brief(0.45), { count: 6, color: "#ff8a5a", light: 0.25 })], // 強化：頭上小星＋往上的火星（原本的 status/rage 會畫出替身人形）
  heal: [e("nature/healing-bloom", { speed: 2.2, life: 0.9, light: 0.3, dy: -2 })],
  shield: [e("pickups/collect-burst", { at: "hero", follow: true, speed: 2.2, light: 0.2, color: "#96e6ff", dy: -10 })], // 獲得護盾：小閃光（常觸發，不能蓋住英雄）
  pip: [e("impacts/hit-spark", { speed: 1.6, light: 0.3, color: "#78f0ff", opts: { height: 14 } })],
  "spin.tick": [e("melee/spin-slash", { at: "hero", follow: true, fit: true, k: 1.1, stretchY: 2.78, dx: -18, dy: 36, speed: 1.4, light: 0.45, pal: ["#2a3a40", "#5a7a80", "#a8c8d0", "#d8e8f0", "#ffffff"], opts: { angle: 0.3 } })], // 迴刃：飛刃圓舞（spin-slash）照判定拉大——水平＝判定半徑 ×1.1；它本身是壓扁 0.27 的側視橢圓，上下拉 2.78 倍＝判定的 0.75 橢圓；dx／dy 把圓心對準角色身體（量過：轉 0.3 後圓心偏右 18、偏上；使用者 2026-12-04「特效不是以玩家為中心」）、angle 抵掉拉伸放大的傾斜（使用者 2026-12-04）
  "spin.end": [e("impacts/ground-slam", { at: "hero", speed: 2.2, light: 0.25, color: "#a8c8d0", opts: { reach: 30 } })],
  "wall.slam": [e("impacts/ground-slam", { speed: 2.2, light: 0.3, pal: PAL.dust, opts: { reach: 26 } }), e("impacts/blunt-hit", { speed: 1.5, light: 0.3 })], // 震壁：撞牆
  "summon.spawn": [e("spawn/poof", { speed: 1.4, light: 0.3, color: "#a8e6a0" })],
  "hero.spawn": [e("arcane/rune-circle", { at: "hero", follow: true, layer: "back", life: 0.8, speed: 1.6, light: 0.3, pal: PAL.teal })],
  "hero.death": [e("explosions/implosion", { light: 0.4, color: "#c03030" }), e("shadow/dark-explosion", { speed: 2, life: 1.2, light: 0.2, color: "#a02828" })],
  // 常見技能（skill.strike 舊事件；沒有配方的通用形狀）
  "skill.strike.arc": [e("melee/sword-slash", { turn: true, fit: true, light: 0.45 })],
  "skill.strike.rect": [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.4 })],
  "skill.strike.circle": [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.3 })],
  "skill.strike.small": [e("impacts/blunt-hit", { speed: 1.4, light: 0.35 })],
  "skill.strike.cold": [e("ice/snowflake-burst", { speed: 2.4, light: 0.25, color: "#c8f0ff" })],
  "bomb.throw": [e("fire/spirit-flame", { hold: "seconds", light: 0.3, color: "#ffc878" })], // 引信火苗
  "bomb.explode": [e("explosions/small-explosion", { speed: 2, life: 1.2, light: 0.35, opts: { size: 0.6 } }), e("impacts/ground-slam", { fit: "reach", speed: 2.2, light: 0.2, pal: PAL.dust })],
  // 精華（資料沒有配方時的通用觸發）
  "essence.void": [e("explosions/implosion", { pal: PAL.violet, light: 0.4 })],
  "essence.aura": [e("holy/heal-aoe", { fit: "reach", speed: 1.6, light: 0.25, color: "#96d26e" })],
  essence: [e("lightning/zap-hit", { speed: 1.5, light: 0.3, color: "#fff0aa" })],
  // ---- 敵人通用 ----
  "death.boss": [
    e("spawn/disintegrate", { actor: "required", speed: 0.75, light: 0.45, pal: PAL.ember, opts: { accent: ["#c0601a", "#ffb050"] } }),
    e("explosions/implosion", { speed: 0.9, light: 0.45, pal: PAL.ember }),
    e("holy/feather-burst", { speed: 1.2, light: 0.35, pal: PAL.gold, dy: -20 }),
  ],
  "death.elite": [e("spawn/shatter-death", { actor: "required", speed: 1.3, light: 0.4, native: true }), e("impacts/crit-hit", { speed: 1.4, light: 0.3, color: "#ffc070", opts: { height: 16 } })],
  "death.prop": [e("spawn/poof", { speed: 1.4, light: 0.3, color: "#ff8070" })], // 夢魘之石、伏擊召喚陣（特效另在 rmm.* 事件）
  "enemy.blink": [e("arcane/blink-out", { at: "from", actor: "required", speed: 2, light: 0.3 }), e("arcane/blink-in", { at: "to", actor: "required", speed: 2, light: 0.3 })],
  "enemy.dash": [e("impacts/heavy-landing", { at: "entity", speed: 2.4, light: 0.12, pal: PAL.dust }), e("status/haste", { at: "entity", follow: "entity", actor: "required", life: 0.45, speed: 1.6, light: 0.2, native: true })],
  "enemy.jump": [e("impacts/heavy-landing", { at: "from", speed: 2, light: 0.15, pal: PAL.dust })],
  "enemy.jump.land": [e("impacts/ground-slam", { at: "to", speed: 2.2, light: 0.2, pal: PAL.dust, opts: { reach: 28 } })],
  "enemy.land": [e("impacts/heavy-landing", { speed: 1.8, light: 0.2, pal: PAL.dust })],
  "enemy.rage": [e("status/rage", { at: "entity", follow: "entity", actor: "required", life: 1.1, speed: 1.2, light: 0.3, native: true })],
  "enemy.roarPulse": [e("lightning/thunderclap", { at: "entity", speed: 1.7, light: 0.25, color: "#ffb070", opts: { reach: 200 } })], // 裂冠地龍・咆哮：12 下全房震波，每一下一圈（稽核 B3）
  "enemy.beamGrow": [e("custom/energy-beam", { turn: true, fit: "length", follow: "event", hold: "seconds", light: 0.45, pal: PAL.holy, opts: { width: 6 } })], // 聚光浮標的光束：0.8 秒內長到 9.5 格（event_fx 每幀改長度；稽核 B8）
  "enemy.rush": [e("custom/ground-zone", { at: "entity", follow: "entity", ahead: 1.5, fit: true, hold: "seconds", layer: "back", light: 0.25, pal: PAL.ember, opts: { motes: 1.4 } })], // 燧紋守者・奔燧：6 秒衝撞期間，身前判定區的灼燒地面跟著首領（稽核 B1）
  "enemy.charge": [e("arcane/spell-charge", { at: "entity", follow: "entity", hold: "seconds", light: 0.22, color: "#ffb060", dy: -12 })],
  // 小頭目的隨機特技（src/sim/miniboss_effects.js；播放 src/render/miniboss_fx.js）：蓄力 charge.<特技>、放出 release.<特技>、命中 hit.<特技>（血棘的小刺 .sub）
  "miniboss.charge.blood_thorn": [e("arcane/spell-charge", { at: "entity", follow: "entity", hold: "seconds", light: 0.25, pal: PAL.blood, dy: -12 }), e("shadow/shadow-tendrils", { at: "entity", layer: "back", speed: 2, life: 1.2, light: 0.15, pal: PAL.blood })],
  "miniboss.charge.ice_aura": [e("arcane/spell-charge", { at: "entity", follow: "entity", hold: "seconds", light: 0.25, pal: PAL.ice, dy: -12 }), e("ice/snowflake-burst", { at: "entity", speed: 1.6, light: 0.2, dy: -10 })],
  "miniboss.charge.unstable_explosive": [e("arcane/spell-charge", { at: "entity", follow: "entity", hold: "seconds", light: 0.3, pal: PAL.lava, dy: -12 }), e("status/rage", { at: "entity", follow: "entity", actor: "required", hold: "seconds", speed: 1.5, light: 0.2 })],
  "miniboss.release.blood_thorn": [e("impacts/ground-slam", { at: "entity", speed: 2, light: 0.2, pal: PAL.blood, opts: { reach: 30 } })],
  "miniboss.release.spinning_arrow": [e("arcane/rune-circle", { at: "entity", layer: "back", life: 0.8, speed: 1.6, light: 0.25, pal: PAL.gold })],
  "miniboss.release.unstable_explosive": [e("explosions/plasma-explosion", { at: "entity", speed: 1.3, light: 0.5, pal: PAL.lava }), e("fire/fire-ring", { at: "entity", skip: 0.25, fit: "reach", speed: 1.6, light: 0.35, pal: PAL.lava })],
  "miniboss.hit.blood_thorn": [e("nature/earth-spike", { speed: 2.6, life: 1, light: 0.3, pal: PAL.blood })], // 主刺：地上冒出一根血色尖刺
  "miniboss.bleed": [e("status/bleeding", { at: "target", follow: "target", actor: "target", hold: "seconds", speed: 1.4, light: 0.15, native: true })], // 被刺到的英雄：流血 4 秒
  "miniboss.hit.blood_thorn.sub": [e("nature/earth-spike", { speed: 3, life: 0.8, light: 0.2, pal: PAL.blood, opts: { height: 34 } })], // 小刺：矮一點
  "miniboss.hit.orb_spitter": [e("lightning/zap-hit", { speed: 1.5, light: 0.3, pal: PAL.ink }), e("spawn/poof", { speed: 2.4, life: 0.5, light: 0.2, pal: PAL.ink })], // 法球落地：小小的暗色炸裂（很頻繁，不要有煙塵擋視野）
  "miniboss.orb": [e("arcane/arcane-orb", { follow: "event", hold: "seconds", light: 0.35, pal: PAL.ink })], // 法球：拋物線飛到落點
  "miniboss.thornFly": [e("projectiles/plasma-shot", { follow: "event", hold: "seconds", light: 0.3, pal: PAL.blood, opts: { size: 3 } })], // 主刺爆開後彈出去的小刺
  "miniboss.zone": [e("custom/ground-zone", { fit: true, hold: "event", layer: "back", light: 0.15, pal: PAL.ice, opts: { motes: 0.7 } })], // 冰環的冰區（牠死了跟著消失）
  "enemy.summon": [e("spawn/spawn-portal", { at: "entity", layer: "back", speed: 2.5, life: 0.9, light: 0.25, color: "#ffc878" })],
  "enemy.stalk": [e("shadow/shadow-flames", { at: "entity", follow: "entity", layer: "back", hold: "seconds", light: 0.1, pal: PAL.mist })], // 霜狼慢行潛近：腳下霧影
  "enemy.camo.on": [e("spawn/poof", { at: "entity", speed: 1.4, light: 0.2, pal: PAL.mist })],
  "enemy.camo.off": [e("arcane/blink-in", { at: "entity", actor: "required", speed: 2.2, light: 0.25, pal: PAL.mist })],
  "miniboss.spawn": [e("lightning/thunderclap", { speed: 1.3, light: 0.3, color: "#ffcf7a", opts: { reach: 60 } })],
  // ---- 首領通用 ----
  "boss.intro": [e("arcane/rune-circle", { layer: "back", hold: 2.4, light: 0.35, pal: PAL.ember })],
  "boss.phase": [e("lightning/thunderclap", { speed: 1.3, light: 0.35, color: "#ff8a50", opts: { reach: 110 } }), e("fire/fire-ring", { skip: 0.25, speed: 2, light: 0.3, color: "#ff7040", opts: { reach: 60 } })],
  "boss.charge": [e("arcane/spell-charge", { at: "entity", follow: "entity", hold: "seconds", light: 0.3, color: "#ff9050", dy: -30 })],
  "boss.mark": [e("shadow/hex-sigil", { at: "target", follow: "target", layer: "back", hold: "seconds", speed: 1.5, light: 0.2, color: "#ff7050" })],
  "boss.jump": [e("impacts/heavy-landing", { at: "entity", speed: 1.8, light: 0.2, pal: PAL.dust })],
  "boss.land": [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.35, color: "#ffaa5a" }), e("nature/quake", { speed: 1.8, life: 1, light: 0.25, pal: PAL.dust, opts: { reach: 90 } })],
  "boss.beam": [e("custom/energy-beam", { turn: true, fit: "length", life: 0.7, light: 0.5, color: "#ffaa50", opts: { width: 10 } })],
  "boss.sweep": [e("custom/energy-beam", { follow: "event", hold: "seconds", fit: "length", light: 0.45, pal: PAL.holy })], // 刻輪光掃：跟著首領旋轉
  "boss.blink": [e("explosions/implosion", { at: "from", light: 0.35, pal: ["#1a0a06", "#5a2410", "#c0601a", "#ffb050", "#fff0c0"] }), e("arcane/blink-in", { at: "to", actor: "required", speed: 2, light: 0.3, pal: PAL.ember }), e("fire/fire-ring", { skip: 0.25, at: "to", speed: 2.5, light: 0.3, color: "#ffb050", opts: { reach: 30 } })],
  // 持續旋轉攻擊（凜冬獵王旋風）：開始時跟著首領的雪暴漩渦（整段時間）＋每次判定一道貼地繞身斬（大小＝打擊半徑）
  "enemy.whirl": [e("water/whirlpool", { at: "entity", follow: "entity", hold: "seconds", layer: "back", light: 0.15, pal: PAL.ice }), e("nature/leaf-storm", { at: "entity", follow: "entity", hold: "seconds", speed: 1.4, light: 0.15, color: "#dff4ff", opts: { leaves: ["#3a5a88", "#6a9ac8", "#a8d4f4", "#ffffff", "#2c4a70", "#88b8e0", "#cfeaff", "#ffffff", "#4a6a98", "#9ac8ec", "#e0f4ff", "#ffffff"] } })], // 腳下冰渦＋捲起的雪片（葉片換成冰雪色）（高聳的雪暴漩渦會擋視野，禁用）
  "enemy.whirlTick": [e("custom/blade-cyclone", { at: "entity", fit: true, k: 1, speed: 1.6, light: 0.3, pal: PAL.ice })],
  "boss.roar": [e("lightning/thunderclap", { at: "entity", speed: 1.2, light: 0.3, color: "#cfe8ff", opts: { reach: 120 } }), e("ice/snowflake-burst", { at: "entity", speed: 1.8, light: 0.2, dy: -16 })], // 凜冬獵王：吼叫
  "boss.sealStrike": [e("lightning/thunderclap", { speed: 1.4, light: 0.35, pal: PAL.holy, opts: { reach: 220 } }), e("holy/smite", { skip: 0.45, speed: 2, light: 0.3, pal: PAL.holy })],
  "inkStrike.hit": [e("shadow/dark-explosion", { speed: 2, light: 0.3, pal: PAL.ink }), e("impacts/ground-slam", { fit: "reach", speed: 2.2, light: 0.2, pal: PAL.ink })],
  "ink.phantom": [e("spawn/poof", { speed: 1.6, light: 0.25, pal: PAL.ink }), e("shadow/shadow-flames", { layer: "back", hold: "seconds", light: 0.2, pal: PAL.ink })],
  // 持續區域（ink.zone，依事件 style 選 "ink.zone.<style>"）：依半徑縮放的地面（custom/ground-zone）＋ event_fx 另畫一圈不填滿、不閃白的外框，整段時間都在。
  //   原本是固定大小（約 13 格寬）的側視毒霧、沒有外框，誇大或縮小範圍（稽核 B5／B6／B10）。
  "ink.zone": [e("custom/ground-zone", { fit: true, hold: "seconds", layer: "back", light: 0.15, pal: PAL.ink })],
  "ink.zone.rain": [e("custom/ground-zone", { fit: true, hold: "seconds", layer: "back", light: 0.15, pal: PAL.ink, opts: { motes: 0.5 } })], // 墨簷哨箭雨（另有落點）
  "ink.zone.light": [e("custom/ground-zone", { fit: true, hold: "seconds", layer: "back", light: 0.2, pal: PAL.holy })], // 晝蝕雙相者・蝕相天擊的殘留（光）
  "ink.zone.fire": [e("custom/ground-zone", { fit: true, hold: "seconds", layer: "back", light: 0.25, pal: PAL.lava, opts: { motes: 1.6 } })], // 晝蝕雙相者・煉淨聖域的燃燒地面
  "ink.zone.frost": [e("custom/ground-zone", { fit: true, hold: "seconds", layer: "back", light: 0.15, pal: PAL.ice, opts: { motes: 0.7 } })], // 凜冬獵王・冰箭柱的冰地
  "ink.zone.hole": [e("shadow/black-hole", { hold: "seconds", layer: "back", dy: 66 /* 黑洞中心在原點上方 70 像素：拉回到區域中心 */, light: 0.3, pal: PAL.star })], // 暮星織者・吞星渦：黑洞整整 7 秒（稽核 B7）
  "ink.zone.drop": [e("arcane/star-fall", { speed: 2.4, life: 0.9, light: 0.25, pal: PAL.ink })], // 箭雨落點（持續期間每 0.5 秒一陣）
  "ink.volley": [e("arcane/mana-burst", { speed: 2.4, life: 0.5, light: 0.25, pal: PAL.ink, dy: -14 })],
  "ink.spear": [e("shadow/shadow-tendrils", { speed: 2, life: 1, light: 0.25, pal: PAL.ink }), e("impacts/ground-slam", { speed: 2.2, light: 0.2, pal: PAL.ink, opts: { reach: 30 } })], // 返矛印落地
  "beast.bite": [e("impacts/hit-spark", { aim: true, dy: -8, speed: 1.3, light: 0.4, pal: PAL.ember, opts: { height: 14 } }), e("impacts/blunt-hit", { dy: -8, speed: 1.6, light: 0.25, pal: PAL.ember })], // 燼角伏獸：抓住後的每一口（稽核 B9）
  "beast.bite.big": [e("impacts/crit-hit", { aim: true, dy: -8, speed: 1.4, light: 0.45, pal: PAL.ember, opts: { height: 14 } }), e("impacts/blunt-hit", { dy: -8, speed: 1.4, light: 0.3, pal: PAL.ember })],
  "beast.grab": [e("melee/claw-swipe", { at: "entity", face: true, dy: -8, light: 0.4, pal: PAL.ember })],
  "cat.pet": [e("status/charmed", { speed: 1.4, light: 0.25, native: true })],
  "bossSoul.burst": [e("holy/feather-burst", { speed: 1.4, light: 0.35, pal: ["#7a3010", "#e07a2a", "#ffc070", "#fff0d0"], dy: -10 }), e("pickups/collect-burst", { speed: 1.3, light: 0.35, pal: ["#2a0e06", "#7a3010", "#e07a2a", "#ffc070", "#fff0d0"], dy: -6 })],
  "anitya.pray": [e("arcane/rune-circle", { layer: "back", hold: 1, speed: 1.6, light: 0.3, pal: PAL.ink }), e("holy/feather-burst", { speed: 1.6, light: 0.3, pal: PAL.ink })],
  "smallSoul.gain": [e("pickups/collect-burst", { speed: 1.5, light: 0.35, pal: ["#1a1830", "#4a4680", "#a8a4e0", "#ecebff", "#ffffff"], dy: -8 })],
  "smallSoul.hit": [e("impacts/hit-spark", { speed: 1.4, light: 0.25, color: "#e6e1ff", opts: { height: 10 } })],
  // ---- 熔脊（區域包 zone_lavaland）----
  "lava.roar": [e("fire/fire-ring", { skip: 0.25, at: "entity", speed: 1.6, light: 0.35, pal: PAL.lava, opts: { reach: 110 } }), e("lightning/thunderclap", { at: "entity", speed: 1.3, light: 0.3, color: "#ff7a3a", opts: { reach: 90 } })],
  "lava.breath": [e("fire/fire-breath", { at: "entity", follow: "entity", turn: true, hold: "seconds", light: 0.4, native: true, dy: -18 })],
  "lava.shield": [e("holy/divine-shield", { at: "entity", follow: "entity", hold: "event", light: 0.1, color: "#ff9a4a", opts: { radius: 44 } })], // 柱子撐起的護盾
  "lava.shieldBreak": [e("explosions/plasma-explosion", { speed: 1.4, light: 0.35, color: "#ffb070" }), e("impacts/crit-hit", { speed: 1.2, light: 0.3, color: "#ffd090", opts: { height: 30 } })],
  "lava.ground": [e("nature/toxic-puddle", { layer: "back", hold: "seconds", fit: "width", k: 1, light: 0.3, pal: PAL.lava })], // 熔岩池
  "lava.chain": [e("custom/bolt-link", { at: "from", turn: true, fit: "length", light: 0.4, pal: PAL.lava }), e("fire/spirit-flame", { at: "to", life: 0.6, speed: 1.4, light: 0.3 })],
  // ---- 礦潮穴 ----
  "lampseer.stage": [e("arcane/rune-circle", { at: "entity", layer: "back", hold: 1.2, light: 0.35 }), e("arcane/mana-burst", { at: "entity", speed: 1.8, light: 0.35, dy: -20 })],
  // ---- 等級、資源、物品 ----
  "hero.levelUp": [e("arcane/rune-circle", { layer: "back", hold: 1.2, pal: PAL.gold }), e("holy/feather-burst", { speed: 1.3, light: 0.35, pal: PAL.gold, dy: -12 }), e("lightning/thunderclap", { speed: 1.4, light: 0.3, pal: PAL.holy, opts: { reach: 40 } })],
  "exp.gain": [e("pickups/collect-burst", { speed: 2, light: 0.25, color: "#bee6ff", dy: -8 })],
  "gold.gain": [e("spawn/coin-drop", { speed: 2.2, life: 0.9, light: 0.25, native: true })],
  // 獲得夢塵：紫色的小拾取閃光。原本用雪花（ice/snowflake-burst），星座「擊殺／命中得夢塵」會讓每個角色的普攻都飄雪花（使用者指示 2026-12-03：雪花只給冰雪系）
  "dust.gain": [e("pickups/collect-burst", { speed: 2.2, light: 0.25, color: "#c8b8ff", dy: -6 })],
  "prop.break": [e("spawn/coin-drop", { speed: 1.6, light: 0.3, native: true }), e("impacts/blunt-hit", { speed: 1.6, light: 0.25 })],
  "prop.break.dust": [e("pickups/collect-burst", { speed: 1.6, light: 0.4, color: "#b8a8ff" }), e("arcane/mana-burst", { speed: 1.8, light: 0.35, color: "#c8b8ff", dy: -4 })], // 夢塵石碎裂：紫色晶屑
  "orb.pickup": [e("pickups/collect-burst", { speed: 1.4, light: 0.3, color: "#ff8c8c", dy: -6 })],
  // 回復球：掉落時一圈治療光；球上方一直跳動的愛心（跟著球飛向英雄，球被撿或消失就停）——以前只有小紅點，玩家看不出來（2026-11-30）
  "orb.drop": [e("holy/heal", { speed: 1.6, life: 0.8, light: 0.3, color: "#ff8c8c" }), e("pickups/heart-pickup", { at: "entity", follow: "entity", hold: "alive", light: 0.35, dy: 4 })],
  "orb.expire": [e("spawn/poof", { speed: 1.6, light: 0.2, color: "#ffb0b0" })],
  "hero.oneShotSave": [e("holy/divine-shield", { at: "hero", follow: true, life: 0.6, light: 0.5 })], // 單次致命傷害保護：英雄身上一閃而過的護盾（src/sim/one_shot_protection.js）
  "hero.bossHeal": [e("nature/healing-bloom", { at: "hero", follow: true, hold: "seconds", dy: 6, light: 0.45 })], // 打倒首領：英雄腳下一朵療癒之花綻放（src/sim/boss_heal.js，3 秒補滿）
  "item.drop": [e("spawn/poof", { speed: 1.4, light: 0.35, color: "#fff0c8" })],
  "item.pickup": [e("pickups/collect-burst", { speed: 1.3, light: 0.35, dy: -8 })],
  "item.dismantle": [e("spawn/poof", { speed: 1.5, light: 0.3, color: "#c8b8ff" }), e("pickups/collect-burst", { speed: 1.6, light: 0.3, color: "#d8c8ff", dy: -6 })],
  "loadout.change": [e("arcane/rune-circle", { at: "hero", follow: true, layer: "back", life: 0.5, speed: 1.6, light: 0.3, color: "#a0f0e6" })],
  "campfire.rest": [e("holy/heal-aoe", { speed: 1.4, light: 0.3, color: "#ffb070", opts: { reach: 50 } })],
  "shrine.appear": [e("arcane/rune-circle", { layer: "back", hold: 1.6, light: 0.35 })],
  "shrine.use": [e("arcane/mana-burst", { speed: 1.6, light: 0.35, dy: -6 }), e("holy/feather-burst", { speed: 1.6, light: 0.3, dy: -8 })],
  "guidance.burst": [e("holy/heal-aoe", { fit: "reach", fitTo: "r", stretchY: 3.6, speed: 1.4, light: 0.45, color: "#96ffaa" })], // stretchY：heal-aoe 是很扁的側視環（上下 0.2），拉成俯視的圓（0.72，同其他地面圈） // 指引祭壇 1 秒後炸開的回復圈（半徑 15 格，跟判定一樣大）
  "guidance.use": [e("holy/heal-aoe", { speed: 1.5, light: 0.3, color: "#96ffaa", opts: { reach: 60 } }), e("holy/feather-burst", { speed: 1.6, light: 0.3, color: "#aaffbe", dy: -8 })],
  // ---- 房間修飾器（批次 roommods_more）----
  "rmm.warp": [e("explosions/implosion", { speed: 2, light: 0.25, pal: PAL.violet }), e("lightning/zap-hit", { at: "end", speed: 1.6, light: 0.25, pal: PAL.violet })], // 扭曲力場：原地收縮、終點閃現
  "rmm.stardust": [e("pickups/collect-burst", { speed: 1.6, light: 0.3, color: "#ff8cbe", dy: -6 })],
  "rmm.starfall": [e("arcane/star-fall", { speed: 2.2, light: 0.35 }), e("impacts/ground-slam", { fit: "reach", speed: 2.2, light: 0.2, color: "#ff78aa" })],
  "rmm.dreamBurst": [e("pickups/collect-burst", { speed: 1.6, light: 0.3, color: "#6ed2ff", dy: -8 })],
  "rmm.dreamBurst.big": [e("arcane/mana-burst", { speed: 2, light: 0.35, color: "#6ed2ff", dy: -8 })],
  "rmm.stoneBroken": [e("impacts/blunt-hit", { speed: 1.4, light: 0.4, color: "#ff8a7a" }), e("spawn/shatter-death", { actor: "required", speed: 1.4, light: 0.3, native: true })],
  "rmm.spawnerBroken": [e("arcane/mana-burst", { dy: -10, speed: 1.4, light: 0.45 })],
  "rmm.ambushShot": [e("lightning/zap-hit", { speed: 1.6, light: 0.3, color: "#9aa0ff", dy: -14 })],
  "rmm.hunterArrive": [e("spawn/spawn-portal", { speed: 2.4, light: 0.3 })],
  "rmm.coins": [e("spawn/coin-drop", { dy: -6, speed: 1.6, light: 0.3 })],
  "rmm.dust": [e("pickups/collect-burst", { speed: 1.5, light: 0.3, color: "#8cdcff", dy: -10 })],
  "rmm.stash": [e("holy/sunburst", { dy: -6, speed: 1.6, life: 1.2, light: 0.4 })],
  "rmm.rune": [e("arcane/rune-circle", { speed: 1.8, life: 1.4, light: 0.35 })],
  "rmm.curse": [e("shadow/curse", { speed: 1.8, light: 0.35, actor: "required" }), e("shadow/hex-sigil", { speed: 1.8, life: 1.4, light: 0.3 })],
  // ---- 詛咒（src/sim/curses.js）與清醒夢（src/sim/lucid_dreams.js）；播放：src/render/curse_fx.js ----
  "curse.anchorSnap": [e("shadow/dark-explosion", { speed: 2, light: 0.3, pal: PAL.ink, actor: "required" })],
  "curse.smite": [e("holy/sunburst", { speed: 2.2, life: 0.7, light: 0.3 }), e("impacts/ground-slam", { fit: "reach", speed: 2.2, light: 0.2 })],
  "curse.zap": [e("lightning/zap-hit", { dy: -10, speed: 1.8, light: 0.3, actor: "required" })],
  "curse.seal": [e("shadow/hex-sigil", { dy: -14, speed: 2, life: 0.9, light: 0.25, actor: "required" })],
  "curse.sleepwalk": [e("status/sleep", { dy: -18, speed: 2, life: 1, light: 0.2, actor: "required" })],
  "lucid.lifeline": [e("holy/heal", { dy: -10, speed: 1.6, light: 0.3, actor: "required" })],
  "lucid.levelUp": [e("arcane/mana-burst", { dy: -10, speed: 2, life: 0.9, light: 0.3, color: "#ff7a60" })],
  "lucid.marsh": [e("arcane/rune-circle", { speed: 1.8, life: 1.4, light: 0.35, color: "#ffa59e" })],
  "lucid.whispersAnger": [e("arcane/spell-charge", { dy: -12, speed: 1.6, life: 1.3, light: 0.25, color: "#c8d4e0" })],
  "rmm.ascend": [e("holy/sunburst", { dy: -8, speed: 1.8, life: 1.2, light: 0.35 })],
  "rmm.mana": [e("arcane/mana-burst", { dy: -8, speed: 1.8, light: 0.35 })],
  "rmm.devoured": [e("explosions/implosion", { dy: -8, speed: 1.6, light: 0.3, pal: PAL.violet }), e("shadow/shadow-tendrils", { speed: 2, life: 1, light: 0.2, pal: PAL.violet })],
};

// =====================================================================
// 投射物：style → { body: 跟著飛的特效, hit: 命中（撞牆／打到）, fizzle: 飛到盡頭, color }
// 敵人可在 ENEMY_FX[id].proj 覆寫（{ <style>: {...}, default: {...} }）；技能投射物用技能資料的 proj／hit。
// =====================================================================
export const PROJECTILE_FX = {
  bossBolt: { color: "#ffb860", body: [e("fire/fireball", { turn: true, opts: { radius: 4 }, light: 0.5 })], hit: [e("fire/fire-ring", { skip: 0.25, speed: 2.6, light: 0.3, opts: { reach: 18 } }), e("impacts/hit-spark", { speed: 1.5, light: 0.3, opts: { height: 6 } })], fizzle: [e("spawn/poof", { speed: 2, light: 0.2 })] },
  inkBolt: { body: [e("projectiles/plasma-shot", { turn: true, pal: PAL.ink, opts: { size: 5 }, light: 0.5 })], hit: [e("lightning/zap-hit", { speed: 1.6, light: 0.3, pal: PAL.ink })], fizzle: [e("impacts/hit-spark", { speed: 1.6, light: 0.2, pal: PAL.ink, opts: { height: 4 } })] },
  blade: { color: "#7aa8d8", body: [e("projectiles/energy-disc", { turn: true, opts: { size: 5 }, light: 0.2 })], hit: [e("impacts/ricochet", { speed: 1.6, life: 0.6, light: 0.3 })], fizzle: [e("impacts/hit-spark", { speed: 1.5, light: 0.2, opts: { height: 4 } })] },
  bullet: { color: "#ffdc96", body: [e("projectiles/bullet-tracer", { turn: true, opts: { length: 26 }, light: 0.5 })], hit: [e("impacts/bullet-impact", { speed: 1.8, light: 0.3, native: true })] },
  iceShard: { color: "#9adcff", body: [e("ice/ice-lance", { turn: true, opts: { length: 16 }, light: 0.45 })], hit: [e("ice/snowflake-burst", { speed: 2.6, light: 0.25, opts: { count: 5 } })] },
  spit: { color: "#96e15a", body: [e("water/water-orb", { opts: { radius: 3 }, light: 0.3 })], hit: [e("nature/acid-splash", { speed: 2, life: 0.8, light: 0.25 })] },
  inkWave: { body: [e("custom/crescent-wave", { turn: true, pal: PAL.ink, opts: { radius: 9 }, light: 0.45 })], hit: [e("impacts/hit-spark", { speed: 1.4, light: 0.3, pal: PAL.ink, opts: { height: 8 } }), e("shadow/dark-explosion", { speed: 3, life: 0.5, light: 0.2, pal: PAL.ink })] },
  skill: { body: [e("projectiles/plasma-shot", { turn: true, opts: { size: 4 }, light: 0.5 })], hit: [e("impacts/hit-spark", { speed: 1.3, light: 0.3, opts: { height: 6 } })] },
  mirageOrb: { color: "#aa96ff", body: [e("water/water-orb", { fit: "radius", k: 1, light: 0.25, dy: -8 })], hit: [e("lightning/zap-hit", { speed: 1.4, light: 0.3 }), e("spawn/poof", { speed: 2.4, life: 0.5, light: 0.2 })], fizzle: [e("spawn/poof", { speed: 2.4, life: 0.5, light: 0.2 })] },
  mbArrow: { color: "#ffd98a", body: [e("projectiles/arrow", { turn: true, light: 0.3 })], hit: [e("impacts/ricochet", { speed: 1.6, life: 0.6, light: 0.3 })], fizzle: [e("impacts/hit-spark", { speed: 1.5, light: 0.2, opts: { height: 4 } })] }, // 小頭目「旋箭」的箭
  heroDefault: { color: "#bef0e6", body: [e("projectiles/laser-bolt", { turn: true, opts: { length: 12 }, light: 0.45 })], hit: [e("impacts/hit-spark", { speed: 1.4, light: 0.3, opts: { height: 6 } })] }, // 精華的追擊箭等
  enemyDefault: { color: "#ffaa6e", body: [e("projectiles/plasma-shot", { turn: true, opts: { size: 4 }, light: 0.45 })], hit: [e("impacts/hit-spark", { speed: 1.4, light: 0.3, opts: { height: 6 } })] },
};

// =====================================================================
// 敵方範圍攻擊（src/sim/areas.js 的延遲判定區命中）：形狀 × 大小 × 元素／風格。src/render/area_hit_fx.js 依序查：
//   ENEMY_FX[敵人][招式]（或 .area）→ AREA_FX.styles[style]（靛痕庭墨色、光屬性）→ 下面的通用表。
// 每個形狀可以是一份配方，或 { arc, rect, circle, small } 依形狀分開。
// =====================================================================
export const AREA_FX = {
  colors: {
    element: { fire: "#ff8c3c", cold: "#96dcff", dark: "#af73ff", light: "#ffe18c", lightning: "#bedcff", poison: "#96e664" },
    style: { boss: "#ffa55a", heavy: "#ff8c46", danger: "#ff785f", blade: "#e1eeff", iceShard: "#96dcff", spit: "#96e15f", fire: "#ff8c3c", star: "#c8beff", rain: "#aac8ff", hole: "#af73ff", bossBolt: "#ffc878", inkBolt: "#af73ff", inkWave: "#af73ff", aim: "#ff785f" },
    styleElement: { iceShard: "cold", fire: "fire", hole: "dark", inkBolt: "dark", inkWave: "dark" },
  },
  // 扇形：刀光依半徑放大對準方向；寬扇形（半角 > 50°）再一道鏡像刀光蓋滿；首領或大扇形中段加地面衝擊
  arc: [e("melee/sword-slash", { turn: true, fit: true, light: 0.4 })],
  "arc.wide": [e("melee/sword-slash", { turn: true, flip: true, fit: true, light: 0.35 })],
  "arc.big": [e("impacts/ground-slam", { at: "mid", fit: "reach", k: 0.5, speed: 2.2, light: 0.3 })],
  // 矩形：突刺依長度伸展；首領的寬直線末端加衝擊
  rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.4 })],
  "rect.big": [e("impacts/ground-slam", { at: "tip", speed: 2.2, light: 0.3, opts: { reach: 40 } })],
  // 小圈：鈍擊；大圈依元素
  circle: [e("impacts/blunt-hit", { speed: 1.4, light: 0.4 })],
  "circle.big": {
    fire: [e("fire/fire-ring", { skip: 0.25, fit: "reach", speed: 2, light: 0.35 })],
    cold: [e("ice/snowflake-burst", { speed: 2, light: 0.35 }), e("impacts/ground-slam", { fit: "reach", k: 0.7, speed: 2.4, light: 0.2 })],
    dark: [e("shadow/dark-explosion", { speed: 2.2, light: 0.3 })],
    light: [e("holy/smite", { skip: 0.45, speed: 2, light: 0.3 })],
    lightning: [e("lightning/thunderclap", { fit: "reach", speed: 1.5, light: 0.35 })],
    poison: [e("nature/acid-splash", { speed: 2, life: 0.9, light: 0.25 }), e("nature/poison-cloud", { layer: "back", life: 0.8, light: 0.15 })],
    default: [e("impacts/ground-slam", { fit: "reach", speed: 2, light: 0.35 })],
  },
  // 元素的附加特效（扇形／矩形）
  element: {
    cold: [e("ice/snowflake-burst", { at: "mid", speed: 2.5, light: 0.25 })],
    fire: [e("fire/spirit-flame", { at: "mid", life: 0.5, speed: 1.6, light: 0.25 })],
    lightning: [e("lightning/zap-hit", { at: "mid", speed: 1.6, light: 0.3 })],
  },
  // 風格：靛痕庭的墨色招式、光屬性招式
  styles: {
    ink: { arc: [e("melee/sword-slash", { turn: true, fit: true, light: 0.35, pal: PAL.ink })], rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.35, pal: PAL.ink })], circle: [e("shadow/dark-explosion", { speed: 2.4, light: 0.3, pal: PAL.ink })], small: [e("lightning/zap-hit", { speed: 1.6, light: 0.3, pal: PAL.ink })] },
    holy: { arc: [e("melee/sword-slash", { turn: true, fit: true, light: 0.35, pal: PAL.holy })], rect: [e("custom/energy-beam", { at: "start", turn: true, fit: "length", life: 0.3, light: 0.4, pal: PAL.holy, opts: { width: 8 } })], circle: [e("holy/smite", { skip: 0.45, speed: 2.2, light: 0.3, pal: PAL.holy })], small: [e("lightning/zap-hit", { speed: 1.4, light: 0.35, pal: PAL.holy })] },
  },
};

// =====================================================================
// 區域預設（敵人所屬區域）：death 死亡、spawn 出生、area 範圍攻擊的區域風格。死亡特效用敵人自己的精靈（actor）。
// =====================================================================
const deathBurn = (pal) => [e("spawn/dissolve-burn", { actor: "required", speed: 1.8, light: 0.25, ...(pal ? { pal } : { native: true }) })];
export const ZONE_FX = {
  default: { death: deathBurn(), spawn: [e("spawn/egg-hatch", { light: 0.5, pal: ["#2a1d12", "#5a4026", "#a57c54", "#e8b983", "#fff0c8"], hold: "alive" })] },
  // 暮穗林：化成餘燼、從種殼孵出
  "zone.duskhusk": { death: deathBurn(), spawn: [e("spawn/egg-hatch", { light: 0.5, pal: ["#2a1d12", "#5a4026", "#a57c54", "#e8b983", "#fff0c8"], hold: "alive" })] },
  // 靛痕庭：墨色飄散、墨影現身
  "zone.inkcourt": { death: [e("spawn/disintegrate", { actor: "required", speed: 1.5, light: 0.35, opts: { accent: ["#5a46a0", "#9a86e0"] } })], spawn: [e("shadow/shadow-flames", { layer: "back", hold: "alive", light: 0.2, pal: PAL.ink }), e("spawn/poof", { speed: 1.4, light: 0.2, pal: PAL.ink })] },
  // 礦潮穴：碎成晶片、塵土中爬出
  "zone.darkcave": { death: [e("spawn/shatter-death", { actor: "required", speed: 1.5, light: 0.35, native: true })], spawn: [e("spawn/poof", { speed: 1.2, light: 0.25, pal: PAL.dust, hold: "alive" })] },
  // 熔脊：燒成灰、熔岩中升起
  "zone.kilnridge": { death: [e("spawn/dissolve-burn", { actor: "required", speed: 1.6, light: 0.45, native: true }), e("status/burning", { actor: "required", life: 0.6, speed: 1.2, light: 0.3, native: true })], spawn: [e("fire/fire-ring", { skip: 0.25, speed: 2.4, light: 0.3, pal: PAL.lava, opts: { reach: 26 } })] },
  // 霜燧峰：凍碎、雪花中凝聚
  "zone.frostflint": { death: [e("spawn/shatter-death", { actor: "required", speed: 1.5, light: 0.35, pal: PAL.ice }), e("ice/snowflake-burst", { speed: 2.4, light: 0.2, dy: -10, opts: { count: 6 } })], spawn: [e("ice/snowflake-burst", { speed: 1.6, light: 0.3, hold: "alive" })] },
  // 風桅群島：魂升天、羽光中落下
  "zone.windmast": { death: [e("spawn/soul-rise", { actor: "required", speed: 1.6, light: 0.35, pal: PAL.prism })], spawn: [e("holy/feather-burst", { speed: 1.6, light: 0.3, pal: PAL.prism })] },
  // 寂鐘原：灰燼隨風、裂隙門
  "zone.hushbell": { death: [e("spawn/disintegrate", { actor: "required", speed: 1.5, light: 0.3, opts: { accent: ["#4a4248", "#b0a6aa"] } })], spawn: [e("spawn/spawn-portal", { layer: "back", speed: 2.5, life: 1, light: 0.25, pal: PAL.violet })] },
};

// =====================================================================
// 個別敵人／首領：{ area: 範圍攻擊（依形狀）, <招式名>: 範圍攻擊（只限那一招）, proj: 投射物, death, spawn, intro }
// 依圖鑑說明挑（src/content/enemy_codex_text.js）。區域包的 content batch 可在定義加 enemyFx 合併進來（見 index.js 的 withEnemyFx）。
// =====================================================================
const claw = (pal, o = {}) => e("melee/claw-swipe", { at: "mid", turn: true, light: 0.4, pal, ...o });
export const ENEMY_FX = {
  // ---- 暮穗林 ----
  "enemy.slatepincer": { area: { arc: [claw(PAL.dust)], circle: [e("impacts/heavy-landing", { speed: 1.6, light: 0.2, pal: PAL.dust }), e("impacts/blunt-hit", { speed: 1.4, light: 0.3 })] } }, // 磐鉗：鉗擊、跳躍落地
  "enemy.mossbladder": { area: { circle: [e("nature/acid-splash", { speed: 2, life: 0.9, light: 0.25, pal: PAL.sap }), e("nature/poison-cloud", { layer: "back", life: 0.8, light: 0.15, pal: PAL.sap })] }, death: [e("nature/acid-splash", { speed: 2, life: 0.9, light: 0.25, pal: PAL.sap }), ...deathBurn(PAL.sap)] }, // 苔囊：孢子
  "enemy.burlmaul": { area: { arc: [e("melee/hammer-smash", { face: true, at: "mid", speed: 1.6, light: 0.35 })], circle: [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.3 }), e("nature/quake", { speed: 2, life: 0.8, light: 0.2, pal: PAL.dust, opts: { reach: 70 } })] } }, // 榆槌：槌擊
  "enemy.riftcrown": { area: { arc: [e("melee/sword-slash", { turn: true, fit: true, k: 1.0, speed: 0.85, light: 0.45 }), e("impacts/ground-slam", { at: "mid", speed: 2.2, light: 0.25, opts: { reach: 34 } })], circle: [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.35 }), e("nature/quake", { speed: 1.8, life: 0.9, light: 0.25, pal: PAL.ember, opts: { reach: 80 } })] } }, // 裂冠
  // ---- 靛痕庭 ----
  "enemy.rentsleeve": { area: { arc: [e("melee/double-slash", { turn: true, at: "mid", light: 0.35, pal: PAL.ink })] } }, // 裂袖刀影：近身雙斬
  "enemy.hookspear": { area: { arc: [e("melee/sword-slash", { turn: true, fit: true, k: 1.0, light: 0.35, pal: PAL.ink }), e("melee/whip-crack", { turn: true, at: "origin", fit: "length", k: 0.9, light: 0.3, pal: PAL.ink })], rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.35, pal: PAL.ink }), e("impacts/hit-spark", { at: "tip", speed: 1.4, light: 0.25, pal: PAL.ink })] } }, // 鉤矛：掃矛與突刺
  "enemy.inkeave": { area: { circle: [e("arcane/star-fall", { speed: 2.6, life: 0.8, light: 0.25, pal: PAL.ink }), e("impacts/hit-spark", { speed: 1.4, light: 0.25, pal: PAL.ink, opts: { height: 4 } })] } }, // 墨簷哨：落點箭雨
  "enemy.emberhorn": { area: { arc: [claw(PAL.ember)], circle: [e("fire/fire-ring", { skip: 0.25, fit: "reach", speed: 2, light: 0.35, pal: PAL.ember }), e("impacts/ground-slam", { fit: "reach", k: 0.7, speed: 2.2, light: 0.2, pal: PAL.ember })] } }, // 燼角伏獸：撲咬、落地震擊、落火
  "enemy.flintseal": { palms: [e("impacts/blunt-hit", { speed: 1.2, light: 0.4, pal: PAL.holy }), e("holy/smite", { skip: 0.45, speed: 2.4, light: 0.25, pal: PAL.holy })], unionFist: [e("custom/energy-beam", { turn: true, fit: "length", life: 0.35, light: 0.45, pal: PAL.holy, opts: { width: 6 } })] }, // 燧紋守者：掌印、合紋拳
  "enemy.foldedge": { rockHammer: [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.35, pal: PAL.ink })], refractArray: [e("custom/energy-beam", { at: "start", turn: true, fit: "length", life: 0.35, light: 0.4, pal: PAL.ink, opts: { width: 6 } })] },
  // ---- 礦潮穴 ----
  "enemy.ashwing": { area: { arc: [claw(PAL.ash)], rect: [claw(PAL.ash)] } }, // 灰絨掠翼：撕咬、俯衝
  "enemy.cragclaw": { area: { arc: [claw(PAL.dust, { speed: 0.9 }), e("impacts/blunt-hit", { at: "tip", speed: 1.5, light: 0.25 })], rect: [claw(PAL.dust), e("impacts/blunt-hit", { at: "tip", speed: 1.5, light: 0.25 })] } }, // 裂岩伏爪：巨爪
  "enemy.gloomshard": { proj: { default: { body: [e("projectiles/plasma-shot", { turn: true, pal: PAL.violet, opts: { size: 5 }, light: 0.5 })], hit: [e("impacts/hit-spark", { speed: 1.4, light: 0.3, pal: PAL.violet, opts: { height: 6 } })] } }, death: [e("spawn/shatter-death", { actor: "required", speed: 1.4, light: 0.4, pal: PAL.violet })] }, // 幽晶碎核：暗晶彈
  "enemy.misttail": { proj: { default: { body: [e("water/water-orb", { pal: PAL.mist, opts: { radius: 2 }, light: 0.3 })], hit: [e("spawn/poof", { speed: 1.8, light: 0.2, pal: PAL.mist })] } }, death: [e("spawn/poof", { speed: 1.2, light: 0.25, pal: PAL.mist }), e("spawn/disintegrate", { actor: "required", speed: 1.6, light: 0.25, opts: { accent: ["#4a4670", "#8a86b8"] } })] }, // 霧尾潛行者：吐流、霧中偽裝
  "enemy.bellwarden": { area: { circle: [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.3, pal: PAL.dust }), e("lightning/thunderclap", { fit: "reach", k: 0.9, speed: 1.3, light: 0.3, color: "#e0c890" })] }, hypnotize: [e("lightning/thunderclap", { fit: "reach", speed: 1.1, light: 0.3, color: "#c8a8ff" }), e("status/sleep", { at: "hero", follow: true, life: 1, light: 0.25, native: true })] }, // 沉鐘守衛：重擊、鐘鳴
  "enemy.lampseer": { area: { circle: [e("arcane/mana-burst", { speed: 2, light: 0.35 })], rect: [e("custom/energy-beam", { at: "start", turn: true, fit: "length", life: 0.35, light: 0.4, opts: { width: 6 } })] }, redFissure: [e("fire/fire-ring", { skip: 0.25, fit: "reach", k: 0.8, speed: 2.2, light: 0.3, pal: PAL.lava })] }, // 洞燈司祭：六色燈火
  "enemy.echoshade": { area: { circle: [e("arcane/mana-burst", { speed: 2.4, light: 0.25 })] } },
  // ---- 熔脊 ----
  "enemy.cinderwalker": { area: { arc: [e("melee/sword-slash", { turn: true, fit: true, light: 0.4, pal: PAL.lava }), e("fire/fire-breath", { turn: true, life: 0.3, speed: 1.6, light: 0.3, native: true })] } }, // 裂焰行者
  "enemy.riftspider": { area: { arc: [claw(PAL.lava)], rect: [claw(PAL.lava)] } }, // 赤縫伏蛛
  "enemy.forgefist": { area: { arc: [e("impacts/blunt-hit", { at: "mid", speed: 1.2, light: 0.4, pal: PAL.lava }), e("fire/fire-ring", { skip: 0.25, at: "mid", speed: 2.4, light: 0.3, opts: { reach: 26 } })], circle: [e("impacts/blunt-hit", { speed: 1.2, light: 0.4, pal: PAL.lava }), e("fire/fire-ring", { skip: 0.25, fit: "reach", speed: 2.2, light: 0.3 })] } }, // 赤爐重拳
  "enemy.scorchtracker": { area: { rect: [e("fire/flamethrower", { at: "start", turn: true, fit: "reach", life: 0.35, light: 0.35, native: true })] } }, // 燎痕追跡者
  "enemy.cinder_titan": { area: { arc: [e("melee/sword-slash", { turn: true, fit: true, k: 1.0, speed: 0.85, light: 0.45, pal: PAL.lava }), e("impacts/ground-slam", { at: "mid", speed: 2.2, light: 0.25, pal: PAL.lava, opts: { reach: 34 } }), e("fire/fire-ring", { skip: 0.25, at: "mid", speed: 2.4, light: 0.3, opts: { reach: 40 } })], circle: [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.35, pal: PAL.lava }), e("fire/fire-ring", { skip: 0.25, fit: "reach", k: 0.8, speed: 2.2, light: 0.3, pal: PAL.lava })], rect: [e("fire/flamethrower", { at: "start", turn: true, fit: "reach", life: 0.4, light: 0.4, native: true })] } }, // 赤燼泰坦
  "enemy.lava_pillar": { death: [e("explosions/small-explosion", { speed: 2, life: 1.3, light: 0.4, opts: { size: 0.8 } }), e("spawn/dissolve-burn", { actor: "required", speed: 1.6, light: 0.35, native: true })] }, // 熔脈立柱
  // ---- 霜燧峰 ----
  "enemy.rimedancer": { area: { arc: [e("melee/double-slash", { turn: true, at: "mid", light: 0.4, pal: PAL.ice })], circle: [e("ice/snowflake-burst", { speed: 1.8, light: 0.35 }), e("impacts/ground-slam", { fit: "reach", speed: 2.2, light: 0.2, pal: PAL.ice })] } }, // 冰棱舞者：雙弧刃、破冰
  "enemy.driftshard": { area: { circle: [e("ice/snowflake-burst", { speed: 2, light: 0.35 }), e("ice/icicle-fall", { skip: 0.85, speed: 2.4, life: 0.8, light: 0.25, native: true })] }, death: [e("spawn/shatter-death", { actor: "required", speed: 1.6, light: 0.4, pal: PAL.ice })] }, // 遊離晶簇：寒晶落點
  "enemy.notchaxe": { area: { arc: [e("melee/sword-slash", { turn: true, fit: true, k: 1.0, speed: 0.85, light: 0.45, pal: PAL.ice }), e("impacts/ground-slam", { at: "mid", speed: 2.2, light: 0.25, pal: PAL.ice, opts: { reach: 34 } })], circle: [e("melee/hammer-smash", { speed: 1.6, light: 0.35, pal: PAL.ice }), e("impacts/ground-slam", { fit: "reach", speed: 2.2, light: 0.25, pal: PAL.ice })] } }, // 裂牙斧客：缺口斧劈、跳劈
  "enemy.rimestalker": { area: { arc: [claw(PAL.ice)], rect: [claw(PAL.ice, { at: "tip" })] } }, // 霜徑獵手：霜爪撕咬、撲擊
  "enemy.northoath": { area: { arc: [e("impacts/shield-block", { at: "mid", face: true, speed: 1.4, light: 0.35, pal: PAL.ice }), e("impacts/blunt-hit", { at: "mid", speed: 1.3, light: 0.3 })], circle: [e("ice/icicle-fall", { skip: 0.85, speed: 2.2, life: 0.9, light: 0.25, native: true }), e("impacts/ground-slam", { fit: "reach", speed: 2.2, light: 0.2, pal: PAL.ice })] } }, // 北境鐵誓：盾擊、召劍
  "enemy.winterking": { area: { arc: [claw(PAL.ice, { speed: 0.9 }), e("melee/sword-slash", { turn: true, fit: true, light: 0.3, pal: PAL.ice })], rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.35, pal: PAL.ice }), e("ice/snowflake-burst", { at: "tip", speed: 2.4, light: 0.2 })], circle: [e("ice/snowflake-burst", { speed: 1.8, light: 0.35 }), e("ice/icicle-fall", { skip: 0.85, speed: 2.2, life: 0.9, light: 0.25, native: true })] }, whirlwind: [e("melee/spin-slash", { fit: true, speed: 1.2, light: 0.35, pal: PAL.ice }), e("ice/snowflake-burst", { speed: 1.6, light: 0.3 })] }, // 凜冬獵王
  // ---- 風桅群島 ----
  "enemy.prismrunner": { area: { rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.45, pal: PAL.prism })], circle: [e("lightning/thunderclap", { fit: "reach", speed: 1.5, light: 0.35, pal: PAL.prism })] } }, // 折光奔影
  "enemy.lumenhulk": { area: { rect: [e("custom/energy-beam", { at: "start", turn: true, fit: "length", life: 0.4, light: 0.45, pal: PAL.prism, opts: { width: 7 } })] } }, // 逐光巨軀：細長光束
  "enemy.vinehulk": { area: { rect: [e("custom/energy-beam", { at: "start", turn: true, fit: "length", life: 0.4, light: 0.4, pal: PAL.sap, opts: { width: 7 } })], circle: [e("nature/root-snare", { speed: 1.6, life: 1, light: 0.25, native: true })] } }, // 藤縛雲軀：根縛
  "enemy.gustling": { shake: 0.15, area: { circle: [e("custom/spark-pop", { fit: "radius", k: 1.5, light: 0.25, pal: PAL.prism })] } }, // 逐風幼影：連環爆點——每個爆點一下依半徑縮放的小光爆，12 個連起來看得出一路追過來（使用者指示 2026-12-02 重做：原本的電擊＋葉旋比判定大好幾倍、蓋住角色）
  "enemy.starseed": { area: { circle: [e("arcane/mana-burst", { speed: 2, light: 0.4, pal: PAL.star })] }, death: [e("arcane/mana-burst", { speed: 1.8, light: 0.35, pal: PAL.star }), e("spawn/shatter-death", { actor: "required", speed: 1.6, light: 0.35, pal: PAL.star })] }, // 墜星核心：星爆
  "enemy.duskweaver": { area: { circle: [e("arcane/star-fall", { speed: 2.2, life: 1, light: 0.35, pal: PAL.star })], rect: [e("custom/energy-beam", { at: "start", turn: true, fit: "length", life: 0.4, light: 0.45, pal: PAL.star, opts: { width: 8 } })] }, nyxHoleBurst: [e("explosions/implosion", { speed: 1.8, light: 0.4, pal: PAL.star }), e("shadow/dark-explosion", { speed: 1.6, light: 0.35, pal: PAL.star })] }, // 暮星織者（吞星渦：黑洞本體在 ink.zone.hole 持續 7 秒；最後的爆發用傷害標籤 nyxHoleBurst 查。原本鍵名 blackhole＝招式名，整招期間 90 顆落星也播黑洞，稽核 B7）
  // ---- 寂鐘原 ----
  "enemy.despair_displacer": { area: { rect: [claw(PAL.violet, { at: "tip" })], arc: [claw(PAL.violet)] } }, // 裂隙穿行獸：利爪
  "enemy.despair_dreadbug": { area: { rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.35, pal: PAL.sap })] } }, // 躍棘甲蟲：棘甲突刺
  "enemy.despair_rat": { area: { arc: [claw(PAL.ash, { speed: 1.2 })] } },
  "enemy.despair_fly": { proj: { default: { color: "#b4e65a", body: [e("water/water-orb", { opts: { radius: 2 }, light: 0.3 })], hit: [e("nature/acid-splash", { speed: 2.2, life: 0.7, light: 0.25 })] } } }, // 灰針翅獸：毒針
  "enemy.despair_artillery": { area: { circle: [e("impacts/ground-slam", { fit: "reach", speed: 1.8, light: 0.3, pal: PAL.sap })] }, proj: { default: { color: "#a0d25a", body: [e("water/water-orb", { opts: { radius: 4 }, light: 0.3 })], hit: [e("nature/acid-splash", { speed: 1.8, life: 0.9, light: 0.3 }), e("nature/toxic-puddle", { layer: "back", life: 1.2, light: 0.2, opts: { width: 30 } })] } } }, // 囊砲重獸：毒圈
  "enemy.despair_azurak": { area: { circle: [e("impacts/ground-slam", { fit: "reach", speed: 1.7, light: 0.35, pal: PAL.violet }), e("nature/quake", { speed: 1.8, life: 0.9, light: 0.25, pal: PAL.dust, opts: { reach: 100 } })] }, roll: [e("impacts/heavy-landing", { speed: 1.8, light: 0.25, pal: PAL.dust })] }, // 裂冠地龍：踐踏、翻滾
  // ---- 特殊首領 ----
  "enemy.polaris": { area: { circle: [e("holy/smite", { skip: 0.45, speed: 2.2, light: 0.3, pal: PAL.holy })], arc: [e("melee/sword-slash", { turn: true, fit: true, light: 0.4, pal: PAL.holy }), e("holy/feather-burst", { at: "mid", speed: 2, light: 0.2, pal: PAL.holy })] }, proj: { default: { body: [e("projectiles/plasma-shot", { turn: true, pal: PAL.holy, opts: { size: 5 }, light: 0.5 })], hit: [e("lightning/zap-hit", { speed: 1.5, light: 0.3, pal: PAL.holy })] } } }, // 晝蝕雙相者：聖光
  "enemy.maw_devourer": { area: { rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.4, pal: PAL.violet }), e("shadow/shadow-tendrils", { at: "tip", speed: 2, life: 0.8, light: 0.2, pal: PAL.violet })], circle: [e("shadow/dark-explosion", { speed: 2.4, light: 0.3, pal: PAL.violet })] } }, // 暮顎吞誓者：裂影刺
  "enemy.obliviax_hunter": { area: { rect: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.4, pal: PAL.mist })], circle: [e("explosions/plasma-explosion", { speed: 1.8, light: 0.3, pal: PAL.mist })] }, proj: { bossBolt: { color: "#ff6a50", body: [e("projectiles/laser-bolt", { turn: true, opts: { length: 14 }, light: 0.5 })], hit: [e("impacts/bullet-impact", { speed: 1.8, light: 0.3 })] } } }, // 空殼巡獵者：砲台
};

// =====================================================================
// 幻膚（src/render/mirage_fx.js）：mirage.* 事件與 style "mirage" 的範圍攻擊（area.<招式>）。顏色＝幻膚顏色。
// =====================================================================
export const MIRAGE_FX = {
  apply: [{ fx: "arcane/rune-circle", layer: "back", life: 0.6, speed: 1.8, light: 0.3 }, { fx: "spawn/poof", speed: 1.6, light: 0.25 }], // 披上幻膚
  break: [{ fx: "impacts/shield-block", dy: -8, speed: 1.6, light: 0.2 }, { fx: "impacts/crit-hit", speed: 1.4, light: 0.25, opts: { height: 10 } }], // 護盾碎掉（小、不刺眼）
  missile: [{ fx: "projectiles/plasma-shot", follow: "event", hold: "seconds", light: 0.45, opts: { size: 4 } }], // 迷惘飛彈（拋物線）
  charge: [{ fx: "arcane/spell-charge", at: "entity", follow: "entity", hold: "seconds", light: 0.25, color: "#ffb050", dy: -12 }], // 重壓蓄力（手上偏移由 fx_player.handShift 補正：光球在身體中央）
  stomp: [{ fx: "impacts/heavy-landing", at: "entity", speed: 2, light: 0.15, pal: ["#1c1610", "#33281c", "#4f3f2c", "#6e5a40", "#927a58", "#b89f78", "#dcc8a2"] }],
  protect: [{ fx: "holy/halo", at: "entity", follow: "entity", actor: "required", life: 0.6, speed: 1.4, light: 0.25, color: "#ffe696" }], // 聖庇
  protectedHit: [{ fx: "impacts/shield-block", dy: -8, speed: 2, light: 0.25 }],
  delusional: [{ fx: "impacts/hit-spark", speed: 1.5, light: 0.25, opts: { height: 16 } }],
  ignored: [{ fx: "holy/divine-shield", at: "hero", follow: true, life: 0.35, light: 0.1, opts: { radius: 14 } }],
  silenced: [{ fx: "arcane/blink-out", dy: -6, speed: 2.4, light: 0.25, actor: "required" }, { fx: "shadow/hex-sigil", speed: 2, life: 0.8, light: 0.25 }],
  heroStun: [{ fx: "status/stunned", at: "hero", follow: true, life: 0.8, light: 0.25, native: true, dy: -18 }],
  shieldBreak: [{ fx: "explosions/plasma-explosion", speed: 1.6, light: 0.3 }],
  "area.delusion": [{ fx: "impacts/hit-spark", dy: -4, speed: 1.2, light: 0.3 }, { fx: "spawn/poof", speed: 1.6, light: 0.25 }], // 迷惘：碎光
  "area.oppression": [{ fx: "explosions/implosion", speed: 2, light: 0.3 }, { fx: "impacts/ground-slam", fit: "reach", speed: 2, light: 0.25 }], // 重壓：塌陷
  "area.pulverization": [{ fx: "impacts/heavy-landing", at: "start", speed: 1.8, light: 0.2 }, { fx: "impacts/ground-slam", at: "mid", speed: 2.2, light: 0.2, opts: { reach: 30 } }, { fx: "impacts/ground-slam", at: "tip", speed: 2.2, light: 0.2, opts: { reach: 30 } }], // 粉碎：一路碎地
};

/** 所有配方表用到的 pixelfx 名稱（fx_bridge 預先載入、測試檢查都存在）。 */
export function allFxNames() {
  const out = new Set();
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") { if (typeof v.fx === "string") out.add(v.fx); for (const k of Object.keys(v)) if (k !== "fx") walk(v[k]); }
  };
  walk([HERO_FX, EVENT_FX, PROJECTILE_FX, AREA_FX, ZONE_FX, ENEMY_FX, MIRAGE_FX, SKILL_FX, ESSENCE_FX, SKILL_FALLBACK_FX]);
  return [...out];
}

// =====================================================================
// 記憶沒有配方（或某個階段沒寫）時的通用表：phase × style（skill_fx.js）。新記憶仍然要在 skill_fx_recipes.js 寫專屬配方。
// =====================================================================
export const SKILL_FALLBACK_FX = {
  "strike.arc": { default: [e("melee/sword-slash", { turn: true, fit: true, light: 0.45 })], shadow: [e("melee/double-slash", { turn: true, at: "mid", light: 0.4 })] },
  "strike.rect": { default: [e("melee/thrust", { at: "start", turn: true, fit: "reach", light: 0.45 })] },
  "strike.big": {
    frost: [e("ice/snowflake-burst", { speed: 1.8, light: 0.22 })], // frost-nova 是側視（冰晶排成一條地平線），俯視角不用
    shadow: [e("shadow/dark-explosion", { speed: 2.2, light: 0.22 })], light: [e("holy/smite", { skip: 0.45, speed: 2, light: 0.22 })],
    fire: [e("fire/fire-ring", { skip: 0.25, fit: "reach", speed: 2, light: 0.22 })], default: [e("lightning/thunderclap", { fit: "reach", speed: 1.4, light: 0.22 })],
  },
  "strike.small": { frost: [e("ice/snowflake-burst", { speed: 2.5, light: 0.4 })], bullet: [e("impacts/bullet-impact", { speed: 1.6, light: 0.4 })], default: [e("impacts/hit-spark", { light: 0.45 })] },
  "strike.quiet": { default: [e("impacts/hit-spark", { speed: 1.5, light: 0.25, opts: { height: 4 } })] },
  // 起手：依風格（小、快，常觸發）
  cast: {
    fire: [e("fire/fire-ring", { skip: 0.25, speed: 2.6, light: 0.25, opts: { reach: 16 } })], frost: [e("ice/snowflake-burst", { speed: 2.8, light: 0.2, opts: { count: 5 } })],
    shadow: [e("shadow/shadow-flames", { life: 0.35, speed: 1.6, light: 0.15 })], light: [e("holy/feather-burst", { speed: 2.4, light: 0.2, dy: -6 })],
    bullet: [e("impacts/hit-spark", { aim: true, speed: 1.8, light: 0.3, opts: { height: 6 } })], default: [e("impacts/hit-spark", { aim: true, speed: 1.6, light: 0.25, opts: { height: 8 } })],
  },
  // 持續區域：只產生一次、持續區域的秒數
  zone: {
    fire: [e("nature/toxic-puddle", { once: "seconds", layer: "back", fit: "width", light: 0.25, pal: PAL.lava })], frost: [e("ice/snowflake-burst", { once: "seconds", speed: 1.2, light: 0.2 })],
    shadow: [e("shadow/shadow-flames", { once: "seconds", layer: "back", light: 0.15 })], light: [e("holy/heal-aoe", { once: "seconds", fit: "reach", speed: 1.2, light: 0.2 })],
    default: [e("arcane/rune-circle", { once: "seconds", layer: "back", light: 0.25 })],
  },
  charge: { default: [e("arcane/spell-charge", { at: "hero", follow: true, hold: "charge" })] },
  release: { default: [e("arcane/mana-burst", { speed: 1.6, light: 0.4 })] },
  buff: { default: [e("arcane/rune-circle", { at: "hero", follow: true, layer: "back", life: 0.5, speed: 1.6, light: 0.3 }), e("holy/feather-burst", { at: "hero", speed: 2, light: 0.25, dy: -8 })] },
  end: { default: [e("spawn/poof", { at: "hero", speed: 1.6, light: 0.2 })] },
  dash: { default: [e("impacts/heavy-landing", { speed: 2.2, light: 0.15, pal: PAL.dust })] },
  blink: { shadow: [e("shadow/shadow-flames", { life: 0.3, speed: 1.8, light: 0.15 }), e("spawn/poof", { at: "end", speed: 2.2, light: 0.2 })], default: [e("spawn/poof", { speed: 2.2, light: 0.2 }), e("lightning/zap-hit", { at: "end", speed: 1.8, light: 0.25 })] }, // 位移技能常觸發：小
  proc: { default: [e("lightning/zap-hit", { light: 0.35 })] },
  stack: { default: [e("pickups/collect-burst", { speed: 1.8, light: 0.3, dy: -10 })] },
  form: { default: [e("arcane/rune-circle", { layer: "back", life: 0.3, speed: 2, light: 0.25 })] },
};
