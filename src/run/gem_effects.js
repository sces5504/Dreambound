// 精華的 run 層效果（房間之間、一局的資料）：房內模擬做不到、要改存檔的部分。
//   gemsOnArrive    進房（run.js enterNode）：遠途籌替同槽另一顆精華 +10 品質、引路針・滿的任務、詛咒「惶惶」解除、商人旁的料理鍋
//   gemsOnZoneEnter 進入新區域（run.js advanceZone）：贈禮花售價上漲、引路針任務清掉
//   applyClearGains 清房（run.js onRoomCleared）：廚藝香的食材、精華品質變化（血契珀犧牲、引路針充能）、引路針任務的獎賞
//   cookDish        料理鍋選一道菜（room_props.js 選項珠 source "cooking"）
// 房內的事件（破碎、詛咒）在 run_events.js；跨房狀態（gem.state）在 session syncPersist。規格：behavior/csharp/Gem_R_Adventure.cs、
// Gem_L_CamillasGift.cs、Gem_L_Culinary.cs＋Shrine_CookingPot.cs、Gem_U_GuidingCompass_*.cs＋Quest_GuidingCompass.cs。
// 多人：run＝某一位玩家的視角；run.js 對每位玩家各呼叫一次 gemsOnArrive／gemsOnZoneEnter，applyClearGains 自己依 uid 找精華是誰的。
// 每個函式在沒有相關精華時都不改任何東西、不擲任何亂數（沒有這些精華的重播與基準完全一致）。

import { ACTIVE_SLOTS, dropItem } from "./run.js";
import { playerRuns, isCoop } from "./players.js";
import { addChoiceGroup, rollSkillOf, rollEssenceOf } from "./room_props.js";
import { createRng, hashSeed, int, shuffle, restoreRng, snapshotRng } from "../sim/rng.js";
import { hunterStatus } from "./mapgen.js";
import { ANXIETY } from "../sim/essences.js";

const COMPASS = "essence.guiding_needle", COMPASS_FULL = "essence.guiding_needle_full";
const QUEST_MOD = "roommod.guiding_rift";
const CULINARY = "essence.kitchen_spice"; // 廚藝香（食材算誰的）

/** 配裝中的每顆精華：[{ slot, index, gem }]。 */
const equippedGems = (run) => ACTIVE_SLOTS.flatMap((slot) => run.equipment.gems[slot].map((gem, index) => (gem ? { slot, index, gem } : null)).filter(Boolean));
/** 身上（配裝＋手上）有沒有這些精華。 */
const carries = (run, ids) => equippedGems(run).some(({ gem }) => ids.includes(gem.id)) || (run.held?.kind === "essence" && ids.includes(run.held.id));
/** 不在配裝裡的精華（手上、目前房間的地上）：回傳和 gemByUid 一樣的形狀，set 用來換掉它。 */
function looseGem(run, uid) {
  if (run.held?.uid === uid) return { gem: run.held, set: (g) => { run.held = g ? { kind: "essence", ...g } : null; } };
  const list = run.items[run.currentNode] ?? [];
  const i = list.findIndex((g) => g.uid === uid);
  return i < 0 ? null : { gem: list[i], set: (g) => { if (g) list[i] = { kind: "essence", ...g, x: list[i].x, y: list[i].y }; else list.splice(i, 1); } };
}
/** 把找到的精華換成 g（null＝移除）。 */
const replaceGem = (run, at, g) => (at.set ? at.set(g) : (run.equipment.gems[at.slot][at.index] = g));

/** 找精華（依 uid）。 */
export function gemByUid(run, uid) {
  return equippedGems(run).find(({ gem }) => gem.uid === uid) ?? null;
}

// ---------------------------------------------------------------- 進房

/** 進房（enterNode 在 currentNode 改好之後呼叫）。firstVisit：第一次抵達；hunted：被獵人佔領。 */
export function gemsOnArrive(content, run, node, { firstVisit, hunted }) {
  // 遠途籌（規格 Gem_R_Adventure：移動到新地點時，同一個記憶上另一顆精華 +10 品質；金幣在房內）。
  // 假設（與房內的金幣一致）：「新地點」＝第一次抵達、沒被獵人佔領的戰鬥／首領房。選哪一顆用種子雜湊（不動掉落亂數）。
  if (firstVisit && !hunted && ["combat", "boss"].includes(node.type)) {
    for (const { slot, gem } of equippedGems(run)) {
      if (gem.id !== "essence.wayfarer_token" || !content.has(gem.id)) continue;
      const others = run.equipment.gems[slot].filter((g) => g && g !== gem);
      if (!others.length) continue;
      const pick = others[int(createRng(hashSeed(`${run.seed}:wayfarer:${run.zoneIndex ?? 0}:${node.index}:${gem.uid}`)), others.length)];
      pick.quality += content.get(gem.id).params.qualityBonus;
    }
  }
  // 引路針的詛咒：身上沒有引路針了 → 走進下一個房間時解除（規格 LiftAllIfCompassMissing）
  if ((run.curses ?? []).some((c) => c.id === ANXIETY) && !playerRuns(run).some((p) => carries(p, [COMPASS, COMPASS_FULL]))) { // 詛咒全隊共用：隊裡沒有人帶著引路針才解除
    const lifted = run.curses.filter((c) => c.id === ANXIETY);
    run.curses = run.curses.filter((c) => c.id !== ANXIETY);
    run.liftedCurses = [...(run.liftedCurses ?? []), ...lifted];
  }
  compassQuestOnArrive(content, run, node);
  if (node.type === "merchant") placeCookingPot(content, run, node.index);
}

/**
 * 引路針・滿（規格 Gem_U_GuidingCompass_Charged＋Quest_GuidingCompass）：走進新房間時，若沒有進行中的任務、冷卻已過、不是首領房，
 * 就在 3–5 步外（偏向出口、沒有主要修飾器）的戰鬥房標上「北極星的指引」，之後 8 個房間不再觸發。
 * 本作設計：規格的目的地會打開通往首領「北極星」的支線裂隙；本作沒有這位首領，改成「清掉那個房間時在祭壇旁掉一個獨特記憶」（沒有可抽的就給傳說精華）。
 * 目的地被獵人佔領＝任務失敗（規格 onFail）。
 */
function compassQuestOnArrive(content, run, node) {
  const quest = run.compassQuest;
  if (quest && quest.zoneIndex === (run.zoneIndex ?? 0) && quest.node !== node.index && hunterStatus(run.map, quest.node) >= 100) clearQuest(run); // 失敗
  const full = equippedGems(run).find(({ gem }) => gem.id === COMPASS_FULL);
  if (!full || run.compassQuest || node.type === "boss" || !content.has(COMPASS_FULL)) return;
  const p = content.get(COMPASS_FULL).params;
  run.gemState = run.gemState ?? {};
  const st = (run.gemState[full.gem.uid] ??= {});
  if ((st.cooldown ?? 0) > 0) { st.cooldown--; return; }
  const target = pickQuestNode(content, run, p.questDistance);
  if (target === null) return;
  run.map.nodes[target].mods = [...(run.map.nodes[target].mods ?? []), QUEST_MOD];
  run.compassQuest = { node: target, zoneIndex: run.zoneIndex ?? 0 };
  st.cooldown = p.questCooldown;
}

/** 任務目的地（同 room_props.js 迷憶石的選法；規格 desiredDistance 3–5、preferCloserToExit、avoidMainModifier）。 */
function pickQuestNode(content, run, [lo, hi]) {
  const map = run.map, n = map.nodes.length, from = run.currentNode;
  const isMain = (nd) => (nd.mods ?? []).some((id) => content.get(id)?.record?.isMain);
  const ok = (nd) => nd.type === "combat" && !run.visited.includes(nd.index) && !isMain(nd) && hunterStatus(map, nd.index) < 100;
  let cands = map.nodes.filter((nd) => ok(nd) && map.distances[from * n + nd.index] >= lo && map.distances[from * n + nd.index] <= hi);
  if (!cands.length) cands = map.nodes.filter(ok);
  if (!cands.length) return null;
  return cands.sort((a, b) => a.toExit - b.toExit || a.index - b.index)[0].index;
}

function clearQuest(run) {
  const q = run.compassQuest;
  if (!q) return;
  if (q.zoneIndex === (run.zoneIndex ?? 0) && run.map.nodes[q.node]) run.map.nodes[q.node].mods = (run.map.nodes[q.node].mods ?? []).filter((id) => id !== QUEST_MOD);
  run.compassQuest = null;
}

// ---------------------------------------------------------------- 料理鍋（廚藝香）

/** 規格 Shrine_CookingPot：六道菜洗牌取兩道（每座鍋固定）；份量＝食材數 × 倍率（無條件進位，至少 1）。 */
const DISHES = [["cookAd", 0.5], ["cookAp", 0.5], ["cookArmor", 0.5], ["cookCrit", 1], ["cookHp", 2], ["cookGold", 3]];
const dishAmount = (k, n) => Math.max(1, Math.ceil(k * n));

/**
 * 有食材時在商人旁擺料理鍋（兩顆選項珠，source "cooking"）；已經擺了就更新份量（之後又多了食材）。
 * 多人（規格 COOP_RULES「料理／個人資源兌換：候選與材料依本人持久資料，只消耗本人材料」）：每位有食材的玩家各有自己的鍋
 * （選項珠記 owner＝玩家 id；別人看不到也不能用，session.js syncLootFor 依 owner 濾掉），菜色各抽各的。單人沒有 owner 欄位。
 */
function placeCookingPot(content, run, nodeIndex) {
  const n = run.ingredients ?? 0;
  if (n <= 0) return;
  run.roomProps = run.roomProps ?? {};
  const owner = isCoop(run) ? run.playerId : undefined, seat = isCoop(run) ? run.playerIndex : 0;
  const open = (run.roomProps[nodeIndex] ?? []).filter((p) => p.kind === "choice" && p.source === "cooking" && !p.used && p.owner === owner);
  if (open.length) { for (const p of open) p.option.n = dishAmount(DISHES.find(([t]) => t === p.option.type)[1], n); return; }
  const rng = createRng(hashSeed(`${run.seed}:cooking:${run.zoneIndex ?? 0}:${nodeIndex}${seat > 0 ? `:${seat}` : ""}`));
  const order = shuffle(rng, DISHES.map((_, i) => i)).slice(0, 2);
  const altar = content.get(run.map.nodes[nodeIndex].roomId)?.params?.altar ?? { x: 15, y: 8.5 };
  // 本作設計：鍋子擺在商人左邊（規格：商人往裂隙方向 1.5 格）
  const group = addChoiceGroup(run, nodeIndex, { x: altar.x - 5.5, y: altar.y - 1 }, "cooking", order.map((i) => ({ type: DISHES[i][0], n: dishAmount(DISHES[i][1], n) })));
  if (owner !== undefined) for (const p of run.roomProps[nodeIndex]) if (p.group === group) p.owner = owner;
}

/** 選一道菜：用掉全部食材，永久屬性（記在 run.chaos，跟混沌祭壇的屬性一起套用）或金幣。 */
export function cookDish(content, run, prop) {
  const n = run.ingredients ?? 0;
  if (n <= 0) return { ok: false, reason: "empty" };
  if (prop.owner !== undefined && prop.owner !== run.playerId) return { ok: false, reason: "not-yours" }; // 多人：只能用自己的鍋
  const [type, k] = DISHES.find(([t]) => t === prop.option.type);
  const amount = dishAmount(k, n);
  const chaos = (run.chaos = run.chaos ?? {});
  const add = (key, v) => { chaos[key] = Math.round(((chaos[key] ?? 0) + v) * 1000) / 1000; };
  if (type === "cookAd") add("ad", amount);
  if (type === "cookAp") add("ap", amount);
  if (type === "cookArmor") add("armor", amount);
  if (type === "cookCrit") add("critChance", amount * 0.01);
  if (type === "cookHp") add("maxHp", amount);
  if (type === "cookGold") run.gold += amount;
  run.ingredients = 0;
  return { ok: true, event: "rmm.chaos", option: { ...prop.option, n: amount }, gold: type === "cookGold" ? amount : 0 };
}

// ---------------------------------------------------------------- 新區域

/** 進入新區域：贈禮花售價 +sellPerWorld（規格 OnZoneLoaded，第一區不算）；引路針任務屬於舊地圖，清掉。 */
export function gemsOnZoneEnter(content, run) {
  const all = [...equippedGems(run).map(({ gem }) => gem), ...(run.held?.kind === "essence" ? [run.held] : [])];
  for (const gem of all) if (gem.sellPerWorld) gem.sellGold = (gem.sellGold ?? 0) + gem.sellPerWorld;
  if (run.compassQuest) run.compassQuest = null;
}

// ---------------------------------------------------------------- 清房

/**
 * 清房時套用房內累積、要寫進存檔的精華收穫（summary＝summarizeWorld，含 world.stats）：
 *   ingredients  廚藝香的食材 → run.ingredients
 *   gemQuality   { uid: 品質變化 }（血契珀犧牲、引路針充能、同行紀擊殺成長）；引路針滿 500 → 引路針・滿、同行紀滿 500 → 同行紀・完（新的 uid）
 * 也處理引路針任務的目的地（清掉那個房間 → 掉獎賞）。altar：祭壇位置。
 */
export function applyClearGains(content, first, summary, altar) {
  const parties = playerRuns(first); // 多人：每位玩家的視角（單人：[run]）
  if (summary.ingredients) { // 食材給裝著廚藝香的人（多人有好幾位就平分，無條件進位；沒有人裝著＝第一位）
    const cooks = parties.filter((p) => equippedGems(p).some(({ gem }) => gem.id === CULINARY));
    const to = cooks.length ? cooks : [first];
    for (const p of to) p.ingredients = (p.ingredients ?? 0) + Math.ceil(summary.ingredients / to.length);
  }
  for (const [uid, delta] of Object.entries(summary.gemQuality ?? {})) {
    const run = parties.find((p) => gemByUid(p, Number(uid)) || p.held?.uid === Number(uid)) ?? first; // 這顆精華是誰的
    const at = gemByUid(run, Number(uid)) ?? looseGem(run, Number(uid)); // 清房前卸下（手上／地上）也照扣
    if (!at || !delta) continue;
    at.gem.quality = Math.max(1, at.gem.quality + delta);
    // 同行紀・未完：品質達到門檻 → 換成「同行紀・完」（新的物品＝新的 uid；星座給的 statPct 等欄位保留）
    const p = content.get(at.gem.id).params;
    if (p.upgradeTo && content.has(p.upgradeTo) && at.gem.quality >= p.threshold) {
      const { uid: _old, id: _id, quality, kind: _k, x: _x, y: _y, ...extra } = at.gem; // eslint-disable-line no-unused-vars
      replaceGem(run, at, { uid: run.uidSeq++, id: p.upgradeTo, quality, ...extra });
      continue;
    }
    if (at.gem.id === COMPASS && content.has(COMPASS_FULL) && at.gem.quality >= content.get(COMPASS).params.complete) {
      const charged = { uid: run.uidSeq++, id: COMPASS_FULL, quality: at.gem.quality };
      // 規格：身上已經有充能的引路針就不裝上（掉在地上）
      if (at.set || equippedGems(run).some(({ gem }) => gem.id === COMPASS_FULL)) { replaceGem(run, at, null); dropItem(run, { kind: "essence", ...charged }, altar?.x ?? 15, (altar?.y ?? 10) + 1.4); }
      else replaceGem(run, at, charged);
    }
  }
  for (const run of parties) { // 引路針任務每人一份
    const q = run.compassQuest;
    if (!q || q.zoneIndex !== (run.zoneIndex ?? 0) || q.node !== run.currentNode) continue;
    clearQuest(run);
    const rng = restoreRng(run.rng.loot);
    let item = rollSkillOf(content, run, rng, ["unique"]);
    if (content.get(item.id).rarity !== "unique") item = rollEssenceOf(content, run, rng, ["legendary"]);
    run.rng.loot = snapshotRng(rng);
    dropItem(run, item, (altar?.x ?? 15) + 1.2, (altar?.y ?? 10) + 1.4);
  }
}
