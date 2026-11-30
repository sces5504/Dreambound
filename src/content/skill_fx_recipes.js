// 每個記憶（技能）與精華的特效配方：依「名稱與說明」挑 pixelfx 特效（github.com/patch-gg/pixelfx，src/vendor/pixelfx），可混合多個。
// 使用者指示：不要所有技能共用同一個特效；不是斬擊的技能不能用斬擊；遮擋視野的光柱類特效（holy-pillar、magic-circle-cast、
// respawn-beam、loot-beam 等）與側視的人物動作（moves/*）不用。規則寫在 docs/CONTENT_RULES.md「特效配方」。
// 載入時（src/content/index.js）合併到 def.fx.pfx（技能）或 def.fx（精華）；畫面在 src/render/skill_fx.js 播放。
//
// 鍵＝模擬發出的特效階段（skill.fx 事件的 phase），可加形狀細分，查找順序「phase.細分 → phase」：
//   strike.arc / strike.rect / strike.big（圓形 ≥2.5 格）/ strike.small / strike.secondary（次要判定）/ strike
//   cast 起手、zone 持續區域、charge 蓄力、release 放出、buff 架式開始、end 架式結束、dash 衝刺、blink 瞬移、
//   proc 被動觸發、stack 疊層、mark 標記、form 換型態、proj 投射物外觀（跟著飛）、hit 投射物命中
//   精華用 proc（essence.proc 事件）與 proj。
// 每個項目：{ fx: 特效名, at, turn, fit, k, speed, skip, light, layer, follow, hold, native, opts }
//   at：origin（預設：判定形狀中心／事件位置）、hero（英雄）、start（長條起點）、tip（判定最遠端）、mid（長條中段）、end（衝刺／瞬移終點）
//   turn：朝技能方向旋轉；fit：依判定範圍設定特效大小（radius／reach／length，k 為倍率）
//   speed：播放加速；skip：略過開頭幾秒（讓命中瞬間對上傷害）；light：發光強度；layer："back" 畫在角色後
//   follow：跟著英雄；hold：持續到 "stance"（架式結束）或秒數；native：保留特效原色（否則用技能顏色重新上色）
// life：秒數後淡出（循環特效沒寫 hold／life 時預設 0.6 秒）；once：持續區域只產生一次、持續幾秒
// 空陣列＝這個階段不播 pixelfx（只有輕微的通用光點）。{}＝這個技能的特效由舊事件處理（render/event_fx.js）。

import { BATCH_FX, BATCH_ESSENCE_FX } from "./batches/index.js";

const e = (fx, o = {}) => ({ fx, ...o });
const CROSS_RED = ["#1e0610", "#4a0e1e", "#8e1a2c", "#d83848", "#ff7a7a", "#ffd0d0", "#ffffff"]; // 交鋒・衝刺型
const CROSS_BLUE = ["#081028", "#142c62", "#2654aa", "#4a8cf0", "#8cc0ff", "#d8ecff", "#ffffff"]; // 交鋒・旋轉型

export const SKILL_FX = {
  ...BATCH_FX, // 批次內容（src/content/batches/）
  // ===== 青鋒 =====
  "skill.lunge": { strike: [e("impacts/heavy-landing", { at: "hero", speed: 1.6 }), e("melee/thrust", { at: "start", turn: true, fit: "reach" })] }, // 躍刺：落地＋刺擊
  "skill.fleche": { strike: [e("melee/thrust", { at: "start", turn: true, fit: "reach" }), e("impacts/hit-spark", { at: "tip" })] }, // 閃刺：突刺
  "skill.resolve": { buff: [e("lightning/thunderclap", { at: "hero", fit: "reach", size: 3, speed: 1.5, light: 0.35 })] }, // 凜決：開場爆發（雷鳴環）；持續期間的地面符文在 event_fx
  "skill.riposte": { cast: [e("impacts/shield-block", { at: "hero", turn: true })] }, // 迎刃：格擋
  "skill.guardedge": {}, "skill.vanguard": {},
  "skill.backstep": { strike: [e("explosions/small-explosion", { speed: 2, life: 1.3, opts: { size: 0.7 }, light: 0.4 })] }, // 退步擲雷：炸彈爆炸
  "skill.ink_bolt": { cast: [], proj: [e("projectiles/plasma-shot", { turn: true, opts: { size: 5 } })], hit: [e("impacts/hit-spark")] }, // 墨矢：墨色彈
  "skill.dusk_stake": { strike: [e("melee/thrust", { at: "start", turn: true, fit: "reach" }), e("shadow/grasping-hands", { at: "tip", speed: 2 })] }, // 黯樁：長樁刺出＋把敵人拉回
  "skill.frost_fan": { cast: [], strike: [e("ice/frost-breath", { at: "hero", turn: true, life: 0.55, opts: { power: 1.3, spread: 0.5 } })] }, // 凝霜扇：寒風扇形
  "skill.glacier_stomp": { cast: [], strike: [e("impacts/ground-slam", { fit: "reach", speed: 1.5, light: 0.3 }), e("ice/snowflake-burst", { speed: 1.8, light: 0.3 })] }, // 裂冰踏：踐踏
  "skill.crimson_mark": { cast: [e("status/rage", { at: "hero", speed: 1.5 })], strike: [e("impacts/crit-hit"), e("status/bleeding", { speed: 1.4 })] }, // 緋痕：強化一擊＋流血
  "skill.frost_fang": { dash: [], strike: [e("melee/claw-swipe", { at: "tip", turn: true }), e("ice/snowflake-burst", { at: "tip", speed: 2.5, skip: 0.4, light: 0.15 })] }, // 霜牙雙掃：爪擊
  "skill.twin_balance": { dash: [], strike: [e("melee/double-slash", { at: "mid", turn: true, fit: false })] }, // 雙衡劍：交叉雙劍氣
  "skill.wall_breaker": { cast: [], strike: [e("impacts/blunt-hit", { at: "near", turn: true }), e("impacts/ground-slam", { at: "near", speed: 2, opts: { reach: 40 }, light: 0.3 })] }, // 震壁拳：掌擊
  "skill.swift_slash": { dash: [e("melee/sword-slash", { at: "end", turn: true, opts: { radius: 30 } }), e("status/haste", { at: "hero", follow: true, speed: 1.5 })] }, // 疾掠：前衝斬
  "skill.whirl_blade": { buff: [] }, // 迴刃：旋轉斬（每段 spin.tick 在 event_fx 用 melee/spin-slash）
  // ===== 硝跡（Flinttrail）=====
  "skill.cannon_core": { proc: [e("fire/fire-ring", { at: "origin", speed: 2.5, opts: { reach: 36 }, light: 0.4 })], proj: [e("fire/fireball", { turn: true, opts: { radius: 3 } })] }, // 炮芯：火彈
  "skill.echo_burst": { stack: [e("lightning/zap-hit", { at: "hero" })] }, // 回響連發：疊層電火花
  "skill.ember_muzzle": { cast: [], strike: [e("fire/fire-breath", { at: "hero", turn: true, life: 0.55 })], "strike.secondary": [] }, // 燼口砲：火焰噴發
  "skill.fire_load": { buff: [e("fire/fire-ring", { at: "hero", speed: 2.5, opts: { reach: 28 }, light: 0.35 })], strike: [e("impacts/hit-spark")] }, // 火芯裝填
  "skill.gap_shot": { cast: [], proj: [e("projectiles/bullet-tracer", { turn: true, opts: { length: 40 } })] }, // 逐隙射：穿透彈
  // 定星射：槍口蓄力（往槍口收束的光，跟著瞄準方向）→ 從槍口射出的光束（長度＝這次的射程）＋槍口閃光。
  //   原本用 lightning/charge-up 與 arcane/arcane-beam：兩個都是側視人物「手上」的特效（手在原點右 15、上 21–24 像素），俯視角旋轉後位置偏掉（2026-11-30 使用者回報）。
  "skill.fix_star": {
    charge: [e("projectiles/plasma-shot", { at: "hero", ahead: 0.8, dy: -8, follow: true, hold: "charge", light: 0.4, color: "#ffd890", opts: { size: 4, speed: 20 } })], // 槍口聚起的光球（speed 小＝幾乎沒有拖尾）
    release: [e("custom/energy-beam", { at: "hero", ahead: 0.8, dy: -6, turn: true, fit: "length", life: 0.35, light: 0.55, color: "#ffe2a0", opts: { width: 12 } }), e("impacts/hit-spark", { at: "hero", ahead: 0.8, dy: -6, aim: true, speed: 1.6, light: 0.5, color: "#fff0c0", opts: { height: 16 } })],
  },
  // ===== 霜鑄（Rimeforge）=====
  "skill.frost_vein": { strike: [e("explosions/plasma-explosion", { speed: 1.4, light: 0.3 })] }, // 霜脈：層數化成寒能爆裂
  "skill.storm_fin": { proj: [e("projectiles/plasma-shot", { turn: true, opts: { size: 4 } })] }, // 蓄雷鰭：雷彈
  "skill.frost_dome": { cast: [], zone: [e("holy/divine-shield", { fit: "radius", once: 3, layer: "back", light: 0.25 })], "strike.small": [], strike: [e("ice/snowflake-burst", { speed: 1.6, light: 0.3 }), e("impacts/ground-slam", { fit: "reach", speed: 1.6, light: 0.25 })] }, // 霜穹：圓頂＋結束爆發
  "skill.forge_throw": { charge: [e("ice/ice-crystal", { at: "hero", follow: true, hold: "charge", opts: { height: 24 } })], release: [e("arcane/mana-burst", { at: "hero", speed: 2 })], proj: [e("ice/ice-crystal", { opts: { height: 10 } })], hit: [e("ice/snowflake-burst", { speed: 2.2, light: 0.3 })], strike: [e("ice/snowflake-burst", { fit: "radius", speed: 2, light: 0.3 }), e("impacts/ground-slam", { fit: "reach", speed: 1.6, light: 0.25 })] }, // 鑄霜投：冰塊（落點爆發）
  "skill.frost_guard": { cast: [e("holy/divine-shield", { at: "hero", follow: true, hold: 1.2, opts: { radius: 18 }, light: 0.3 })], strike: [e("ice/frost-breath", { at: "hero", turn: true, life: 0.55, opts: { power: 1.2 } })] }, // 霜擋：護盾＋寒冷錐形
  "skill.ice_fist": { buff: [e("explosions/implosion", { at: "hero", speed: 1.3, light: 0.35 })], strike: [e("impacts/blunt-hit"), e("ice/snowflake-burst", { speed: 2.5, light: 0.25 })], "strike.rect": [e("melee/thrust", { at: "start", turn: true, fit: "reach" }), e("impacts/blunt-hit", { at: "tip" })] }, // 冰拳架式：冰拳
  // ===== 鉚影（Rivetshade）=====
  "skill.edge_momentum": { proc: [e("status/haste", { at: "hero", follow: true, speed: 1.4 })] }, // 鋒勢：位移後的勢頭
  "skill.wind_scar": { buff: [], strike: [e("melee/whip-crack", { at: "start", turn: true, fit: "length" })] }, // 風痕：前衝風斬
  // 交鋒：兩種型態兩種顏色（衝刺型紅、旋轉型藍，跟 HUD 圖示一樣；規格星座稱旋轉型為「藍」）。
  //   衝刺型：沿衝刺路線的突刺＋終點交叉雙斬，每個被穿過的敵人小火花。旋轉型：0.6 秒準備時往身上收束的藍光，放出時貼地繞身一圈多的旋斬（自製 custom/blade-cyclone，大小＝打擊半徑 4.3）＋地面震波。
  "skill.cross_edge": {
    "strike.rect": [e("melee/thrust", { at: "start", turn: true, fit: "reach", speed: 1.6, light: 0.4, pal: CROSS_RED }), e("melee/double-slash", { at: "tip", turn: true, speed: 1.3, light: 0.45, pal: CROSS_RED })],
    "strike.small": [e("impacts/hit-spark", { aim: true, speed: 1.5, light: 0.3, pal: CROSS_RED, opts: { height: 12 } })],
    cast: [e("explosions/implosion", { at: "hero", follow: true, speed: 2.75, light: 0.3, pal: CROSS_BLUE })],
    charge: [e("explosions/implosion", { at: "hero", follow: true, hold: "charge", speed: 1.4, light: 0.3, pal: CROSS_BLUE })],
    "strike.big": [e("custom/blade-cyclone", { at: "hero", fit: true, k: 1, light: 0.5, pal: CROSS_BLUE }), e("impacts/ground-slam", { at: "hero", fit: "reach", k: 0.75, speed: 1.7, light: 0.2, pal: ["#0a1020", "#1a2a48", "#3a5070", "#6a88a8", "#b8d0e8"] })],
    strike: [e("custom/blade-cyclone", { at: "hero", fit: true, k: 1, light: 0.5, pal: CROSS_BLUE })],
    form: [],
  },
  "skill.ink_nail": { cast: [], proj: [e("ice/ice-lance", { turn: true, opts: { length: 22 } })], hit: [e("impacts/hit-spark")] }, // 墨釘：墨色長釘
  "skill.tide_stance": { buff: [e("water/whirlpool", { at: "hero", follow: true, hold: "stance", layer: "back", light: 0.15 })] }, // 斷潮架式：腳下暗潮漩渦
  "skill.mist_veil": { blink: [e("shadow/shadow-flames", { at: "hero", speed: 1.5, life: 1.2, light: 0.2 }), e("arcane/blink-in", { at: "end", speed: 1.5 })], strike: [e("shadow/dark-explosion", { speed: 2.2, light: 0.3 })] }, // 霧遁：煙幕瞬移＋現身爆發
};

/** 精華的觸發特效（essence.proc 事件的 kind → 配方；color 為上色用）。 */
export const ESSENCE_FX = {
  ...BATCH_ESSENCE_FX,
  "essence.echo_rivet": { color: "#d8d0ff", procKind: "echo", proc: [e("water/ripples", { at: "hero", speed: 1.6, life: 1, light: 0.3 })] }, // 迴響鉚：迴響波紋
  "essence.refract_prism": { color: "#fff0c0", procKind: "prism", proc: [e("arcane/mana-burst", { at: "hero", speed: 2, light: 0.4 })] }, // 折光稜：折射的光與符文
  "essence.dusk_core": { color: "#b890ff", procKind: "void", proc: [e("explosions/implosion", { light: 0.5 })] }, // 暮核：暗屬性內爆
  "essence.return_rivet": { color: "#c8f0ff", procKind: "blade", proc: [e("melee/dagger-flurry", { turn: true, speed: 1.4 })] }, // 回鋒鉚：飛刃追斬
  "essence.thorn_halo": { color: "#b0e070", procKind: "aura", proc: [e("nature/thorns", { at: "hero", speed: 1.4 })] }, // 反芒環：周圍荊棘
};
