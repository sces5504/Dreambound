// 一局冒險的狀態機（純資料，可直接存檔）。規格見 docs/spec/SKILL_SYSTEM.md、WORLD_GENERATION.md。
//   選角開局 → 地圖（規格世界生成：22 節點自由走動、獵人逐回合佔領）→ 房間（戰鬥／商人）
//   → 清房：依「祭壇佇列」出現記憶祭壇／精華祭壇（或沒有）
//   → F 使用祭壇：地上掉出一個物品 → F 撿起（依規則放進技能槽／精華插槽，或拿在手上）→ 出口 → 地圖 … → 首領 → 結算
// 配裝：equipment.slots（Q/W/E/R 技能）、equipment.gems（每槽 3 個精華插槽，屬於槽）、identity、movement。
// 每個改變配裝或物品的動作都是「一次提交」：成功就改資料並由 session 存檔；同一個 uid 重複操作不會有效果。
// 這個檔案不碰畫面、不碰 localStorage、不碰房間模擬。

import { createRng, restoreRng, snapshotRng, hashSeed, nextFloat, int, range, shuffle, randomRound } from "../sim/rng.js";
import { generateMap, isAdjacent, arriveAt } from "./mapgen.js";
import { DIFFICULTIES } from "./difficulty.js";
import { generateEncounter, withSectionWaves } from "./encounters.js";
import { withHunted, huntedPopulation, merchantFled, placeBackpack } from "./hunted_room.js";
import { SOCKETS_PER_SLOT } from "../content/essences.js";
import { statAtLevel } from "../sim/progression.js";
import { starValue, starMaxHp } from "../sim/stars.js";
import { fitStars } from "../content/stars.js";
import { starsOnNewRun, starsOnZoneEnter, starsOnArrive, shopPriceMultiplier, shopExtraCount, starsOnDismantle, guidanceCost, starsOnGuidance, starsDismantleReroll, starsOnGemEquip, starsOnBossKill, doubleChaos, dustIncome } from "./star_effects.js";
import { SPEC_ORDER, CURSES } from "../content/batches/roommods_more.js";
import { placeStones } from "./room_stones.js";
import { pickPropSpot } from "../sim/prop_spots.js";
import { addChaosChoices, placeMoreProps, placeFixedProps, onModRoomCleared, regularRewardsDisabled, onArrive, progressCurses, runFxOf, EDIT_CONTEXT, editShrineCost, rarityOf } from "./room_props.js";
import { gemsOnArrive, gemsOnZoneEnter, applyClearGains } from "./gem_effects.js";
import { playerRuns, isCoop } from "./players.js"; // 每位玩家的視角（單人：[run]）
import { gemMaxHpMultiplier } from "../sim/essences.js";
import { mirageDefaultOn, mirageRoomConfig } from "../sim/mirage_skin.js";
import { rollSkillLevel, rollGemQuality } from "./loot_scaling.js";
import { planZones, hardBossZonesFor, isHardBossZone, isLoopEnd, startLoop, banOncePerLoopMods } from "./loop.js";
import { applyDejavu } from "./dejavu.js";
import { lucidNewRun, lucidOnEnterNode, lucidOnZoneAdvance, lucidPopulation, lucidRoomConfig, scalesKey } from "./lucid_run.js"; // 清醒夢（沒選時什麼都不改）
import { cursedEquipment } from "./curse_pool.js"; // 詛咒「失我」：建英雄時拿掉被動
import { limboRunOptions, limboNewRun, limboCostMult, limboHunterSpread, limboRoomConfig } from "./limbo.js"; // 靈薄獄（沒選時什麼都不改）

export const RUN_SCHEMA = 2;
export const ZONE_ID = "zone.duskhusk";
/** 舊存檔（沒有 zonePlan）的區域順序：區域資料 params.order。 */
export const zoneOrder = (content) => content.all("zone").filter((z) => z.params.order !== undefined && !(z.params.tier < 0)).sort((a, b) => a.params.order - b.params.order).map((z) => z.id);
export { planZones }; // 區域路線與週目：src/run/loop.js
/** 這一週目的區域路線：run.zonePlan（每週目換一份）；舊存檔沒有就用 params.order。 */
export const runZones = (content, run) => run.zonePlan ?? zoneOrder(content);
export const ACTIVE_SLOTS = ["q", "w", "e", "r"];

/**
 * 開新局。picks：{ q, r, identity } 各從角色的 slots 候選選一（規格：W、E 開局是空的）。
 * mirageSkin：幻膚（本作設計的整局選項；沒給就看難度，困難／夢魘開）。只有開的時候才寫進 run（舊存檔沒有這欄＝關）。
 * limbo：靈薄獄深度 1–6（src/run/limbo.js：難度換成 diffLimbo、不帶既視感、只留惡清醒夢且數量要等於深度）；沒給＝一般開局。
 */
export function newRun(content, opts) {
  const { seed, heroId, picks = {}, difficulty = "normal", stars = [], mirageSkin, dejavu = null, lucidDreams = [], limbo = 0 } = limboRunOptions(opts);
  const hero = content.get(heroId);
  const pick = (slot) => {
    const options = hero.slots[slot];
    const chosen = picks[slot] ?? options[0];
    if (!options.includes(chosen)) throw new Error(`角色 ${heroId} 的 ${slot} 槽沒有 ${chosen}`);
    return chosen;
  };
  const map = generateMap(hashSeed(`${seed}:world:0`), content.get(ZONE_ID), { difficulty, roomMods: roomModsFor(content, ZONE_ID, 0) });
  const start = 0; // 規格：起點恆為節點 0
  const run = {
    schema: RUN_SCHEMA,
    seed, difficulty, zoneId: ZONE_ID, zoneIndex: 0, heroId,
    loopIndex: 0, // 週目（0＝第 1 週目；src/run/loop.js）
    zonePlan: planZones(content, seed), // 這一週目經過的區域（每個 tier 抽一區）
    hardBossZones: hardBossZonesFor(seed, difficulty, 0, -1), // 首領用困難招式池的區域索引（規格 SelectHardVariantBossZones）
    stars: validStars(content, stars, heroId), // 星座（局外成長）：[{ id, level }]
    equipment: {
      slots: { q: null, w: null, e: null, r: null },
      gems: Object.fromEntries(ACTIVE_SLOTS.map((s) => [s, Array(SOCKETS_PER_SLOT).fill(null)])),
      identity: pick("identity"),
      movement: hero.refs.movement,
    },
    rng: { loot: snapshotRng(createRng(hashSeed(`${seed}:loot`))) },
    map,
    currentNode: start,
    visited: [start],
    cleared: [start],
    hp: hero.params.maxHp,
    level: 1, exp: 0, // 英雄等級與經驗（規格：擊殺給經驗，見 sim/progression.js）
    uidSeq: 1,
    items: {}, // nodeIndex → 地上物品 [{ uid, kind:"skill"|"essence", id, level|quality, x, y }]
    shrines: {}, // nodeIndex → { type:"skill"|"essence", x, y, used }
    rewardQueue: [], queueRefills: 0,
    held: null, // 拿在手上的物品
    dust: 0, // 夢塵
    gold: 0, // 金幣（規格：擊殺掉金幣；商人買賣）
    shops: {}, // nodeIndex → 商人貨架 [{ uid, kind, id, level|quality, price, sold }]
    phase: "map",
    roomEntry: null,
    stats: { rooms: 0, kills: 0, damageDealt: 0, damageTaken: 0, ticks: 0 },
    result: null,
  };
  run.equipment.slots.q = { uid: run.uidSeq++, id: pick("q"), level: 1 };
  run.equipment.slots.r = { uid: run.uidSeq++, id: pick("r"), level: 1 };
  startSkillStar(content, run); // 星座「宿慧之星」：開局多一個隨機記憶
  if (mirageSkin ?? mirageDefaultOn(difficulty)) run.mirageSkin = true; // 幻膚（src/sim/mirage_skin.js）
  run.hp = heroMaxHp(content, run); // 開局滿血（含星座的生命加成）
  starsOnNewRun(content, run); // 星座：起始金幣／夢塵等（src/run/star_effects.js）
  if (run.stars.length) run.hp = heroMaxHp(content, run); // 開局精華（金屬晶）會改最大生命：再算一次
  if (dejavu && applyDejavu(content, run, dejavu)) run.hp = heroMaxHp(content, run); // 既視感：大廳選的一件記憶／精華（src/run/dejavu.js；沒選就完全不動，回放不變）
  lucidNewRun(content, run, lucidDreams); // 清醒夢：大廳勾選的（src/run/lucid_run.js；沒選就不寫任何欄位，回放不變）
  limboNewRun(run, limbo); // 靈薄獄：深度（src/run/limbo.js；沒選就不寫欄位）
  return run;
}

/**
 * 宿慧之星（Se_Star_I_StartSkill）：開局抽一個隨機稀有度的隨機記憶（掉落亂數），等級＝星的值。
 * 規格是掉在英雄旁邊的地上；本作開局還沒有房間，直接照撿取規則放進空的技能槽（自己類型的槽 → Q→W→E→R 第一個空槽），都滿了拿在手上。
 */
function startSkillStar(content, run) {
  const level = starValue(content, run.stars, "startSkillLevel");
  if (!(level > 0)) return;
  const rng = restoreRng(run.rng.loot);
  const item = rollSkill(content, run, rng);
  run.rng.loot = snapshotRng(rng);
  const def = content.get(item.id);
  const slot = (ACTIVE_SLOTS.includes(def.slot) && !run.equipment.slots[def.slot] ? def.slot : null) ?? ACTIVE_SLOTS.find((x) => !run.equipment.slots[x]);
  const placed = { uid: run.uidSeq++, id: item.id, level };
  if (slot) run.equipment.slots[slot] = placed;
  else run.held = { kind: "skill", ...placed };
}

/** 只保留存在、等級合法、屬於這位角色（或通用）、且放得進這位角色格子（content/stars.js fitStars）的星座。 */
function validStars(content, stars, heroId) {
  const ok = (stars ?? []).filter(({ id, level }) => content.has(id) && content.get(id).kind === "star" && level >= 1 && level <= content.get(id).params.values.length);
  const placed = new Set(fitStars(content, heroId, ok.map((s) => s.id)).placed.map((p) => p.id));
  return ok.filter((s) => placed.has(s.id)).map(({ id, level }) => ({ id, level }));
}

export function heroMaxHp(content, run) {
  const def = content.get(run.heroId);
  const hp = statAtLevel(def.params, def.growth, run.level ?? 1).maxHp;
  // 星座（與 sim/stars.js 相同的套用順序；彈性星只在裝著指定技能時算）
  const skillIds = Object.values(run.equipment?.slots ?? {}).filter(Boolean).map((s) => s.id).concat(run.equipment?.identity ? [run.equipment.identity] : []);
  let max = starMaxHp(content, run.stars, hp, run.level ?? 1, run.heroId, skillIds, run.starState);
  // 混沌祭壇的生命、詛咒「腦霧」（與 sim/batches/roommods_more.js applyRunEffects 相同）
  max += run.permStats?.maxHp ?? 0; // 永久屬性（run_events.js）
  max *= gemMaxHpMultiplier(content, run.equipment, run.curses); // 引路針的詛咒、金屬晶（與 sim/hero.js 相同：在混沌的生命之前）
  max += run.chaos?.maxHp ?? 0;
  for (const c of run.curses ?? []) if (c.id === "brain_fog") max *= 1 - CURSES.brain_fog.hp[c.strength - 1] / 100;
  if (run.lucidState?.[scalesKey(run)]) max = Math.max(1, max - run.lucidState[scalesKey(run)]); // 清醒夢「魚鱗」（與 sim/lucid_dreams.js lucidOnHero 相同）
  return Math.round(max);
}

/** 傳給 createHero 的配裝（不含地上物品）。 */
export const heroSetupOf = (run, hp) => ({ knockedOut: !!run.knockedOut, heroId: run.heroId, equipment: cursedEquipment(run), hp, level: run.level ?? 1, exp: run.exp ?? 0, stars: run.stars ?? [], smallSoul: run.smallSoul ?? 0, runFx: runFxOf(run), permStats: run.permStats ?? null, itemState: run.itemState ?? null, gemState: run.gemState ?? null, starState: run.starState ?? null, healRaw: DIFFICULTIES[run.difficulty]?.healRaw ?? 1 }); // healRaw：難度的受治療倍率（規格 healRawMultiplier） // gemState：精華的跨房狀態（依 uid；御暴冠、虔信燈…） // starState：星座的跨房狀態（依星 id；凝神之星的衰減、不屈之星用過了沒…） // itemState：跨房的技能狀態（persistKeys） // permStats：永久屬性（獵首牙等，run_events.js） // runFx：混沌祭壇屬性與詛咒（session 建英雄後套用）

/** 走向下一個節點（進房前的安全節點）。 */
export function enterNode(content, run, nodeIndex, { direct = false } = {}) {
  if (run.phase !== "map") throw new Error(`現在不能選路（phase=${run.phase}）`);
  // direct：房間直接指定下一個節點（樞光庭：起點出口 → 節點 1、敲門 → 節點 2，規格 LoadNode；不經地圖、不檢查相鄰）
  const devTp = direct || run.devTeleport === nodeIndex || !!run.devFreeTravel; // 測試控制台的 tp／自由傳送（src/run/dev_tools.js）：不檢查相鄰
  delete run.devTeleport;
  if (!devTp && !isAdjacent(run.map, run.currentNode, nodeIndex)) throw new Error(`節點 ${nodeIndex} 不相鄰`);
  const firstVisit = !run.visited.includes(nodeIndex);
  // 規格旅行流程：獵人推進一回合、第一次抵達時抽房間、戰鬥房依曲線加小頭目
  const { hunted, huntLevel } = arriveAt(run.map, content.get(run.zoneId), nodeIndex, { firstVisit, spreadChance: DIFFICULTIES[run.difficulty]?.hunterSpread ?? 0.8, spreadMultiplier: limboHunterSpread(run), isMain: (id) => !!(content.has(id) && content.get(id).record?.isMain) });
  onArrive(content, run, run.map.nodes[nodeIndex], { firstVisit, hunted }); // 貪婪之壺的代價：下一個普通戰鬥房變成強敵試煉
  run.liftedCurses = [...(run.liftedCurses ?? []), ...progressCurses(run, "travel", firstVisit ? 1 : 0)]; // 詛咒：走過的房間數（規格 !isRevisit：回到走過的房間不算；session 顯示解除）
  run.currentNode = nodeIndex;
  run.visited.push(nodeIndex);
  run.phase = "room";
  banOncePerLoopMods(content, run, run.map.nodes[nodeIndex]); // 規格 spawnOncePerLoop：這種修飾器本週目之後的區域不再出現
  run.items[nodeIndex] = run.items[nodeIndex] ?? [];
  if (run.map.nodes[nodeIndex].type === "merchant" && !run.shops[nodeIndex] && !merchantFled(run.map.nodes[nodeIndex])) stockShop(content, run, nodeIndex);
  placeBackpack(content, run, nodeIndex); // 被獵人佔領的商人房：商人撤離，原地留下背包（src/run/hunted_room.js）
  // 商人身旁的貓（本作設計；規格 Shrine_LoopCat）：每次造訪可以摸一次（星座「貓之友」給金幣夢塵）
  if (run.map.nodes[nodeIndex].type === "merchant") {
    const altar = content.get(run.map.nodes[nodeIndex].roomId).params.altar;
    run.roomProps = run.roomProps ?? {};
    const props = (run.roomProps[nodeIndex] = run.roomProps[nodeIndex] ?? []);
    const cat = props.find((p) => p.kind === "cat");
    if (cat) cat.used = false; else props.push({ kind: "cat", x: altar.x + 2.4, y: altar.y + 0.8, used: false });
  }
  if (firstVisit) placeRoomProps(content, run, nodeIndex);
  lucidOnEnterNode(content, run, nodeIndex, firstVisit); // 清醒夢「宿命沼」：苦難之種、每房隨機詛咒；暫時詛咒到期（src/run/lucid_run.js）
  if (placeFixedProps(content, run, nodeIndex) && !run.shops[nodeIndex]) stockShop(content, run, nodeIndex); // 房間固定設施（樞光庭起點房）；有無人商店就開店
  for (const p of playerRuns(run)) gemsOnArrive(content, p, run.map.nodes[nodeIndex], { firstVisit, hunted }); // 精華：遠途籌、引路針任務與詛咒、料理鍋（src/run/gem_effects.js；多人：每位玩家的精華都算）
  for (const p of playerRuns(run)) starsOnArrive(content, p, run.map.nodes[nodeIndex], dropItem, isCoop(run)); // 星座「霜禮」：進區域時記下的寒冷記憶掉在出生點旁
  // clearedCount：本區已清節點數（不含起點），決定刷怪池的解鎖條件。visit：同一節點第幾次進入（房間種子用）
  const visit = run.visited.filter((v) => v === nodeIndex).length;
  run.roomEntry = { nodeIndex, roomSeed: hashSeed(`${run.seed}:room:${nodeIndex}:${visit}`), hp: run.hp, level: run.level, exp: run.exp, clearedCount: Math.max(0, run.cleared.length - 1), hunted, huntLevel };
  if (run.devFight) { run.roomEntry.devFight = run.devFight; delete run.devFight; } // 測試控制台 fight：記在這次進房（重打此房也一樣）
  return roomSetup(content, run);
}

/**
 * 這一區的起點房能不能進（節點是起點、有房間）。多人開局與換區後用（session.js）；單人不進起點房（從地圖節點 0 直接選路，單人基準不變）。
 */
export function hasStartRoom(content, run) {
  const node = run.map?.nodes?.[run.currentNode];
  return run.phase === "map" && node?.type === "start" && !!node.roomId && content.has(node.roomId) && !content.get(run.zoneId).params.world?.useSpecialGeneration;
}
/**
 * 多人：進這一區的起點房（規格：每一區從起點房開始，在出口選下一個房間）。不算一次旅行——獵人不推進、詛咒的步數不算、不抽房間修飾器；
 * 起點節點本來就算清過（run.cleared 有它），所以進去就是已清、出口開著。回傳房間設定（同 enterNode）。
 */
export function enterStartRoom(content, run) {
  if (!hasStartRoom(content, run)) throw new Error("這裡沒有起點房可以進");
  const nodeIndex = run.currentNode;
  run.phase = "room";
  run.items[nodeIndex] = run.items[nodeIndex] ?? [];
  run.roomEntry = { nodeIndex, roomSeed: hashSeed(`${run.seed}:room:${nodeIndex}:start:${run.loopIndex ?? 0}:${run.zoneIndex ?? 0}`), hp: run.hp, level: run.level, exp: run.exp, clearedCount: 0, hunted: false, huntLevel: run.map.hunter?.huntLevel ?? 0 };
  return roomSetup(content, run);
}

/** 由目前的 roomEntry 建出房間設定。已清的房間（重新整理後）不再刷怪。 */
export function roomSetup(content, run) {
  const entry = run.roomEntry;
  const node = run.map.nodes[entry.nodeIndex];
  const zone = content.get(run.zoneId);
  const zoneIndex = run.zoneIndex ?? 0;
  // 被獵人佔領：Hunted 修飾器（人口、獵人增益）與迎接波（含回訪）在 src/run/hunted_room.js withHunted；清過的房間回訪只有迎接波
  const alreadyCleared = run.cleared.includes(node.index);
  const encOpts = {
    nodeType: node.type, roomSeed: entry.roomSeed, clearedCount: entry.clearedCount ?? 0,
    difficulty: run.difficulty ?? "normal", zoneIndex, miniBoss: node.modifier === "miniBoss" && !run.cleared.includes(node.index),
    mods: node.mods ?? [], hardBoss: isHardBossZone(run), population: huntedPopulation(node, entry.huntLevel ?? 0) * lucidPopulation(run), // ×清醒夢「繁殖過盛」
    coopPlayers: run.players?.length ?? 1, // 多人：人數（波數與每波數量；單人 1＝不變）
    turnIndex: Math.max(1, run.visited.length - 1), // 本區第幾次房間旅行（規格 currentTurnIndex；人口回合曲線，src/run/encounters.js turnPopulation）
  };
  let encounter = alreadyCleared ? { kind: "none", scale: { hp: 1, damage: 1 } } : generateEncounter(content, zone, encOpts);
  // 原版房間：每個戰鬥區段一組波次（src/run/encounters.js withSectionWaves）
  if (!alreadyCleared) encounter = withSectionWaves(content, zone, encounter, encOpts, content.has(node.roomId) ? content.get(node.roomId).params.combatSections : 0);
  // 靛痕庭隱藏挑戰：祈願祠累計 5 次 → 首領房改為雙首領（先燧紋守者，半血時折鋒游衛進場）
  if (encounter.kind === "boss" && content.has("roommod.anitya") && zone.params.specName === "Zone_Ink" && (run.anityaPrayers ?? 0) >= content.get("roommod.anitya").params.prayersForChallenge) {
    encounter = { ...encounter, boss: "enemy.flintseal", dual: "enemy.foldedge" };
  }
  let roomId = node.roomId, nodeType = node.type === "merchant" ? "merchant" : node.type;
  // 特殊首領房（區域包 zone_special*：房間 params.specialBoss）：遭遇改成那個首領
  const special = content.has(roomId) ? content.get(roomId).params.specialBoss : null;
  if (special && encounter.kind === "boss") encounter = { ...encounter, boss: special };
  // 測試控制台 fight（src/run/dev_tools.js）：這次進的房間換成指定首領的房間與首領
  if (entry.devFight) {
    roomId = entry.devFight.roomId; nodeType = "boss";
    encounter = alreadyCleared ? encounter : { kind: "boss", boss: entry.devFight.boss, scale: generateEncounter(content, zone, { nodeType: "boss", roomSeed: entry.roomSeed, difficulty: run.difficulty ?? "normal", zoneIndex, hardBoss: isHardBossZone(run) }).scale, initialDelay: 0.5 };
  }
  if (encounter.kind === "waves") encounter = { ...encounter, huntLevel: run.map.hunter?.huntLevel ?? 0 }; // 伏擊的獵手加成
  if (!entry.devFight) encounter = withHunted(content, run, zone, node, entry, encounter, encOpts); // 獵人增益機率、迎接波
  return {
    content,
    roomId,
    roomSeed: entry.roomSeed,
    nodeType,
    depth: 1,
    alreadyCleared,
    encounter,
    mods: node.mods ?? [], // 房間修飾器（房內效果：道具、光環、英雄加成）
    mirage: alreadyCleared ? null : mirageRoomConfig(content, run, node, entry), // 幻膚：機率與這一區的池（沒開＝null）
    lucid: lucidRoomConfig(content, run, node, alreadyCleared), // 清醒夢（沒選＝null；src/run/lucid_run.js）
    limbo: limboRoomConfig(run), // 靈薄獄（沒選＝null；src/run/limbo.js → src/sim/limbo.js）
    props: run.roomProps?.[node.index] ?? [],
    // 遭遇中重開：從進房時的生命、等級、經驗重來；已清的房間用目前的值
    heroSetup: alreadyCleared ? heroSetupOf(run, run.hp) : { ...heroSetupOf(run, entry.hp), level: entry.level ?? run.level, exp: entry.exp ?? run.exp },
  };
}

/**
 * 清房（戰鬥房）：記錄統計、從祭壇佇列取一格（規格：首次 [技能,技能,無,無]、之後 [技能,精華,無,無]，房間 RNG 洗牌）。
 * altar：祭壇位置（房間資料）。
 */
export function onRoomCleared(content, run, summary, altar) {
  if (run.phase !== "room") return;
  const node = run.map.nodes[run.currentNode];
  const reclear = run.cleared.includes(node.index); // 被獵人佔領的房間再清一次：只拿經驗與金幣，不再出祭壇
  if (reclear && !run.roomEntry?.hunted) return;
  if (reclear) { mergeStats(run, summary); takeHeroState(run, summary); run.dust += dustIncome(content, run, summary.dustGained ?? 0, "room"); run.gold += summary.goldGained ?? 0; applyClearGains(content, run, summary, altar); run.roomEntry.hunted = false; return; }
  mergeStats(run, summary);
  applyClearGains(content, run, summary, altar); // 精華：食材、品質變化（血契珀、引路針）、引路針任務的獎賞（src/run/gem_effects.js）
  takeHeroState(run, summary);
  run.dust += dustIncome(content, run, summary.dustGained ?? 0, "room"); // 星座：擊殺得到的夢塵（夢塵癮另加）
  run.gold += summary.goldGained ?? 0; // 擊殺金幣（含金礦石）
  for (const i of summary.propsBroken ?? []) if (run.roomProps?.[node.index]?.[i]) run.roomProps[node.index][i].used = true;
  run.cleared.push(node.index);
  run.liftedCurses = [...(run.liftedCurses ?? []), ...progressCurses(run, "kills", (summary.kills ?? 0) + (node.type === "boss" ? 9 : 0))]; // 詛咒：擊殺數（規格 CurseStatusEffect.OnKill：首領算 10 個）
  if (node.type === "boss") {
    for (const p of playerRuns(run)) starsOnBossKill(content, p, 0); // 星座「知識之書」（Bismuth）、白金戰利；多人：每位玩家的星座都算
    for (const p of playerRuns(run)) firstBossGems(content, p, altar); // 星座「遺寶之星」：第一個首領多掉普通精華
    const order = runZones(content, run);
    const next = order[order.indexOf(run.zoneId) + 1];
    const dream = next ? null : dreamZoneFor(content, run);
    if (!next && !dream && !isLoopEnd(content, run, order)) return concludeRun(content, run, "victory"); // 路線提早結束（測試只打暮穗林）
    run.zoneCleared = true; // 首領倒下：出口通往下一區（session 走出出口時呼叫 advanceZone）
    // 週目最後一區（tier 3）的首領：一般出口＝下一週目（advanceZone → startLoop）、出口旁多一道「初始之夢」裂隙＝前往樞光庭（enterDreamZone）。位置由 session 放（要讀房間格子）
    if (dream) run.dreamRift = { node: node.index, zoneId: dream };
    // 首領靈魂祭壇（規格 BOSS_SOUL.md）：升級一件配裝＋金幣夢塵，機率掉首領專屬記憶
    run.shrines[node.index] = { type: "bossSoul", x: altar.x, y: altar.y, used: false, bossDrop: content.get(run.zoneId).params.bossDrop ?? null };
    return;
  }
  if (node.type !== "combat") return;
  if (node.roomId && content.has(node.roomId) && content.get(node.roomId).params.disableRewards) return; // 規格 disableRewards（樞光庭門廊 room.0055）：不出祭壇、不消耗佇列
  if (!run.rewardQueue.length) {
    const rng = createRng(hashSeed(`${run.roomEntry.roomSeed}:queue`));
    run.rewardQueue = shuffle(rng, run.queueRefills === 0 ? ["skill", "skill", "none", "none"] : ["skill", "essence", "none", "none"]);
    run.queueRefills++;
  }
  const mods = node.mods ?? [];
  onModRoomCleared(content, run, node, summary); // 伏擊 → 混沌祭壇、遙憶 → 腐化的混沌祭壇（src/run/room_props.js）
  if (mods.includes("roommod.gold_everywhere")) { run.rewardQueue.unshift(...[]); return; } // 規格：遍地黃金停用一般祭壇（不消耗佇列）
  if (regularRewardsDisabled(mods)) return; // 規格 DisableRegularRewards：憎恨、末日之口、純夢、遙憶、伏擊（不消耗佇列）
  if (mods.includes("roommod.harder_fight")) {
    // 規格：艱難戰鬥必給高稀有度獎勵（不消耗一般佇列），記憶等級＋1、精華品質＋50
    const p = content.get("roommod.harder_fight").params;
    const rng = createRng(hashSeed(`${run.roomEntry.roomSeed}:high`));
    run.shrines[node.index] = { type: nextFloat(rng) < 0.5 ? "skill" : "essence", x: altar.x, y: altar.y, used: false, bonusLevel: p.skillBonusLevel, bonusQuality: p.essenceBonusQuality, high: true };
    return;
  }
  const type = run.rewardQueue.shift();
  if (type !== "none") run.shrines[node.index] = { type, x: altar.x, y: altar.y, used: false };
}

/** 位置量化到 1/16 格：存檔不受不同 JS 引擎浮點誤差影響（Node 與瀏覽器的三角函數可能差 1 ulp）。 */
const q16 = (v) => Math.round(v * 16) / 16;

/** 掉落一個物品到目前房間的地上。 */
export function dropItem(run, item, x, y) {
  const list = (run.items[run.currentNode] = run.items[run.currentNode] ?? []);
  const placed = { ...item, uid: item.uid ?? run.uidSeq++, x: q16(x), y: q16(y) };
  list.push(placed);
  return placed;
}

/**
 * 遺寶之星（Se_Star_I_FirstBossGemDrop）：第一次打倒首領時，在首領獎勵位置掉 v 顆品質 quality（10）的「普通」精華（掉落亂數）；之後就沒有了（run.firstBossGemDone）。
 * 多人：每位有這顆星的玩家各自掉、保留給他（claim）。
 */
function firstBossGems(content, run, at) {
  const n = Math.round(starValue(content, run.stars, "firstBossGems"));
  if (!(n > 0) || run.firstBossGemDone) return;
  run.firstBossGemDone = true;
  const quality = Math.round(starValue(content, run.stars, "firstBossGemQuality")) || 10;
  const rng = restoreRng(run.rng.loot);
  for (let i = 0; i < n; i++) {
    const def = pickByRarity(rng, "common", (r) => content.all("essence").filter((d) => !d.excludeFromPool && (d.rarity ?? "common") === r));
    if (!def) break;
    const item = dropItem(run, { kind: "essence", id: def.id, quality }, at.x - 1.2 + i * 1.2, at.y + 2.4);
    if (run.playerId !== undefined && isCoop(run)) item.claim = run.playerId;
  }
  run.rng.loot = snapshotRng(rng);
}

/**
 * 掉落稀有度（規格 LootManager.json：一個亂數、累積門檻嚴格小於；High 表給高稀有祭壇、小頭目、商人的稀有格）。
 * 獨特（unique）不在一般掉落（機率 0，只從特殊來源）。
 */
export const LOOT_RARITY = {
  skill: { normal: { legendary: 0.0125, epic: 0.135, rare: 0.3 }, high: { legendary: 0.075, epic: 0.35, rare: 0.575 } },
  essence: { normal: { legendary: 0.015, epic: 0.135, rare: 0.3 }, high: { legendary: 0.075, epic: 0.35, rare: 0.575 } },
};
const RARITY_ORDER = ["common", "rare", "epic", "legendary"];
function selectRarity(rng, t) {
  const r = nextFloat(rng);
  if (r < t.legendary) return "legendary";
  if (r < t.legendary + t.epic) return "epic";
  if (r < t.legendary + t.epic + t.rare) return "rare";
  return "common";
}
/** 從某稀有度的池抽一個；空池就往低稀有度找（假設：規格空池沒有回退，本作避免出錯）。 */
function pickByRarity(rng, rarity, poolOf) {
  for (let i = RARITY_ORDER.indexOf(rarity); i >= 0; i--) { const pool = poolOf(RARITY_ORDER[i]); if (pool.length) return pool[int(rng, pool.length)]; }
  for (const r of RARITY_ORDER) { const pool = poolOf(r); if (pool.length) return pool[int(rng, pool.length)]; }
  return null;
}

/** 抽一個技能（記憶）：依稀有度表抽；角色專屬記憶不進掉落池（規格；2026-12-01 使用者確認，原本本作讓自己角色的專屬候選能掉）；不出現已裝備的。等級看區域索引。 */
export function rollSkill(content, run, rng, high = false) {
  const equipped = new Set(ACTIVE_SLOTS.map((s) => run.equipment.slots[s]?.id).filter(Boolean));
  const rarity = selectRarity(rng, LOOT_RARITY.skill[high ? "high" : "normal"]);
  const def = pickByRarity(rng, rarity, (r) => content.all("skill").filter((d) => !equipped.has(d.id) && !d.excludeFromPool && d.slot === "any" && (d.rarity ?? "common") === r));
  // 等級隨區域索引成長（規格 SelectSkillLevel，src/run/loot_scaling.js）
  return { kind: "skill", id: def.id, level: rollSkillLevel(rng, RARITY_ORDER.includes(def.rarity) ? def.rarity : "common", run.zoneIndex ?? 0) };
}

/** 抽一個精華：依稀有度表（指定最低稀有度時用 High 表、不低於該稀有度）＋規格品質範圍。 */
export function rollEssence(content, run, rng, minRarity = "common") {
  const high = minRarity !== "common";
  let rarity = selectRarity(rng, LOOT_RARITY.essence[high ? "high" : "normal"]);
  if (RARITY_ORDER.indexOf(rarity) < RARITY_ORDER.indexOf(minRarity)) rarity = minRarity;
  const def = pickByRarity(rng, rarity, (r) => content.all("essence").filter((d) => !d.excludeFromPool && d.rarity === r)); // excludeFromPool：規格不掉落
  // 品質隨區域索引成長（規格 SelectGemQuality：區域 0 就是 ESSENCE_QUALITY 的範圍，src/run/loot_scaling.js）
  return { kind: "essence", id: def.id, quality: rollGemQuality(rng, def.rarity ?? "common", run.zoneIndex ?? 0) };
}

/** 使用祭壇（F）：標記已用並在旁邊掉出一個物品。 */
export function useShrine(content, run, nodeIndex, target = null) {
  const shrine = run.shrines[nodeIndex];
  if (!shrine || shrine.used || nodeIndex !== run.currentNode) return { ok: false, reason: "no-shrine" };
  shrine.used = true;
  if (shrine.type === "bossSoul") return useBossSoul(content, run, shrine, target);
  const rng = restoreRng(run.rng.loot);
  const item = shrine.item ? { ...shrine.item } // 固定掉落（教學祭壇，src/run/tutorial_lessons.js；不抽亂數）
    : shrine.type === "skill" ? rollSkill(content, run, rng, !!shrine.high) : rollEssence(content, run, shrine.high ? rng : rng, shrine.high ? "rare" : "common");
  if (item.kind === "skill") item.level += shrine.bonusLevel ?? 0;
  else item.quality += shrine.bonusQuality ?? 0;
  run.rng.loot = snapshotRng(rng);
  const placed = dropItem(run, item, shrine.x, shrine.y + 1.4);
  // 星座「祭壇多掉」：機率多掉一個同類物品
  const extraChance = starValue(content, run.stars, "shrineExtraChance");
  if (extraChance > 0 && nextFloat(rng) < extraChance) dropItem(run, shrine.type === "skill" ? rollSkill(content, run, rng, !!shrine.high) : rollEssence(content, run, rng, shrine.high ? "rare" : "common"), shrine.x + 1.2, shrine.y + 1.4); // 跟主要那件同一個稀有度表
  run.rng.loot = snapshotRng(rng);
  return { ok: true, item: placed };
}

/**
 * 首領靈魂祭壇（規格 BOSS_SOUL.md）：升級一件配裝（精華依品質加權抽一顆品質 +80；沒有精華就依等級加權抽一個記憶 +1 級），
 * 再給金幣與夢塵（規格區域曲線＋隨機取整，見 useBossSoul），最後依機率（一般首領 0.1）掉首領專屬記憶。
 * 規格是玩家選要升級哪件；本作簡化為加權隨機（假設）。
 */
/**
 * 首領之魂（規格 Shrine_BossSoul：EditSkillShrine＋Ai_RandomGemUpgrade addedLevel 1／addedQuality 80）：
 * 玩家在編輯面板選一個記憶或精華升級（target：{ kind:"skill", slot } | { kind:"essence", slot, index }）；
 * 沒給 target（機器人、回放、沒有配裝）＝舊的加權隨機。之後照常給金幣、夢塵與首領專屬掉落。
 */
function useBossSoul(content, run, shrine, target = null) {
  const rng = restoreRng(run.rng.loot);
  const upgraded = soulUpgrade(run, rng, target);
  const { gold, dust: soulDust } = soulRewards(run, rng);
  const dust = dustIncome(content, run, soulDust, "soul");
  run.gold += gold; run.dust += dust;
  const item = soulDrop(content, run, shrine, rng);
  run.rng.loot = snapshotRng(rng);
  return { ok: true, item, upgraded, gold, dust, bossSoul: true };
}
/** 首領之魂的升級：玩家選的那一件（target）；沒選＝精華依品質加權抽一顆品質 +80，沒有精華就依等級加權抽一個記憶 +1 級。run＝要升級的那位玩家。 */
function soulUpgrade(run, rng, target) {
  const gems = ACTIVE_SLOTS.flatMap((slot) => run.equipment.gems[slot].map((g, i) => (g ? { slot, i, w: Math.max(1, g.quality) } : null))).filter(Boolean);
  const skills = ACTIVE_SLOTS.map((slot) => (run.equipment.slots[slot] ? { slot, w: Math.max(1, run.equipment.slots[slot].level ?? 1) } : null)).filter(Boolean);
  const pickW = (list) => { let r = nextFloat(rng) * list.reduce((a, b) => a + b.w, 0); for (const x of list) { r -= x.w; if (r < 0) return x; } return list[0]; };
  // 被動也可以選（規格 Shrine_BossSoul：Identity 也是升級目標）；沒選目標的隨機升級照舊只抽 Q／W／E／R 與精華
  const chosen = target?.kind === "skill" ? (target.slot === "identity" ? identityEntry(run.equipment) : run.equipment.slots[target.slot]) : target?.kind === "essence" ? run.equipment.gems[target.slot]?.[target.index] : null;
  if (chosen && target.kind === "skill") { chosen.level = (chosen.level ?? 1) + 1; return { kind: "skill", id: chosen.id, amount: 1 }; }
  if (chosen) { chosen.quality += 80; return { kind: "essence", id: chosen.id, amount: 80 }; }
  if (gems.length) { const g = pickW(gems); run.equipment.gems[g.slot][g.i].quality += 80; return { kind: "essence", id: run.equipment.gems[g.slot][g.i].id, amount: 80 }; }
  if (skills.length) { const k = pickW(skills); run.equipment.slots[k.slot].level = (run.equipment.slots[k.slot].level ?? 1) + 1; return { kind: "skill", id: run.equipment.slots[k.slot].id, amount: 1 }; }
  return null;
}
/**
 * 首領之魂爆發的金幣與夢塵。規格 Shrine_BossSoul.Explode：金幣 RandomRoundToInt(Range(20+20z, 30+20z))、夢塵 RandomRoundToInt(Range(30+15z, 40+15z))
 * （ges.bossRewardsGold／DreamDustMin／Max；DropGold 直接給這個數，不再乘經濟倍率）。
 */
function soulRewards(run, rng) {
  const z = run.zoneIndex ?? 0;
  const gold = randomRound(rng, range(rng, 20 + 20 * z, 30 + 20 * z));
  const dust = randomRound(rng, range(rng, 30 + 15 * z, 40 + 15 * z));
  return { gold, dust };
}
/** 首領專屬掉落（一般首領機率 0.1）：抽中就掉在祭壇旁。沒抽中＝null。 */
function soulDrop(content, run, shrine, rng) {
  if (!(shrine.bossDrop && content.has(shrine.bossDrop.id) && nextFloat(rng) <= shrine.bossDrop.chance)) return null;
  const def = content.get(shrine.bossDrop.id), z = run.zoneIndex ?? 0; // 首領專屬掉落可以是記憶或精華（礦潮穴首領掉魂燈精華）
  // 規格：記憶走 SelectSkillAndLevel（該稀有度的等級）、精華走 SelectGemQuality（src/run/loot_scaling.js）；資料的 quality 欄位不再使用
  const rarity = rarityOf(def);
  return dropItem(run, def.kind === "essence" ? { kind: "essence", id: def.id, quality: rollGemQuality(rng, rarity, z) } : { kind: "skill", id: def.id, level: rollSkillLevel(rng, rarity, z) }, shrine.x, shrine.y + 1.4);
}

// ── 多人的首領之魂（規格 BOSS_SOUL.md「互動與完成」、COOP_RULES 第 4 節）：每位英雄各升級一次（shrine.usedBy 記玩家 id），
//    全部還能作戰的英雄都用過才爆發一次：金幣夢塵每人一份、首領專屬掉落每人各抽一次。單人走上面的 useBossSoul（一次做完，亂數順序不變）。

/** 這位玩家（player＝他的視角）用首領之魂升級一件配裝。每人一次。 */
export function bossSoulUse(content, player, nodeIndex, target = null) {
  const shrine = player.shrines[nodeIndex];
  if (!shrine || shrine.type !== "bossSoul" || shrine.used || nodeIndex !== player.currentNode) return { ok: false, reason: "no-shrine" };
  shrine.usedBy = shrine.usedBy ?? [];
  if (shrine.usedBy.includes(player.playerId)) return { ok: false, reason: "used" };
  const rng = restoreRng(player.rng.loot);
  const upgraded = soulUpgrade(player, rng, target);
  player.rng.loot = snapshotRng(rng);
  shrine.usedBy.push(player.playerId);
  return { ok: true, upgraded, bossSoul: true };
}
/** 爆發（只會成功一次）：金幣與夢塵抽一次、給 players 裡的每一位；首領專屬掉落每位各抽一次，抽中的掉在祭壇旁並保留給他。回傳 { ok, gold, dust, items }。 */
export function bossSoulBurst(content, players, nodeIndex) {
  const first = players[0], shrine = first?.shrines[nodeIndex];
  if (!shrine || shrine.type !== "bossSoul" || shrine.used) return { ok: false, reason: "no-shrine" };
  shrine.used = true;
  const rng = restoreRng(first.rng.loot);
  const { gold, dust } = soulRewards(first, rng);
  const items = [];
  for (const player of players) {
    player.gold += gold; player.dust += dustIncome(content, player, dust, "soul"); // 夢塵癮看每位玩家自己的星座
    const item = soulDrop(content, player, shrine, rng);
    if (item) { item.claim = player.playerId; items.push(item); }
  }
  first.rng.loot = snapshotRng(rng);
  return { ok: true, gold, dust, items };
}

/** 小頭目掉落（規格：混沌獎勵；本作假設：稀有以上精華）。 */
export function dropMiniBossReward(content, run, x, y) {
  // 規格 RoomMonsters.cs：小頭目倒下 → DropChaosReward(isHighQuality:false)＝混沌漩渦（3 選 1 屬性，src/run/room_props.js addChaosChoices）
  // 本作假設：規格是死亡 1.5 秒後出現；本作照「清房前不改存檔」的規則，清房後才出現（遭遇中重打才會跟原本一致）
  const k = run.uidSeq;
  const group = addChaosChoices(content, run, run.currentNode, { x, y }, { high: false });
  if (doubleChaos(content, run, run.currentNode, k)) addChaosChoices(content, run, run.currentNode, { x, y: y + 2.6 }); // 星座「太初之星」：多一座
  for (const p of playerRuns(run)) starsOnBossKill(content, p, k); // 星座「知識之書」：小頭目也算首領（規格 IsAnyBoss）；多人：每位玩家的星座都算
  // 星座「小頭目掉精華」：機率多掉一顆精華
  let item = null;
  const extra = starValue(content, run.stars, "miniBossGemChance");
  if (extra > 0) {
    const rng = restoreRng(run.rng.loot);
    if (nextFloat(rng) < extra) item = dropItem(run, rollEssence(content, run, rng), x + 1.5, y + 1.5);
    run.rng.loot = snapshotRng(rng);
  }
  run.uidSeq++;
  return { group, item };
}

/** 第一次抵達時擺房間修飾器的道具（金礦石、指引祭壇、升級之井）。位置在 world 建立時再推出障礙物。 */
function placeRoomProps(content, run, nodeIndex) {
  const node = run.map.nodes[nodeIndex];
  const mods = node.mods ?? [];
  run.roomProps = run.roomProps ?? {};
  if (!mods.length || node.type !== "combat") { // 沒有修飾器：只放預設礦石（夢塵石、金礦石；src/run/room_stones.js）
    if (node.type !== "combat" && node.type !== "start") return;
    const props = run.roomProps[nodeIndex] ?? [];
    if (placeStones(content, run, node, nodeIndex, props)) run.roomProps[nodeIndex] = props;
    return;
  }
  const room = content.get(node.roomId).params;
  const rng = createRng(hashSeed(`${run.seed}:props:${nodeIndex}`));
  const props = [];
  // 位置：原版房間＝戰鬥區段的可走格，離出口／入口 ≥ 4.5、祭壇 ≥ 3.5、其他道具 ≥ 2.5（src/sim/prop_spots.js；審查 B1／O1）；舊矩形房照比例
  const spot = (i, n) => {
    const at = pickPropSpot(room, rng, { props });
    if (at) return at;
    let p = null;
    for (let tries = 0; tries < 10; tries++) {
      p = { x: Math.round((room.w * (0.25 + 0.5 * ((i + 0.5) / n)) + range(rng, -2, 2)) * 16) / 16, y: Math.round((room.h * range(rng, 0.25, 0.7)) * 16) / 16 };
      if (Math.hypot(p.x - room.altar.x, p.y - room.altar.y) >= 3.5 && props.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 2.5)) break;
    }
    return p;
  };
  for (const id of mods) {
    const p = content.get(id).params;
    if (id === "roommod.gold_everywhere") {
      const n = p.stones[0] + int(rng, p.stones[1] - p.stones[0] + 1);
      for (let i = 0; i < n; i++) props.push({ kind: "goldStone", ...spot(i, n), hits: p.stoneHits, gold: p.stoneGold, used: false });
    }
    if (id === "roommod.spawn_guidance" || id === "roommod.lingering_guidance") props.push({ kind: "guidance", ...spot(0, 1), cost: p.cost, healRatio: p.healRatio, used: false });
    if (id === "roommod.spawn_well") props.push({ kind: "well", ...spot(1, 2), used: false });
    // 靛痕庭：祈願祠（全區累計祈禱 5 次 → 首領房改為雙首領）、小魂祠（得到一層小魂）
    if (id === "roommod.anitya" && (run.anityaPrayers ?? 0) < p.prayersForChallenge) props.push({ kind: "anitya", ...spot(0, 1), used: false });
    if (id === "roommod.small_soul") props.push({ kind: "smallSoul", ...spot(1, 2), used: false });
  }
  placeMoreProps(content, run, node, rng, spot, props); // 其餘修飾器的道具（src/run/room_props.js）
  if (!regularRewardsDisabled(mods)) placeStones(content, run, node, nodeIndex, props); // 預設礦石（規格 defaultProps；一般獎勵被關掉的修飾器房不放）
  run.roomProps[nodeIndex] = props;
}

/** 指引祭壇：付金幣回復最大生命的一定比例（每座一次）。回傳回復量，由 session 套到英雄。 */
export function useGuidance(content, run, index, maxHp) {
  const prop = run.roomProps?.[run.currentNode]?.[index];
  if (!prop || prop.kind !== "guidance" || prop.used) return { ok: false };
  const cost = guidanceCost(content, run, prop.cost); // 星座：指引祭壇折扣
  if (run.gold < cost) return { ok: false, reason: "gold" };
  run.gold -= cost;
  prop.used = true;
  starsOnGuidance(content, run, prop); // 星座：指引增生（最大生命；受祝福的祭壇加更多）
  return { ok: true, heal: maxHp * prop.healRatio };
}

/** 摸貓（本作設計）：每次造訪一次；星座「貓之友」（catPet）給金幣與夢塵。 */
export function petCat(content, run, index) {
  const prop = run.roomProps?.[run.currentNode]?.[index];
  if (!prop || prop.kind !== "cat" || prop.used) return { ok: false };
  prop.used = true;
  const v = starValue(content, run.stars, "catPet");
  if (v > 0) { run.gold += v; run.dust += v; }
  return { ok: true, gained: v };
}

/** 祈願祠（規格 Shrine_Anitya）：祈禱一次；累計到 5 次回傳 challenge（隱藏挑戰：雙首領）。 */
export function prayAnitya(content, run, index) {
  const prop = run.roomProps?.[run.currentNode]?.[index];
  if (!prop || prop.kind !== "anitya" || prop.used) return { ok: false };
  prop.used = true;
  const need = content.get("roommod.anitya").params.prayersForChallenge;
  run.anityaPrayers = Math.min(need, (run.anityaPrayers ?? 0) + 1);
  return { ok: true, count: run.anityaPrayers, need, challenge: run.anityaPrayers >= need };
}

/** 小魂祠（規格 Shrine_SmallSoul）：小魂 +1 層（最多 10，離開靛痕庭清除）。 */
export function absorbSmallSoul(content, run, index) {
  const prop = run.roomProps?.[run.currentNode]?.[index];
  if (!prop || prop.kind !== "smallSoul" || prop.used) return { ok: false };
  prop.used = true;
  run.smallSoul = Math.min(content.get("roommod.small_soul").params.maxStacks, (run.smallSoul ?? 0) + 1);
  return { ok: true, stacks: run.smallSoul };
}

/** 用升級之井升級過的物品，拆解時額外退還投入夢塵的 50%（本作設計，2026-11-30 使用者要求；不吃星座的拆解加成）。 */
export const WELL_REFUND = 0.5;
export const wellRefund = (item) => Math.floor((item?.wellDust ?? 0) * WELL_REFUND);
const keepWell = (item) => (item.wellDust ? { wellDust: item.wellDust } : {}); // 技能放進槽時保留投入夢塵的紀錄

/** 升級之井（規格 Shrine_UpgradeWell）：記憶 +1 級（30+10×等級 夢塵）、精華品質 +50（35+0.1×品質 夢塵）。 */
export function upgradeCost(content, entry, ctx = EDIT_CONTEXT) {
  // 站在末日之口／昇華祭壇／命運祭壇旁：編輯面板的「升級」顯示那座祭壇的價格（room_props.js）
  if (ctx?.prop && ctx.prop.kind !== "well") return editShrineCost(content, ctx.prop, entry) ?? "—";
  const p = content.get("roommod.spawn_well").params;
  return entry.kind === "skill" ? p.skillCostBase + p.skillCostPerLevel * (entry.level ?? 1) : Math.max(1, Math.round(p.gemCostBase + p.gemCostPerQuality * entry.quality));
}
export function upgradeItem(content, run, target) {
  const eq = run.equipment;
  if (target.kind === "skill" && target.slot === "identity") return upgradeIdentity(content, run);
  const entry = target.kind === "skill" ? eq.slots[target.slot] : eq.gems[target.slot]?.[target.index];
  if (!entry) return { ok: false };
  const cost = upgradeCost(content, { kind: target.kind, ...entry }, null); // 升級之井的價格（不看編輯面板的顯示用祭壇）
  if (run.dust < cost) return { ok: false, reason: "dust" };
  run.dust -= cost;
  entry.wellDust = (entry.wellDust ?? 0) + cost; // 記下投入的夢塵：拆解時多退一半（wellRefund，2026-11-30 使用者）
  if (target.kind === "skill") entry.level = (entry.level ?? 1) + 1;
  else entry.quality += content.get("roommod.spawn_well").params.gemAddedQuality;
  return { ok: true, cost };
}

/** 被動的等級（equipment.identityLevel；舊存檔沒有＝1）。 */
export const identityLevel = (eq) => eq?.identityLevel ?? 1;
/** 被動當成一件「記憶」的樣子給升級類祭壇用（讀寫 level＝equipment.identityLevel）；沒有被動＝null。target：{ kind:"skill", slot:"identity" }。 */
export function identityEntry(eq) {
  if (!eq?.identity) return null;
  return { id: eq.identity, identity: true, get level() { return identityLevel(eq); }, set level(v) { eq.identityLevel = v; } };
}
/**
 * 升級之井升級被動（規格：Identity 也是 SkillTrigger，isLevelUpEnabled 預設開；使用者 2026-12-03「角色初始的被動技應該也是能升級的」）。
 * 價格同記憶（30＋10×等級 夢塵）。被動不能拆解，所以不記 wellDust。
 */
function upgradeIdentity(content, run) {
  const eq = run.equipment;
  if (!eq.identity) return { ok: false };
  const cost = upgradeCost(content, { kind: "skill", id: eq.identity, level: identityLevel(eq) }, null);
  if (run.dust < cost) return { ok: false, reason: "dust" };
  run.dust -= cost;
  eq.identityLevel = identityLevel(eq) + 1;
  return { ok: true, cost };
}

/** 物品的價值（金幣；規格：常見技能 115、常見精華 85；其他稀有度的倍率為假設）。賣給商人得 0.7 倍。 */
const RARITY_VALUE = { common: 1, rare: 1.6, epic: 2.2, legendary: 3 };
// 角色專屬（character）、被動（identity）、獨特（unique）：照規格 GSS-Default skillValue／gemValue 對常見的比例（技能 160／160／225 ÷ 115、精華 120／120／200 ÷ 85）
const SPEC_VALUE = { skill: { common: 115, character: 160, identity: 160, unique: 225 }, essence: { common: 85, character: 120, identity: 120, unique: 200 } };
export function itemValue(content, item) {
  const def = content.get(item.id);
  const base = item.kind === "skill" ? 115 : 85 + 0.3 * Math.max(0, (item.quality ?? 30) - 30);
  const rarity = rarityOf(def), spec = SPEC_VALUE[item.kind === "skill" ? "skill" : "essence"];
  return Math.round(base * (RARITY_VALUE[rarity] ?? (spec[rarity] ? spec[rarity] / spec.common : 1)));
}
/** 精華資料可以帶 sellGold（贈禮花、金屬晶的固定售價，規格 sellGoldOverride）。 */
export const sellValue = (content, item) => (typeof item.sellGold === "number" ? item.sellGold : Math.round(itemValue(content, item) * 0.7));

/**
 * 第一次抵達商人時進貨（規格 PropEnt_Merchant_Jonas：skillTypeCount 3、gemTypeCount 3，稀有度照一般掉落；
 * 星座每多 1 件「加貨」＝記憶、精華各 +1）。順序：記憶在前、精華在後（攤位排法 shop_stands.js 依種類分兩排）。
 */
export const SHOP_BASE = { skill: 3, essence: 3 };
function stockShop(content, run, nodeIndex) {
  const rng = restoreRng(run.rng.loot);
  // 星座：魅商之星（最高等級 100%）、挑剔客各 +2 件（記憶與精華各一）；沒有相關星座時不擲亂數
  const extra = Math.floor(shopExtraCount(content, run, nodeIndex) / 2);
  const skills = Array.from({ length: SHOP_BASE.skill + extra }, () => rollSkill(content, run, rng));
  const goods = [...skills, ...Array.from({ length: SHOP_BASE.essence + extra }, () => rollEssence(content, run, rng))];
  run.rng.loot = snapshotRng(rng);
  run.shops[nodeIndex] = goods.map((g) => ({ ...g, uid: run.uidSeq++, price: Math.round(itemValue(content, g) * shopPriceMultiplier(content, run, g, nodeIndex) * limboCostMult(run)), sold: false }));
}

/** 這個節點有店可以進貨嗎：商人房（沒被獵人趕走），或房間固定設施有無人商店（樞光庭起點房）。 */
function shopHere(content, run, nodeIndex) {
  const node = run.map.nodes[nodeIndex];
  if (node.type === "merchant") return !merchantFled(node);
  return !!(node.roomId && content.has(node.roomId) && content.get(node.roomId).params.fixedProps?.some((f) => f.kind === "unmannedMerchant"));
}
/**
 * 多人：這位玩家自己的貨架（規格：一般商人的商品逐玩家抽取；A 買掉或刷新自己的不影響 B）。
 * enterNode 由第一位玩家的視角進房並進他的貨（亂數順序跟單人一樣），之後 session 用其他每位玩家的視角各呼叫一次這個。已經有貨（回訪）就不重抽。
 */
export function stockShopFor(content, run, nodeIndex) {
  if (shopHere(content, run, nodeIndex) && !run.shops[nodeIndex]) stockShop(content, run, nodeIndex);
}

/**
 * 用 1 枚白金幣刷新商人貨架（星座「白金之星」「白金戰利」，規格 Platinum Coin 刷新喬納斯的商品）：還沒賣出的每一格換成同類的新貨（價格重算）。
 * 本作設計：在商人旁按 F（手上沒東西時）使用。
 */
export function refreshShop(content, run) {
  const goods = run.shops[run.currentNode];
  if (!goods || run.map.nodes[run.currentNode].type !== "merchant") return { ok: false, reason: "noShop" };
  if (!((run.platinum ?? 0) > 0)) return { ok: false, reason: "platinum" };
  const rng = restoreRng(run.rng.loot);
  for (let i = 0; i < goods.length; i++) {
    if (goods[i].sold) continue;
    const g = goods[i].kind === "skill" ? rollSkill(content, run, rng) : rollEssence(content, run, rng);
    goods[i] = { ...g, uid: run.uidSeq++, price: Math.round(itemValue(content, g) * shopPriceMultiplier(content, run, g, run.currentNode) * limboCostMult(run)), sold: false };
  }
  run.rng.loot = snapshotRng(rng);
  run.platinum--;
  return { ok: true };
}

/** 向商人買一件（金幣不夠就失敗）。買到的東西放在攤位前的地上，再按 F 撿起。 */
export function buyItem(content, run, uid, at) {
  const goods = run.shops[run.currentNode]?.find((g) => g.uid === uid);
  if (!goods || goods.sold) return { ok: false, reason: "sold" };
  if (run.gold < goods.price) return { ok: false, reason: "gold" };
  run.gold -= goods.price;
  goods.sold = true;
  const { price, sold, ...item } = goods; // eslint-disable-line no-unused-vars
  return { ok: true, price, item: dropItem(run, item, at.x, at.y + 1.2) };
}

/** 這裡有商人可以賣東西：商人房，或房間固定設施有無人商店（樞光庭起點房；規格 PropEnt_Merchant_Unmanned 繼承 Jonas）。 */
export function hasMerchant(content, run) {
  const node = run.map.nodes[run.currentNode];
  if (node.type === "merchant") return !merchantFled(node); // 被獵人佔領、商人撤離了：沒人收
  return !!(node.roomId && content.has(node.roomId) && content.get(node.roomId).params.fixedProps?.some((f) => f.kind === "unmannedMerchant"));
}

/** 把手上的物品賣給商人（0.7 倍價值）。 */
export function sellHeld(content, run) {
  if (!run.held || !hasMerchant(content, run)) return { ok: false };
  const gained = sellValue(content, run.held);
  run.gold += gained;
  run.held = null;
  return { ok: true, gained };
}

const findGround = (run, uid) => (run.items[run.currentNode] ?? []).find((i) => i.uid === uid);
const removeGround = (run, uid) => { run.items[run.currentNode] = (run.items[run.currentNode] ?? []).filter((i) => i.uid !== uid); };

/** 找英雄身上同種精華的位置（介面也用來提示「撿起會合併」）。 */
export function findGem(run, id) {
  for (const slot of ACTIVE_SLOTS) {
    const i = run.equipment.gems[slot].findIndex((g) => g?.id === id);
    if (i >= 0) return { slot, index: i };
  }
  return null;
}

/**
 * 撿起地上的物品（規格撿取規則）：
 *   技能：放進自己類型的空槽 → 否則 Q→W→E→R 第一個空槽 → 全滿就拿在手上（之後用 placeHeld 選槽）
 *   精華：已有同種 → 合併品質 max(a+b, max+1)；否則拿在手上（之後用 placeHeld 選技能槽）
 * heroPos：用來把手上原本的東西放回地上。
 */
export function pickUp(content, run, uid, heroPos) {
  const item = findGround(run, uid);
  if (!item) return { ok: false, reason: "no-item" };
  if (run.held) return { ok: false, reason: "hands-full" };
  removeGround(run, uid);
  if (item.kind === "skill") {
    const def = content.get(item.id);
    const own = ACTIVE_SLOTS.includes(def.slot) && !run.equipment.slots[def.slot] ? def.slot : null;
    const slot = own ?? ACTIVE_SLOTS.find((s) => !run.equipment.slots[s]);
    if (slot) { run.equipment.slots[slot] = { uid: item.uid, id: item.id, level: item.level ?? 1, ...keepWell(item) }; return { ok: true, placed: slot }; }
    run.held = strip(item);
    return { ok: true, held: true };
  }
  const existing = findGem(run, item.id);
  if (existing) {
    const gem = run.equipment.gems[existing.slot][existing.index];
    gem.quality = Math.max(gem.quality + item.quality, Math.max(gem.quality, item.quality) + 1);
    if (item.wellDust) gem.wellDust = (gem.wellDust ?? 0) + item.wellDust; // 合併：投入的夢塵一起算
    return { ok: true, merged: existing };
  }
  run.held = strip(item);
  void heroPos;
  return { ok: true, held: true };
}

const strip = ({ x, y, fromHero, claim, ...rest }) => rest; // eslint-disable-line no-unused-vars -- claim：多人的保留到手就失效（再丟出去＝隊友撿得到，記憶與精華都一樣）

/** 把手上的東西放進槽：技能 → 替換該技能槽（舊的掉地上）；精華 → 該技能槽第一個空插槽。 */
export function placeHeld(content, run, slot, heroPos) {
  const held = run.held;
  if (!held || !ACTIVE_SLOTS.includes(slot)) return { ok: false, reason: "nothing-held" };
  if (held.kind === "skill") {
    const old = run.equipment.slots[slot];
    run.equipment.slots[slot] = { uid: held.uid, id: held.id, level: held.level ?? 1, ...keepWell(held) };
    run.held = null;
    if (old) dropItem(run, { kind: "skill", ...old, fromHero: true }, heroPos.x + 1, heroPos.y + 0.6);
    return { ok: true };
  }
  const sockets = run.equipment.gems[slot];
  const free = sockets.findIndex((g) => !g);
  if (free < 0) return { ok: false, reason: "sockets-full" };
  const { kind, uid, id, quality, ...extra } = held; // eslint-disable-line no-unused-vars
  sockets[free] = { uid, id, quality, ...extra }; // 保留精華的額外欄位（售價 sellGold、hpPct…）；欄位順序不變（存檔雜湊）
  starsOnGemEquip(content, run, sockets[free]); // 星座「初光」「初霜」：第一顆裝上的（寒冷）精華品質提升
  run.held = null;
  return { ok: true };
}

/** 把手上的東西放回地上。 */
export function dropHeld(run, heroPos) {
  if (!run.held) return { ok: false };
  dropItem(run, { ...run.held, fromHero: true }, heroPos.x + 0.8, heroPos.y + 0.8);
  run.held = null;
  return { ok: true };
}

/** 編輯模式：交換兩個技能槽（精華留在原槽）。 */
export function swapSkills(run, a, b) {
  if (!ACTIVE_SLOTS.includes(a) || !ACTIVE_SLOTS.includes(b) || a === b) return { ok: false };
  const s = run.equipment.slots;
  [s[a], s[b]] = [s[b], s[a]];
  return { ok: true };
}

/** 編輯模式：交換兩個精華插槽（可跨技能）。loc = { slot, index }。 */
export function swapGems(run, from, to) {
  const g = run.equipment.gems;
  if (!g[from.slot] || !g[to.slot]) return { ok: false };
  [g[from.slot][from.index], g[to.slot][to.index]] = [g[to.slot][to.index], g[from.slot][from.index]];
  return { ok: true };
}

/** 編輯模式：把技能或精華卸下丟到地上。 */
export function unequip(run, target, heroPos) {
  if (target.kind === "skill") {
    const s = run.equipment.slots[target.slot];
    if (!s) return { ok: false };
    run.equipment.slots[target.slot] = null;
    dropItem(run, { kind: "skill", ...s, fromHero: true }, heroPos.x + 1, heroPos.y + 0.5);
    return { ok: true };
  }
  const gem = run.equipment.gems[target.slot]?.[target.index];
  if (!gem) return { ok: false };
  run.equipment.gems[target.slot][target.index] = null;
  dropItem(run, { kind: "essence", ...gem, fromHero: true }, heroPos.x + 1, heroPos.y + 0.5);
  return { ok: true };
}

/** 拆解可得的夢塵（規格 skill／gemDismantleDreamDust）：技能 (30+1.5·等級)×稀有度倍率；精華 (30+0.07·品質)×稀有度倍率（規格 *DismantleDreamDustMultiplier，含角色專屬 1.25、被動與獨特 2）。 */
const DISMANTLE_MULT = { common: 0.75, rare: 1.25, epic: 1.5, legendary: 2, character: 1.25, identity: 2, unique: 2 };
export function dustValue(content, item) {
  const def = content.get(item.id);
  const mult = DISMANTLE_MULT[rarityOf(def)] ?? 1;
  if (typeof item.dustValue === "number") return item.dustValue; // 精華資料的固定拆解夢塵（金屬晶，規格 dismantleDreamDustOverride）
  return Math.round((item.kind === "skill" ? 30 + 1.5 * (item.level ?? 1) : 30 + 0.07 * item.quality) * mult);
}

/** 拆解地上的物品成夢塵。 */
export function dismantle(content, run, uid) {
  const item = findGround(run, uid);
  if (!item) return { ok: false };
  removeGround(run, uid);
  const swap = starsDismantleReroll(content, run, item); // 星座「命運交易」：換成同稀有度的隨機物品（放在原地）
  if (swap) { dropItem(run, swap, item.x, item.y); return { ok: true, gained: 0, rerolled: swap }; }
  const refund = dustIncome(content, run, wellRefund(item), "refund"); // 升級之井投入的一半（夢塵癮另加）
  run.dust += refund;
  const gained = starsOnDismantle(content, run, item, dustValue(content, item)) + refund; // 加進夢塵（含星座：拆解加成、換金幣…）
  return { ok: true, gained, refund };
}

/**
 * 從配裝或手上取出一個物品（拆解／賣出用；不掉到地上）。
 * target：{ kind:"skill", slot } | { kind:"essence", slot, index } | { kind:"held" }。
 */
function takeItem(run, target) {
  if (target.kind === "held") { const it = run.held; run.held = null; return it; }
  if (target.kind === "skill") {
    const s = run.equipment.slots[target.slot];
    if (!s) return null;
    run.equipment.slots[target.slot] = null;
    return { kind: "skill", ...s };
  }
  const gem = run.equipment.gems[target.slot]?.[target.index];
  if (!gem) return null;
  run.equipment.gems[target.slot][target.index] = null;
  return { kind: "essence", ...gem };
}
/** 把物品放回 target 的位置（命運交易換到的新物品）。 */
function putBack(run, target, item) {
  const { kind, ...rest } = item;
  if (target.kind === "held") run.held = item;
  else if (target.kind === "skill") run.equipment.slots[target.slot] = rest;
  else run.equipment.gems[target.slot][target.index] = rest;
  void kind;
}
const peekItem = (run, target) => (target.kind === "held" ? run.held
  : target.kind === "skill" ? (run.equipment.slots[target.slot] ? { kind: "skill", ...run.equipment.slots[target.slot] } : null)
  : (run.equipment.gems[target.slot]?.[target.index] ? { kind: "essence", ...run.equipment.gems[target.slot][target.index] } : null));

/** 拆解配裝中或手上的物品成夢塵（編輯面板；隨時可用）。 */
export function dismantleEquipped(content, run, target) {
  const item = peekItem(run, target);
  if (!item) return { ok: false };
  const swap = starsDismantleReroll(content, run, item); // 星座「命運交易」：換成同稀有度的隨機物品，放回同一個位置（本作設計）
  if (swap) { putBack(run, target, swap); return { ok: true, gained: 0, id: item.id, rerolled: swap }; }
  takeItem(run, target);
  const refund = dustIncome(content, run, wellRefund(item), "refund"); // 升級之井投入的一半（夢塵癮另加）
  run.dust += refund;
  const gained = starsOnDismantle(content, run, item, dustValue(content, item)) + refund;
  return { ok: true, gained, id: item.id, refund };
}

/** 在商人房把配裝中或手上的物品賣掉換金幣（編輯面板）。 */
export function sellEquipped(content, run, target) {
  if (!hasMerchant(content, run)) return { ok: false, reason: "no-merchant" };
  const item = peekItem(run, target);
  if (!item) return { ok: false };
  takeItem(run, target);
  const gained = sellValue(content, item);
  run.gold = (run.gold ?? 0) + gained;
  return { ok: true, gained, id: item.id };
}

/**
 * 這個區域可出現的房間修飾器（規格 filterWorldModifiers）：allowedZones 為空＝不限區（紀錄存區域名，例 Zone_Forest）、
 * 區域索引在 zoneIndexRange 內（沒寫＝不限）；依規格資源順序排列（同節點互斥時先放的贏）。
 */
export function roomModsFor(content, zoneId, zoneIndex = 0, banned = []) {
  if (content.get(zoneId).params.disableRoomModifiers) return []; // 規格 disableRoomModifiers（樞光庭）
  if (banned.length) return roomModsFor(content, zoneId, zoneIndex).filter((m) => !banned.includes(m.record.type)); // 規格 bannedRoomModifiersForCurrentLoop
  const zoneName = content.get(zoneId).params.specName;
  const order = (m) => { const i = SPEC_ORDER.indexOf(m.record.type); return i < 0 ? SPEC_ORDER.length : i; };
  return content.all("roommod")
    .filter((m) => !m.record.allowedZones?.length || m.record.allowedZones.includes(zoneName))
    .filter((m) => { const [lo, hi] = m.record.zoneIndexRange ?? [0, Infinity]; return zoneIndex >= lo && zoneIndex <= hi; })
    .sort((a, b) => order(a) - order(b));
}

/**
 * 進入下一個區域（規格：新區域重新生成世界、起點 0、獵人重新開始）。地上物品、祭壇、商人都屬於舊區域，清掉。
 * 週目最後一區（寂鐘原）之後：先開始下一週目（src/run/loop.js startLoop：重抽路線、清禁用修飾器、重選困難首領），再進新路線的第一區。
 * 區域索引一直往上加（規格 currentZoneIndex 不歸零），怪物縮放跟著走 after 段（src/run/difficulty.js）。
 */
export function advanceZone(content, run) {
  const order = runZones(content, run);
  let next = order[order.indexOf(run.zoneId) + 1];
  if (!next && isLoopEnd(content, run, order)) { startLoop(content, run); next = run.zonePlan[0]; delete run.dreamRift; }
  if (!next) return false;
  run.zoneIndex++;
  const parties = playerRuns(run); // 每位玩家各自一份的東西要每個人都做（多人：以前只做到第一位；單人＝[run]）
  for (const p of parties) p.smallSoul = 0; // 小魂只在靛痕庭有效
  run.anityaPrayers = 0;
  run.zoneId = next;
  run.map = generateMap(hashSeed(`${run.seed}:world:${run.zoneIndex}`), content.get(next), { difficulty: run.difficulty, zoneIndex: run.zoneIndex, roomMods: roomModsFor(content, next, run.zoneIndex, run.loopBannedMods ?? []) });
  run.currentNode = 0;
  run.visited = [0];
  run.roomsClearedBefore = (run.roomsClearedBefore ?? 0) + run.cleared.length - 1; // 結算的「通過房間」跨區累計（cleared 每區重設）
  run.cleared = [0];
  run.items = {}; run.shrines = {}; run.roomProps = {};
  run.zoneCleared = false;
  run.phase = "map";
  for (const p of parties) {
    p.shops = {}; // 商人的貨架每人一份（新的一區節點編號重來）
    p.roomEntry = null;
    starsOnZoneEnter(content, p); // 星座：每進一區的金幣／夢塵等
    gemsOnZoneEnter(content, p); // 精華：贈禮花售價上漲（src/run/gem_effects.js）
  }
  lucidOnZoneAdvance(content, run); // 清醒夢：魚鱗歸零、宿命沼的本區懲罰與本區詛咒解除、新地圖的獵人（src/run/lucid_run.js）
  return true;
}

/**
 * 「初始之夢」裂隙（規格 ROOM_TRAVEL_BINDINGS「支線確認、生成與返回」、sidetrack_reference selectSidetrackSpawns）：
 * 迴圈末區（zoneIndex % 每迴圈區數 = 最後一個）的 ExitBoss 節點清房後一定加這道裂隙，進去＝跨區旅行到 zone.0008（樞光庭）。
 * 本作：目前區域的 tier 等於某區域 params.entry.afterTier（樞光庭：3＝寂鐘原那一層）、而且路線上沒有下一區時才有（每個週目都有）。
 * 規格的 Booth（展示版）分支本作沒有。回傳那個區域 id（沒有＝null）。
 */
export function dreamZoneFor(content, run) {
  const tier = content.get(run.zoneId).params.tier;
  return content.all("zone").find((z) => z.params.entry?.rift && z.params.entry.afterTier === tier && z.id !== run.zoneId)?.id ?? null;
}

/** 走進裂隙：把區域插在目前區域後面（同測試控制台 zone 指令），進下一區（新地圖、起點 0）。呼叫前先 leaveRoom。 */
export function enterDreamZone(content, run) {
  const rift = run.dreamRift;
  if (!rift || run.phase !== "map") return false;
  const plan = [...runZones(content, run)];
  plan.splice(plan.indexOf(run.zoneId) + 1, 0, rift.zoneId);
  run.zonePlan = plan;
  delete run.dreamRift;
  return advanceZone(content, run);
}

/** 後備：首領房走一般出口但 advanceZone 走不下去（沒有下一區也不是週目最後一區）＝通關。正常的寂鐘原出口會進下一週目。呼叫前先 leaveRoom。 */
export function leaveFinalZone(content, run) {
  if (!run.dreamRift || run.phase === "concluded") return false;
  delete run.dreamRift;
  concludeRun(content, run, "victory");
  return true;
}

/** 走出房間：回到地圖。 */
export function leaveRoom(run, heroHp, heroLevel, heroExp) {
  if (run.phase !== "room") return;
  if (!run.cleared.includes(run.currentNode)) run.cleared.push(run.currentNode); // 非戰鬥房直接離開＝略過
  run.hp = Math.max(1, Math.round(heroHp));
  if (heroLevel) { run.level = heroLevel; run.exp = heroExp ?? 0; }
  run.roomEntry = null;
  run.phase = "map";
}

/**
 * 終局成功（樞光庭：三誓斷界者死亡 → 光柱 → 結局演出完成，world.flags.ending）：寫回這房的統計與英雄狀態，結算為勝利。
 * 規格 GameManager 的 isGameConcluded 守門：已結算就不再提交。首領房沒有走一般清房（沒有祭壇、出口），所以在這裡補記清房。
 */
export function concludeEnding(content, run, summary, ending) {
  if (run.phase === "concluded" || run.phase !== "room") return false;
  if (!run.cleared.includes(run.currentNode)) {
    mergeStats(run, summary);
    takeHeroState(run, summary);
    run.dust += dustIncome(content, run, summary.dustGained ?? 0, "room");
    run.gold += summary.goldGained ?? 0;
    run.cleared.push(run.currentNode);
  }
  concludeRun(content, run, "victory");
  run.result.ending = ending;
  return true;
}

export function onHeroDied(content, run, summary) {
  if (run.phase === "concluded") return;
  if (!run.cleared.includes(run.currentNode)) mergeStats(run, summary);
  run.hp = 0;
  concludeRun(content, run, "defeat");
}

function concludeRun(content, run, outcome) {
  run.phase = "concluded";
  run.roomEntry = null;
  run.result = {
    outcome,
    roomsCleared: (run.roomsClearedBefore ?? 0) + run.cleared.length - 1, // 全部區域（含之前的週目）
    scoreMultiplier: DIFFICULTIES[run.difficulty]?.score ?? 1, // 規格 scoreMultiplier（規格沒有讀它的分數系統，只記下來）
    depth: run.cleared.length - 1,
    equipment: structuredClone(run.equipment),
    dust: run.dust,
    gold: run.gold,
    level: run.level,
    stats: { ...run.stats },
    loopIndex: run.loopIndex ?? 0, zoneIndex: run.zoneIndex ?? 0, // 抵達的週目與區域索引（結算畫面顯示「第 N 週目」）
  };
  if (run.limbo) run.result.limboDepth = run.limbo.depth; // 規格 DewGameResult.limboDepth（結算畫面顯示深度、記錄最深通過）
}

function mergeStats(run, s) {
  if (!s) return;
  run.stats.rooms++;
  run.stats.kills += s.kills ?? 0;
  run.stats.damageDealt += s.damageDealt ?? 0;
  run.stats.damageTaken += s.damageTaken ?? 0;
  run.stats.ticks += s.ticks ?? 0;
}

/** 從 world 擷取要寫回 run 的摘要。 */
export function summarizeWorld(world) {
  // heroHp：首領回血還在補時存檔當作已補滿（src/sim/boss_heal.js）
  return { ...world.stats, heroHp: world.bossHeal?.left > 0 ? world.hero.maxHp : world.hero.hp, heroLevel: world.hero.level, heroExp: world.hero.exp, ticks: world.tick, propsBroken: world.flags.propsBroken ?? [], modRewardAt: world.flags.modRewardAt ?? null };
}

/** 清房時把英雄的生命、等級、經驗寫回 run。 */
function takeHeroState(run, s) {
  run.hp = Math.max(1, Math.round(s.heroHp));
  if (s.heroLevel) { run.level = s.heroLevel; run.exp = Math.round(s.heroExp ?? 0); }
}
