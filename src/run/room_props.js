// 房間修飾器的道具與獎勵（批次 roommods_more，純資料、可存檔）：祝福指引、貪婪之壺、崩解祭壇、秘藏、命運祭壇、末日之口、
// 昇華祭壇、憎恨祭壇（＋詛咒）、迷憶石→墜星、混沌祭壇／腐化混沌祭壇（3 選 1 的「選項珠」）。
// 道具放在 run.roomProps[節點]（只往後加，用索引定位）；選項珠 { kind:"choice", group, source, option }，選一個整組消失。
// 另外：房間固定的設施（房間 params.fixedProps，樞光庭起點房 room.0057：無人商店、升級之井、祝福指引、昇華祭壇、神器給予者）＝placeFixedProps。
// 呼叫者：run.js（placeRoomProps、onRoomCleared、enterNode、upgradeCost）、session.js（F 互動、編輯面板「升級」）。
// 規格：behavior/csharp/Shrine_*.cs、RoomMod_*.cs、portable/CHAOS_REWARDS.md；數值在 src/content/batches/roommods_more.js。

import { restoreRng, snapshotRng, nextFloat, int, range } from "../sim/rng.js";
import { ESSENCE_QUALITY } from "../content/essences.js";
import { CHAOS, CORRUPTED } from "../content/batches/roommods_more.js";
import { pickCurse } from "./curse_pool.js"; // 詛咒池（強度、權重、可行性）
import { applyMarshChoice } from "./lucid_run.js"; // 清醒夢「宿命沼」
import { rollSkill, rollEssence, dropItem, ACTIVE_SLOTS, identityEntry } from "./run.js";
import { cookDish } from "./gem_effects.js";
import { MERCHANT_BACKPACK } from "../content/hunted.js";
import { rollSkillLevel, rollGemQuality } from "./loot_scaling.js";
import { limboCostMult } from "./limbo.js"; // 靈薄獄深度 3：金幣花費 ×1.25（規格 GetAdjustedGoldAmount_Cost_Service）
import { chaosExtraChoices, chaosGoldOnUse, doubleChaos, mawPriceMultiplier, mawProtects, disintegrateDust, dustIncome } from "./star_effects.js"; // 星座的掛點（沒有相關星座時都不改東西）

const P = (content, key) => content.get(`roommod.${key}`).params;
const has = (content, key) => content.has(`roommod.${key}`);
const randomRound = (rng, v) => Math.floor(v) + (nextFloat(rng) < v - Math.floor(v) ? 1 : 0);
/** C# Mathf.RoundToInt（中點取偶數）。 */
const roundEven = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 || (d === 0.5 && f % 2 !== 0) ? f + 1 : f; };
const RARITY_ORDER = ["common", "rare", "epic", "legendary", "unique"];
const NEXT_RARITY = { common: "rare", rare: "epic", epic: "legendary", legendary: "unique" };
/** 物品的稀有度：角色專屬記憶（Q/R/被動，資料沒寫稀有度）＝ character（規格：昇華祭壇不能對它用）。 */
export const rarityOf = (def) => def.rarity ?? (def.kind === "skill" && def.slot !== "any" ? "character" : "common"); // run.js 的價值／拆解表也用

/** 用掉落亂數流做一件事（像 useShrine：restore → fn → snapshot）。 */
function withLoot(run, fn) {
  const rng = restoreRng(run.rng.loot);
  const out = fn(rng);
  run.rng.loot = snapshotRng(rng);
  return out;
}

// ---------------------------------------------------------------- 數值

/** 規格 GetSpecialRewardAmount_Gold：一顆中等品質稀有精華的價值 ×(1+0.075×區域索引)（本作用 run.itemValue 的公式）。 */
export function specialGold(run) {
  const [lo, hi] = ESSENCE_QUALITY.rare;
  return (85 + 0.3 * Math.max(0, (lo + hi) / 2 - 30)) * 1.6 * (1 + 0.075 * (run.zoneIndex ?? 0));
}
/** 規格 GetSpecialRewardAmount_DreamDust：最高品質稀有精華的升級夢塵 ×(1+0.1z)(1+0.125z)（升級之井公式）。 */
export function specialDust(content, run) {
  const z = run.zoneIndex ?? 0, well = content.has("roommod.spawn_well") ? P(content, "spawn_well") : { gemCostBase: 35, gemCostPerQuality: 0.1 };
  return (well.gemCostBase + well.gemCostPerQuality * ESSENCE_QUALITY.rare[1]) * (1 + 0.1 * z) * (1 + 0.125 * z);
}

/** 依稀有度清單抽記憶（不出現已裝備的；清單為空或池空就退回一般抽法）。 */
export function rollSkillOf(content, run, rng, rarities) {
  const equipped = new Set(ACTIVE_SLOTS.map((s) => run.equipment.slots[s]?.id).filter(Boolean));
  const pool = content.all("skill").filter((d) => d.slot === "any" && !d.excludeFromPool && !equipped.has(d.id) && rarities.includes(rarityOf(d))); // 角色專屬不進池（規格）
  if (!pool.length) return rollSkill(content, run, rng);
  const def = pool[int(rng, pool.length)], r = rarityOf(def);
  return { kind: "skill", id: def.id, level: rollSkillLevel(rng, RARITY_ORDER.includes(r) ? r : "common", run.zoneIndex ?? 0) }; // 等級隨區域索引成長（規格 LootManager.SelectSkillLevel）
}
/** 依稀有度清單抽精華（品質照規格範圍）。exclude：不要抽到的 id。 */
export function rollEssenceOf(content, run, rng, rarities, exclude = []) {
  const pool = content.all("essence").filter((d) => rarities.includes(d.rarity ?? "common") && !exclude.includes(d.id) && !d.excludeFromPool); // excludeFromPool：規格不掉落（黯裂扣等）
  if (!pool.length) return rollEssence(content, run, rng);
  const def = pool[int(rng, pool.length)];
  return { kind: "essence", id: def.id, quality: rollGemQuality(rng, def.rarity ?? "common", run.zoneIndex ?? 0) }; // 品質隨區域索引成長（規格 LootManager.SelectGemQuality）
}
/** 「高稀有度」抽法（規格 SelectSkillRarity(isHigh)；權重為假設：稀有 0.6、史詩 0.3、傳說 0.1）。 */
function highRarity(rng) {
  const r = nextFloat(rng);
  return r < 0.6 ? "rare" : r < 0.9 ? "epic" : "legendary";
}

// ---------------------------------------------------------------- 放置

/** 神器給予者（規格 Shrine_ArtifactGiver＋Artifact.grantedStardust 60）：本作沒有神器收藏，拿起時給星塵 60 換成夢塵（×0.4，同「星塵遍地」；假設）。 */
const ARTIFACT_STARDUST = 60, DUST_PER_STARDUST = 0.4;

/**
 * 房間固定的設施（房間 params.fixedProps；樞光庭起點房，位置照規格場景）：第一次進房時放進 run.roomProps（之後照存檔，不重複放）。
 * 回傳這間房有沒有無人商店（run.js enterNode 接著開店；攤位在房間 shopStands）。
 */
export function placeFixedProps(content, run, nodeIndex) {
  const node = run.map.nodes[nodeIndex];
  const fixed = node.roomId && content.has(node.roomId) ? content.get(node.roomId).params.fixedProps : null;
  if (!fixed) return false;
  run.roomProps = run.roomProps ?? {};
  const props = (run.roomProps[nodeIndex] = run.roomProps[nodeIndex] ?? []);
  if (!props.some((p) => p.fixed)) {
    for (const f of fixed) {
      const at = { x: f.x, y: f.y, used: false, fixed: true };
      if (f.kind === "guidance") { const q = P(content, f.blessed ? "blessed_guidance" : "spawn_guidance"); props.push({ kind: "guidance", ...at, cost: q.cost, healRatio: q.healRatio, ...(f.blessed ? { blessed: true } : {}) }); }
      if (f.kind === "well") props.push({ kind: "well", ...at });
      if (f.kind === "ascension") props.push({ kind: "ascension", ...at, uses: 0, locked: true }); // 起點房進房即清，所以一進來就能用
      if (f.kind === "artifactGiver") props.push({ kind: "artifactGiver", ...at, artifact: f.artifact });
    }
  }
  return fixed.some((f) => f.kind === "unmannedMerchant");
}

/** 第一次抵達：擺這批修飾器的道具（run.js placeRoomProps 呼叫；spot(i,n) 是那邊的避讓擺位函式）。 */
export function placeMoreProps(content, run, node, rng, spot, props) {
  for (const id of node.mods ?? []) {
    const key = id.slice("roommod.".length);
    if (!has(content, key)) continue;
    const p = P(content, key);
    if (key === "blessed_guidance") props.push({ kind: "guidance", ...spot(0, 1), cost: p.cost, healRatio: p.healRatio, blessed: true, used: false });
    if (key === "pot_of_greed") props.push({ kind: "pot", ...spot(1, 2), used: false });
    if (key === "spawn_disintegration") props.push({ kind: "disintegration", ...spot(0, 2), uses: 0, used: false });
    if (key === "hidden_stash") props.push({ kind: "stash", ...spot(1, 2), locked: true, used: false });
    if (key === "spawn_destiny") {
      const offer = rollEssence(content, run, rng); // 規格 SelectGemRarity → SelectGemAndQuality（品質在領取時才擲）
      props.push({ kind: "destiny", ...spot(0, 1), offer: offer.id, rerolls: 0, locked: true, used: false });
    }
    if (key === "maw_of_doom") props.push({ kind: "maw", ...spot(0, 1), uses: 0, locked: true, used: false });
    if (key === "spawn_ascension") props.push({ kind: "ascension", ...spot(1, 2), uses: 0, locked: true, used: false });
    if (key === "spawn_hatred") {
      // 規格 Shrine_Hatred.OnCreate：四種強度，依 1/機率 加權刪到剩 3 個（「無」幾乎不會被刪）
      const choices = [0, 1, 2, 3];
      while (choices.length > p.choiceCount) {
        const w = choices.map((c) => 1 / p.strengthChances[c]), total = w.reduce((a, b) => a + b, 0);
        let r = nextFloat(rng) * total, k = 0;
        while (k < choices.length - 1 && r >= w[k]) { r -= w[k]; k++; }
        choices.splice(k, 1);
      }
      props.push({ kind: "hatred", ...spot(0, 1), choices, locked: true, used: false });
    }
    if (key === "stray_memory") props.push({ kind: "strayMemory", ...spot(1, 2), locked: true, used: false });
    if (key === "fallen_star") props.push({ kind: "fallenStar", ...spot(0, 1), locked: true, used: false });
  }
}

/** 一般祭壇是否停用（規格 DisableRegularRewards）。 */
export const REGULAR_DISABLED = ["spawn_hatred", "maw_of_doom", "pure_dream", "distant_memories", "ambush"];
export const regularRewardsDisabled = (mods) => mods.some((id) => REGULAR_DISABLED.includes(id.slice("roommod.".length)));

/** 清房時的修飾器獎勵：伏擊 → 混沌祭壇、遙憶 → 腐化的混沌祭壇（在打碎的位置）。 */
export function onModRoomCleared(content, run, node, summary) {
  const at = summary.modRewardAt;
  if (!at) return;
  if (at.kind === "chaos") {
    addChaosChoices(content, run, node.index, at);
    if (doubleChaos(content, run, node.index)) addChaosChoices(content, run, node.index, { x: at.x, y: at.y + 2.4 }); // 星座「太初之星」：多一座
  }
  if (at.kind === "corrupted") addCorruptedChoices(content, run, node.index, at);
}

// ---------------------------------------------------------------- 選項珠

export function addChoiceGroup(run, nodeIndex, at, source, options) { // 也給 gem_effects.js（料理鍋）用
  const list = (run.roomProps[nodeIndex] = run.roomProps[nodeIndex] ?? []);
  const group = `${source}:${nodeIndex}:${list.length}`; // 道具只往後加 → 同節點內唯一（不用全域計數，重播才一致）
  options.forEach((option, i) => list.push({
    kind: "choice", group, source, option, used: false,
    x: Math.round((at.x + (i - (options.length - 1) / 2) * 2.2) * 16) / 16, y: Math.round((at.y + 1.2) * 16) / 16,
  }));
  return group;
}

/** 混沌祭壇（規格 Shrine_Chaos＋chaos_reward_reference：稀有度累積權重、洗牌取前 3）。rarities：限定稀有度（憎恨的獎賞）。 */
export function addChaosChoices(content, run, nodeIndex, at, { high = false, rarities = null } = {}) {
  return withLoot(run, (rng) => {
    const weights = high ? CHAOS.highChance : CHAOS.chance;
    const allowed = rarities ?? ["common", "rare", "epic", "legendary"];
    let rarity = null, roll = nextFloat(rng), acc = 0;
    const total = allowed.reduce((s, r) => s + (weights[r] ?? 0), 0);
    if (total > 0) for (const r of allowed) { acc += (weights[r] ?? 0) / total; if (roll < acc) { rarity = r; break; } }
    rarity = rarity ?? allowed[allowed.length - 1];
    const hasGem = ACTIVE_SLOTS.some((s) => run.equipment.gems[s].some(Boolean)), hasSkill = ACTIVE_SLOTS.some((s) => run.equipment.slots[s]);
    const pool = CHAOS.pools[rarity].filter(([type]) => (type !== "upgradeGem" || hasGem) && (type !== "upgradeSkill" || hasSkill));
    const idx = pool.map((_, i) => i);
    for (let i = 0; i < idx.length; i++) { const j = i + int(rng, idx.length - i); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const options = idx.slice(0, CHAOS.choices + chaosExtraChoices(content, run)).map((i) => ({ type: pool[i][0], n: pool[i][1], rarity })); // 星座「序亂之星」：選項 +1
    return addChoiceGroup(run, nodeIndex, at, "chaos", options);
  });
}

/** 腐化的混沌祭壇（遙憶）：12 種中本作收錄的 6 種，依權重不重複抽 3 個。 */
export function addCorruptedChoices(content, run, nodeIndex, at) {
  return withLoot(run, (rng) => {
    const pool = CORRUPTED.pool.slice(), options = [];
    while (options.length < CORRUPTED.choices + chaosExtraChoices(content, run) && pool.length) {
      const total = pool.reduce((s, x) => s + x[1], 0);
      let r = nextFloat(rng) * total, k = 0;
      while (k < pool.length - 1 && r >= pool[k][1]) { r -= pool[k][1]; k++; }
      const [type, , n] = pool.splice(k, 1)[0];
      options.push({ type, n, rarity: "legendary" });
    }
    return addChoiceGroup(run, nodeIndex, at, "corrupted", options);
  });
}

/** 套用一個選項珠。回傳 { ok, ...要讓 session 做的事 }。 */
function pickChoice(content, run, prop, ctx) {
  const list = run.roomProps[run.currentNode];
  for (const q of list) if (q.kind === "choice" && q.group === prop.group) q.used = true;
  const o = prop.option, chaos = (run.chaos = run.chaos ?? {});
  const chaosGold = prop.source === "chaos" || prop.source === "corrupted" ? chaosGoldOnUse(content, run) : 0; // 星座「序亂之星」：使用混沌得金幣
  run.gold += chaosGold;
  const add = (k, v) => { chaos[k] = Math.round(((chaos[k] ?? 0) + v) * 1000) / 1000; };
  if (prop.source === "chaos") {
    if (o.type === "upgradeSkill") {
      const slot = ACTIVE_SLOTS.filter((s) => run.equipment.slots[s]).sort((a, b) => (run.equipment.slots[a].level ?? 1) - (run.equipment.slots[b].level ?? 1))[0];
      if (slot) run.equipment.slots[slot].level = (run.equipment.slots[slot].level ?? 1) + o.n;
    } else if (o.type === "upgradeGem") {
      const all = ACTIVE_SLOTS.flatMap((s) => run.equipment.gems[s].filter(Boolean));
      const g = all.sort((a, b) => a.quality - b.quality)[0];
      if (g) g.quality += o.n;
    } else add(o.type, o.n);
    return { ok: true, event: "rmm.chaos", option: o, gold: chaosGold };
  }
  if (prop.source === "corrupted") {
    if (o.type === "maxLevel") return { ok: true, event: "rmm.chaos", option: o, levels: o.n };
    if (o.type === "moveHaste") { add("moveSpeed", o.n); add("haste", o.n); }
    else add(o.type, o.n);
    return { ok: true, event: "rmm.chaos", option: o, gold: chaosGold };
  }
  if (prop.source === "hatred") {
    const strength = o.strength;
    let curse = null;
    if (strength > 0) curse = withLoot(run, (rng) => addCurse(content, run, rng, strength));
    list.push({ kind: "hatredReward", x: prop.x, y: Math.round((prop.y - 1.6) * 16) / 16, strength, used: false });
    return { ok: true, event: "rmm.hatredChoose", strength, curse };
  }
  if (prop.source === "marsh") return applyMarshChoice(content, run, prop); // 清醒夢「宿命沼」的苦難之種（src/run/lucid_run.js）
  if (prop.source === "cooking") return cookDish(content, run, prop); // 廚藝香的料理鍋（src/run/gem_effects.js）
  if (prop.source === "identity") {
    run.equipment.identity = o.id;
    delete run.equipment.identityLevel; // 換成新的被動：從 1 級開始（舊的被動連同等級一起換掉）
    return { ok: true, event: "rmm.identity", id: o.id };
  }
  return { ok: false };
}

// ---------------------------------------------------------------- 詛咒

/** 加一個詛咒（規格 Shrine_Hatred.DoCurse：依權重選（強度可用、可行；src/run/curse_pool.js）、50% 擊殺數／50% 走過的房間數）。 */
function addCurse(content, run, rng, strength) {
  const p = P(content, "spawn_hatred");
  const id = pickCurse(content, run, rng, strength);
  if (!id) return null;
  const z = run.zoneIndex ?? 0, i = strength - 1;
  const kills = nextFloat(rng) < 0.5;
  const curse = { id, strength, type: kills ? "kills" : "travel", need: kills ? p.curseKills[i][0] + z * p.curseKills[i][1] : p.curseTravel[i], progress: 0 };
  run.curses = [...(run.curses ?? []), curse];
  return curse;
}

/** 詛咒進度：清房時加擊殺數、每走進一個房間加 1。回傳解除的詛咒。 */
export function progressCurses(run, kind, amount) {
  if (!run.curses?.length || amount <= 0) return [];
  const lifted = [];
  for (const c of run.curses) if (c.type === kind) c.progress += amount;
  run.curses = run.curses.filter((c) => { if (c.progress >= c.need) { lifted.push(c); return false; } return true; });
  return lifted;
}

// ---------------------------------------------------------------- 貪婪之壺 → 強敵試煉；迷憶石 → 墜星

/** 進房前（第一次抵達）：貪婪之壺之後的第一個普通戰鬥房加上「強敵試煉」（規格 Ge_Shrine_PotOfGreed）。 */
export function onArrive(content, run, node, { firstVisit, hunted }) {
  if (!run.potOfGreed || !firstVisit || hunted || node.type !== "combat" || !has(content, "challenging_fight")) return;
  if ((node.mods ?? []).some((id) => content.get(id)?.record?.isMain)) return;
  node.mods = [...(node.mods ?? []), "roommod.challenging_fight"];
  run.potOfGreed = false;
}

/** 迷憶石（規格 Quest_StrayMemory）：2–4 步外、偏向出口、沒有主要修飾器的戰鬥節點 → 加上「墜星」。 */
function startStrayMemory(content, run) {
  const map = run.map, n = map.nodes.length, from = run.currentNode, [lo, hi] = P(content, "stray_memory").distance;
  const ok = (nd, d) => nd.type === "combat" && !run.visited.includes(nd.index) && d >= lo && d <= hi && !(nd.mods ?? []).some((id) => content.get(id)?.record?.isMain);
  let cands = map.nodes.filter((nd) => ok(nd, map.distances[from * n + nd.index]));
  if (!cands.length) cands = map.nodes.filter((nd) => nd.type === "combat" && !run.visited.includes(nd.index) && !(nd.mods ?? []).some((id) => content.get(id)?.record?.isMain));
  if (!cands.length) return null;
  const best = cands.sort((a, b) => a.toExit - b.toExit || a.index - b.index)[0];
  best.mods = [...(best.mods ?? []), "roommod.fallen_star"];
  return best.index;
}

// ---------------------------------------------------------------- F 互動

/**
 * 使用一個道具（F）。ctx：{ x, y, hp, maxHp }（英雄）。回傳：
 *   { ok, event?, gold?, dust?, hpCost?, items?, levels?, ... }；session 依此改英雄、發事件、提交。
 */
export function useRoomProp(content, run, index, ctx) {
  const prop = run.roomProps?.[run.currentNode]?.[index];
  if (!prop || prop.used) return { ok: false };
  if (prop.owner !== undefined && prop.owner !== run.playerId) return { ok: false, reason: "not-yours" }; // 多人：只屬於某位玩家的道具（料理鍋）
  const here = run.currentNode, hx = ctx.x, hy = ctx.y;
  switch (prop.kind) {
    case "choice": return pickChoice(content, run, prop, ctx);
    case "pot": { // 規格 Shrine_PotOfGreed：Random.Range(4,6) 袋，每袋 特殊金幣×0.1
      const p = P(content, "pot_of_greed");
      const gold = withLoot(run, (rng) => {
        const bags = p.count[0] + int(rng, p.count[1] - p.count[0] + 1);
        let sum = 0;
        for (let i = 0; i < bags; i++) sum += randomRound(rng, specialGold(run) * p.goldMult);
        return sum;
      });
      run.gold += gold; run.potOfGreed = true; prop.used = true;
      return { ok: true, event: "rmm.pot", gold };
    }
    case "disintegration": { // 規格 Shrine_Disintegration：付 min(90, 25+15×次數)% 生命 → 特殊金幣×0.275×(1+0.3×(次數−1))
      const p = P(content, "spawn_disintegration");
      const pct = Math.min(p.hpCostMax, p.hpCostBase + prop.uses * p.hpCostPerUse);
      const hpCost = ctx.maxHp * pct / 100;
      if (ctx.hp <= hpCost) return { ok: false, reason: "hp" };
      prop.uses++;
      const gold = withLoot(run, (rng) => randomRound(rng, specialGold(run) * p.goldMult * (1 + p.perUse * (prop.uses - 1))));
      run.gold += gold;
      const dust = dustIncome(content, run, disintegrateDust(content, run, gold), "disintegrate"); // 星座「拆祠」（Yubar）：另得夢塵（夢塵癮另加）
      run.dust += dust;
      if (prop.uses >= p.maxUses) prop.used = true;
      return { ok: true, event: "rmm.disintegrate", gold, dust, hpCost };
    }
    case "stash": { // 規格 Shrine_HiddenStash：六種結果之一
      const p = P(content, "hidden_stash");
      prop.used = true;
      return withLoot(run, (rng) => {
        const items = [];
        let gold = 0, dust = 0, score = 0;
        const sk = () => { const r = highRarity(rng); score += RARITY_ORDER.indexOf(r); items.push(rollSkillOf(content, run, rng, [r])); };
        const gm = () => { const r = highRarity(rng); score += RARITY_ORDER.indexOf(r); items.push(rollEssenceOf(content, run, rng, [r])); };
        const c = int(rng, 6);
        if (c === 0) { sk(); sk(); sk(); }
        else if (c === 1) { sk(); gm(); gm(); }
        else if (c === 2) { gm(); gm(); gm(); }
        else if (c === 3) { gold = randomRound(rng, specialGold(run) * range(rng, ...p.goldRange)); gm(); }
        else if (c === 4) { dust = randomRound(rng, specialGold(run) * range(rng, ...p.goldRange)); gm(); }
        else { const it = rollSkillOf(content, run, rng, ["rare"]); it.level += p.bonusSkillLevel; items.push(it); } // 規格是一個固定的整人記憶（噴嚏）+5 級；本作沒有 → 隨機稀有記憶 +5 級（本作設計）
        dust = dustIncome(content, run, dust, "stash");
        run.gold += gold; run.dust += dust;
        const placed = items.map((it, i) => dropItem(run, it, prop.x + (i - (items.length - 1) / 2) * 1.1, prop.y + 1.4));
        return { ok: true, event: "rmm.stash", items: placed, gold, dust, jackpot: score >= p.jackpot };
      });
    }
    case "backpack": { // 商人的背包（規格 Shrine_Merchant_Backpack：40% 一個記憶、否則一個精華；src/content/hunted.js）
      prop.used = true;
      const item = withLoot(run, (rng) => (nextFloat(rng) <= MERCHANT_BACKPACK.spawnSkillRatio ? rollSkill(content, run, rng) : rollEssence(content, run, rng)));
      return { ok: true, event: "item.drop", items: [dropItem(run, item, prop.x, prop.y + 1.4)] };
    }
    case "destiny": { // 規格 Shrine_Destiny：領取展示中的精華（每人一次；獻祭後會再出現新的）
      if (!prop.offer) return { ok: false, reason: "empty" };
      const def = content.get(prop.offer);
      const item = withLoot(run, (rng) => { const [lo, hi] = ESSENCE_QUALITY[def.rarity] ?? [25, 30]; return { kind: "essence", id: def.id, quality: Math.max(10, Math.round(range(rng, lo, hi) / 10) * 10) }; });
      prop.offer = null;
      const placed = dropItem(run, item, prop.x, prop.y + 1.4);
      return { ok: true, event: "item.drop", items: [placed] };
    }
    case "strayMemory": {
      prop.used = true;
      const target = startStrayMemory(content, run);
      return { ok: true, event: "rmm.strayMemory", node: target };
    }
    case "hatred": {
      prop.used = true;
      addChoiceGroup(run, here, { x: prop.x, y: prop.y }, "hatred", prop.choices.map((strength) => ({ type: "hatred", strength })));
      return { ok: true, event: "rmm.open" };
    }
    case "fallenStar": { // 規格 Shrine_FallenStar：本作設計——在本角色的其他被動裡選一個換上（沒有的話給一顆稀有以上精華）
      prop.used = true;
      const ids = content.get(run.heroId).slots.identity.filter((id) => id !== run.equipment.identity && content.has(id)).slice(0, P(content, "fallen_star").choices);
      if (!ids.length) {
        const item = withLoot(run, (rng) => rollEssence(content, run, rng, "rare"));
        return { ok: true, event: "item.drop", items: [dropItem(run, item, prop.x, prop.y + 1.4)] };
      }
      addChoiceGroup(run, here, { x: prop.x, y: prop.y }, "identity", ids.map((id) => ({ type: "identity", id })));
      return { ok: true, event: "rmm.open" };
    }
    case "hatredReward": return useHatredReward(content, run, prop);
    case "artifactGiver": { // 神器給予者：看一看＝拿起神器（一次），星塵換夢塵
      const dust = dustIncome(content, run, Math.round(ARTIFACT_STARDUST * DUST_PER_STARDUST), "artifact");
      run.dust += dust; prop.used = true;
      return { ok: true, event: "rmm.artifact", dust, id: prop.artifact };
    }
    default: return { ok: false };
  }
}

/** 憎恨的獎賞（規格 Shrine_Hatred_Reward）：依強度加權抽 金幣／夢塵／記憶／精華／混沌祭壇（無詛咒時沒有混沌）。 */
function useHatredReward(content, run, prop) {
  const p = P(content, "spawn_hatred"), s = prop.strength;
  prop.used = true;
  const tiers = [["common"], ["common", "rare"], ["rare", "epic"], ["epic", "legendary"]][s];
  return withLoot(run, (rng) => {
    const w = [p.weights.gold, p.weights.dust, p.weights.skill, p.weights.gem, s > 0 ? p.weights.chaos : 0];
    let r = nextFloat(rng) * w.reduce((a, b) => a + b, 0), k = 0;
    while (k < w.length - 1 && r >= w[k]) { r -= w[k]; k++; }
    const dev = () => 1 + range(rng, -p.deviation, p.deviation);
    if (k === 0) { const gold = randomRound(rng, specialGold(run) * p.goldMultipliers[s] * dev()); run.gold += gold; return { ok: true, event: "rmm.gold", gold }; }
    if (k === 1) { const dust = dustIncome(content, run, randomRound(rng, specialDust(content, run) * p.dustMultipliers[s] * dev()), "hatred"); run.dust += dust; return { ok: true, event: "rmm.dust", dust }; }
    if (k === 2) { const it = rollSkillOf(content, run, rng, tiers); if (s > 0) it.level += p.bonusLevel; return { ok: true, event: "item.drop", items: [dropItem(run, it, prop.x, prop.y + 1.4)] }; }
    if (k === 3) { const it = rollEssenceOf(content, run, rng, tiers); if (s > 0) it.quality += p.bonusQuality; return { ok: true, event: "item.drop", items: [dropItem(run, it, prop.x, prop.y + 1.4)] }; }
    return { ok: true, event: "rmm.open", chaos: { high: s >= 2, rarities: tiers } };
  });
}
/** 憎恨的獎賞抽到混沌祭壇時，session 在 withLoot 之外再擺選項珠（避免巢狀使用掉落亂數流）。 */
export function placeHatredChaos(content, run, prop, chaos) {
  return addChaosChoices(content, run, run.currentNode, { x: prop.x, y: prop.y }, chaos);
}

// ---------------------------------------------------------------- 編輯面板「升級」（末日之口、昇華祭壇、命運祭壇的獻祭）

export const EDIT_SHRINES = ["well", "maw", "ascension", "destiny"];
/** 編輯面板顯示用的「目前站在哪座可編輯祭壇旁」（session.nearWell 每次檢查時更新；只影響顯示的價格）。 */
export const EDIT_CONTEXT = { prop: null, run: null };

// 被動（slot "identity"）：末日之口可以升（規格 Shrine_MawOfDoom 只看 isLevelUpEnabled）；昇華祭壇的價格是 null（規格拒絕 Identity 稀有度），命運祭壇只收精華
const entryOf = (run, target) => (target.kind === "skill" ? (target.slot === "identity" ? identityEntry(run.equipment) : run.equipment.slots[target.slot]) : run.equipment.gems[target.slot]?.[target.index]);

/** 命運祭壇獻祭要扣的品質（規格 GetRerollCost）。 */
export function destinyCost(content, prop) {
  const p = P(content, "spawn_destiny"), [lo, hi] = ESSENCE_QUALITY.rare;
  return Math.max(roundEven((Math.max((lo + hi) * 0.5 * p.rerollQualityCost, p.minCost) * (1 + p.costAmpPerUse * prop.rerolls)) / 10) * 10, p.minCost);
}
/** 這座祭壇對這個物品的價格（末日之口：金幣；昇華：金幣；命運：品質）。null＝不能對它用。 */
export function editShrineCost(content, prop, entry, run = EDIT_CONTEXT.run) {
  if (prop.kind === "maw") return Math.round(P(content, "maw_of_doom").costPerUse * prop.uses * mawPriceMultiplier(content, run) * limboCostMult(run)); // 星座「淨口之星」折扣；×靈薄獄
  if (prop.kind === "ascension") {
    const p = P(content, "spawn_ascension"), rarity = rarityOf(content.get(entry.id));
    return NEXT_RARITY[rarity] ? roundEven((p.cost[rarity] ?? 30) * (1 + p.costPerUse * prop.uses) * limboCostMult(run)) : null; // ×靈薄獄
  }
  if (prop.kind === "destiny") return entry.kind === "essence" ? destinyCost(content, prop) : null;
  return null;
}

/** 在可編輯祭壇旁對一個記憶／精華按「升級」。target：{ kind:"skill", slot } | { kind:"essence", slot, index }。 */
export function useEditShrine(content, run, index, target) {
  const prop = run.roomProps?.[run.currentNode]?.[index];
  const entry = entryOf(run, target);
  if (!prop || !entry || prop.used) return { ok: false };
  const item = { kind: target.kind, ...entry };
  const cost = editShrineCost(content, prop, item, run);
  if (cost === null) return { ok: false, reason: "invalid" };
  if (prop.kind === "maw") { // 規格 Shrine_MawOfDoom：金幣 20×次數、吞掉機率 min(0.08×次數, 0.5)（精華在 <0.2 時再 −0.03）
    const p = P(content, "maw_of_doom");
    if (run.gold < cost) return { ok: false, reason: "gold" };
    let chance = Math.min(p.destroyPerUse * prop.uses, p.destroyMax);
    if (target.kind === "essence" && chance < 0.2) chance -= p.gemDestroyDiscount;
    run.gold -= cost; prop.uses++;
    const destroyed = withLoot(run, (rng) => nextFloat(rng) < chance);
    if (destroyed && (mawProtects(content, run) || entry.identity)) { if (target.kind === "skill") entry.level = 1; else entry.quality = 10; } // 星座「淨口之星」：不吞，改成重設；被動被吞＝回到 1 級（被動不能沒有——假設）
    else if (destroyed) removeEntry(run, target);
    else if (target.kind === "skill") entry.level = (entry.level ?? 1) + 1;
    else entry.quality += p.gemAddedQuality;
    return { ok: true, cost, destroyed, event: destroyed ? "rmm.devoured" : "rmm.mawUpgrade" };
  }
  if (prop.kind === "ascension") { // 規格 Shrine_Ascension：換成下一個稀有度的隨機同類（等級／品質不變）
    const p = P(content, "spawn_ascension"), next = NEXT_RARITY[rarityOf(content.get(entry.id))];
    if (prop.uses >= p.maxUses) return { ok: false, reason: "used" };
    if (run.gold < cost) return { ok: false, reason: "gold" };
    const equippedGems = ACTIVE_SLOTS.flatMap((s) => run.equipment.gems[s].filter(Boolean).map((g) => g.id));
    const rolled = withLoot(run, (rng) => (target.kind === "skill" ? rollSkillOf(content, run, rng, [next]) : rollEssenceOf(content, run, rng, [next], equippedGems)));
    if (rarityOf(content.get(rolled.id)) !== next) return { ok: false, reason: "no-pool" }; // 本作沒有那個稀有度的物品
    run.gold -= cost; prop.uses++;
    if (prop.uses >= p.maxUses) prop.used = true;
    const from = entry.id;
    entry.id = rolled.id;
    entry.uid = run.uidSeq++; // 換成另一個物品：新的 uid（重建英雄時不沿用舊技能的冷卻與狀態）
    return { ok: true, cost, event: "rmm.ascend", from, to: rolled.id };
  }
  if (prop.kind === "destiny") { // 規格 Shrine_Destiny 獻祭：扣品質（不夠就整顆毀掉），重抽展示的精華（稀有度至少和獻祭的一樣）
    const rarity = content.get(entry.id).rarity ?? "common";
    const destroyed = entry.quality - cost < 10;
    if (destroyed) removeEntry(run, target); else entry.quality -= cost;
    prop.rerolls++;
    withLoot(run, (rng) => {
      const rolledRarity = nextFloat(rng) < 0.7 ? "common" : "rare";
      const r = RARITY_ORDER.indexOf(rolledRarity) < RARITY_ORDER.indexOf(rarity) ? rarity : rolledRarity;
      for (let i = 0; i < 10; i++) { const g = rollEssenceOf(content, run, rng, [r]); if (g.id !== prop.offer) { prop.offer = g.id; break; } }
    });
    return { ok: true, cost, destroyed, event: "rmm.destinyReroll", offer: prop.offer };
  }
  return { ok: false };
}

function removeEntry(run, target) {
  if (target.kind === "skill") run.equipment.slots[target.slot] = null;
  else run.equipment.gems[target.slot][target.index] = null;
}

/** 新的一局欄位（舊存檔沒有也能用）：run.chaos、run.curses、run.potOfGreed。 */
export const runFxOf = (run) => ({ chaos: run.chaos ?? {}, curses: (run.curses ?? []).map(({ id, strength }) => ({ id, strength })) });

