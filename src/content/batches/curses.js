// 詛咒資料與文字（規格 Se_Curse_*.cs＋CurseStatusEffect.cs；數值：data/official_parameter_overrides.json 的 Curses/*，沒有覆寫的用 assets/by_type）。
// 規格主池＝catalogs/settings_and_pools.json `_availableCurses`（22 種）；另外「惶惶」（Se_Curse_GuidingCompass_CripplingAnxiety，權重 0）只由引路針給。
// 誰會抽詛咒：憎恨祭壇（src/run/room_props.js → src/run/curse_pool.js）、清醒夢「宿命沼」的種子（src/run/lucid_run.js）。
// 房內效果在 src/sim/curses.js；HUD 圖示與說明在 src/ui/run_badges.js。
// strengths：可用強度（規格 availableStrengths 旗標 Mild=1／Potent=2／Powerful=4 → 1 輕、2 重、3 極）；陣列數值依強度 [輕, 重, 極]。
// multiplayerOnly：規格 IsViable 只在 2 人以上存活時成立 → 單人遊戲權重 0（資料保留、不會抽到）。
// 名稱全部是本作命名（規格包沒有詛咒的原創中文名）。

const ALL = [1, 2, 3];

export const CURSES = {
  // ---- 第一批（2026-11-27 roommods_more 已收錄）----
  brain_fog: { spec: "Se_Curse_BrainFog", weight: 1, strengths: ALL, hp: [7, 10, 15], ad: [7, 10, 15], ap: [7, 10, 15], armor: [7, 12, 20], attackSpeed: [7, 10, 15] },
  lethargy: { spec: "Se_Curse_Lethargy", weight: 1, strengths: ALL, dealt: [0.1, 0.2, 0.3] },
  fragmented_being: { spec: "Se_Curse_FragmentedBeing", weight: 1, strengths: ALL, taken: [0.4, 0.8, 2] },
  fragility: { spec: "Se_Curse_Fragility", weight: 1, strengths: ALL, threshold: [0.3, 0.4, 0.6] },
  unstable_energy: { spec: "Se_Curse_UnstableEnergy", weight: 1, strengths: ALL, selfDamage: [0.02, 0.05, 0.08] },
  hallucinatory: { spec: "Se_Curse_DreamAfflictionHallucinatory", weight: 1, strengths: ALL, healCut: [0.4, 0.6, 0.9] },
  fate_of_greed: { spec: "Se_Curse_FateOfGreed", weight: 1, strengths: ALL, goldLoss: [0.03, 0.06, 0.1], cooldown: 2 },
  vain_dream: { spec: "Se_Curse_VainDream", weight: 1, strengths: ALL, dustLoss: [0.03, 0.06, 0.1], cooldown: 2 },

  // ---- 第二批（2026-11-30 補齊）----
  // 受傷 → 攻速 −50%（Se_Curse_AmplifiedPain_AtkSpdReduction：DoCripple(reductionAmount)、SetTimer(duration)；再受傷重設計時）
  amplified_pain: { spec: "Se_Curse_AmplifiedPain", weight: 1, strengths: ALL, attackSpeedCut: 50, duration: [2, 4, 8] },
  // 心錨（Ai_Curse_AnchorOfMind_Anchor）：SmoothDamp 1.4 秒跟著英雄；距離 > 5.7 → 純傷害＝目前生命 × 比例（無視免傷）＋緩速 100% 衰減 2.5 秒；
  // 沒有錨時等 1.25 秒才放新的（過場／換房時重設等待）
  anchor_of_mind: { spec: "Se_Curse_AnchorOfMind", weight: 1, strengths: ALL, radius: 5.7, damageCurrentHp: [0.12, 0.18, 0.24], grace: 1.25, smoothTime: 1.4, slowSeconds: 2.5 },
  // 隱藏生命（Status.HideHealth）：HUD 不顯示自己的生命
  bliss_of_ignorance: { spec: "Se_Curse_BlissOfIgnorance", weight: 1, strengths: ALL },
  // 多人限定：玩家之間互相中立、互傷 ×0.15/0.25/0.4（目標 <50% 生命再 ×0.35）
  dark_urge: { spec: "Se_Curse_DarkUrge", weight: 2, strengths: ALL, multiplayerOnly: true, damage: [0.15, 0.25, 0.4], lowHpRatio: 0.5, lowHpMultiplier: 0.35 },
  // 誘夢病：戰鬥中每 Random(interval) 秒在預測位置（1 秒）落下光擊（Ai_Curse_DreamAfflictionInductive_Smite：半徑 3、延遲 1.25、光元素、
  // 傷害＝目標最大生命 × 比例；不在戰鬥＝重設計時）
  affliction_inductive: { spec: "Se_Curse_DreamAfflictionInductive", weight: 1, strengths: ALL, damageMaxHp: [0.15, 0.25, 0.35], interval: [[4, 7], [3, 6], [2, 4]], radius: 3, delay: 1.25, predictSeconds: 1 },
  // 僵夢病：鎖住迴避（LockMovementSkillCast）；只有極（availableStrengths 4）
  affliction_paralytic: { spec: "Se_Curse_DreamAfflictionParalytic", weight: 0.5, strengths: [3] },
  // 帶電：受到傷害 → 暈眩（冷卻 1.75 秒）
  electrified: { spec: "Se_Curse_Electrified", weight: 1, strengths: ALL, stun: [0.5, 1, 1.5], cooldown: 1.75 },
  // 永劫：永久的迷惘（Se_MirageSkin_Delusion_Delusional isEternal、AddStack(9999) → 上限 90 層）＝受到治療 −90%
  eternal_loop: { spec: "Se_Curse_EternalLoop", weight: 0.5, strengths: ALL, stacks: 90 },
  // 淡憶：每 8 秒封住一個 Q/W/E/R（不重複上一個）施放與編輯 3/5/7 秒
  faint_memory: { spec: "Se_Curse_FaintMemory", weight: 1, strengths: ALL, refresh: 8, seal: [3, 5, 7] },
  // 多人限定：每 interval 秒在身上爆炸（半徑 4、延遲 1.5、0.22×目標最大生命、怪物 ×0.5、不打自己）
  intermittent_explosion: { spec: "Se_Curse_IntermittentExplosion", weight: 1, strengths: ALL, multiplayerOnly: true, interval: [10, 7, 4], radius: 4, delay: 1.5, damageMaxHp: 0.22 },
  // 失我：拿掉被動（解除時裝回）；只有極
  loss_of_identity: { spec: "Se_Curse_LossOfIdentity", weight: 1, strengths: [3] },
  // 靜夜：用了 Q/W/E/R（不含迴避）→ 所有主要技能鎖 1/2/3 秒（已鎖就重設計時）
  silent_night: { spec: "Se_Curse_SilentNight", weight: 1, strengths: ALL, lock: [1, 2, 3] },
  // 軟膚：敵方傷害無視護甲與護盾；只有重／極（availableStrengths 6）；IsViable：護甲 > 20 或帶著護盾標籤的記憶／精華
  soft_skin: { spec: "Se_Curse_SoftSkin", weight: 1.5, strengths: [2, 3], armorThreshold: 20 },
  // 夢遊：戰鬥中每 castInterval × Random(0.7, 1.3) 秒，從 Q/W/E/R／迴避中可施放的隨機選一個，朝隨機方向／點／目標施放
  somnambulism: { spec: "Se_Curse_Somnambulism", weight: 1, strengths: ALL, interval: [8, 5.5, 3], jitter: [0.7, 1.3] },
};

const locale = {
  // 名稱（本作命名）
  "rmm.curse.brain_fog": "腦霧", "rmm.curse.lethargy": "倦怠", "rmm.curse.fragmented_being": "碎身", "rmm.curse.fragility": "易碎",
  "rmm.curse.unstable_energy": "亂能", "rmm.curse.hallucinatory": "幻夢病", "rmm.curse.fate_of_greed": "貪婪宿命", "rmm.curse.vain_dream": "虛夢",
  "rmm.curse.amplified_pain": "痛滯", "rmm.curse.anchor_of_mind": "心錨", "rmm.curse.bliss_of_ignorance": "無知之福", "rmm.curse.dark_urge": "暗慾",
  "rmm.curse.affliction_inductive": "誘夢病", "rmm.curse.affliction_paralytic": "僵夢病", "rmm.curse.electrified": "帶電", "rmm.curse.eternal_loop": "永劫",
  "rmm.curse.faint_memory": "淡憶", "rmm.curse.intermittent_explosion": "間歇爆裂", "rmm.curse.loss_of_identity": "失我", "rmm.curse.silent_night": "靜夜",
  "rmm.curse.soft_skin": "軟膚", "rmm.curse.somnambulism": "夢遊",
  // 說明（{欄位}＝這個強度的數值；{pct.欄位}＝百分比；src/ui/run_badges.js curseText 填入）
  "rmm.curse.brain_fog.desc": "最大生命 −{hp}%、攻擊力 −{ad}%、能力強度 −{ap}%、攻速 −{attackSpeed}%、護甲 −{armor}%。",
  "rmm.curse.lethargy.desc": "造成的傷害 −{pct.dealt}。",
  "rmm.curse.fragmented_being.desc": "受到敵人的傷害 +{pct.taken}。",
  "rmm.curse.fragility.desc": "生命低於 {pct.threshold} 時，被敵人打中就會直接倒下。",
  "rmm.curse.unstable_energy.desc": "每次施放 Q/W/E/R 技能，失去最大生命的 {pct.selfDamage}。",
  "rmm.curse.hallucinatory.desc": "受到的治療 −{pct.healCut}。",
  "rmm.curse.fate_of_greed.desc": "受到敵人傷害時失去 {pct.goldLoss} 的金幣（每 {cooldown} 秒最多一次）。",
  "rmm.curse.vain_dream.desc": "受到敵人傷害時失去 {pct.dustLoss} 的夢塵（每 {cooldown} 秒最多一次）。",
  "rmm.curse.crippling_anxiety.desc": "最大生命 −25%，直到身上不再帶著引路針。",
  "rmm.curse.amplified_pain.desc": "受到傷害後攻速 −{attackSpeedCut}%，持續 {duration} 秒（再受傷重新計時）。",
  "rmm.curse.anchor_of_mind.desc": "一個心錨慢慢跟著你；離它超過 {radius} 格時錨鍊斷裂：失去目前生命的 {pct.damageCurrentHp} 並大幅緩速，{grace} 秒後重新落錨。",
  "rmm.curse.bliss_of_ignorance.desc": "看不見自己的生命值。",
  "rmm.curse.dark_urge.desc": "（多人限定）與其他玩家互相敵對，彼此造成 {pct.damage} 的傷害。單人遊戲不會抽到。",
  "rmm.curse.affliction_inductive.desc": "戰鬥中每 {interval} 秒，在你將要走到的位置降下光擊（{delay} 秒後落下、半徑 {radius} 格），被打中受到最大生命 {pct.damageMaxHp} 的光傷害。",
  "rmm.curse.affliction_paralytic.desc": "無法迴避。",
  "rmm.curse.electrified.desc": "受到傷害時暈眩 {stun} 秒（每 {cooldown} 秒最多一次）。",
  "rmm.curse.eternal_loop.desc": "永遠迷惘 {stacks} 層：受到的治療 −{stacks}%。",
  "rmm.curse.faint_memory.desc": "每 {refresh} 秒封住一個 Q/W/E/R 技能 {seal} 秒：不能施放、不能編輯（不會連續封同一個）。",
  "rmm.curse.intermittent_explosion.desc": "（多人限定）每 {interval} 秒在身上爆炸，傷害身邊的隊友。單人遊戲不會抽到。",
  "rmm.curse.loss_of_identity.desc": "失去被動技能，詛咒解除後才會回來。",
  "rmm.curse.silent_night.desc": "施放 Q/W/E/R 技能後，所有 Q/W/E/R 技能封住 {lock} 秒。",
  "rmm.curse.soft_skin.desc": "受到敵人的傷害無視護甲與護盾。（護甲超過 {armorThreshold}、或帶著護盾類記憶／精華時才會抽到）",
  "rmm.curse.somnambulism.desc": "戰鬥中大約每 {interval} 秒，自動朝隨機方向施放一個能用的技能（含迴避）。",
  // 強度、解除條件、HUD
  "rmm.curse.strength.1": "輕", "rmm.curse.strength.2": "重", "rmm.curse.strength.3": "極",
  "rmm.curse.kills": "再擊殺 {n} 個敵人解除", "rmm.curse.travel": "再走過 {n} 個房間解除",
  "rmm.curse.travelZone": "離開這一區後解除", "rmm.curse.transient": "進下一個房間時消失", "rmm.curse.untilCompass": "身上沒有引路針時解除",
  "ui.curses": "詛咒", "ui.curse.locked": "封住", "fx.curse.anchorSnap": "錨鍊斷裂", "fx.curse.sealed": "封住：{name}", "fx.curse.sleepwalk": "夢遊",
};

export default { definitions: [], locale, behaviors: {}, fx: {}, essenceFx: {} };
