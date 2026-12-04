// 星座的 run 層效果（一局的資料：金幣、夢塵、商店價格、拆解、指引祭壇、進入區域）。房內效果在 src/sim/stars.js＋src/sim/batches/stars_more.js。
// 每個函式在沒有相關星座時都不改任何東西、不擲任何亂數（沒帶星座的重播與基準完全一致）。
// 效果名（starValue 讀 params.effect 或 params.effects）：startGold、startDust、zoneGold、zoneDust（指定 params.zoneIndex 只在那一區）、zoneColdSkill、
//   shopDiscount、shopMarkup、shopExtraChance、shopExtraItems、shopColdDiscount、shopFireMarkup、shopZoneDiscount、shopIntimidate、
//   dismantleBonus、dismantleGold、dismantleSkillBonus、dismantleAtkSpd、guidanceDiscount、guidanceHp、dustIncome（撿到的夢塵另加比例）。
//   startGem（開局精華）、chaosChoices、chaosGold、doubleChaos、mawDiscount、disintegrateDust、dismantleReroll、firstColdGem、knowledgeBook、
//   revealNodes（進區域揭露幾個迷霧節點）、platinumTokens／platinumMax（開局與每區得白金幣）、platinumOnBoss（擊敗首領得白金幣的機率）。
// 呼叫者：src/run/run.js（newRun、advanceZone、stockShop、dismantle、dismantleEquipped、useGuidance、placeHeld、onRoomCleared、dropMiniBossReward）、
//         src/run/room_props.js（混沌祭壇、毀滅之喉、崩解祭壇）。

import { starValue, starParam } from "../sim/stars.js";
import { hashSeed, createRng, nextFloat, int, restoreRng, snapshotRng } from "../sim/rng.js";
import { CHAOS } from "../content/batches/roommods_more.js";
import { hiddenNodes } from "./map_fog.js";
import { limboCostMult } from "./limbo.js"; // 靈薄獄深度 3：金幣花費 ×1.25
import { LOOT_RARITY } from "./run.js";
import { layoutOf } from "../content/room_layouts/index.js";
import { rarityOf } from "./room_props.js";
import { sameTravelerMemory } from "../sim/batches/heroes_more_common.js"; // 綴頁：Q、R 裝同一個角色記憶（規格 HasSameTravelerMemory）

/** run 層的「Q/W/E/R 有兩格裝同一個角色記憶」（綴頁的星座看這個）。 */
const sameMemoryInRun = (content, run) => sameTravelerMemory(content, Object.values(run.equipment?.slots ?? {}).map((s) => s?.id));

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

/** 進入一個新區域：每區金幣、夢塵（可限定區域）、寒冷記憶（霜禮：等下一個房間掉在地上，starsOnArrive）。 */
export function starsOnZoneEnter(content, run) {
  if (!run.stars?.length) return;
  const zi = run.zoneIndex ?? 0;
  run.gold += Math.round(zoneValue(content, run, "zoneGold", zi));
  run.dust += Math.round(zoneValue(content, run, "zoneDust", zi));
  resetRerolls(content, run); // 命運交易：每區的次數
  revealNodes(content, run, zi); // 預見／晶視：揭露迷霧節點
  const tokens = Math.round(starValue(content, run.stars, "platinumTokens")); // 白金之星：開局與每進一區得白金幣（最多 platinumMax）
  if (tokens > 0) run.platinum = Math.min(Math.max(run.platinum ?? 0, Math.round(starValue(content, run.stars, "platinumMax")) || 3), (run.platinum ?? 0) + tokens);
  coldGift(content, run, zi);
}

const COLD_GIFT = "zoneColdSkill";
const RARITIES = ["common", "rare", "epic", "legendary"];
/**
 * 霜禮（Se_Star_Cetus_I_ColdSkillOnEnterWorld，規格 star.0136）：每進一個區域（含第一區）抽稀有度（同一般掉落 LootManager.SelectSkillRarity），
 * 從那個稀有度的寒冷記憶裡隨機一個（沒有就照 普通→傳說 的順序找），等級＝星的值，掉在英雄旁邊的地上。
 * 本作：進區域時還在地圖上（單人不進起點房），先記在這顆星的 run.starState，等下一個房間（enterNode → starsOnArrive）放到出生點旁。
 * 用種子雜湊擲（不動掉落亂數）。
 */
function coldGift(content, run, zi) {
  const level = Math.round(starValue(content, run.stars, COLD_GIFT));
  const star = (run.stars ?? []).find(({ id }) => content.has(id) && content.get(id).params.effect === COLD_GIFT);
  if (!(level > 0) || !star) return;
  const rng = createRng(hashSeed(`${run.seed}:starCold:${zi}`));
  const t = LOOT_RARITY.skill.normal, r = nextFloat(rng);
  const rarity = r < t.legendary ? "legendary" : r < t.legendary + t.epic ? "epic" : r < t.legendary + t.epic + t.rare ? "rare" : "common";
  const equipped = new Set(Object.values(run.equipment.slots).filter(Boolean).map((s) => s.id));
  const poolOf = (rar) => content.all("skill").filter((d) => d.slot === "any" && !d.excludeFromPool && !equipped.has(d.id) && (d.rarity ?? "common") === rar && Object.values(d.params.dmg ?? {}).some((x) => x?.element === "cold"));
  let pool = poolOf(rarity);
  for (const rar of RARITIES) { if (pool.length) break; pool = poolOf(rar); }
  if (!pool.length) return;
  run.starState = run.starState ?? {};
  (run.starState[star.id] ??= {}).pending = { kind: "skill", id: pool[int(rng, pool.length)].id, level };
}

/** 房間在 run 層看得到的出生點與出口方向（原版房間讀佈局；手做矩形房：下方中間進、上方出）。 */
function roomEntryPoint(content, roomId) {
  const p = content.has(roomId) ? content.get(roomId).params : null;
  const layout = p?.layout ? layoutOf(p.layout) : null;
  if (layout?.hero) {
    const exit = (layout.exits ?? []).find((e) => e.kind === "roomExit") ?? layout.exits?.[0];
    return { x: layout.hero[0], y: layout.hero[1], to: exit ? { x: exit.at[0], y: exit.at[1] } : null };
  }
  if (p?.w && p?.h) return { x: p.w / 2, y: p.h - 1.4, to: { x: p.w / 2, y: 0 } };
  return null;
}

/**
 * 進房（run.js enterNode，currentNode 已改好）：霜禮記下的寒冷記憶掉在出生點往出口方向 1.6 格的地上（規格：英雄旁、朝裂隙的方向）。
 * 多人：每位玩家各自掉、保留給他（claim）。
 */
export function starsOnArrive(content, run, node, dropItem, coop) {
  const star = (run.stars ?? []).find(({ id }) => run.starState?.[id]?.pending);
  if (!star || !node?.roomId) return;
  const at = roomEntryPoint(content, node.roomId);
  if (!at) return;
  const item = run.starState[star.id].pending;
  delete run.starState[star.id].pending;
  const d = at.to ? Math.hypot(at.to.x - at.x, at.to.y - at.y) : 0;
  const k = d > 0.01 ? 1.6 / d : 0;
  const placed = dropItem(run, { ...item }, at.x + (at.to ? (at.to.x - at.x) * k : 0), at.y + (at.to ? (at.to.y - at.y) * k : -1.6));
  if (coop) placed.claim = run.playerId;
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

/** 物品的元素（技能看傷害係數；精華看規格 DescriptionTags 的寒冷／火焰清單，沒有再看 params.element）。 */
function itemElement(content, item) {
  const def = content.get(item.id);
  if (def.kind === "skill") return Object.values(def.params.dmg ?? {}).find((d) => d?.element)?.element ?? null;
  if (COLD_GEMS.includes(def.sourceRef)) return "cold";
  if (FIRE_GEMS.includes(def.sourceRef)) return "fire";
  return def.params?.element ?? null;
}

/** 每顆星各乘一次 (1 + sign × 值)（規格 buyPriceMultiplier *= (1 ± v)）；只有一顆時與相加相同。 */
function starProduct(content, stars, effect, sign) {
  let k = 1;
  for (const entry of stars ?? []) { const v = starValue(content, [entry], effect); if (v) k *= 1 + sign * v; }
  return k;
}

/** 商人價格倍率（折扣與加價逐顆相乘；元素折扣、區域折扣、恐嚇照舊相加）。沒有相關星就是 1。 */
export function shopPriceMultiplier(content, run, item, nodeIndex) {
  if (!run.stars?.length) return 1;
  let k = starProduct(content, run.stars, "shopDiscount", -1) * starProduct(content, run.stars, "shopMarkup", 1) - zoneValue(content, run, "shopZoneDiscount", run.zoneIndex ?? 0);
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

/**
 * 拆解的夢塵倍率（星座：拆解加成、記憶另加、Bismuth −35%）。只算、不改任何東西。
 * 規格各自是獨立的倍率、彼此相乘（SkillTrigger.cs 1240：dismantleDreamDustMultiplier × dismantleSkillDreamDustMultiplier）。
 */
function dismantleMultiplier(content, run, item) {
  const isSkill = item.kind === "skill";
  const atk = dismantleAtkStar(content, run);
  return (1 + starValue(content, run.stars, "dismantleBonus")) * (isSkill ? 1 + starValue(content, run.stars, "dismantleSkillBonus") : 1) * (atk ? 1 - content.get(atk.id).params.dismantleReduction : 1);
}
const dismantleAtkStar = (content, run) => (run.stars ?? []).find(({ id }) => content.has(id) && content.get(id).params.effects?.dismantleAtkSpd);

/** 拆解前顯示給玩家看的夢塵（跟 starsOnDismantle 真的給的一樣；介面的拆解按鈕與提示用）。 */
export const dismantlePreview = (content, run, item, baseDust) => dustIncome(content, run, Math.round(baseDust * dismantleMultiplier(content, run, item)), "dismantle"); // 夢塵癮：拆解的夢塵也算收入

/** 拆解：回傳得到的夢塵（並加上金幣、攻速層數）。沒有星座時＝round(基礎值)。 */
export function starsOnDismantle(content, run, item, baseDust) {
  const k = dismantleMultiplier(content, run, item);
  const atk = dismantleAtkStar(content, run);
  if (atk) {
    // Bismuth（拆中悟）：每拆一件攻速永久 +v×稀有度倍率（角色專屬算史詩、獨特算傳說），Q、R 沒有裝同一個記憶時再 ×(1+bonus)；
    // 但夢塵 −35%（算在倍率裡）。stacks＝累積的攻速百分點（拆的當下就算好），記在星的紀錄上（存檔會一起存）
    const p = content.get(atk.id).params;
    const rarity = { character: "epic", identity: "epic", unique: "legendary" }[rarityOf(content.get(item.id))] ?? rarityOf(content.get(item.id));
    const mult = { common: p.commonMult, rare: p.rareMult, epic: p.epicMult, legendary: p.legendaryMult }[rarity] ?? 1;
    const gain = starParam(content.get(atk.id), atk.level, "values") * mult * (sameMemoryInRun(content, run) ? 1 : 1 + p.bonus);
    atk.stacks = Math.round(((atk.stacks ?? 0) + gain) * 1000) / 1000;
  }
  const gained = dustIncome(content, run, Math.round(baseDust * k), "dismantle"); // 夢塵癮：拆解掉出的夢塵也算收入
  run.dust += gained;
  const goldRatio = starValue(content, run.stars, "dismantleGold");
  if (goldRatio > 0) run.gold += Math.round(gained * goldRatio);
  return gained;
}

/**
 * 買賣藥香（Se_Star_L_PotionOnBuyOrSell）：跟商人用金幣買或賣成功時呼叫；每位商人（這個節點）最多 v 次（run.tradePotions，跨造訪保留）。
 * 回傳 true＝要在商人旁掉一個回復球（session 呼叫 dropRegenOrb）。
 */
export function starsOnTrade(content, run) {
  const max = starValue(content, run.stars, "tradePotion");
  if (!(max > 0)) return false;
  const used = run.tradePotions?.[run.currentNode] ?? 0;
  if (used >= max) return false;
  (run.tradePotions ??= {})[run.currentNode] = used + 1;
  return true;
}

/** 指引祭壇的價格（GuidanceShrineDiscount）。 */
export const guidanceCost = (content, run, cost) => Math.max(0, Math.round(cost * (1 - Math.min(1, starValue(content, run.stars, "guidanceDiscount"))) * limboCostMult(run))); // ×靈薄獄（規格 GetAdjustedGoldAmount_Cost_Service）

/**
 * 用了指引祭壇：記在「指引增生」星的紀錄上（英雄最大生命 +v／次，見 sim 處理器 starEntryStacks）。
 * 受祝福的指引祭壇（prop.blessed）加 blessed 的量（規格 Shrine_BlessedGuidance +80）：層數記成 blessed÷values（一局中星等不變）。
 */
export function starsOnGuidance(content, run, prop = null) {
  for (const entry of run.stars ?? []) {
    if (!content.has(entry.id)) continue;
    const def = content.get(entry.id);
    if (!def.params.effects?.guidanceHp) continue;
    const add = prop?.blessed && def.params.blessed ? starParam(def, entry.level, "blessed") / starParam(def, entry.level, "values") : 1;
    entry.stacks = Math.round(((entry.stacks ?? 0) + add) * 1e6) / 1e6;
  }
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
    if (slot) { run.equipment.gems[slot][run.equipment.gems[slot].findIndex((g) => !g)] = gem; starsOnGemEquip(content, run, gem); }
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

/**
 * 夢塵收入（Yubar 星座「夢塵癮」，規格 Pickup_DreamDust：每次撿到不是隊友給的夢塵，另得 RandomRound(數量×值)）。
 * 回傳實際得到的量（不改 run）。沒有這顆星時原樣回傳、不擲亂數。小數用種子雜湊取整（不看目前夢塵：拆解預覽和實際一致）。
 * 呼叫者：run.js（清房、首領之魂、拆解）、room_props.js（崩解祭壇、藏寶、憎恨的獎賞、神器）、lucid_run.js（宿命沼、夢瓶）。隊友互給（players.js giveCurrency）不算。
 */
export function dustIncome(content, run, amount, tag = "") {
  if (!(amount > 0) || !run.stars?.length) return amount;
  const v = starValue(content, run.stars, "dustIncome");
  if (!v) return amount;
  const x = amount * v, f = Math.floor(x);
  const up = nextFloat(createRng(hashSeed(`${run.seed}:dustIncome:${tag}:${run.zoneIndex ?? 0}:${run.currentNode ?? 0}:${amount}`))) < x - f;
  return amount + f + (up ? 1 : 0);
}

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
/** 規格 DescriptionTags.Fire 的精華（tags 位元 1）：寒客（Cetus ColdDiscountFireSurcharge）的火焰加價用。 */
const FIRE_GEMS = ["essence.0002", "essence.0008", "essence.0013", "essence.0026", "essence.0028", "essence.0050", "essence.0056", "essence.0074", "essence.0083", "essence.0086", "essence.0090"];
/**
 * 精華裝上插槽時（規格 OnGemEquip；run.js placeHeld、開局精華、既視感）：
 *   初光之星（Se_Star_I_FirstGemUpgrade）：第一顆裝上的精華品質 +v（贈禮花這類 ignoreFirstUpgrade 的不算；run.firstGemDone）。
 *   初霜（Se_Star_Cetus_I_FirstColdGemQualityBoost）：第一顆裝上的寒冷精華品質 +v×100（run.firstColdGemDone）。
 */
export function starsOnGemEquip(content, run, gem) {
  const first = starValue(content, run.stars, "firstGemBonus");
  if (first > 0 && !run.firstGemDone && !content.get(gem.id).params.ignoreFirstUpgrade) { run.firstGemDone = true; gem.quality += first; }
  const v = starValue(content, run.stars, "firstColdGem");
  if (!(v > 0) || run.firstColdGemDone || !COLD_GEMS.includes(content.get(gem.id).sourceRef)) return;
  run.firstColdGemDone = true;
  gem.quality += Math.round(v * 100);
}

/**
 * 知識之書（Bismuth Se_Star_Bismuth_I_KnowledgeBook）：擊敗首領或小頭目時得到 1–4 本書，每本一個隨機屬性
 * （混沌祭壇常見池的 生命／攻擊／法力／急速／攻速／護甲 × v，Q、R 沒有裝同一個角色記憶時再 ×1.5，至少 1）。
 * 本作設計：書直接讀掉（加到 run.chaos），不用走過去撿。用種子雜湊擲（不動掉落亂數）。k＝同一個房間第幾次。回傳加了什麼。
 */
export function starsOnBossKill(content, run, k = 0) {
  if (run.stars?.length) platinumOnBoss(content, run, k);
  const def = (run.stars ?? []).map((s) => (content.has(s.id) ? { def: content.get(s.id), level: s.level } : null)).find((x) => x?.def.params.effects?.knowledgeBook);
  if (!def) return [];
  const p = def.def.params, ratio = starParam(def.def, def.level, "values") * (sameMemoryInRun(content, run) ? 1 : 1 + p.nonDuplicateBonus); // 沒有重複的角色記憶才 ×1.5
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
