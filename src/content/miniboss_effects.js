// 小頭目的隨機「特技」（規格 MiniBossEffect 的五個子類；portable/MINIBOSS_ENCOUNTERS.md「五種增益的觸發入口」）：數值與玩家看到的文字。
// 每隻小頭目生成時從這五種均勻抽一個，掛在牠身上跟原本的招式同時運作。處理在 src/sim/miniboss_effects.js；畫面在 src/render/event_fx.js。
// 數值來自規格包 assets/by_type/Se_MiniBoss_*.json、Ai_MiniBoss_*.json；命中範圍來自 DewCollider.json（各招式 range／explodeRange 指到的碰撞體）。
// 注意：小頭目永久「不可阻擋」，規格的不可阻擋會讓緩速、暈眩失效（EntityStatus：Unstoppable 遮掉 Slow／Stun…），
//   所以規格資料裡「蓄力時自己緩速」「爆炸後自己暈 1.5 秒」在小頭目身上其實不會發生——本作照實際結果做（不緩速、不暈），數值留著備查。
// 呼叫者：src/sim/miniboss_effects.js、src/content/locale.js（文字合併進去）、src/render/miniboss_fx.js（頭上的名稱）、event_fx.js（橫幅）、src/run/dev_tools.js（miniboss 指令）。

export const MINIBOSS_EFFECTS = {
  // 血棘：最大生命 −15%；每 8±2 秒（第一次 1.75 秒）蓄 1.5 秒（不能出招、可以走）後，每位英雄腳邊各長一根追人的主刺（不足 3 根用隨機落點補），放完自己再呆 1.5 秒（完全不能動）。
  blood_thorn: {
    spec: "Se_MiniBoss_BloodThorn", maxHpBonus: -0.15, interval: 8, randomMag: 2, startDelay: 1.75,
    spawner: { delay: 1.5, postDelay: 1.5, minCount: 3, randomRange: [4.5, 15], pointDistance: 0.5 },
    // 主刺：預警 3 秒，期間以 3.5 格／秒追目標；命中 1.8 AP＋擊飛 1.5＋流血；之後向四周彈出小刺：3＋四捨六入（難度的特殊招式倍率）根
    //   （規格 RoundToInt：簡單 0.1／普通 0.25／困難 0.5 → 3 根；夢魘與靈薄獄 1 → 4 根）
    main: { delay: 3, speed: 3.5, coef: 1.8, knockup: 1.5, radius: 2, subMin: 3, subRange: 6.5 },
    // 小刺：飛 0.3 秒到主刺周圍（主刺半徑＋1.5）～6.5 格的隨機點，預警 2.25 秒後命中 0.5 AP＋擊飛 0.8＋流血
    sub: { flight: 0.3, delay: 2.25, coef: 0.5, knockup: 0.8, radius: 0.85 },
    // 流血：最大生命 30% 分 4 次（每秒一次）的純傷害；再被刺到＝重新計時
    bleed: { maxHpRatio: 0.3, count: 4, interval: 1 },
  },
  // 冰環：護甲 +25；身邊 5.5 格內的英雄緩速 20%、攻速 −20%（離開 0.5 秒後消失）；每 5 秒（第一次 2 秒）自己呆 1 秒，在英雄的預判位置放一個冰區。
  ice_aura: {
    spec: "Se_MiniBoss_IceAura", armor: 25, range: 5.5, slow: 0.2, attackSlow: 0.2, slowDuration: 0.5, startDelay: 2, interval: 5, aoeDelay: 1,
    zone: { radius: 2.25, duration: 8, tick: 0.45, coef: 0.2, element: "cold" }, // 冰區：持續 8 秒，站在裡面每 0.45 秒 0.2 AP 寒冷傷害＋同樣的緩速
  },
  // 法球：生成 2 秒後每 0.35 秒往身邊 2.5–10 格的隨機點拋一顆（25% 改瞄準一位英雄的預判位置，誤差 2.5 格）；每放完一招再連拋 5 顆（間隔 0.1 秒）。
  orb_spitter: {
    spec: "Se_MiniBoss_OrbSpitter", startDelay: 2, interval: 0.35, range: [2.5, 10], landTime: [0.8, 1.2], perCast: 5, perCastInterval: 0.1,
    targetedChance: 0.25, targetedMag: 2.5, coef: 1.3, element: "dark", radius: 1,
  },
  // 旋箭：生成 1 秒後每 1/6 秒朝目前的角度射一支直線箭，每射一次角度 +10°（從背對最近英雄的方向開始繞圈）；牠隱形時（瞬移、閃步）不射，現身後再停 0.35 秒（disableTime）。
  spinning_arrow: {
    spec: "Se_MiniBoss_SpinningArrow", startDelay: 1, angleStepDeg: 10, interval: 1 / 6, disableTime: 0.35,
    // 箭：從身前 3 格出發、速度 18、最遠 30、撞牆消失；0.75 AP——同一位英雄 2 秒內第一次被射到 ×1.65，之後 ×0.25
    arrow: { startInFront: 3, speed: 18, maxDist: 30, radius: 0.3, coef: 0.75, firstMult: 1.65, repeatMult: 0.25, repeatWindow: 2 },
  },
  // 不穩爆裂：最大生命 +10%；每 7.5 秒（第一次 3 秒）蓄 2 秒（不能出招、照樣追人），然後以自己為中心爆炸；自己也受傷（目前生命 10%＋最大生命 10%）。
  //   selfStun／selfSlow：規格資料有，但被不可阻擋遮掉（見檔頭），本作沒有用。
  unstable_explosive: {
    spec: "Se_MiniBoss_UnstableExplosive", maxHpBonus: 0.1, interval: 7.5, startDelay: 3, explodeDelay: 2,
    coef: 3.2, knockback: 3, knockbackTime: 0.5, radius: 6, selfCurrentHp: 0.1, selfMaxHp: 0.1, selfStun: 1.5, selfSlow: 0.99,
  },
};

/** 抽選順序（固定：存檔、重播、多人都照這個順序）。 */
export const MINIBOSS_EFFECT_IDS = Object.keys(MINIBOSS_EFFECTS);

/** 玩家看到的文字（locale.js 合併）。名稱沿用 docs/spec/ENEMIES.md 的原創譯名。 */
export const MINIBOSS_EFFECT_TEXT = {
  // name＝頭上與橫幅的名稱；desc＝牠出現時橫幅下面的一行提示（要短）
  "miniboss.effect.blood_thorn.name": "血棘", "miniboss.effect.blood_thorn.desc": "會長出追人的血刺，刺到會流血；主刺爆開後再彈出一圈小刺。",
  "miniboss.effect.ice_aura.name": "冰環", "miniboss.effect.ice_aura.desc": "靠近牠會變慢；每 5 秒在你要走到的地方放一片冰區。",
  "miniboss.effect.orb_spitter.name": "法球", "miniboss.effect.orb_spitter.desc": "不停往四周拋暗色法球，每放完一招再連拋 5 顆。",
  "miniboss.effect.spinning_arrow.name": "旋箭", "miniboss.effect.spinning_arrow.desc": "身邊不斷射出繞圈掃過的箭；連續中箭時第一支最痛。",
  "miniboss.effect.unstable_explosive.name": "不穩爆裂", "miniboss.effect.unstable_explosive.desc": "每隔幾秒蓄力後大爆炸（範圍很大），蓄力時照樣追著你。",
  "miniboss.effect.banner": "小頭目・{name}",
};
