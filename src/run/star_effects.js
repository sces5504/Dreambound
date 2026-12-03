// 星座的 run 層效果（一局的資料：金幣、夢塵、商店價格、拆解、指引祭壇、進入區域）。房內效果在 src/sim/stars.js＋src/sim/batches/stars_more.js。
// 每個函式在沒有相關星座時都不改任何東西、不擲任何亂數（沒帶星座的重播與基準完全一致）。
// 效果名（starValue 讀 params.effect 或 params.effects）：startGold、startDust、zoneGold、zoneDust（指定 params.zoneIndex 只在那一區）、zoneColdSkill、
//   shopDiscount、shopMarkup、shopExtraChance、shopExtraItems、shopColdDiscount、shopFireMarkup、shopZoneDiscount、shopIntimidate、
//   dismantleBonus、dismantleGold、dismantleSkillBonus、dismantleAtkSpd、guidanceDiscount、guidanceHp。
//   startGem（開局精華）、chaosChoices、chaosGold、doubleChaos、mawDiscount、disintegrateDust、dismantleReroll、firstColdGem、knowledgeBook、
//   revealNodes（進區域揭露幾個迷霧節點）、platinumTokens／platinumMax（開局與每區得白金幣）、platinumOnBoss（擊敗首領得白金幣的機率）。
// 呼叫者：src/run/run.js（newRun、advanceZone、stockShop、dismantle、dismantleEquipped、useGuidance、placeHeld、onRoomCleared、dropMiniBossReward）、
//         src/run/room_props.js（混沌祭壇、毀滅之喉、崩解祭壇）。

import { starValue, starParam } from "../sim/stars.js";
import { hashSeed, createRng, nextFloat, int, restoreRng, snapshotRng } from "../sim/rng.js";
import { CHAOS } from "../content/batches/roommods_more.js";
import { hiddenNodes } from "./map_fog.js";
import { limboCostMult } from "./limbo.js"; // 靈薄獄深度 3：金幣花費 ×1.25

const CHAOS_COMMON = CHAOS.pools.common; // 知識之書的屬性池（規格 Shrine_Chaos.poolByRarity[Common]）

const has = (content, run, effect) => starValue(content, run.stars, effect) !== 0;

/** 只算 params.zoneIndex／params.zone（區域 id）符合目前區域（或沒指定）的星。 */
function zoneValue(content, run, effect, zoneIndex) {
  const fits = (p) => (p.zoneIndex === undefined || p.zoneIndex === zoneIndex) && (p.zone === undefined || p.zone === run.zoneId);
  const ok = (run.stars ?? []).filter(({ id }) => content.has(id) && fits(content.get(id).params));
  return starValue(content, ok, effect);
}

/** 開局：起始金幣／夢塵，並當作「進入第一個區域」。 */
export function starsOnNewRun(content, run) {
  if (!run.stars?.length) return;
  run.gold += Math.round(starValue(content, run.stars, "startGold"));
  run.dust += Math.round(starValue(content, run.stars, "startDust"));
  starsStartGems(content, run); // 開局帶的精華（故人之禮、我們的故事、金屬晶）
  starsOnZoneEnter(content, run);
}

/** 進入一個新區域：每區金幣、夢塵（可限定區域）、寒冷記憶（拿在手上，手上有東西就略過）。 */
export function starsOnZoneEnter(content, run) {
  if (!run.stars?.length) return;
  const zi = run.zoneIndex ?? 0;
  run.gold += Math.round(zoneValue(content, run, "zoneGold", zi));
  run.dust += Math.round(zoneValue(content, run, "zoneDust", zi));
  resetRerolls(content, run); // 命運交易：每區的次數
  revealNodes(content, run, zi); // 預見／晶視：揭露迷霧節點
  const tokens = Math.round(starValue(content, run.stars, "platinumTokens")); // 白金之星：開局與每進一區得白金幣（最多 platinumMax）
  if (tokens > 0) run.platinum = Math.min(Math.max(run.platinum ?? 0, Math.round(starValue(content, run.stars, "platinumMax")) || 3), (run.platinum ?? 0) + tokens);
  const coldLevel = Math.round(starValue(content, run.stars, "zoneColdSkill"));
  if (coldLevel > 0 && !run.held) {
    const equipped = new Set(Object.values(run.equipment.slots).filter(Boolean).map((s) => s.id));
    const pool = content.all("skill").filter((d) => d.slot === "any" && !equipped.has(d.id) && Object.values(d.params.dmg ?? {}).some((x) => x?.element === "cold"));
    if (pool.length) {
      const rng = createRng(hashSeed(`${run.seed}:starCold:${zi}`));
      run.held = { uid: run.uidSeq++, kind: "skill", id: pool[int(rng, pool.length)].id, level: coldLevel };
    }
  }
}

/**
 * 預見（Se_Star_Aurena_I_RevealWorld）／晶視（Se_Star_Bismuth_I_RevealWorld）：進入區域時從還在迷霧裡的節點（不含首領）隨機揭露 n 個
 * （規格 ZoneManager.RevealNodesAndAnnounce）。用種子雜湊擲（不動掉落亂數）。地圖迷霧見 src/run/map_fog.js。
 */
function revealNodes(content, run, zi) {
  const n = Math.round(starValue(content, run.stars, "revealNodes"));
  if (n <= 0) return;
  const pool = hiddenNodes(run), rng = createRng(hashSeed(`${run.seed}:reveal:${zi}`)), picked = [];
  while (picked.length < n && pool.length) picked.push(pool.splice(int(rng, pool.length), 1)[0]);
  const kept = run.revealed?.zone === zi ? run.revealed.nodes : []; // 多人：同一區別的玩家的星座已經揭露的留著（hiddenNodes 已經不含它們）
  run.revealed = { zone: zi, nodes: [...kept, ...picked] };
}

/** 白金戰利（Se_Star_Husk_I_BossKillPlatinumCoin）：擊敗首領（含小頭目，規格 IsAnyBoss）時有 v 機率得到 1 枚白金幣。k＝同房第幾次。 */
function platinumOnBoss(content, run, k) {
  const chance = starValue(content, run.stars, "platinumOnBoss");
  if (chance <= 0) return;
  if (nextFloat(createRng(hashSeed(`${run.seed}:platinum:${run.zoneIndex ?? 0}:${run.currentNode}:${k}`))) < chance) run.platinum = (run.platinum ?? 0) + 1;
}

/** 物品的元素（技能看傷害係數；精華看 params.element）。 */
function itemElement(content, item) {
  const def = content.get(item.id);
  if (def.kind === "skill") return Object.values(def.params.dmg ?? {}).find((d) => d?.element)?.element ?? null;
  return def.params?.element ?? null;
}

/** 商人價格倍率（折扣、加價、元素折扣、區域折扣、恐嚇）。沒有相關星就是 1。 */
export function shopPriceMultiplier(content, run, item, nodeIndex) {
  if (!run.stars?.length) return 1;
  let k = 1 - starValue(content, run.stars, "shopDiscount") - zoneValue(content, run, "shopZoneDiscount", run.zoneIndex ?? 0) + starValue(content, run.stars, "shopMarkup");
  const el = has(content, run, "shopColdDiscount") || has(content, run, "shopFireMarkup") ? itemElement(content, item) : null;
  if (el === "cold") k -= starValue(content, run.stars, "shopColdDiscount");
  if (el === "fire") k += starValue(content, run.stars, "shopFireMarkup");
  const intimidate = starValue(content, run.stars, "shopIntimidate");
  if (intimidate) {
    // 規格：恐嚇商人 50% 成功（降價）、失敗漲價；每個商人擲一次（用種子雜湊，不動掉落亂數）
    const success = nextFloat(createRng(hashSeed(`${run.seed}:intimidate:${run.zoneIndex ?? 0}:${nodeIndex}`))) < 0.5;
    k += success ? -intimidate : 0.5;
  }
  return Math.max(0.1, k);
}

/** 商人多進幾件貨（MoreShopItems 機率 +2、ShopMoreItemsWithPenalty 固定 +2）。用種子雜湊擲骰。 */
export function shopExtraCount(content, run, nodeIndex) {
  if (!run.stars?.length) return 0;
  let n = Math.round(starValue(content, run.stars, "shopExtraItems"));
  const chance = starValue(content, run.stars, "shopExtraChance");
  if (chance > 0 && nextFloat(createRng(hashSeed(`${run.seed}:shopExtra:${run.zoneIndex ?? 0}:${nodeIndex}`))) < chance) n += 2;
  return n;
}

/** 拆解的夢塵加成比例（星座：拆解加成、記憶另加；Bismuth −35%）。只算、不改任何東西。 */
function dismantleBonus(content, run, item) {
  const isSkill = item.kind === "skill";
  const atk = dismantleAtkStar(content, run);
  return starValue(content, run.stars, "dismantleBonus") + (isSkill ? starValue(content, run.stars, "dismantleSkillBonus") : 0) - (atk ? content.get(atk.id).params.dismantleReduction : 0);
}
const dismantleAtkStar = (content, run) => (run.stars ?? []).find(({ id }) => content.has(id) && content.get(id).params.effects?.dismantleAtkSpd);

/** 拆解前顯示給玩家看的夢塵（跟 starsOnDismantle 真的給的一樣；介面的拆解按鈕與提示用）。 */
export const dismantlePreview = (content, run, item, baseDust) => Math.round(baseDust * (1 + dismantleBonus(content, run, item)));

/** 拆解：回傳得到的夢塵（並加上金幣、攻速層數）。沒有星座時＝round(基礎值)。 */
export function starsOnDismantle(content, run, item, baseDust) {
  const bonus = dismantleBonus(content, run, item);
  const atk = dismantleAtkStar(content, run);
  if (atk) {
    // Bismuth：每拆一件攻速永久 +v（依稀有度倍率），但夢塵 −35%（算在 dismantleBonus 裡）。層數記在星的紀錄上（存檔會一起存）
    const p = content.get(atk.id).params;
    const mult = { common: p.commonMult, rare: p.rareMult, epic: p.epicMult, legendary: p.legendaryMult }[content.get(item.id).rarity ?? "common"] ?? 1;
    atk.stacks = Math.round(((atk.stacks ?? 0) + mult) * 100) / 100;
  }
  const gained = Math.round(baseDust * (1 + bonus));
  run.dust += gained;
  const goldRatio = starValue(content, run.stars, "dismantleGold");
  if (goldRatio > 0) run.gold += Math.round(gained * goldRatio);
  return gained;
}

/** 指引祭壇的價格（GuidanceShrineDiscount）。 */
export const guidanceCost = (content, run, cost) => Math.max(0, Math.round(cost * (1 - Math.min(1, starValue(content, run.stars, "guidanceDiscount"))) * limboCostMult(run))); // ×靈薄獄（規格 GetAdjustedGoldAmount_Cost_Service）

/** 用了指引祭壇：記在「指引增生」星的紀錄上（英雄最大生命 +v／次，見 sim 處理器 starEntryStacks）。 */
export function starsOnGuidance(content, run) {
  for (const entry of run.stars ?? []) if (content.has(entry.id) && content.get(entry.id).params.effects?.guidanceHp) entry.stacks = (entry.stacks ?? 0) + 1;
}

// ---------------------------------------------------------------- 開局帶的精華（故人之禮、我們的故事、金屬晶）

/**
 * 星座 params.startGem：{ id, quality, sellGold?, sellPerWorld?, dustValue?, statPct?, hpPenalty? }（字串＝取該星的參數鍵，數字＝固定值）。
 * 開局直接鑲進第一個空的精華插槽（Q→W→E→R；本作設計：規格是掉在腳邊）；都滿了就拿在手上。
 */
function starsStartGems(content, run) {
  for (const { id, level } of run.stars ?? []) {
    if (!content.has(id)) continue;
    const def = content.get(id), sg = def.params.startGem;
    if (!sg || !content.has(sg.id)) continue;
    const v = (x) => (typeof x === "string" ? starParam(def, level, x) : x);
    const gem = { uid: run.uidSeq++, id: sg.id, quality: v(sg.quality) };
    if (sg.sellGold !== undefined) gem.sellGold = v(sg.sellGold);
    if (sg.sellPerWorld !== undefined) gem.sellPerWorld = v(sg.sellPerWorld);
    if (sg.dustValue !== undefined) gem.dustValue = v(sg.dustValue);
    if (sg.statPct !== undefined) gem.statPct = v(sg.statPct);
    if (sg.hpPenalty !== undefined) gem.hpPct = Math.round((100 / (100 - v(sg.hpPenalty)) - 1) * 100 * 1000) / 1000; // 規格 healthBonusPercentage：裝著時補回星座的扣血
    const slot = ["q", "w", "e", "r"].find((s) => run.equipment.gems[s].some((g) => !g));
    if (slot) run.equipment.gems[slot][run.equipment.gems[slot].findIndex((g) => !g)] = gem;
    else if (!run.held) run.held = { kind: "essence", ...gem };
  }
}

// ---------------------------------------------------------------- 混沌祭壇、毀滅之喉、崩解祭壇（room_props.js 呼叫）

/** 混沌／腐化混沌的選項數加成（序亂之星 Se_Star_I_ExtraChaosOptionGoldOnUse）。 */
export const chaosExtraChoices = (content, run) => Math.round(starValue(content, run.stars, "chaosChoices"));
/** 使用混沌／腐化混沌時得到的金幣（序亂之星）。 */
export const chaosGoldOnUse = (content, run) => Math.round(starValue(content, run.stars, "chaosGold"));
/**
 * 得到獎勵混沌時再多一座的機率（太初之星 Se_Star_I_AdditionalChaosChance；規格用房間 RNG 抽值 ≤ 機率）。
 * 用種子雜湊擲（不動掉落亂數）；k＝這個節點第幾次（同一房間多座時不同）。
 */
export function doubleChaos(content, run, nodeIndex, k = 0) {
  const chance = starValue(content, run.stars, "doubleChaos");
  return chance > 0 && nextFloat(createRng(hashSeed(`${run.seed}:doubleChaos:${run.zoneIndex ?? 0}:${nodeIndex}:${k}`))) <= chance;
}
/** 毀滅之喉的價格倍率（淨口之星 Se_Star_I_MawDiscountAndProtection）。 */
export const mawPriceMultiplier = (content, run) => Math.max(0, 1 - starValue(content, run?.stars, "mawDiscount"));
/** 淨口之星：被吞的物品不毀掉，改成等級 1／品質 10。 */
export const mawProtects = (content, run) => has(content, run, "mawDiscount");
/** 崩解祭壇另得的夢塵（Yubar 拆祠 Se_Star_Yubar_I_DisintegrateDreamDust：獎勵金幣 × v）。 */
export const disintegrateDust = (content, run, gold) => Math.round(gold * starValue(content, run.stars, "disintegrateDust"));

// ---------------------------------------------------------------- 拆解換物（命運交易）、第一顆寒冷精華（初霜）、首領知識之書

/** 每進一區重設命運交易的次數（規格 EveryZoneStarEffect.OnNewZoneReached）。 */
function resetRerolls(content, run) {
  const n = Math.round(starValue(content, run.stars, "dismantleReroll"));
  if (n > 0) run.starRerolls = n;
}

/**
 * 命運交易（Se_Star_I_DismantleReroll）：每區前 N 次拆解改為換成同稀有度的另一個隨機物品（不給夢塵；換來的物品再拆就是一般拆解）。
 * 角色專屬記憶（Q/R/被動）不觸發（規格 isCharacterSkill）。回傳新物品（沿用等級／品質、新的 uid、noReroll）或 null。用掉落亂數流。
 */
export function starsDismantleReroll(content, run, item) {
  if (!(run.starRerolls > 0) || item.noReroll) return null;
  const def = content.get(item.id);
  if (item.kind === "skill" && def.slot !== "any") return null;
  const rarity = def.rarity ?? "common";
  const owned = new Set([...Object.values(run.equipment.slots), ...Object.values(run.equipment.gems).flat(), run.held].filter(Boolean).map((x) => x.id)); // 不換到身上已有的（避免同 id 兩份）
  const pool = content.all(item.kind).filter((d) => d.id !== item.id && !owned.has(d.id) && !d.excludeFromPool && (d.rarity ?? "common") === rarity && (item.kind === "essence" || d.slot === "any"));
  if (!pool.length) return null;
  const rng = restoreRng(run.rng.loot);
  const pick = pool[int(rng, pool.length)];
  run.rng.loot = snapshotRng(rng);
  run.starRerolls--;
  const out = { kind: item.kind, uid: run.uidSeq++, id: pick.id, noReroll: true };
  if (item.kind === "skill") out.level = item.level ?? 1; else out.quality = item.quality;
  return out;
}

/** 規格 DescriptionTags.Cold 的精華（catalogs/essences.json tags 位元 2）：反霜鱗、凜隙錐、積霜楔、霜展、雪鑄梭、冰淵核。 */
const COLD_GEMS = ["essence.0042", "essence.0062", "essence.0070", "essence.0071", "essence.0085", "essence.0091"];
/** 初霜（Se_Star_Cetus_I_FirstColdGemQualityBoost）：第一顆裝上的寒冷精華品質 +v×100（之後就消失；run.firstColdGemDone）。 */
export function starsOnGemEquip(content, run, gem) {
  const v = starValue(content, run.stars, "firstColdGem");
  if (!(v > 0) || run.firstColdGemDone || !COLD_GEMS.includes(content.get(gem.id).sourceRef)) return;
  run.firstColdGemDone = true;
  gem.quality += Math.round(v * 100);
}

/**
 * 知識之書（Bismuth Se_Star_Bismuth_I_KnowledgeBook）：擊敗首領或小頭目時得到 1–4 本書，每本一個隨機屬性
 * （混沌祭壇常見池的 生命／攻擊／法力／急速／攻速／護甲 × v，單人一律算「沒有重複的旅人記憶」再 ×1.5，至少 1）。
 * 本作設計：書直接讀掉（加到 run.chaos），不用走過去撿。用種子雜湊擲（不動掉落亂數）。k＝同一個房間第幾次。回傳加了什麼。
 */
export function starsOnBossKill(content, run, k = 0) {
  if (run.stars?.length) platinumOnBoss(content, run, k);
  const def = (run.stars ?? []).map((s) => (content.has(s.id) ? { def: content.get(s.id), level: s.level } : null)).find((x) => x?.def.params.effects?.knowledgeBook);
  if (!def) return [];
  const p = def.def.params, ratio = starParam(def.def, def.level, "values") * (1 + p.nonDuplicateBonus);
  const rng = createRng(hashSeed(`${run.seed}:knowledge:${run.zoneIndex ?? 0}:${run.currentNode}:${k}`));
  const pool = CHAOS_COMMON.filter(([type]) => p.statTypes.includes(type));
  const n = p.countMin + int(rng, p.countMax - p.countMin + 1);
  const chaos = (run.chaos = run.chaos ?? {}), got = [];
  for (let i = 0; i < n; i++) {
    const [type, qty] = pool[int(rng, pool.length)];
    const raw = qty * ratio, amount = Math.max(1, Math.floor(raw) + (nextFloat(rng) < raw - Math.floor(raw) ? 1 : 0)); // 規格 DewMath.RandomRoundToInt
    chaos[type] = Math.round(((chaos[type] ?? 0) + amount) * 1000) / 1000;
    got.push({ type, amount });
  }
  return got;
}
