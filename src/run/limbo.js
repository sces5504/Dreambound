// 靈薄獄（Limbo）的一局層（純資料、可存檔）：大廳選了深度才寫 run.limbo＝{ depth }（沒選＝不寫欄位 → 存檔與重播完全不變）。
// 規格 GameMod_Limbo：難度固定 diffLimbo、不能用既視感、只能開「惡」清醒夢且數量必須剛好等於深度（開局條件）；
//   深度 1 獵人擴散 ×1.2；深度 3 金幣花費 ×1.25、經驗 ×0.8、英雄護盾 ×0.65；其餘怪物加成在房內（src/sim/limbo.js）。
//   勝利時記錄這位角色通過的最深深度（DewProfileStats.HeroData.completedLimboDepth，玩家檔案 profile.heroes[id].limboDepth）。
// 本作：所有深度一開始就能選（使用者「全部解鎖」）；規格的「先通過前一層」與「需要解鎖 4 個惡清醒夢」不做，只顯示紀錄。
// 呼叫者：src/run/run.js（newRun、enterNode、roomSetup、商人價格）、src/run/room_props.js（祭壇價格）、src/run/star_effects.js（指引祭壇價格）、
//         src/run/session.js（開局紀錄）、src/run/mastery.js（結算紀錄）、src/ui/screen_lobby.js／limbo_card.js（大廳）。資料：src/content/limbo.js。

import { LIMBO, LIMBO_MAX_DEPTH } from "../content/limbo.js";
import { LUCID_BY_ID } from "../content/batches/lucid_dreams.js";
import { DIFFICULTIES, cooldownMultByHaste } from "./difficulty.js";

export const LIMBO_DIFFICULTY = "limbo"; // 規格 GameSettingsManager.difficulty = "diffLimbo"

/** 合法深度 1..6；其他（0、空、亂填）＝沒選靈薄獄。 */
export const validLimboDepth = (d) => (Number.isInteger(d) && d >= 1 && d <= LIMBO_MAX_DEPTH ? d : 0);
/** 這一局的深度（沒選＝0）。 */
export const limboDepth = (run) => run?.limbo?.depth ?? 0;

const isEvil = (id) => LUCID_BY_ID[id]?.type === "evil";
/** 規格 EnforceGameRules：靈薄獄只留「惡」清醒夢。 */
export const evilLucidOnly = (ids) => (ids ?? []).filter(isEvil);

/**
 * 規格開局條件（OnStartServerLobby 的第二個 AddStartGameCondition）：啟用的惡清醒夢數量必須剛好等於深度。
 * 回傳 null＝可以開局；否則 { need, have }（大廳顯示「需要啟用 N 個惡清醒夢（x/N）」）。
 */
export function limboStartError(depth, lucidIds) {
  const d = validLimboDepth(depth);
  if (!d) return null;
  const have = evilLucidOnly(lucidIds).length;
  return have === d ? null : { need: d, have };
}

/**
 * newRun 一開始呼叫：選了靈薄獄就改寫開局選項（難度＝diffLimbo、不帶既視感、只留惡清醒夢），並檢查開局條件（不合就丟錯誤）。
 * 沒選＝原樣回傳（不新增任何欄位）。
 */
export function limboRunOptions(opts) {
  const depth = validLimboDepth(opts.limbo);
  if (!depth) return opts;
  const lucidDreams = evilLucidOnly(opts.lucidDreams);
  const err = limboStartError(depth, lucidDreams);
  if (err) throw new Error(`靈薄獄深度 ${depth} 需要剛好 ${err.need} 個惡清醒夢（目前 ${err.have}）`);
  return { ...opts, difficulty: LIMBO_DIFFICULTY, dejavu: null, lucidDreams, limbo: depth };
}

/** newRun 最後呼叫：記下深度。沒選＝不寫。 */
export function limboNewRun(run, depth) {
  const d = validLimboDepth(depth);
  if (d) run.limbo = { depth: d };
}

/** 深度 3：金幣花費倍率（規格 GameManager.goldCostMultiplier → GetAdjustedGoldAmount_Cost）。沒選＝1（乘 1 不改變任何數值）。 */
export const limboCostMult = (run) => (limboDepth(run) >= 3 ? 1 + LIMBO.d3GoldPriceAmp : 1);

/** 深度 1：獵人擴散倍率（規格 ZoneManager.hunterSpreadMultiplier）。 */
export const limboHunterSpread = (run) => (limboDepth(run) >= 1 ? 1 + LIMBO.d1HuntSpeedAmp : 1);

/**
 * 房間設定裡的靈薄獄部分（src/sim/world.js → src/sim/limbo.js initLimbo）。沒選＝null。
 * 規格 StatBonus 的百分比與平值都和難度的加成「相加」，這裡先換算成乘在怪物身上的倍率：
 *   powerMult＝(1+難度強度%+15%)/(1+難度強度%)；hasteMult＝冷卻倍率(難度急速+40)/冷卻倍率(難度急速)；hasteMultBare＝冷卻倍率(40)（沒帶難度倍率的召喚物）。
 */
export function limboRoomConfig(run) {
  const depth = limboDepth(run);
  if (!depth) return null;
  const d = DIFFICULTIES[run.difficulty] ?? DIFFICULTIES[LIMBO_DIFFICULTY];
  return {
    depth,
    powerMult: (1 + (d.power + LIMBO.d2DamageAmp * 100) / 100) / (1 + d.power / 100),
    hasteMult: cooldownMultByHaste(d.abilityHaste + LIMBO.d1SkillHaste) / cooldownMultByHaste(d.abilityHaste),
    hasteMultBare: cooldownMultByHaste(LIMBO.d1SkillHaste),
  };
}

/**
 * 結算：勝利時記錄這位角色通過的最深深度（規格 ClientEventOnGameConcluded：只在勝利、且比舊紀錄深時更新）。
 * heroStats：玩家檔案的 profile.heroes[heroId]（會被修改）。回傳 { depth, record, newRecord }。
 */
export function recordLimbo(heroStats, run) {
  const depth = limboDepth(run);
  const before = heroStats.limboDepth ?? 0;
  const win = run.result?.outcome === "victory";
  if (depth && win && before < depth) heroStats.limboDepth = depth;
  return { depth, record: heroStats.limboDepth ?? 0, newRecord: !!(depth && win && before < depth) };
}

/** 玩家檔案裡這位角色通過的最深深度（舊檔案沒有＝0）。 */
export const limboRecordOf = (profile, heroId) => profile?.heroes?.[heroId]?.limboDepth ?? 0;

/** 規格 LimboDepthState：已通過（≤ 紀錄）／可挑戰（本作全部可選，不做 Locked）。 */
export const limboDepthState = (depth, record) => (depth <= record ? "completed" : "available");
