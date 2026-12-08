// 每個記憶（技能）與精華的特效配方：依「名稱與說明」挑 pixelfx 特效（github.com/patch-gg/pixelfx，src/vendor/pixelfx），可混合多個。
// 使用者指示：不要所有技能共用同一個特效；不是斬擊的技能不能用斬擊；遮擋視野的光柱類特效（holy-pillar、magic-circle-cast、
// respawn-beam、loot-beam 等）與側視的人物動作（moves/*）不用。規則寫在 docs/CONTENT_RULES.md「特效配方」。
// 載入時（src/content/index.js）合併到 def.fx.pfx（技能）或 def.fx（精華）；畫面在 src/render/skill_fx.js 播放。
//
// 鍵＝模擬發出的特效階段（skill.fx 事件的 phase），可加形狀細分，查找順序「phase.細分 → phase」：
//   strike.arc / strike.rect / strike.big（圓形 ≥2.5 格）/ strike.small / strike.secondary（次要判定）/ strike
//   cast 起手、zone 持續區域、charge 蓄力、release 放出、buff 架式開始、end 架式結束、dash 衝刺、blink 瞬移、
//   proc 被動觸發、stack 疊層、mark 標記、form 換型態、proj 投射物外觀（跟著飛）、hit 投射物命中、
//   fall 東西從這裡開始落下、seconds 秒後著地（落地瞬間＝傷害；2026-11-30 時機修正：崩星幕、暴雪降臨、群靈滌淨、封爐律）
//   精華用 proc（essence.proc 事件）與 proj。
// 每個項目：{ fx: 特效名, at, turn, fit, k, speed, skip, light, layer, follow, hold, native, opts }
//   at：origin（預設：判定形狀中心／事件位置）、hero（英雄）、start（長條起點）、tip（判定最遠端）、mid（長條中段）、end（衝刺／瞬移終點）
//   turn：朝技能方向旋轉；fit: true＝特效大小跟著這次判定（k 為倍率）。只寫 true：用哪個選項、還是整個縮放，登記在特效事實 src/content/fx_facts.js
//     （不要寫特效庫的選項名稱或像素半徑，載入時會擋；那個特效不能縮放也會擋）。fit: "scale"＝有大小選項也指定整個縮放。scale＝固定倍率。
//   speed：播放加速；skip：略過開頭幾秒（讓命中瞬間對上傷害）；light：發光強度；layer："back" 畫在角色後
//   follow：跟著英雄；hold：持續到 "stance"（架式結束）或秒數；native：保留特效原色（否則用技能顏色重新上色）
// life：秒數後淡出（循環特效沒寫 hold／life 時預設 0.6 秒）；once：持續區域只產生一次、持續幾秒（perSpot：同一個位置才算同一個）
//   sustain：事件一直來就延長同一個實例（引導光束），停了 life 秒後淡出；fitTo：大小改看事件的某個欄位（例 "length"、"distance"）
//   hold："action"＋action：英雄的動作種類還是它就持續（會被延長的型態）；face：不旋轉、只依左右面向鏡像（側視的盾）
//   持續型增益（使用者指示 2026-12-03：持續型增益期間身上要有特效）：身上的特效用 buff_fx.js 的零件（orbitAura、riseAura、ringAura、glintAura、heldFx），
//     hold 看模擬狀態：onState("欄位")＝skill.state[欄位]、onBuff("key 開頭")＝英雄身上的限時加成、ON_OVERRIDE＝普攻被替換——增益用掉、提早結束、刷新都跟著對。
//     不要用 status/rage、burning、haste、lightning/electrified 當身上的增益：它們會把 pixelfx 的「替身人形」畫在英雄身上。規則見 docs/CONTENT_RULES.md。
//   側視「手上」的特效（thrust、whip-crack、spell-charge、charge-up、sword-slash…）由播放器自動補正手的位置（fx_player.handShift）
// 空陣列＝這個階段不播 pixelfx（只有輕微的通用光點）。{}＝這個技能的特效由舊事件處理（render/event_fx.js）。

import { BATCH_FX, BATCH_ESSENCE_FX } from "./batches/index.js";
import { onState, onBuff, slotKeys, ON_OVERRIDE, brief, orbitAura, riseAura, ringAura, glintAura, heldFx } from "./buff_fx.js";

const e = (fx, o = {}) => ({ fx, ...o });
const ICE_FIST = ["#0c1430", "#162c5c", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"]; // 冰拳架式
const CROSS_RED = ["#1e0610", "#4a0e1e", "#8e1a2c", "#d83848", "#ff7a7a", "#ffd0d0", "#ffffff"]; // 交鋒・衝刺型
const DUST = ["#1c1610", "#33281c", "#4f3f2c", "#6e5a40", "#927a58", "#b89f78", "#dcc8a2"]; // 同 fx_recipes.js 的 PAL.dust（那個檔匯入本檔，不能反過來匯入）
const CROSS_BLUE = ["#081028", "#142c62", "#2654aa", "#4a8cf0", "#8cc0ff", "#d8ecff", "#ffffff"]; // 交鋒・旋轉型

/** 不震動畫面的技能（命中、放出都不震、不放衝擊波；特效照播）。曙線：持續光束每 0.05 秒判定一次，一直震（使用者 2026-12-04「曙線的震動要關掉」）。 */
export const NO_SHAKE_SKILLS = new Set(["skill.beam_of_light"]);

export const SKILL_FX = {
  ...BATCH_FX, // 批次內容（src/content/batches/）
  // ===== 女武神 =====
  "skill.lunge": { strike: [e("impacts/heavy-landing", { at: "hero", speed: 1.6 }), e("melee/thrust", { at: "start", turn: true, fit: true })] }, // 躍刺：落地＋刺擊
  "skill.fleche": { strike: [e("melee/thrust", { at: "start", turn: true, fit: true }), e("impacts/hit-spark", { at: "tip" })] }, // 閃刺：突刺
  "skill.resolve": { buff: [e("lightning/thunderclap", { at: "hero", fit: true, size: 3, speed: 1.5, light: 0.35 })] }, // 凜決：開場爆發（雷鳴環）；持續期間的地面符文在 event_fx
  // 迎刃：格擋範圍（使用者指示 2026-11-30「盾類的技能，特效要正確顯示能擋的範圍」）：自製 custom/guard-wall（弧形盾牆，照特效庫 shield-block 的格紋改寫；2026-12-08 票 #15 取代幾何光片的 guard-arc 與手寫的青銅弧線）照真正的格擋角度（事件 halfArc＝正面 ±90°）
  //   朝施放方向張開、跟著英雄、格擋結束（含成功後提早結束）就收；半徑 2 格只是畫面（格擋不看距離，邊線外的點線表示整個正面都擋）
  "skill.riposte": { cast: [e("custom/guard-wall", { at: "hero", follow: true, aim: true, fit: true, size: 2, hold: "action", action: "guard", layer: "back", light: 0.25 })] },
  "skill.guardedge": {}, "skill.vanguard": {},
  // 退步擲雷：炸彈爆炸；後撤後的移速加成期間腳邊有兩顆繞身光點（使用者指示 2026-12-03：持續型增益期間身上要有特效；dash 的第一項＝原本通用的落地塵土）
  "skill.backstep": { strike: [e("explosions/small-explosion", { speed: 2, life: 1.3, opts: { size: 0.7 }, light: 0.4 })], dash: [e("impacts/heavy-landing", { speed: 2.2, light: 0.15, pal: DUST }), ...orbitAura(onBuff("backstep"), { count: 2, speed: 1.5, height: 8, radius: 12 })] },
  "skill.ink_bolt": { cast: [], proj: [e("projectiles/plasma-shot", { turn: true, opts: { size: 5 } })], hit: [e("impacts/hit-spark")] }, // 墨矢：墨色彈
  "skill.dusk_stake": { strike: [e("melee/thrust", { at: "start", turn: true, fit: true }), e("shadow/grasping-hands", { at: "tip", speed: 2 })] }, // 黯樁：長樁刺出＋把敵人拉回
  "skill.frost_fan": { cast: [], strike: [e("custom/frost-cone", { aim: true, fit: true, light: 0.3 })] }, // 冰霜扇擊：寒霜錐照判定的半徑與張角噴滿整個扇形（跟霜盾橫掃同一個模組；原本 frost-breath 的錐比判定窄、大小固定，稽核 A1，票 #14）
  "skill.glacier_stomp": { cast: [], strike: [e("impacts/ground-slam", { fit: true, speed: 1.5, light: 0.3 }), e("ice/snowflake-burst", { speed: 1.8, light: 0.3 })] }, // 裂冰踏：踐踏
  // 緋痕：強化還沒用掉的期間，頭上一顆紅色小星＋腳邊紅色光點（使用者指示 2026-12-03：持續型增益期間身上要有特效；原本的 status/rage 會把替身人形畫在英雄身上，換掉）
  "skill.crimson_mark": { cast: [...glintAura(onState("activeUntil")), ...riseAura(onState("activeUntil"), { count: 8 })], strike: [e("impacts/crit-hit"), e("status/bleeding", { at: "target", follow: "target", actor: "required", hold: "seconds", speed: 1.4 })] }, // 緋痕：強化一擊＋流血（用目標自己的精靈、跟著目標、持續整段流血；原本 0.6 秒，稽核 B16）
  "skill.frost_fang": { dash: [], strike: [e("custom/crescent-slash", { at: "hero", follow: true, aim: true, fit: true, k: 0.95, evOpts: ["stage"], light: 0.25, opts: { claws: 3 } }), e("ice/snowflake-burst", { at: "tip", speed: 2.5, skip: 0.4, light: 0.15 })] }, // 霜牙雙掃：三道冰色爪痕掃過扇形（第二段反方向；使用者 2026-12-04「要有明顯的爪擊特效」）
  "skill.twin_balance": { dash: [], strike: [e("custom/crescent-slash", { at: "hero", follow: true, aim: true, fit: true, evOpts: ["physical"], light: 0.4, opts: { twin: true } })] }, // 雙衡劍：兩道貼著判定外緣的新月刀光（半徑 5 的 180° 半圓，規格判定；pixelfx sword-slash 的畫法改成俯視，使用者 2026-12-04），物理暖白／魔法冷青
  "skill.wall_breaker": { cast: [], strike: [e("impacts/blunt-hit", { at: "near", turn: true }), e("impacts/ground-slam", { at: "mid", fit: true, k: 0.5, speed: 2, light: 0.3 })] }, // 破牆重掌：掌擊＋砸地放在判定正中間、半徑＝判定長的一半（原本固定 2.5 格放在近端，後段四成沒有特效，稽核 A3，票 #14）
  "skill.swift_slash": { dash: [e("melee/sword-slash", { at: "hero", follow: true, ahead: 0.6, turn: true, opts: { radius: 30 } }), e("spawn/poof", { at: "hero", speed: 2.4, life: 0.4, light: 0.1 })] }, // 疾掠：前衝斬（斬光跟著英雄一起衝：撞牆提早停下也畫在實際位置，原本 at "end" 用預計距離，稽核 C4）
  "skill.whirl_blade": { buff: [] }, // 迴刃：旋轉斬（每段 spin.tick 在 event_fx 用 melee/spin-slash）
  // ===== 硝跡（Flinttrail）=====
  "skill.cannon_core": { proc: [e("fire/fire-ring", { at: "origin", speed: 2.5, opts: { reach: 36 }, light: 0.4 })], proj: [e("fire/fireball", { turn: true, opts: { radius: 3 } })] }, // 炮芯：火彈
  "skill.echo_burst": { stack: [e("lightning/zap-hit", { at: "hero" })] }, // 回響連發：疊層電火花
  "skill.ember_muzzle": { cast: [], strike: [e("custom/fire-cone", { aim: true, fit: true, light: 0.4, native: true, opts: { hot: true } })], "strike.secondary": [e("custom/fire-cone", { aim: true, fit: true, light: 0.35, native: true })] }, // 烈焰霰彈：遠區＝火焰錐照判定的半徑與張角噴滿整個扇形，近區＝同一個錐裡白熱的那一下（原本 fire-breath 只有判定一半寬、近區看不出來，稽核 A1，票 #14）
  // 火芯裝填：強化彈還沒打完的期間，兩顆火星繞著身體快轉（使用者指示 2026-12-03：持續型增益期間身上要有特效；第三發打完就收）
  "skill.fire_load": { buff: [e("fire/fire-ring", { at: "hero", speed: 2.5, opts: { reach: 28 }, light: 0.35 }), ...orbitAura(onState("until"), { count: 2, speed: 1.8 })], strike: [e("impacts/hit-spark", { aim: true, speed: 1.4, light: 0.35, opts: { height: 14 } }), e("explosions/small-explosion", { speed: 2.2, life: 0.8, light: 0.35, opts: { size: 0.4 } })] }, // 火芯裝填：強化彈命中時的小火花＋小火爆（2026-11-30 使用者指示）
  "skill.gap_shot": { cast: [], proj: [e("projectiles/bullet-tracer", { turn: true, opts: { length: 40 } })] }, // 逐隙射：穿透彈
  // 定星射：槍口蓄力（往槍口收束的光，跟著瞄準方向）→ 從槍口射出的光束（長度＝這次的射程）＋槍口閃光。
  //   原本用 lightning/charge-up 與 arcane/arcane-beam：兩個都是側視人物「手上」的特效（手在原點右 15、上 21–24 像素），俯視角旋轉後位置偏掉（2026-11-30 使用者回報）。
  "skill.fix_star": {
    charge: [e("projectiles/plasma-shot", { at: "hero", ahead: 0.8, dy: -8, follow: true, hold: "charge", light: 0.4, color: "#ffd890", opts: { size: 4, speed: 20 } })], // 槍口聚起的光球（speed 小＝幾乎沒有拖尾）
    release: [e("custom/energy-beam", { at: "hero", ahead: 0.8, dy: -6, turn: true, fit: true, life: 0.35, light: 0.55, color: "#ffe2a0", opts: { width: 12 } }), e("impacts/hit-spark", { at: "hero", ahead: 0.8, dy: -6, aim: true, speed: 1.6, light: 0.5, color: "#fff0c0", opts: { height: 16 } })],
  },
  // ===== 霜鑄（Rimeforge）=====
  "skill.frost_vein": { strike: [e("explosions/plasma-explosion", { speed: 1.4, light: 0.3 })] }, // 霜脈：層數化成寒能爆裂
  "skill.storm_fin": { proj: [e("projectiles/plasma-shot", { turn: true, opts: { size: 4 } })] }, // 蓄雷鰭：雷彈
  // 霜穹：圓頂＋結束爆發。圓頂＝divine-shield 照判定半徑；sustain＝每 0.5 秒的區域事件延長同一個實例、更新半徑（跟著 ×1.5 長大；原本 once 固定在第一拍的大小）；
  //   dy 22＝把泡泡中心（模組內 CY −22）放回地面圓心，外框正好是判定圓。結束爆發：照最後半徑的冰刺環＋地面衝擊（使用者 2026-12-05：半徑 4、特效跟著拉伸）
  "skill.frost_dome": { cast: [], zone: [e("holy/divine-shield", { fit: true, sustain: true, life: 0.75, dy: 22, layer: "back", light: 0.25 })], "strike.small": [], strike: [e("custom/ice-spike-ring", { fit: true, speed: 1.3, light: 0.3 }), e("impacts/ground-slam", { fit: true, speed: 1.6, light: 0.25 })] },
  "skill.forge_throw": { charge: [e("ice/ice-crystal", { at: "hero", follow: true, hold: "charge", opts: { height: 24 } })], release: [e("arcane/mana-burst", { at: "hero", speed: 2 })], proj: [e("ice/ice-crystal", { opts: { height: 10 } })], hit: [e("ice/snowflake-burst", { speed: 2.2, light: 0.3 })], strike: [e("ice/snowflake-burst", { fit: true, speed: 2, light: 0.3 }), e("impacts/ground-slam", { fit: true, speed: 1.6, light: 0.25 })] }, // 鑄霜投：冰塊（落點爆發）
  "skill.frost_guard": { cast: [e("holy/divine-shield", { at: "hero", follow: true, hold: 1.2, opts: { radius: 18 }, light: 0.3 })], strike: [e("custom/frost-cone", { aim: true, fit: true, light: 0.3 })] }, // 霜盾橫掃：護盾＋寒冷錐形（custom/frost-cone 照判定的半徑與角度噴滿整個扇形，蓄力越久越大；原本 frost-breath 只有 ±13°，使用者 2026-12-04）
  // 冰拳架式：重拳出擊（2026-12-01 使用者：特效猛一點）——拳勁從英雄衝向落點、落點冰色衝擊環（大小＝打擊半徑；霜爆的白色圓頂會把畫面打白，不用）、白色重擊星芒、碎冰；
  //   畫面回饋（skill_fx.js feedback 的 heavy）：較大的震動、波紋、冰色閃光，暴擊更重
  "skill.ice_fist": {
    // 架式期間：腳下冰色虛線環＋往上飄的冰屑（使用者指示 2026-12-03：持續型增益期間身上要有特效）
    buff: [e("explosions/implosion", { at: "hero", speed: 1.3, light: 0.35 }), ...ringAura(onState("activeUntil"), { radius: 13 }), ...riseAura(onState("activeUntil"), { count: 7 })],
    strike: [
      e("melee/thrust", { at: "hero", turn: true, fit: true, k: 1.6, speed: 1.6, light: 0.2, pal: ICE_FIST }),
      e("impacts/ground-slam", { fit: true, k: 1.05, speed: 1.6, light: 0.15, pal: ICE_FIST }),
      e("impacts/crit-hit", { speed: 1.4, light: 0.15, color: "#bfe6ff", opts: { height: 18 } }),
      e("ice/snowflake-burst", { speed: 2.2, light: 0.12, opts: { count: 10 } }),
    ],
    "strike.rect": [e("melee/thrust", { at: "start", turn: true, fit: true }), e("impacts/blunt-hit", { at: "tip" })],
    "strike.quiet": [e("impacts/blunt-hit", { speed: 1.6, light: 0.15, color: "#bfe6ff" })], // 拳衝路上每打到一個敵人：一個小的命中（原本每個都重播整套重拳）
  },
  // ===== 鉚影（Rivetshade）=====
  "skill.edge_momentum": { proc: [...orbitAura(brief(0.6), { count: 2, speed: 1.8 })] }, // 鋒勢：位移後的勢頭
  // 風痕：迴避後前衝斬還沒用掉的期間，腳邊暗焰＋頭上小星（使用者指示 2026-12-03：持續型增益期間身上要有特效；用掉或 4 秒到就收）
  "skill.wind_scar": { buff: [...glintAura(ON_OVERRIDE), ...heldFx("shadow/shadow-flames", ON_OVERRIDE, { layer: "back", light: 0.15 })], strike: [e("melee/whip-crack", { at: "start", turn: true, fit: true })] }, // 風痕：前衝風斬
  // 交鋒：兩種型態兩種顏色（衝刺型紅、旋轉型藍，跟 HUD 圖示一樣；規格星座稱旋轉型為「藍」）。
  //   衝刺型：沿衝刺路線的突刺＋終點交叉雙斬，每個被穿過的敵人小火花。旋轉型：0.6 秒準備時往身上收束的藍光，放出時貼地繞身一圈多的旋斬（自製 custom/blade-cyclone，大小＝打擊半徑 4.3）＋地面震波。
  "skill.cross_edge": {
    "strike.rect": [e("melee/thrust", { at: "start", turn: true, fit: true, speed: 1.6, light: 0.4, pal: CROSS_RED }), e("melee/double-slash", { at: "tip", turn: true, speed: 1.3, light: 0.45, pal: CROSS_RED })],
    "strike.small": [e("impacts/hit-spark", { aim: true, speed: 1.5, light: 0.3, pal: CROSS_RED, opts: { height: 12 } })],
    cast: [e("explosions/implosion", { at: "hero", follow: true, speed: 2.75, light: 0.3, pal: CROSS_BLUE })],
    charge: [e("explosions/implosion", { at: "hero", follow: true, hold: "charge", speed: 1.4, light: 0.3, pal: CROSS_BLUE })],
    "strike.big": [e("custom/blade-cyclone", { at: "hero", fit: true, k: 1, light: 0.5, pal: CROSS_BLUE }), e("impacts/ground-slam", { at: "hero", fit: true, k: 0.75, speed: 1.7, light: 0.2, pal: ["#0a1020", "#1a2a48", "#3a5070", "#6a88a8", "#b8d0e8"] })],
    strike: [e("custom/blade-cyclone", { at: "hero", fit: true, k: 1, light: 0.5, pal: CROSS_BLUE })],
    form: [],
  },
  "skill.ink_nail": { cast: [], proj: [e("ice/ice-lance", { turn: true, opts: { length: 22 } })], hit: [e("impacts/hit-spark")] }, // 墨釘：墨色長釘
  "skill.tide_stance": { buff: [e("water/whirlpool", { at: "hero", follow: true, hold: "stance", layer: "back", light: 0.15 })], proj: [e("custom/sword-wave", { turn: true, fit: true, dy: -4, light: 0.4 })], hit: [e("water/splash", { speed: 1.8, light: 0.3 })] }, // 斷潮架式：腳下暗潮漩渦；每次普攻射出的是一道劍氣波（大小＝實際打擊半徑 2.89 格、左右交替；原本沒有配方，畫成一顆小光彈，使用者 2026-12-03）
  "skill.mist_veil": { blink: [e("shadow/shadow-flames", { at: "hero", speed: 1.5, life: 1.2, light: 0.2 }), e("arcane/blink-in", { actor: "hero", at: "end", speed: 1.5 })], strike: [e("shadow/dark-explosion", { fit: true, k: 1.25, speed: 2.2, light: 0.3 })] }, // 霧遁：煙幕瞬移＋現身爆發
};

/** 精華的觸發特效（essence.proc 事件的 kind → 配方；color 為上色用）。 */
export const ESSENCE_FX = {
  ...BATCH_ESSENCE_FX,
  // 連風環、逐汐滴：施放後的攻速／移速加成期間身上有特效（使用者指示 2026-12-03：持續型增益期間身上要有特效；模擬在加成建立時發 essence.proc）
  "essence.gale_ring": { color: "#a8f0d8", procKind: "gale", proc: [...orbitAura(onBuff(slotKeys("gale")), { count: 2, speed: 1.7 })] }, // 兩顆青綠光點繞身快轉
  "essence.tide_drop": { color: "#80b0f0", procKind: "tide", proc: [...heldFx("water/ripples", onBuff(slotKeys("tide")), { layer: "back", light: 0.2 })] }, // 腳下的水波
  "essence.echo_rivet": { color: "#d8d0ff", procKind: "echo", proc: [e("water/ripples", { at: "hero", speed: 1.6, life: 1, light: 0.3 })] }, // 迴響鉚：迴響波紋
  "essence.refract_prism": { color: "#fff0c0", procKind: "prism", proc: [e("arcane/mana-burst", { at: "hero", speed: 2, light: 0.4 })] }, // 折光稜：折射的光與符文
  "essence.dusk_core": { color: "#b890ff", procKind: "void", proc: [e("explosions/implosion", { scale: 0.4, light: 0.5 })] }, // 暮核（事件沒帶半徑：照資料的半徑 2 格 ÷ 原始半徑 85 像素）：暗屬性內爆
  "essence.return_rivet": { color: "#c8f0ff", procKind: "blade", proc: [e("melee/dagger-flurry", { turn: true, speed: 1.4 })] }, // 回鋒鉚：飛刃追斬
  "essence.thorn_halo": { color: "#b0e070", procKind: "aura", proc: [e("custom/ground-zone", { at: "hero", follow: true, fit: true, hold: "seconds", layer: "back", light: 0.15, opts: { motes: 0.6 } }), e("custom/thorn-ring", { at: "hero", follow: true, fit: true, speed: 1.4 })] }, // 反芒環：跟著英雄、整整 3 秒的荊棘光環（大小＝判定半徑）＋起手荊棘（原本只有一次不跟隨的荊棘，稽核 B15）
};
