// 幻膚（規格 GameMod_MirageSkin＋MirageSkinEffect＋Se_MirageSkin_*）：一般怪物生成時有機率披上六種「幻膚」之一。
// 這裡只放資料：六種幻膚（kind "mirage"）的數值、整局的機率表與區域池規則、房間修飾器加的機率、英雄身上的狀態數值。
// 邏輯在 src/sim/mirage_skin.js；文字在 src/content/locale.js 的 "mirage.*"；畫面在 src/render/mirage_fx.js。
// 規格數值來源：assets/by_type/<同名>.json（優先於 .cs 預設值）。規格沒寫的形狀大小標「假設」。

/**
 * 規格：GameMod_MirageSkin 每一局都有（GameSettingsManager 自動加入、DewPersistence 舊存檔也補上），
 * 單人機率（baseChancesByPlayerCount[0]）依區域索引：0%、0.5%、2%、10%、15%、20%（索引 5 以後）。
 * 本作只有兩區（索引 0、1）→ 照規格幾乎看不到。
 * 本作設計：改成「整局選項」，困難／夢魘預設開、選角畫面可切換；開啟時第一區用規格區域索引 3、第二區用索引 9 的機率與池規則
 *（第二區才會抽到全部六種，第一區保證有迷惘）。關閉＝完全沒有幻膚（普通難度的重播不受影響）。
 */
export const MIRAGE_RULES = {
  specChanceByZone: [0, 0.005, 0.02, 0.1, 0.15, 0.2], // 規格單人：zone0–zone5（≥5 都用 zone5）
  zoneIndexWhenOn: [3, 9], // 本作設計：本作第 n 區 → 規格區域索引（超出取最後一個）
  defaultOn: { easy: false, normal: false, hard: true, nightmare: true, limbo: true }, // 本作設計（靈薄獄：開，深度 4 的幻膚機率才有作用）
  // 房間修飾器加的機率（規格 RoomMonsters.addedMirageChance）；gated＝規格只有基礎機率 > 0.001 時才加（強敵試煉不限）
  roomModChance: {
    "roommod.fallen_star": { chance: 0.1, gated: true },
    "roommod.harder_fight": { chance: 0.1, gated: true },
    "roommod.challenging_fight": { chance: 0.25, gated: false },
  },
  huntedChance: (huntLevel) => Math.min(1, Math.max(0, 0.1 * (huntLevel - 3))), // 規格 RoomMod_Hunted：Clamp01(0.1*(x-3))
};

/** 英雄身上的狀態（規格 Se_MirageSkin_Delusion_Delusional、Se_MirageSkin_Oblivion_Silenced）與怪物的庇護（Sanctification_Protected）。 */
export const MIRAGE_STATUS = {
  delusional: { maxStack: 90, meleeStack: 30, rangedStack: 90, duration: { base: 4, perStack: 0.03 }, healTextCooldown: 0.35 }, // 持續 4+0.03×層；治療 −層數%
  silenced: { duration: 3 }, // Se_MirageSkin_Oblivion 把時長改成 silenceDuration 3（狀態預設 5）
  protected: { duration: 1, armor: 400, unleashDist: 7, maxChildren: 8 }, // 免疫傷害；離施放者 7 格就斷。armor 400 是規格紀錄（免疫期間護甲沒有作用，本作不套用）
  ignoreDelusionGrace: 0.55, // 清明之星（Se_Star_L_IgnoreDelusion graceTime）
};

// 所有幻膚共用（MirageSkinEffect；六種的 json 都一樣）：生命上限 ×0.35、護盾＝原本生命上限 ×1.75、幻膚在身時不可阻擋、
// 護盾破掉 → 幻膚消失（特殊攻擊與命中效果都停）、生命上限恢復（比例不變）、暈眩 1 秒。
const BASE = { maxHealthRatio: 0.35, shieldMaxHealthRatio: 1.75, breakStunDuration: 1, fxDamagedCooldown: 0.3 };

const skin = (key, tier, color, icon, params) => ({
  id: `mirage.${key}`, kind: "mirage", behavior: "mirageSkin", tier, color,
  nameKey: `mirage.${key}.name`, descKey: `mirage.${key}.desc`, sourceRef: `Se_MirageSkin_${key[0].toUpperCase()}${key.slice(1)}`,
  icon: { shape: icon, hue: color }, params: { ...BASE, ...params },
});

export const MIRAGE_SKINS = [
  // 堅殼：只有護盾（tier −1，規格只在區域索引 ≥ 9 的隨機池出現）
  skin("armor", -1, "#c8d4e0", "shield", { specialAttack: null }),
  // 迷惘：隨機或瞄準英雄丟出拋物線飛彈（0.7 秒落地，0.7 AD 爆炸）；命中英雄給「迷惘」層數（近戰 30、遠程 90）
  skin("delusion", 0, "#ff7ab8", "eye", {
    specialAttack: { interval: [0.2, 2], allowWhenChanneling: true },
    missileRange: 10, missileLandTime: 0.7, randomMag: 3.5, targetedChance: 0.25, predictionStrength: [0.6, 1], minDist: 4,
    explode: { ad: 0.7, delay: 0.05, radius: 1.6 }, // radius：假設（規格碰撞體不在資料裡）
  }),
  // 忘語：朝英雄（預測）放出減速變大的球（7→2 格/秒、12 格、半徑 ×4；0.8 秒後才會撞到人），傷害＝英雄最大生命 5%→25%（越遠越痛）；命中英雄封住技能 3 秒
  skin("oblivion", 1, "#9a8cff", "orb", {
    specialAttack: { interval: [2, 4], allowWhenChanneling: false },
    searchRange: 10, predictionStrength: [0, 1],
    orb: { radius: 0.4, finalScale: 4, initialSpeed: 7, targetSpeed: 2, acceleration: 8, endDistance: 12, startInFront: 0.5, hitGracePeriod: 0.8, maxHpDamage: [0.05, 0.25] },
    silenceDuration: 3,
  }),
  // 重壓：身上蓄力 1.5 秒後爆開（0.35 AD，跟著怪物）；命中英雄暈眩 0.75 秒（每隻怪 2 秒一次）
  skin("oppression", 0, "#ffb050", "crown", {
    specialAttack: { interval: [3, 5], allowWhenChanneling: false },
    explode: { ad: 0.35, delay: 1.5, radius: 3.2 }, // radius：假設
    stunDuration: 0.75, stunCooldownTime: 2,
  }),
  // 碎岳：6.5 格內有英雄時，停下 1.5 秒朝英雄踩出震波（1 秒後 0.3 AD）；命中英雄擊退 2 格（1.5 秒一次），有護盾就整個打碎並暈眩 0.75 秒
  skin("pulverization", 0, "#e0a070", "fist", {
    specialAttack: { interval: [1.5, 4], allowWhenChanneling: false },
    searchRange: 6.5,
    stomp: { ad: 0.3, delay: 1, length: 6.5, width: 2.6 }, // 形狀：假設（前方長條）
    knockback: { distance: 2, duration: 0.35, cooldown: 1.5 }, breakShieldStun: 0.75,
  }),
  // 聖庇：每 0.45 秒讓 5.5 格內最多 8 隻別的怪物「庇護」（免疫傷害，1 秒，持續刷新；離開 7 格就斷）
  skin("sanctification", 1, "#ffe9a0", "star", {
    specialAttack: null,
    searchInterval: 0.45, leashDist: 5.5,
  }),
];
