// 內容批次「heroes_more_b」（規格資料夾補齊，2026-11-27 夜）：兩位新角色＋既有四位角色的額外特性。
//   赤鐵 Emberanvil（規格 Hero_Vesper，hero.0008）：錘、太陽之火與光、坦克兼自我回復。
//   星屑 Cinderloom（規格 Hero_Yubar，hero.0009）：星塵投射、光屬性施術。
// 數值照規格包 catalogs/travelers.json、spec/skills/St_*.md、assets/by_type/*.json；規格沒寫的標「假設」，自己的決定標「本作設計」。
// 技能名稱：規格包沒有這兩位的原創名稱，全部為「本作命名」。處理器在 src/sim/batches/heroes_more_b*.js。
// 格式見 src/content/batches/index.js 檔頭。

const SUN = { color: "#ffb45a", style: "fire" };
const HOLY = { color: "#ffe9a8", style: "light" };
const STAR = { color: "#c9b8ff", style: "light" };

const need = (params, fields) => fields.filter((f) => typeof params[f] !== "number" || !Number.isFinite(params[f])).map((f) => `參數 ${f} 必須是數字`);
const needObject = (params, field) => (params[field] && typeof params[field] === "object" ? [] : [`參數 ${field} 必須是物件`]);
const v = (fields, dmg = false) => ({ kinds: ["skill"], validate: (p) => [...need(p, fields), ...(dmg ? needObject(p, "dmg") : [])] });

import { onState, orbitAura, riseAura, ringAura, glintAura, heldFx } from "../buff_fx.js"; // 持續型增益的身上特效零件
const e = (fx, o = {}) => ({ fx, ...o });

// 赤鐵第 4 擊的前方七頂點多邊形（規格 parameters_07 swipe_attack.range／hit_reactive_push.range 的 points；x＝右、y＝前）
const FOURTH_POLY = [
  { x: 4.27392, y: 2.2464 }, { x: 2.3184, y: 4.78656 }, { x: 0, y: 5.184 }, { x: -2.3184, y: 4.78656 }, { x: -4.27392, y: 2.2464 }, { x: -1.4112, y: 0 }, { x: 1.4112, y: 0 },
];

// ---------------------------------------------------------------- 角色
const HEROES = [
  {
    id: "hero.emberanvil", kind: "hero", behavior: "duelist", nameKey: "hero.emberanvil.name", sourceRef: "hero.0008",
    // 規格 Hero_Vesper：HP 280、AD 54、AP 33、護甲 3、移速 4.9、半徑 0.55；每級 HP +25%、AD +2、AP +1、護甲 +2
    params: { maxHp: 280, attackDamage: 54, abilityPower: 33, armor: 3, critChance: 0, critMultiplier: 2, moveSpeed: 4.9, attackSpeed: 1.0, radius: 0.55 },
    growth: { maxHp: { pct: 25 }, attackDamage: { flat: 2 }, abilityPower: { flat: 1 }, armor: { flat: 2 } },
    refs: { basicAttack: "skill.anvil_mace", movement: "skill.anvil_charge" },
    slots: { q: ["skill.scorch_slam", "skill.vow_leap"], r: ["skill.anvil_sanctum", "skill.sun_rite"], identity: ["skill.steadfast_anvil", "skill.mercy_hammer"] },
  },
  {
    id: "hero.cinderloom", kind: "hero", behavior: "duelist", nameKey: "hero.cinderloom.name", sourceRef: "hero.0009",
    // 規格 Hero_Yubar：HP 180、AD 32、AP 43、護甲 0、移速 5.1、半徑 0.35；每級 HP +20%、AP +3
    params: { maxHp: 180, attackDamage: 32, abilityPower: 43, armor: 0, critChance: 0, critMultiplier: 2, moveSpeed: 5.1, attackSpeed: 1.0, radius: 0.35 },
    growth: { maxHp: { pct: 20 }, abilityPower: { flat: 3 } },
    refs: { basicAttack: "skill.stardust_shot", movement: "skill.star_flicker" },
    slots: { q: ["skill.ether_loop", "skill.nova_burst"], r: ["skill.star_cataclysm", "skill.still_breath"], identity: ["skill.exotic_core", "skill.star_convergence"] },
  },
];

// ---------------------------------------------------------------- 赤鐵（Vesper）的技能
const EMBERANVIL = [
  {
    // 規格 attack.0008（At_Atk_VesperMace）：冷卻 1、通道 0.2（暴擊 0.15）、射程 2.45；普通＝前方 1.78 處半徑 1.9 的圓，暴擊＝前方扇形多邊形（最遠 5.18、寬 ±4.27）
    id: "skill.anvil_mace", kind: "skill", slot: "basic", behavior: "maceBasic", nameKey: "skill.anvil_mace.name", descKey: "skill.anvil_mace.desc", sourceRef: "attack.0008",
    icon: { shape: "fist", hue: "#e0a070" }, fx: { color: "#ffd8a0", style: "steel" },
    params: { cooldown: 1, channel: 0.2, critChannel: 0.15, range: 2.45, circleOffset: 1.78, circleRadius: 1.9, critReach: 5.18, critArcDeg: 124, mainRatio: 1, otherRatio: 0.5 },
  },
  {
    // 規格 skill.0065（portable/SELECTED_MEMORIES_11.md、selected_content_parameters_11.json instance.0002）：2 充能、冷卻 4；點選方向（射程 3.7、夾點）。
    // 護盾 10% 最大生命 1.5 秒；直線衝刺（速度 27、最短 2：不足時延長到 2，時間仍按 2/27），途中不可碰撞但「不是無敵」。
    // 每 tick 檢查前方 0.65 處半徑 1.25 的觸敵圓；碰到敵人就撞擊一次：前方 0.77 處半徑 1.75 內所有敵人受施放者 15% 最大生命的傷害、擊退 1（0.25 秒）、擊飛 0.5，然後停下。
    // 結束（含撞停）重置普攻。規格傷害類型 Default：本作只有物理／魔法／純粹，護甲算法相同，以物理表示（假設）。
    id: "skill.anvil_charge", kind: "skill", slot: "movement", behavior: "anvilCharge", nameKey: "skill.anvil_charge.name", descKey: "skill.anvil_charge.desc", sourceRef: "skill.0065",
    icon: { shape: "shield", hue: "#e8b070" }, fx: { color: "#ffd090", style: "steel" },
    params: {
      distance: 3.7, minDistance: 2, speed: 27, ease: "linear", charges: 2, rechargeTime: 4, resetsBasic: false,
      shieldRatio: 0.1, shieldTime: 1.5, colOffset: 0.65, colRadius: 1.25, hitOffset: 0.77, hitRadius: 1.75,
      hpRatio: 0.15, knockback: 1, knockbackTime: 0.25, knockup: 0.5,
    },
  },
  {
    // 規格 skill.0073（SELECTED_MEMORIES_11.md、parameters_11 instance.0005/0006/status.0002）：冷卻 6.5（鎖到出波）；蓄力（0.7 秒 ÷ max(1,攻速) 蓄滿、最長 1.8 秒），
    // 再按（規格為鬆鍵；本作輸入用再按，假設）或逾時出波：長 2.25×(1→3.25)、寬 1.5×(1→2.25)；判定盒深 1.25×長、中心前移 0.375×長（前緣＝長、後緣＝−0.25×長）。
    // 0.125 秒後命中：1.25 AP → 3.8 AP＋0.17 額外生命（依蓄力 q 插值，火焰），暈眩 0.5 → 1.5 秒，擊飛 1.5×q；q>0.9 視為 1、q>0.99 暴擊。
    // 蓄力中不可阻擋、護甲 +(40+20L)；施放時重置普攻。規格蓄力中不能移動，本作依使用者指示可移動。
    // 規格傷害類型 Default（不能自行改成魔法）：本作沒有 Default 類型，護甲算法相同；目前由 AP 係數推成魔法顯示（假設，見 docs/batches/required_audit_c.md）。
    id: "skill.scorch_slam", kind: "skill", slot: "q", behavior: "scorchSlam", nameKey: "skill.scorch_slam.name", descKey: "skill.scorch_slam.desc", sourceRef: "skill.0073",
    icon: { shape: "fist", hue: "#ff9a3a" }, fx: SUN,
    params: {
      cooldown: 6.5, chargeTime: 0.7, timeout: 1.8, length: 2.25, width: 1.5, lengthMult: 3.25, widthMult: 2.25, grace: 0.9, boxDepth: 1.25, boxOffset: 0.375,
      stunMin: 0.5, stunMax: 1.5, knockup: 1.5, armorBase: 40, armorPerLevel: 20, delay: 0.125,
      dmg: { min: { ap: 1.25, element: "fire", attackEffect: 0, proc: 1 }, max: { ap: 3.8, bonusHp: 0.17, element: "fire", attackEffect: 0, proc: 1 } },
    },
  },
  {
    // 規格 skill.0074（SELECTED_MEMORIES_12.md、parameters_12 instance.0001/0002）：冷卻 7、目標射程 7.5；距離 <3.5 原地 0.1 秒後踏擊，
    // 否則躍向落點（停在落點前 1 格，時間 clamp(距離/(18×移速倍率), 0.1, 0.5)，途中不可阻擋）。踏擊中心＝落點，半徑 2.1：1.75 AD 光「魔法」傷害、攻擊效果 1、不擊退。
    // 任何攻擊效果觸發時此技能冷卻減少 資料冷卻 7 秒 × 10% × 強度（未縮放的最長冷卻）。重置普攻。距離增傷掛鉤 enableBonusByDistance 預設關閉（未做）。
    id: "skill.vow_leap", kind: "skill", slot: "q", behavior: "vowLeap", nameKey: "skill.vow_leap.name", descKey: "skill.vow_leap.desc", sourceRef: "skill.0074",
    icon: { shape: "fist", hue: "#ffe08a" }, fx: HOLY,
    params: { cooldown: 7, range: 7.5, radius: 2.1, nearDistance: 3.5, gap: 1, speed: 18, minTime: 0.1, maxTime: 0.5, nearDelay: 0.1, cooldownCut: 0.1,
      secondDelay: 0.36, // 假設（2026-11-30 使用者指示）：踏擊分 2 下（各一半），第二下在畫面 holy/smite 落地（HIT 0.54 ÷ speed 1.5）；只有第一下有攻擊效果
      dmg: { stomp: { ad: 1.75, type: "magic", element: "light", attackEffect: 1, proc: 1 } } },
  },
  {
    // 規格 skill.0116（SELECTED_MEMORIES_15.md、parameters_15 instance.0001/0002）（終極）：冷卻 120（鎖到場地結束）；自身施放：在自己腳下祝福地面 10 秒（半徑 4.95）。
    // 先給自己 2 AP 護盾 4 秒，再給場內的自己與友方各一份（自己在場內所以共兩份；護盾成長 m 1.5）；0.3 秒後場內敵人 5 AP 光。
    // 站在地面上（每 >0.125 秒查一次，離場後留 0.4 秒）：護甲 +(12+6L)、攻速 +(15+5L)%（自己 ×2），自己不可阻擋。開場 1 秒後可再按，把地面平滑移到自己當下位置（規格只能一次；使用者指示 2026-12-02 改成地面還在就能一直再按）。
    id: "skill.anvil_sanctum", kind: "skill", slot: "r", skillType: "ultimate", behavior: "anvilSanctum", nameKey: "skill.anvil_sanctum.name", descKey: "skill.anvil_sanctum.desc", sourceRef: "skill.0116",
    icon: { shape: "crown", hue: "#ffe9a8" }, fx: HOLY,
    params: {
      cooldown: 60 /* 使用者調整：終極充能需求減半（規格 120） */, radius: 4.95, duration: 10, delay: 0.3, moveAfter: 1, shieldAp: 2, shieldM: 1.5, shieldTime: 4, selfMult: 2,
      armorBase: 12, armorPerLevel: 6, hasteBase: 15, hastePerLevel: 5, linger: 0.4, checkInterval: 0.125, follow: 0.125,
      dmg: { burst: { ap: 5, element: "light", attackEffect: 0, proc: 1 } },
    },
  },
  {
    // 規格 skill.0091（SELECTED_MEMORIES_12.md、parameters_12 instance.0010/status.0011）：冷卻 7（鎖到 6 秒增益結束才開始算）、通道 0.1；
    // 0.05 秒後周圍 5.5 格爆炸 2 AP 火焰魔法（擊退 0.25／0.1 秒）並嘲諷敵人；無論命中幾人都給 6 秒增益：攻速 +(11+4L)%，
    // 期間每次攻擊效果在 0.1 秒後追加 0.4 AD 火焰物理×強度（觸發係數 0.75×強度）。增益最多同時 6 份（各自計時、各自觸發，滿了刪最舊）。重置普攻。
    id: "skill.sun_rite", kind: "skill", slot: "r", behavior: "sunRite", nameKey: "skill.sun_rite.name", descKey: "skill.sun_rite.desc", sourceRef: "skill.0091",
    icon: { shape: "flame", hue: "#ffc05a" }, fx: SUN,
    params: {
      cooldown: 7, channel: 0.1, radius: 5.5, delay: 0.05, knockback: 0.25, hasteBase: 11, hastePerLevel: 4, duration: 6, maxBuffs: 6, hitDelay: 0.1,
      dmg: { blast: { ap: 2, element: "fire", attackEffect: 0, proc: 1 }, bonus: { ad: 0.4, element: "fire", attackEffect: 0, proc: 0.75 } },
    },
  },
  {
    // 規格 skill.0032（SELECTED_MEMORIES_07.md、parameters_07 health_bonus_status/hit_reactive_push）：最大生命 +(20+60L)；每第 4 次普攻必暴擊，
    // 並以前方七頂點多邊形（最前 5.184、左右 ±4.274）推開敵人 1.5（0.45 秒）、暈眩 1 秒（推擊本身不造成傷害）；
    // 範圍內有敵人或這次近戰普攻有命中時回復 max(10, (2%+1%L) 最大生命)，每次推擊最多一次。
    id: "skill.steadfast_anvil", kind: "skill", slot: "identity", behavior: "steadfastAnvil", nameKey: "skill.steadfast_anvil.name", descKey: "skill.steadfast_anvil.desc", sourceRef: "skill.0032",
    icon: { shape: "heart", hue: "#ff9a6a" }, fx: { color: "#ffc890", style: "steel" },
    params: { hpBase: 20, hpPerLevel: 60, stun: 1, knockback: 1.5, knockbackTime: 0.45, healBase: 0.02, healPerLevel: 0.01, minHeal: 10, points: FOURTH_POLY },
  },
  {
    // 規格 skill.0030（SELECTED_MEMORIES_07.md、parameters_07 stacking_haste_status/swipe_attack）：攻擊力 +(9+3L)；每第 4 次普攻必暴擊，
    // 並在 0.05 秒後揮出前方七頂點多邊形（同砧心誓推擊）的光弧：0.7 AP 光魔法、不擊退。
    // 攻擊效果命中疊層（0 層、滿層或擲骰 < 強度時 +1，最多 6；有加層才刷新 4 秒計時），每層攻速 +(3+1L)%，4 秒沒刷新全部消失；
    // 加層後是 6 層時回復 (1.6%+0.4%L) 已損生命×強度（不消耗層數）。
    id: "skill.mercy_hammer", kind: "skill", slot: "identity", behavior: "mercyHammer", nameKey: "skill.mercy_hammer.name", descKey: "skill.mercy_hammer.desc", sourceRef: "skill.0030",
    icon: { shape: "star", hue: "#ffe8a0" }, fx: HOLY,
    params: { adBase: 9, adPerLevel: 3, hasteBase: 3, hastePerLevel: 1, maxStacks: 6, decay: 4, healBase: 0.016, healPerLevel: 0.004, points: FOURTH_POLY, delay: 0.05, dmg: { swipe: { ap: 0.7, element: "light", attackEffect: 0, proc: 1 } } },
  },
];

// ---------------------------------------------------------------- 星屑（Yubar）的技能
const CINDERLOOM = [
  {
    // 規格 attack.0009（At_Atk_YubarStardust）：冷卻 0.5、通道 0、射程 6.6、碰撞半徑 0.75、初速 200（暴擊 80）。
    // 本作模擬每 tick 判定一次，200 格／秒會穿過目標，改用 60／40（假設）。
    id: "skill.stardust_shot", kind: "skill", slot: "basic", behavior: "rangedBasic", nameKey: "skill.stardust_shot.name", descKey: "skill.stardust_shot.desc", sourceRef: "attack.0009",
    icon: { shape: "star", hue: "#c9b8ff" }, fx: { color: "#e0d4ff", style: "light" },
    params: { cooldown: 0.5, channel: 0, critChannel: 0, range: 6.6, endDistance: 8, speed: 60, critSpeed: 40, radius: 0.375, muzzle: 0.5, style: "stardust", ratio: 1 },
  },
  {
    // 規格 skill.0070（SELECTED_MEMORIES_11.md、parameters_11 instance.0003）：冷卻 3.2、1 充能、射程 7（點選、夾在射程內，沒有最短距離）；
    // 0.35 秒 EaseOutQuad 位移到游標點（不是瞬間傳送），期間無敵、不受碰撞（沒有不可索敵／隱形）；沒有傷害。
    id: "skill.star_flicker", kind: "skill", slot: "movement", behavior: "starFlicker", nameKey: "skill.star_flicker.name", descKey: "skill.star_flicker.desc", sourceRef: "skill.0070",
    icon: { shape: "wind", hue: "#d8ccff" }, fx: STAR,
    params: { distance: 7, minDistance: 0, speed: 20, charges: 1, rechargeTime: 3.2, time: 0.35, resetsBasic: false },
  },
  {
    // 規格 skill.0075（SELECTED_MEMORIES_12.md、parameters_12 instance.0003/0004/0005/status.0006）：冷卻 9.5、通道 0.15；
    // 光梭從前方 1.5 格出發飛 8 格（初速 25 → 8、加減速 60），再從當下位置追蹤飛回自己（0.2 → 30、加速 30），沿途 1.6 AP 光（碰撞半徑 0.9，去、回各自去重）。
    // 10 秒內再按就在光梭位置爆炸（光梭繼續飛，不被刪除）；沒手動引爆而回程結束時自動爆炸一次；10 秒到只結束控制、不爆炸。
    // 爆炸：半徑 2.5、1.8 AP 光、定身 3 秒；範圍內恰好一個敵人時傷害 +75% 並暴擊。
    id: "skill.ether_loop", kind: "skill", slot: "q", behavior: "etherLoop", nameKey: "skill.ether_loop.name", descKey: "skill.ether_loop.desc", sourceRef: "skill.0075",
    icon: { shape: "orb", hue: "#d0c0ff" }, fx: STAR,
    params: {
      cooldown: 9.5, channel: 0.15, startFront: 1.5, length: 8, speed: 25, endSpeed: 8, decel: 60, backSpeed: 0.2, backMaxSpeed: 30, backAccel: 30, radius: 0.9,
      explodeRadius: 2.5, root: 3, singleAmp: 0.75, window: 10,
      dmg: { path: { ap: 1.6, element: "light", attackEffect: 0, proc: 1 }, explode: { ap: 1.8, element: "light", attackEffect: 0, proc: 1 } },
    },
  },
  {
    // 規格 skill.0084（SELECTED_MEMORIES_12.md、parameters_12 instance.0007/status.0009）：冷卻 8（鎖到引爆）、射程 9；在點選處生成星體，最多 3 秒（期間不能普攻與施放記憶，可迴避）。
    // 蓄力 q 每秒 +1/1.25×(1+技能急速/100)；星體半徑 1 × scaleCurve(q)（非線性 1 → 3，曲線見 scaleCurve），範圍內非不可阻擋敵人緩速 45%（0.5 秒）。
    // 再按（或 3 秒到）引爆：q>0.92 補成 1、q>0.99 暴擊；2 AP 光 × (1 → 2.25)；範圍用當下（未補滿）的實際大小。建立與手動再按時迴避充能全滿（到期不補）。
    // 規格施放者自緩速 30%：使用者指示招式不影響移動，本作不做（假設）。
    id: "skill.nova_burst", kind: "skill", slot: "q", behavior: "novaBurst", nameKey: "skill.nova_burst.name", descKey: "skill.nova_burst.desc", sourceRef: "skill.0084",
    icon: { shape: "star", hue: "#fff0b0" }, fx: STAR,
    params: {
      cooldown: 8, range: 9, baseRadius: 1, scaleMax: 3, maxChannel: 3, chargeFull: 1.25, grace: 0.92, maxMult: 2.25, slow: 0.45, slowTime: 0.5,
      scaleCurve: [[0, 1, 2.5910372734069824, 2.5910372734069824], [1, 3, 0, 0]], // 規格 scaleCurve 關鍵點 [time, value, inSlope, outSlope]（Hermite）
      dmg: { burst: { ap: 2, element: "light", attackEffect: 0, proc: 1 } },
    },
  },
  {
    // 規格 skill.0094（SELECTED_MEMORIES_13.md、parameters_13 status.0001/instance.0007）（終極）：冷卻 80（鎖到 12 秒增益結束才開始算）；
    // 先給 12 秒 1.5 AP 護盾、再加法力 +(25+5L)%；期間可再按 3 次（間隔 0.25 秒）在游標處（射程 12）降下落擊：
    // 1 秒後落地，半徑 4.025、2.5 AP 光、暈眩 1 秒、不擊退。用完 3 次不會提早結束增益。
    id: "skill.star_cataclysm", kind: "skill", slot: "r", skillType: "ultimate", behavior: "starCataclysm", nameKey: "skill.star_cataclysm.name", descKey: "skill.star_cataclysm.desc", sourceRef: "skill.0094",
    icon: { shape: "crown", hue: "#c9b8ff" }, fx: STAR,
    params: { cooldown: 40 /* 使用者調整：終極充能需求減半（規格 80） */, duration: 12, shieldAp: 1.5, apBase: 25, apPerLevel: 5, reuses: 3, reuseGap: 0.25, range: 12, radius: 4.025, delay: 1, stun: 1,
      // 假設（2026-11-30 使用者指示）：落擊分 3 顆星、每 0.25 秒一顆（總係數不變，每顆 1/3）；meteorLead＝畫面 fire/meteor 從落下到著地的秒數（HIT 0.62 ÷ speed 1.24）
      meteors: 3, meteorGap: 0.25, meteorLead: 0.5, dmg: { meteor: { ap: 2.5, element: "light", attackEffect: 0, proc: 1 } } },
  },
  {
    // 規格 skill.0125（SELECTED_MEMORIES_16.md、parameters_16 instance.0001）：冷卻 12（鎖到 1 秒狀態結束才開始算）；1 秒內不能普攻與施放記憶，
    // 無敵、不受碰撞、移速 +40%；其他技能（含迴避，不含普攻）冷卻分 4 次（第一次立即、每 0.25 秒一次）各減 (3+0.5L)/4 秒。
    id: "skill.still_breath", kind: "skill", slot: "r", behavior: "stillBreath", nameKey: "skill.still_breath.name", descKey: "skill.still_breath.desc", sourceRef: "skill.0125",
    icon: { shape: "wind", hue: "#e8e0ff" }, fx: STAR,
    descTags: ["light"], // 規格 DescriptionTags 有 Light（沒有傷害，從資料推不出來）：Yubar 星座「聚光」「群星天災」會算它
    params: { cooldown: 12, duration: 1, speedBonus: 0.4, cutBase: 3, cutPerLevel: 0.5, ticks: 4 },
  },
  {
    // 規格 skill.0028（SELECTED_CONTENT_06.md、parameters_06 stacked_shot_status/scaled_burst_projectile）：施放記憶 +1 層（終極 +3、迴避 +2），最多 4 層，
    // 不會自動消失。下一次普攻（仍照常射出）消耗全部層數 N，另射星塵彈（速度 200）在目標處爆炸：每層 1.1 AP 光 ×N（觸發係數固定 0.6）；
    // 爆炸半徑 2.5 ×(0.6 → 1，依 N/4)×(1 + min(5%×(等級−1), 50%))，之後普攻冷卻 0.55 秒（不受攻速縮放）。
    id: "skill.exotic_core", kind: "skill", slot: "identity", behavior: "exoticCore", nameKey: "skill.exotic_core.name", descKey: "skill.exotic_core.desc", sourceRef: "skill.0028",
    icon: { shape: "orb", hue: "#b8a0ff" }, fx: STAR,
    params: { maxStacks: 4, dodgeStacks: 2, ultStacks: 3, baseRadius: 2.5, scaleMin: 0.6, scaleAmpPerLevel: 0.05, scaleAmpMax: 0.5, aimRadius: 1, attackCooldown: 0.55, dmg: { blast: { ap: 1.1, element: "light", attackEffect: 0, proc: 0.6 } } },
  },
  {
    // 規格 skill.0025（SELECTED_CONTENT_06.md、parameters_06 chain_empowerment）：施放記憶或移動技能後 3 秒（重設、不累加）攻擊力 +10L 並重置普攻；
    // 期間普攻真正命中主目標後，從主目標起以半徑 5.5 逐段找最近、沒選過的敵人（最多 2 個），各受一次強度 0.5 的普攻命中（非主擊）。
    // 規格在「普攻準備時」選串聯目標；本作普攻是方向射擊、出手時沒有目標，改在主目標命中當下選（假設）。
    id: "skill.star_convergence", kind: "skill", slot: "identity", behavior: "starConvergence", nameKey: "skill.star_convergence.name", descKey: "skill.star_convergence.desc", sourceRef: "skill.0025",
    icon: { shape: "star", hue: "#e0d0ff" }, fx: STAR,
    params: { adPerLevel: 10, duration: 3, chains: 2, chainStrength: 0.5, chainRange: 5.5 },
  },
];


// ---------------------------------------------------------------- 既有四位角色的額外特性（規格 skill.0133–0146 的 Identity 特性）
// 規格包沒有寫這六個特性屬於誰（loadout 都沒有列），依主題分配給既有角色（本作設計）：
//   決鬥大師 → 女武神、華麗的藝術家／燃燒之拳 → 硝徑、極寒氣魄／痛苦分擔 → 寒鑄、死亡四重奏 → 鉚影。
const FIRE = { color: "#ff9a4a", style: "fire" };
const FROST = { color: "#bfe8ff", style: "frost" };
const EXTRA = [
  {
    // 規格 skill.0138（SELECTED_MEMORIES_17.md、parameters_17 skill.0138.maxCharge）：迴避換成「截刃步」skill.0146（以此特性等級建立），
    // 額外充能 min(round(0.3334L), 3)（加在截刃步原本 2 充能上：L1 共 2、L2 共 3、L5 共 4、L8 起共 5）。卸下時由 rebuildHero 依配裝還原原迴避。
    id: "skill.parry_master", kind: "skill", slot: "identity", behavior: "parryMaster", nameKey: "skill.parry_master.name", descKey: "skill.parry_master.desc", sourceRef: "skill.0138",
    icon: { shape: "shield", hue: "#bffaf0" }, fx: { color: "#d8fff4", style: "steel" },
    params: { bonus: 1, bonusM: 1, duration: 8, maxStacks: 5, chargePerLevel: 0.3334, maxExtraCharges: 3 },
  },
  {
    // 規格 skill.0146（SELECTED_MEMORIES_18.md、parameters_18 instance.0005/status.0004）：2 充能、冷卻 6（不受冷卻減免）、自身施放；
    // 0.3 秒無敵（不是位移）。窗口內任何攻擊被無敵擋下 → 結束截擊、充能直接 +1（不夾上限）、強化層 +1：
    // 每層攻擊力與法力 +1×SkillDefault 成長，8 秒，最多 5 層（滿層只刷新時間）。無敵照自己的 0.3 秒結束；期間身體半徑 ×1.4。
    id: "skill.parry_guard", kind: "skill", slot: "movement", behavior: "parryGuard", nameKey: "skill.parry_guard.name", descKey: "skill.parry_guard.desc", sourceRef: "skill.0146",
    icon: { shape: "shield", hue: "#d8fff4" }, fx: { color: "#d8fff4", style: "steel" },
    params: { charges: 2, rechargeTime: 6, duration: 0.3, radiusMult: 1.4 },
  },
  {
    // 規格 skill.0136（SELECTED_MEMORIES_17.md、parameters_17 status.0002/instance.0006）：被動冷卻 10 秒（開場先等 10 秒）：迴避換成同等級的「霜沿行」skill.0145
    // （充能數＝原迴避上限、全滿、不補充）；每次替代迴避期間無敵，結束時在角色當下位置霜域爆發（見 skill.ice_dash）；最後一充能用完換回原迴避（充能 0）並重新計時。
    // 每命中一個敵人最大生命 +(0.9+0.1L)（永久，交給 run 層 permStats 跨房保留）。
    id: "skill.ice_cold_presence", kind: "skill", slot: "identity", behavior: "iceColdPresence", nameKey: "skill.ice_cold_presence.name", descKey: "skill.ice_cold_presence.desc", sourceRef: "skill.0136",
    icon: { shape: "frost", hue: "#bfe8ff" }, fx: FROST,
    params: { cooldown: 10, hpBase: 0.9, hpPerLevel: 0.1 },
  },
  {
    // 規格 skill.0145（SELECTED_MEMORIES_18.md、parameters_18 instance.0006；爆發 parameters_17 instance.0006）：迴避位移：最遠 8 格（點選、夾點；移動中＝移動方向全距離），
    // 最短 4 格、速度 17、EaseOutQuad、不重設普攻；本體不給無敵（無敵由凝域脈給）。結束時半徑 5.5 霜域爆發：1.5 AP＋0.1 額外生命 寒冷「物理」、觸發係數 0.75、擊退 2.5（0.25 秒）。
    id: "skill.ice_dash", kind: "skill", slot: "movement", behavior: "iceDash", nameKey: "skill.ice_dash.name", descKey: "skill.ice_dash.desc", sourceRef: "skill.0145",
    icon: { shape: "frost", hue: "#dff4ff" }, fx: FROST,
    params: { distance: 8, minDistance: 4, speed: 17, ease: "outQuad", charges: 1, rechargeTime: 999, radius: 5.5, knockback: 2.5, knockbackTime: 0.25, hpBase: 0.9, hpPerLevel: 0.1, dmg: { burst: { ap: 1.5, bonusHp: 0.1, type: "physical", element: "cold", attackEffect: 0, proc: 0.75 } } },
  },
  {
    // 規格 skill.0135（SELECTED_MEMORIES_17.md、parameters_17 instance.0004/0005）：每次迴避位移（isDodging）完成時，0.05 秒後在落點半徑 3.5 火焰爆炸 1 AP；
    // 小爆或大爆的每個命中：該敵人沒有紀錄或距上次大爆 ≥3 秒才判斷，等一個 tick 後若「已死亡 或 火焰 ≥3 層」就記下時間並在牠的位置 0.05 秒後大爆炸 4 AP 火焰（半徑 5），可連鎖。
    // 不消耗火層；規格配置的 4 秒冷卻是被動配置欄位，不是觸發限制（不使用）。
    id: "skill.blast_artist", kind: "skill", slot: "identity", behavior: "blastArtist", nameKey: "skill.blast_artist.name", descKey: "skill.blast_artist.desc", sourceRef: "skill.0135",
    icon: { shape: "flame", hue: "#ff8a3a" }, fx: FIRE,
    params: { radius: 3.5, largeRadius: 5, requiredStacks: 3, perTarget: 3, delay: 0.05, dmg: { small: { ap: 1, element: "fire", attackEffect: 0, proc: 1 }, large: { ap: 4, element: "fire", attackEffect: 0, proc: 1 } } },
  },
  {
    // 規格 skill.0133（SELECTED_MEMORIES_17.md、parameters_17 status.0001/instance.0002/0003）：施放非移動技能後 6 秒內，下一次普攻換成焰節拳：
    // 朝 4 格內的目標衝 min(2.5, 目標距離)（0.15 秒 EaseOutQuad），前方長方形（寬 4.5、深 9.5、中心前移 3.5）拳擊：主目標 1／其他 0.5 普攻傷害＋0.25 AD（火焰），擊退 2.5（0.2 秒）。
    // 出拳前任一受害者已在燃燒 → 拳結束時在「出發點」沿保存方向 0.15 秒後餘震：長方形（寬 4.5、深 9.5、中心前移 5.5）1.5 AD 火焰物理（觸發係數 0.75、攻擊效果 0.5、擊退 2.5／0.15 秒），
    // 之後回復 0.75 AD（成長 m 0.5）生命一次。
    id: "skill.burning_fist", kind: "skill", slot: "identity", behavior: "burningFist", nameKey: "skill.burning_fist.name", descKey: "skill.burning_fist.desc", sourceRef: "skill.0133",
    icon: { shape: "fist", hue: "#ff7a3a" }, fx: FIRE,
    params: {
      duration: 6, range: 4, dashDistance: 2.5, dashTime: 0.15, cooldown: 1, bonusAd: 0.25, healAd: 0.75, healM: 0.5, delay: 0.15,
      fistWidth: 4.5, fistLength: 9.5, fistOffset: 3.5, fistKnockback: 2.5, fistKnockbackTime: 0.2, shockOffset: 5.5, shockKnockback: 2.5, shockKnockbackTime: 0.15,
      dmg: { again: { ad: 1.5, type: "physical", element: "fire", attackEffect: 0.5, proc: 0.75 } },
    },
  },
  {
    // 規格 skill.0139（SELECTED_MEMORIES_18.md、parameters_18 instance.0001/status.0005）：普攻命中時在目標身上疊死印（沒有上限）；
    // 第 4 次普攻：先引爆還沒引爆的上一輪，等這次普攻結束（它自己的命中先疊印）再引爆所有仍存活目標的死印：每層 0.7 AD 暗（物理）單體傷害；
    // 有引爆時攻速 +10% 一層（5 秒、刷新、沒有上限）。
    id: "skill.death_quartet", kind: "skill", slot: "identity", behavior: "deathQuartet", nameKey: "skill.death_quartet.name", descKey: "skill.death_quartet.desc", sourceRef: "skill.0139",
    icon: { shape: "eye", hue: "#a07aff" }, fx: { color: "#b890ff", style: "shadow" },
    params: { hastePerStack: 10, duration: 5, explodeAfter: 1, dmg: { mark: { ad: 0.7, element: "dark", attackEffect: 0, proc: 1, chain: true } } }, // explodeAfter：普攻動作一直沒結束時的保險秒數（本作設計）
  },
  {
    // 規格 skill.0141（SELECTED_MEMORIES_18.md、parameters_18 skill.0141/instance.0002）：每次施放主動技能，該次施放第一次傷到敵人時（只有這一次機會），
    // 以 6.5 格內隨機一個敵人為下一跳（優先沒碰過的，沒有才可重訪，排除目前目標；都沒有且自己在範圍內 → 經過自己中繼，不受傷但算一次）。
    // 最多 min(round(3+0.3334L), 8) 跳，連線速度 30 格／秒、抵達才結算並決定下一跳；每跳傷害＝原傷害 ×(35%+15%L)，沿用原傷害類型（再算一次護甲）、元素與暴擊旗標。
    id: "skill.shared_pain", kind: "skill", slot: "identity", behavior: "sharedPain", nameKey: "skill.shared_pain.name", descKey: "skill.shared_pain.desc", sourceRef: "skill.0141",
    icon: { shape: "bolt", hue: "#d0a0ff" }, fx: { color: "#e0b8ff", style: "shadow" },
    params: { ratioBase: 0.35, ratioPerLevel: 0.15, countBase: 3, countPerLevel: 0.3334, maxCount: 8, radius: 6.5, beamSpeed: 30 },
  },
];

// ---------------------------------------------------------------- 文字（zh-TW）
const locale = {
  "hero.emberanvil.name": "赤鐵", "hero.emberanvil.title": "烈陽鍛錘",
  "hero.cinderloom.name": "星屑", "hero.cinderloom.title": "星塵施術者",

  "skill.anvil_mace.name": "赤鐵錘", // 本作命名
  "skill.anvil_mace.desc": "揮錘砸向前方 {p.circleOffset} 格處（半徑 {p.circleRadius}）：主目標 1 AD 物理（{dmg.basic}），其他目標一半。暴擊時改為 {p.critReach} 格的大扇形。",
  "skill.anvil_charge.name": "護盾衝鋒", // 本作命名
  "skill.anvil_charge.desc": "獲得 {pct.shieldRatio} 最大生命的護盾 {p.shieldTime} 秒並朝游標衝刺最多 {p.distance} 格（途中不受碰撞，但不是無敵）。撞到敵人時立刻停下，對前方敵人造成 {pct.hpRatio} 最大生命的物理傷害並擊退、擊飛。結束時重置普攻。{p.charges} 充能、每 {p.rechargeTime} 秒補 1。",
  "skill.scorch_slam.name": "烈陽重錘", // 本作命名
  "skill.scorch_slam.desc": "按住把烈陽之力灌進錘中（{p.chargeTime} 秒蓄滿，最長 {p.timeout} 秒），放開砸向地面：前方長方形 {dmg.min} → {dmg.max}（依蓄力），暈眩 {p.stunMin}–{p.stunMax} 秒；蓄滿時暴擊。蓄力中不可阻擋、護甲 +{p.armorBase}＋{p.armorPerLevel}/級。冷卻 {p.cooldown} 秒。",
  "skill.vow_leap.name": "跳躍錘擊", // 本作命名
  "skill.vow_leap.desc": "躍向 {p.range} 格內游標附近的敵人（{p.nearDistance} 格內則原地）並揮下戰錘：落點半徑 {p.radius} 格 {dmg.stomp}，觸發攻擊效果。每次攻擊效果觸發，此技能冷卻減少 {p.cooldown} 秒的 {pct.cooldownCut}×強度。冷卻 {p.cooldown} 秒。",
  "skill.anvil_sanctum.name": "聖土庇護", // 本作命名
  "skill.anvil_sanctum.desc": "祝福腳下的土地 {p.duration} 秒（半徑 {p.radius}）：自己獲得 {p.shieldAp} AP 護盾 ×{p.selfMult} 份（{p.shieldTime} 秒；場內的隊友各一份），{p.delay} 秒後範圍內敵人受到 {dmg.burst}。站在地上時護甲 +{p.armorBase}＋{p.armorPerLevel}/級、攻速 +{p.hasteBase}%＋{p.hastePerLevel}%/級（自己 ×{p.selfMult}），並不可阻擋（隊友只有護甲與攻速）。{p.moveAfter} 秒後可以隨時再按，把聖域移到自己身邊（次數不限）。地面消失後才開始充能。",
  "skill.sun_rite.name": "烈日爆發", // 本作命名
  "skill.sun_rite.desc": "引來太陽之力在周圍 {p.radius} 格爆炸：{dmg.blast}，並吸引敵人攻擊自己。{p.duration} 秒內攻速 +{p.hasteBase}%＋{p.hastePerLevel}%/級，期間每次攻擊效果追加 {dmg.bonus}（×強度）。最多同時 {p.maxBuffs} 份（各自計時）。增益結束後才開始冷卻 {p.cooldown} 秒。",
  "skill.steadfast_anvil.name": "鐵砧之心", // 本作命名
  "skill.steadfast_anvil.desc": "最大生命 +{p.hpBase}＋{p.hpPerLevel}/級。每第 4 次普攻必定暴擊，並把前方敵人推開、暈眩 {p.stun} 秒；推到敵人時回復 {pct.healBase}＋{pct.healPerLevel}/級 最大生命（至少 {p.minHeal}）。",
  "skill.mercy_hammer.name": "光弧重錘", // 本作命名
  "skill.mercy_hammer.desc": "攻擊力 +{p.adBase}＋{p.adPerLevel}/級。每第 4 次普攻必定暴擊並揮出光弧：{dmg.swipe}。攻擊效果命中時疊層（最多 {p.maxStacks} 層，每層攻速 +{p.hasteBase}%＋{p.hastePerLevel}%/級，{p.decay} 秒後消失）；滿層時每次命中回復 {pct.healBase}＋{pct.healPerLevel}/級 已損生命。",

  "skill.stardust_shot.name": "星屑彈", // 本作命名
  "skill.stardust_shot.desc": "射出一顆星屑：1 AD 物理（{dmg.basic}）。射程 {p.range} 格。",
  "skill.star_flicker.name": "星光閃現", // 本作命名
  "skill.star_flicker.desc": "{p.time} 秒內閃到游標處（最多 {p.distance} 格），期間無敵、不受碰撞。冷卻 {p.rechargeTime} 秒。",
  "skill.ether_loop.name": "迴旋光梭", // 本作命名
  "skill.ether_loop.desc": "射出前進 {p.length} 格後飛回身邊的光梭，去程與回程各命中一次：{dmg.path}。{p.window} 秒內再按（沒按則光梭回到身上時）在光梭處爆炸：{dmg.explode}，定身 {p.root} 秒；只炸到一個敵人時傷害 +{pct.singleAmp} 並暴擊。冷卻 {p.cooldown} 秒。",
  "skill.nova_burst.name": "新星爆發", // 本作命名
  "skill.nova_burst.desc": "在游標處（{p.range} 格內）生成逐漸變大的星體，緩速範圍內敵人 {pct.slow}，最多吟唱 {p.maxChannel} 秒（不能普攻與施放記憶），要一直按住。放開引爆：{dmg.burst}，蓄力 {p.chargeFull} 秒內傷害提升到 ×{p.maxMult}、蓄滿時暴擊。施放與放開引爆時迴避充能全滿。引爆後才開始冷卻 {p.cooldown} 秒。",
  "skill.star_cataclysm.name": "隕星天降", // 本作命名
  "skill.star_cataclysm.desc": "{p.duration} 秒內獲得 {p.shieldAp} AP 護盾、法力 +{p.apBase}%＋{p.apPerLevel}%/級。期間可再按 {p.reuses} 次，在游標處降下落擊：{p.delay} 秒後起 {p.meteors} 顆星每 {p.meteorGap} 秒依序落地，半徑 {p.radius} 格共 {dmg.meteor}（每顆 1/{p.meteors}），每顆暈眩 {p.stun} 秒。增益結束後才開始充能。",
  "skill.still_breath.name": "靜心冥想", // 本作命名
  "skill.still_breath.desc": "吟唱 {p.duration} 秒回復平靜：期間無敵、移速 +{pct.speedBonus}，其他技能（含迴避）冷卻分 {p.ticks} 次共減少 {p.cutBase}＋{p.cutPerLevel}/級 秒。結束後才開始冷卻 {p.cooldown} 秒。",
  "skill.exotic_core.name": "星塵爆彈", // 本作命名
  "skill.exotic_core.desc": "施放記憶時獲得 1 層（迴避 {p.dodgeStacks} 層、終極 {p.ultStacks} 層），最多 {p.maxStacks} 層、不會消失。下一次普攻消耗全部層數，另射星塵彈在目標處爆炸：每層 {dmg.blast}；層數越多範圍越大，技能等級每升一級爆炸 +{pct.scaleAmpPerLevel}（最多 +{pct.scaleAmpMax}）。之後普攻冷卻 {p.attackCooldown} 秒。",
  "skill.star_convergence.name": "星光彈射", // 本作命名
  "skill.star_convergence.desc": "施放記憶或星光閃現後 {p.duration} 秒內攻擊力 +{p.adPerLevel}/級並重置普攻；期間普攻命中後彈射到最多 {p.chains} 個附近敵人（{pct.chainStrength} 效果）。",
  "skill.parry_master.name": "格擋大師", // 本作命名
  "skill.parry_master.desc": "迴避換成「招架」：短暫無敵，期間擋下攻擊就回復 1 充能，攻擊力與法力 +{p.bonus}（{p.duration} 秒，最多疊 {p.maxStacks} 次）。",
  "skill.parry_guard.name": "招架", // 本作命名
  "skill.parry_guard.desc": "原地架招 {p.duration} 秒（無敵）；期間擋下攻擊就回復 1 充能（可超過上限）並強化自己。{p.charges} 充能、每 {p.rechargeTime} 秒補 1（不受冷卻減免）。",
  "skill.ice_cold_presence.name": "凝域脈", // 本作命名
  "skill.ice_cold_presence.desc": "每 {p.cooldown} 秒，迴避換成「寒冰衝刺」：衝刺後在周圍造成寒冷傷害；每命中一個敵人，最大生命 +{p.hpBase}＋{p.hpPerLevel}/級。",
  "skill.ice_dash.name": "寒冰衝刺", // 本作命名
  "skill.ice_dash.desc": "衝刺 {p.minDistance}–{p.distance} 格（凝域脈給予無敵），結束時對周圍 {p.radius} 格造成 {dmg.burst} 並擊退；每命中一個敵人最大生命永久 +{p.hpBase}＋{p.hpPerLevel}/級。",
  "skill.blast_artist.name": "爆破專家", // 本作命名
  "skill.blast_artist.desc": "迴避結束時在落點引發火焰爆炸（半徑 {p.radius}）：{dmg.small}。炸死目標或目標火焰層數 ≥{p.requiredStacks} 時，在目標處大爆炸（半徑 {p.largeRadius}）：{dmg.large}（可連鎖，每個敵人每 {p.perTarget} 秒一次）。",
  "skill.burning_fist.name": "燃燒之拳", // 本作命名
  "skill.burning_fist.desc": "施放記憶後 {p.duration} 秒內，下一次普攻換成燃燒之拳：衝向目標並造成前方火焰拳擊（普攻傷害＋{p.bonusAd} AD）。出拳前有目標已在燃燒時，從出拳起點再推出餘震：{dmg.again}，並回復 {p.healAd} AD 的生命。",
  "skill.death_quartet.name": "死亡印記", // 本作命名
  "skill.death_quartet.desc": "普攻命中時在目標身上疊死印。每第 4 次普攻結束後引爆所有死印，每層 {dmg.mark}，並獲得攻速 +{p.hastePerStack}%（{p.duration} 秒，可無限疊加）。",
  "skill.shared_pain.name": "傷害傳遞", // 本作命名
  "skill.shared_pain.desc": "每次施放記憶第一次造成傷害時，把 {pct.ratioBase}＋{pct.ratioPerLevel}/級 的傷害依序傳給 {p.radius} 格內的其他敵人，最多傳 {p.countBase} 次（每級 +{p.countPerLevel}、上限 {p.maxCount}），沿用原傷害類型與元素。",
};

// ---------------------------------------------------------------- 行為驗證
const behaviors = {
  maceBasic: v(["cooldown", "channel", "range", "circleRadius", "critReach"]),
  anvilCharge: v(["distance", "speed", "charges", "rechargeTime", "hpRatio"]),
  scorchSlam: v(["cooldown", "chargeTime", "timeout", "length", "width"], true),
  vowLeap: v(["cooldown", "range", "radius", "speed"], true),
  anvilSanctum: v(["cooldown", "radius", "duration", "shieldAp"], true),
  sunRite: v(["cooldown", "radius", "duration", "maxBuffs"], true),
  steadfastAnvil: v(["hpBase", "hpPerLevel", "stun", "knockback"]),
  mercyHammer: v(["adBase", "maxStacks", "decay", "delay"], true),
  starFlicker: v(["distance", "charges", "rechargeTime", "time"]),
  etherLoop: v(["cooldown", "length", "speed", "explodeRadius", "window"], true),
  novaBurst: v(["cooldown", "range", "baseRadius", "maxChannel", "chargeFull"], true),
  starCataclysm: v(["cooldown", "duration", "reuses", "radius", "delay"], true),
  stillBreath: v(["cooldown", "duration", "cutBase", "ticks"]),
  exoticCore: v(["maxStacks", "baseRadius", "attackCooldown"], true),
  starConvergence: v(["adPerLevel", "duration", "chains", "chainRange"]),
  parryMaster: v(["bonus", "duration", "maxStacks"]),
  parryGuard: v(["charges", "rechargeTime", "duration"]),
  iceColdPresence: v(["cooldown", "hpBase"]),
  iceDash: v(["distance", "speed", "radius"], true),
  blastArtist: v(["radius", "largeRadius", "perTarget", "requiredStacks"], true),
  burningFist: v(["duration", "range", "fistWidth", "fistLength", "fistOffset", "shockOffset"], true),
  deathQuartet: v(["hastePerStack", "duration"], true),
  sharedPain: v(["ratioBase", "countBase", "radius"]),
};

// ---------------------------------------------------------------- 特效配方（依名稱與說明挑 pixelfx；欄位見 skill_fx_recipes.js 檔頭）
const fx = {
  // 赤鐵
  "skill.anvil_charge": { strike: [e("impacts/crit-hit", { speed: 1.4 }), e("impacts/blunt-hit", { at: "tip", turn: true })] }, // 砧衝：撞擊
  "skill.scorch_slam": { charge: [e("lightning/charge-up", { at: "hero", follow: true, hold: "charge", light: 0.25 })], strike: [e("impacts/heavy-landing", { at: "mid", speed: 1.4, light: 0.3 }), e("custom/cleave-crack", { at: "start", turn: true, fit: true, light: 0.4, color: "#ff8a2a" }), e("fire/fire-ring", { at: "mid", speed: 1.6, fit: true, k: 0.2, light: 0.35 })] }, // 烈陽重錘：錘擊地面＋沿著整段判定裂開的火色地裂（長寬照判定，蓄力越久越大）＋火環（半徑約判定寬的一半；原本固定 2.5 格，稽核 A3，票 #14）；烈陽砸：錘擊地面＋火環（hammer-smash 轉向後是一根直立光柱，接觸表檢查換掉）
  "skill.vow_leap": { dash: [], strike: [e("impacts/ground-slam", { fit: true, speed: 1.5, light: 0.3 }), e("holy/smite", { speed: 1.5, light: 0.35 })], "strike.secondary": [] }, // 第一下：踏擊＋聖光開始落下；第二下（secondary）＝聖光落地，特效已在第一下播了（戒躍擊：躍起砸落）
  "skill.anvil_sanctum": { cast: [], zone: [e("holy/heal-aoe", { fit: true, once: 1, layer: "back", light: 0.2 })], strike: [e("scifi/emp-blast", { fit: true, speed: 1.4, light: 0.3 }), e("holy/sunburst", { speed: 1.4, light: 0.4 })], blink: [] }, // 聖砧域：祝福地面＋開場光爆
  // 燼泉禮：太陽光爆＋火環；增益 6 秒期間身上一直有火焰、迸出的火星與頭上的橘色日輪（使用者指示 2026-12-02「特效不夠，期間身上要有 buff 特效」；跟焚身的差別＝日輪）；追加火焰是小閃光
  "skill.sun_rite": { cast: [], strike: [e("holy/sunburst", { speed: 1.3, light: 0.5, color: "#ff8a30" }), e("fire/fire-ring", { speed: 2, fit: true, light: 0.3 })], "strike.small": [e("impacts/hit-flash")],
    buff: [...riseAura({ hold: "seconds" }, { count: 9, color: "#ff8a3a" }), ...orbitAura({ hold: "seconds" }, { count: 3, speed: 1.2, color: "#ffb060" }), e("holy/halo", { at: "hero", follow: true, hold: "seconds", light: 0.35, color: "#ff9a40" }), ...heldFx("fire/spirit-flame", { hold: "seconds" }, { layer: "back", light: 0.3 })] }, // 2026-12-03：原本的 status/rage、status/burning 會在英雄身上畫出替身人形 → 換成背後的火焰、往上的火星、繞身的火點
  "skill.steadfast_anvil": { strike: [] }, // 堅砧：推擊不播特效（使用者 2026-12-05：「1/4 盾特效移除」；留空陣列＝不退回預設特效）
  "skill.mercy_hammer": { strike: [e("custom/crescent-slash", { at: "hero", aim: true, fit: true, light: 0.35 }), e("holy/feather-burst", { at: "tip", speed: 1.6 })], stack: [e("nature/healing-bloom", { at: "hero", speed: 2 }), ...riseAura(onState("until"), { count: 9 })] }, // 慈光錘：光弧揮擊；疊層還在的期間腳邊往上飄金色光點（使用者指示 2026-12-03：持續型增益期間身上要有特效）
  // 星屑
  "skill.star_flicker": { blink: [e("arcane/blink-in", { actor: "hero", at: "end", speed: 1.6 }), e("arcane/blink-out", { actor: "hero", at: "hero", speed: 1.6 })] }, // 閃星：瞬移
  "skill.ether_loop": { cast: [], proj: [e("lightning/ball-lightning", { light: 0.3 })], strike: [e("explosions/plasma-explosion", { fit: true, speed: 1.4, light: 0.4 }), e("nature/root-snare", { speed: 1.4 })] }, // 迴乙光：乙太球＋爆炸定身
  // 碎穹耀：蓄力中只有越長越大的星光地面（每 1/3 秒一個 zone 事件，半徑＝星體目前大小），引爆（strike）才有爆炸
  // 使用者 2026-12-03「一按下去就有爆炸特效，應該要是蓄力完炸才有特效」：原本 zone 用 plasma-explosion，按下去就開始一直炸
  "skill.nova_burst": { cast: [], zone: [e("custom/ground-zone", { fit: true, hold: "seconds", layer: "back", light: 0.2, pal: ["#100a24", "#2a1f60", "#5a4ab0", "#a89aff", "#d8ccff", "#fff0b0", "#ffffff"], opts: { motes: 1.2 } })], strike: [e("explosions/plasma-explosion", { fit: true, speed: 1.5, light: 0.5 }), e("arcane/mana-burst", { fit: true, speed: 1.8 })], proc: [e("shadow/black-hole", { life: 0.75, dy: 66 /* 黑洞中心在原點上方：拉回落點（同吞星渦） */, layer: "back", light: 0.35, pal: ["#100a24", "#2a1f60", "#5a4ab0", "#a89aff", "#d8ccff", "#fff0b0", "#ffffff"] })] }, // proc：星座「引力星」的拉近
  // 崩星幕：增益期間頭上光環＋腳下虛線環（使用者指示 2026-12-03：持續型增益期間身上要有特效；護盾被打破後法力加成還在，光環照樣留到增益結束）
  "skill.star_cataclysm": { buff: [e("arcane/rune-circle", { at: "hero", follow: true, hold: 1.2, layer: "back", light: 0.25 }), ...heldFx("holy/halo", onState("until"), { light: 0.3 }), ...ringAura(onState("until"), { radius: 14 })], fall: [e("fire/meteor", { speed: 1.24, light: 0.4 })], strike: [e("arcane/mana-burst", { speed: 2, light: 0.35 })],
    zone: [e("custom/ground-zone", { fit: true, hold: "seconds", layer: "back", light: 0.25, pal: ["#1a0c10", "#4a1f20", "#a04a20", "#e08a30", "#ffd27a", "#fff0b0", "#ffffff"], opts: { motes: 1.4 } })] }, // zone：星座「焦土」的灼場 // 墜星劫：護盾＋三顆隕石（每顆 fall 開始落下、著地＝一次 strike；隕石自己有撞擊爆炸）
  "skill.still_breath": { buff: [e("water/ripples", { at: "hero", follow: true, hold: 1, light: 0.25 })] }, // 靜息：平靜的波紋
  "skill.exotic_core": { stack: [], strike: [e("shadow/black-hole", { speed: 2, life: 0.5, light: 0.4 })] }, // 異質核：異質能量爆炸
  // 既有角色的額外特性
  "skill.parry_master": { buff: [e("impacts/parry", { at: "hero", speed: 1.4 })] }, // 卸鋒式：擋下攻擊
  "skill.parry_guard": { buff: [e("custom/guard-arc", { at: "hero", follow: true, fit: true, evOpts: ["halfArc"], hold: "action", action: "parry", layer: "back", light: 0.25, opts: { motes: 0.5 } })] }, // 卸鋒：截得到攻擊的範圍＝放大後的身體半徑整圈（事件 r）；原本側視的盾（只朝左右）看起來像只擋正面，拿掉（使用者指示：盾類要正確顯示範圍）
  "skill.ice_cold_presence": { buff: [e("ice/freeze", { at: "hero", speed: 1.6 })] }, // 寒息：迴避換成寒衝
  "skill.ice_dash": { strike: [e("custom/ice-spike-ring", { fit: true, speed: 1.4, light: 0.35 })] }, // 寒衝：周圍寒霜爆發（俯視的圓形冰刺；原本的 ice/frost-nova 是一條水平線，2026-12-08）
  "skill.blast_artist": { "strike.secondary": [e("explosions/small-explosion", { speed: 1.8, light: 0.4 })], strike: [e("explosions/small-explosion", { speed: 1.5, light: 0.5 })] }, // 爆炎步：落點爆炸（secondary）＋大爆炸
  // 焰節拳：燃燒之拳還沒打出去的期間，腳邊小火苗＋頭上小星（使用者指示 2026-12-03：持續型增益期間身上要有特效；出拳或時間到就收）
  "skill.burning_fist": { buff: [...heldFx("fire/spirit-flame", onState("until"), { layer: "back", light: 0.2 }), ...glintAura(onState("until"))], strike: [e("impacts/blunt-hit", { light: 0.35 }), e("fire/spirit-flame", { speed: 1.6, life: 0.8 }), e("melee/thrust", { at: "start", turn: true, fit: true, speed: 1.4, light: 0.3 }), e("custom/fire-cone", { at: "start", aim: true, fit: true, light: 0.35, native: true, opts: { halfArc: 0.3 } })] }, // 燃燒之拳：拳勁與一股火從判定的近端衝到遠端（長度照判定；火是窄的火焰錐，半角 0.3＝遠端剛好跟判定一樣寬（寬 ÷ 2 ÷ 長＝4.5 ÷ 2 ÷ 9.5）；原本的 uppercut 只到一半長，稽核 A3，票 #14）；燃拳：火焰拳擊
  // 四拍葬歌：引爆後的攻速期間兩顆紫色光點繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；再引爆會延長）
  "skill.death_quartet": { mark: [e("status/cursed", { speed: 1.6, life: 0.6 })], strike: [e("shadow/necro-skulls", { speed: 1.6, light: 0.3 }), ...orbitAura(onState("until"), { count: 2, speed: 1.6 })] }, // 四重殞：死印引爆
  "skill.shared_pain": { proc: [e("custom/bolt-link", { turn: true, fit: true, fitTo: "distance", speed: 1.2, light: 0.35 })] }, // 痛連：傷害傳導（兩點間的連線，長度＝這一跳的距離；原本 life-steal 長度固定，稽核 C0）
  // 聚界心：攻擊力加成期間兩顆星光繞身（使用者指示 2026-12-03：持續型增益期間身上要有特效；期間再施放記憶會延長，光點跟著延長）
  "skill.star_convergence": { buff: [e("lightning/charge-up", { at: "hero", speed: 1.6, life: 0.8 }), ...orbitAura(onState("until"), { count: 2, speed: 1.2 })], proc: [e("lightning/chain-lightning", { turn: true, speed: 1.5 })] }, // 匯星點：星光彈射
};

export default {
  definitions: [...HEROES, ...EMBERANVIL, ...CINDERLOOM, ...EXTRA],
  locale,
  behaviors,
  fx,
  essenceFx: {},
};
