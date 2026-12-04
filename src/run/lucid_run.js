// 清醒夢的一局層（純資料、可存檔）：開局記下勾選（run.lucidDreams，沒選就不寫欄位 → 存檔與重播不變）、跨房數值（run.lucidState）、
// 地圖與獵人（一路順風、狂野）、房間設定（lucidRoomConfig → world.js initLucid）、人口（繁殖過盛）、
// 宿命沼的「苦難之種」（每區第一個走進的房間放 3 顆選項珠；選了才給懲罰與獎勵）與它的詛咒、指引祭壇（魚鱗、閃夢瓶）。
// 呼叫者：src/run/run.js（newRun、enterNode、roomSetup、advanceZone、heroMaxHp）、src/run/room_props.js（選項珠 source "marsh"）、
//         src/run/session.js（syncPersist 寫回、指引祭壇）。資料：src/content/batches/lucid_dreams.js；房內：src/sim/lucid_dreams.js。
//
// 假設（規格本作對不上的地方）：
//   苦難之種：規格放在每區的起點房（Start 節點）；本作開局在地圖上、不玩起點房 → 放在每區「第一個走進的房間」（戰鬥房清房後才能選；選完才能離開）。
//   規格的特殊生成區域（樞光庭，useSpecialGeneration）不放。懲罰「首領多一個小頭目特技」（HeroicBossSpecialSkill）：特技系統有了（src/sim/miniboss_effects.js），還沒接到首領身上 → 權重 0。
//   幻膚開關沒開時「幻膚機率 +N%」不會有作用（規格同）→ 本作權重 0，不出這個選項。

import { LUCID_DREAMS, LUCID_BY_ID, MARSH, MARSH_PENALTIES, MARSH_TEMP_PENALTIES, MARSH_REWARDS } from "../content/batches/lucid_dreams.js";
import { createRng, hashSeed, nextFloat, int, range } from "../sim/rng.js";
import { pickPropSpot } from "../sim/prop_spots.js";
import { advanceHunter } from "./worldgen/hunter.js";
import { addChoiceGroup, specialGold, specialDust, rollSkillOf, rollEssenceOf, progressCurses } from "./room_props.js";
import { dropItem } from "./run.js";
import { dustIncome } from "./star_effects.js"; // 夢塵癮：撿到的夢塵另加
import { pickCurse, randomStrength } from "./curse_pool.js";
import { fishScalesOf, setFishScales } from "../sim/lucid_dreams.js";

const ORDER = LUCID_DREAMS.map((d) => d.id);
/** 只留認得的 id、去重複、照規格順序。 */
export const validLucid = (ids) => { const set = new Set(ids ?? []); return ORDER.filter((id) => set.has(id)); };
export const hasLucid = (run, key) => !!run?.lucidDreams?.includes(`lucid.${key}`);
const P = (key) => LUCID_BY_ID[`lucid.${key}`].params;
/** C# Mathf.RoundToInt（中點取偶數）。 */
const roundEven = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 || (d === 0.5 && f % 2 !== 0) ? f + 1 : f; };

/** newRun 最後呼叫：記下勾選並處理第一張地圖。沒有選＝什麼都不寫。 */
export function lucidNewRun(content, run, ids) {
  const list = validLucid(ids);
  if (!list.length) return;
  run.lucidDreams = list;
  run.lucidState = {};
  lucidOnMap(content, run);
}

/** 新地圖產生後（開局、每進一區）：一路順風＝獵人停用；狂野＝獵人立刻起步（規格 OnWorldGenerated：skippedTurns 歸零再推進一回合）。 */
function lucidOnMap(content, run) {
  const h = run.map?.hunter;
  if (!h || content.get(run.zoneId).params.world?.useSpecialGeneration) return;
  if (hasLucid(run, "wild") && h.skippedTurns > 0) {
    h.skippedTurns = 0;
    if (h.statuses[h.startIndex] === 0) advanceHunter(h, null, null); // 起點還沒標記：這一步只標記起點（不用距離與亂數）
  }
  if (hasLucid(run, "bon_voyage")) h.disabled = true; // 規格 isHuntAdvanceDisabled＋hunterStartNodeIndex −1：獵人不會出現
}

/** advanceZone 產生新地圖之後：魚鱗歸零、宿命沼的「本區」懲罰清掉、「離開這一區解除」的詛咒解除、地圖處理。 */
export function lucidOnZoneAdvance(content, run) {
  if ((run.curses ?? []).some((c) => c.type === "travelZone")) run.liftedCurses = [...(run.liftedCurses ?? []), ...progressCurses(run, "travelZone", 1)]; // 宿命沼「本區詛咒」（規格 QuestProgressType.TravelZone，需求 1）
  if (!run.lucidDreams?.length) return;
  const st = (run.lucidState ??= {});
  if (st.fishScales) st.fishScales = 0; // 規格 Se_FishScales.ClientEventOnZoneLoaded
  for (const k of Object.keys(st)) if (/^fishScales\d+$/.test(k)) delete st[k]; // 多人：其他玩家的魚鱗量（scalesKey）
  if (st.marsh) { st.marsh.zone = {}; st.marsh.mirageAnyZone = 0; st.marsh.mirageZone = {}; st.marsh.randomCurseZone = false; }
  lucidOnMap(content, run);
}

/** 繁殖過盛：每波人口（與同時在場上限）× 1.5（規格 maxAndSpawnedPopulationMultiplier）。 */
export const lucidPopulation = (run) => (hasLucid(run, "overpopulation") ? P("overpopulation").popMultiplier : 1);

/** 魚鱗量存在 run.lucidState 的哪個欄位：單人與多人的第一位＝fishScales（存檔格式不變）；多人的第 n 位＝fishScales<n>。run＝那位玩家的視角。 */
export const scalesKey = (run) => (run.playerIndex > 0 ? `fishScales${run.playerIndex}` : "fishScales");

/** 房間設定裡的清醒夢部分（world.js initLucid）。沒選＝null。 */
export function lucidRoomConfig(content, run, node, alreadyCleared) {
  if (!run.lucidDreams?.length) return null;
  const st = run.lucidState ?? {}, m = st.marsh;
  const add = (k) => (m?.perm?.[k] ?? 0) + (m?.zone?.[k] ?? 0);
  return {
    ids: run.lucidDreams.slice(),
    fresh: !alreadyCleared,
    fishScales: st[scalesKey(run)] ?? 0,
    specialDust: specialDust(content, run),
    huntLevel: run.map?.hunter?.huntLevel ?? 0,
    marsh: m ? {
      armor: add("armor"), maxHp: add("maxHp"), atkSpd: add("atkSpd"), movSpd: add("movSpd"),
      mirageAny: (m.mirageAny ?? 0) + (m.mirageAnyZone ?? 0),
      mirageTables: [m.mirageZone, m.miragePerm].filter((d) => d && Object.keys(d).length), // 規格 OnAfterSpawn：先擲本區的表，沒中再擲永久的表
    } : null,
  };
}

/** 走進節點（enterNode，在道具擺好之後）：拿掉上一房的暫時詛咒、本區每房隨機詛咒、第一個房間放苦難之種。 */
export function lucidOnEnterNode(content, run, nodeIndex, firstVisit) {
  if ((run.curses ?? []).some((c) => c.type === "transient")) run.curses = run.curses.filter((c) => c.type !== "transient"); // 規格：每次載入房間就銷毀（不提示）
  if (!hasLucid(run, "marsh_of_destiny")) return;
  const st = (run.lucidState ??= {});
  const m = (st.marsh ??= { perm: {}, zone: {}, mirageAny: 0, mirageAnyZone: 0, miragePerm: {}, mirageZone: {}, randomCurseZone: false, seeded: [], kills: [], killIndex: 0 });
  if (m.randomCurseZone) { // 規格 doRandomCurseEveryTravelThisZone：每次旅行抽一個（任何可行詛咒、強度在可用強度裡平均抽）
    const rng = createRng(hashSeed(`${run.seed}:marshCurse:${run.zoneIndex}:${run.visited.length}`));
    const id = pickCurse(content, run, rng);
    if (id) run.curses = [...(run.curses ?? []), { id, strength: randomStrength(rng, id), type: "transient", need: 1, progress: 0 }];
  }
  const zone = content.get(run.zoneId);
  if (!firstVisit || m.seeded.includes(run.zoneIndex) || zone.params.world?.useSpecialGeneration) return;
  const node = run.map.nodes[nodeIndex];
  if (!node.roomId || !content.has(node.roomId) || node.type === "boss") return;
  m.seeded.push(run.zoneIndex);
  placeMarshSeed(content, run, node, m);
}

// ---------------------------------------------------------------- 苦難之種

/** 規格 GetCurrentKillTimePerMonster：沒有紀錄＝60；去頭尾各 20%（超過 10 筆時）的平均 × 0.5＋中位數 × 0.5。 */
export function killTimePerMonster(kills) {
  if (!kills?.length) return MARSH.defaultKillTime;
  const list = kills.slice().sort((a, b) => a - b), median = list[Math.floor(list.length / 2)];
  const trim = list.length > 10 ? roundEven(list.length * MARSH.trimRatio) : 0;
  let n = 0, sum = 0;
  for (let i = trim; i < list.length - trim; i++) { n++; sum += list[i]; }
  return (sum / n) * 0.5 + median * 0.5;
}

/** 規格 AddChoice_GetPenaltyChanceWeight（＋本作：幻膚關著時「幻膚機率」為 0、小頭目特技為 0）。 */
function penaltyWeight(run, m, type) {
  const mirageFull = (m.mirageAny ?? 0) > 1 || Object.values(m.miragePerm ?? {}).reduce((s, v) => s + v, 0) > 1;
  if ((type === "mirageAny" || type === "mirageSpecific") && mirageFull) return 0;
  if (type === "mirageAny" && !run.mirageSkin) return 0;
  if (type === "heroicBoss") return 0;
  if (type === "randomCurseTravel" && m.randomCurseZone) return 0;
  return type === "armor" || type === "maxHp" ? MARSH.penaltyWeights.armor : MARSH.penaltyWeights.other;
}

function weighted(rng, list, weightOf) {
  const w = list.map(weightOf), total = w.reduce((s, x) => s + x, 0);
  if (total <= 0) return null;
  let r = nextFloat(rng) * total, k = 0;
  while (k < list.length - 1 && (w[k] <= 0 || r >= w[k])) { r -= w[k]; k++; }
  return list[k];
}

/** 規格 AddChoice_GetPenaltyParameter。strength 0 弱～3 極強；temp＝本區限定（×2）。 */
function penaltyParameter(content, run, m, rng, type, strength, temp) {
  const tk = temp ? MARSH.tempPenaltyMultiplier : 1;
  if (type === "armor" || type === "maxHp") {
    const num = Math.min(MARSH.hpFactorClamp[1], Math.max(MARSH.hpFactorClamp[0], MARSH.desiredMonsterLifetime / killTimePerMonster(m.kills)));
    let v = (num - 1) * 100 * MARSH.hpAdjustFactors[strength];
    if (type === "armor") v *= MARSH.armorMultiplier;
    return { n: roundEven(v / 5) * 5 * tk };
  }
  if (type === "atkSpd") return { n: MARSH.atkSpdPercentages[strength] * tk };
  if (type === "movSpd") return { n: MARSH.movSpdPercentages[strength] * tk };
  if (type === "mirageAny") return { n: MARSH.mirageSkinChancePercentages[strength] * tk };
  if (type === "mirageSpecific") {
    const skins = content.all("mirage").filter((d) => d.tier >= 0).map((d) => d.id).sort();
    return { n: MARSH.mirageSkinChancePercentages[strength] * tk, skin: skins[int(rng, skins.length)] };
  }
  if (type === "curseZone") {
    const cs = strength === 3 ? 3 : strength === 2 ? 2 : 1; // 規格：強＝重、極強＝極（弱／中不會有這個選項）
    const id = pickCurse(content, run, rng, cs);
    return id ? { curse: id, strength: cs } : null;
  }
  return {};
}

/** 規格 AddChoice_GetRewardParameter。 */
function rewardParameter(run, rng, reward, strength) {
  if (reward === "chaos" || reward === "memory" || reward === "essence") return { rarity: MARSH.rewardRarity[strength] };
  if (reward === "platinum") return { n: MARSH.platinumCoins[strength] };
  // 規格：金幣與夢塵都用 GetSpecialRewardAmount_Gold（夢塵也是金幣量；規格原樣），(int) 截斷
  const dev = MARSH.currencyRewardDeviation;
  return { n: Math.floor(specialGold(run) * MARSH.currencyRewardMultiplier[strength] * range(rng, 1 - dev, 1 + dev)) };
}

/** 規格 PopulateChoices：強或極強（各半）、中、弱各一個；隨機一個是本區限定。懲罰不重複。 */
export function marshChoices(content, run, m, rng) {
  const choices = [];
  const temp = int(rng, 3);
  const add = (strength, isTemp) => {
    let list = MARSH_PENALTIES.slice();
    if (isTemp) list = list.filter((p) => MARSH_TEMP_PENALTIES.includes(p));
    if (strength <= 1) list = list.filter((p) => !["heroicBoss", "randomCurseTravel", "curseZone"].includes(p));
    list = list.filter((p) => !choices.some((c) => c.penalty === p));
    if (!list.length) return;
    const penalty = weighted(rng, list, (p) => penaltyWeight(run, m, p));
    if (!penalty) return;
    const param = penaltyParameter(content, run, m, rng, penalty, strength, isTemp);
    if (!param) return;
    const reward = MARSH_REWARDS[int(rng, MARSH_REWARDS.length)];
    choices.push({ strength, penalty, temp: isTemp, ...param, reward, rewardValue: rewardParameter(run, rng, reward, strength) });
  };
  add(nextFloat(rng) < 0.5 ? 2 : 3, temp === 0);
  add(1, temp === 1);
  add(0, temp === 2);
  return choices;
}

function placeMarshSeed(content, run, node, m) {
  const rng = createRng(hashSeed(`${run.seed}:marsh:${run.zoneIndex}`));
  const props = (run.roomProps[node.index] ??= []);
  const room = content.get(node.roomId).params;
  const at = pickPropSpot(room, rng, { props }) ?? { x: room.altar?.x ?? (room.w ?? 20) / 2, y: (room.altar?.y ?? 10) + 3 };
  const options = marshChoices(content, run, m, rng);
  if (!options.length) return;
  const start = props.length;
  addChoiceGroup(run, node.index, at, "marsh", options);
  if (node.type === "combat") for (let i = start; i < props.length; i++) props[i].locked = true; // 戰鬥房：清房後才能選
}

/** 選項珠 source "marsh"（room_props.js pickChoice 呼叫）：套用懲罰（永久或本區）、給獎勵。回傳 session 要做的事（混沌祭壇、掉落物）。 */
export function applyMarshChoice(content, run, prop) {
  const o = prop.option, m = run.lucidState?.marsh;
  if (!m) return { ok: false };
  const bonus = o.temp ? m.zone : m.perm;
  if (["armor", "maxHp", "atkSpd", "movSpd"].includes(o.penalty)) bonus[o.penalty] = (bonus[o.penalty] ?? 0) + o.n;
  else if (o.penalty === "mirageAny") { if (o.temp) m.mirageAnyZone += o.n / 100; else m.mirageAny += o.n / 100; }
  else if (o.penalty === "mirageSpecific") { const d = o.temp ? m.mirageZone : m.miragePerm; d[o.skin] = (d[o.skin] ?? 0) + o.n / 100; }
  else if (o.penalty === "randomCurseTravel") m.randomCurseZone = true;
  let curse = null;
  if (o.penalty === "curseZone" && !(run.curses ?? []).some((c) => c.id === o.curse)) {
    curse = { id: o.curse, strength: o.strength, type: "travelZone", need: 1, progress: 0 };
    run.curses = [...(run.curses ?? []), curse];
  }
  const rng = createRng(hashSeed(`${run.seed}:marshPick:${run.zoneIndex}:${run.currentNode}`));
  const r = o.rewardValue ?? {}, out = { ok: true, event: "lucid.marsh", option: o, curse };
  if (o.reward === "chaos") out.chaos = { rarities: [r.rarity] }; // session 在旁邊擺混沌祭壇（同憎恨的獎賞）
  else if (o.reward === "memory") out.items = [dropItem(run, rollSkillOf(content, run, rng, [r.rarity]), prop.x, prop.y + 1.4)];
  else if (o.reward === "essence") out.items = [dropItem(run, rollEssenceOf(content, run, rng, [r.rarity]), prop.x, prop.y + 1.4)];
  else if (o.reward === "gold") { run.gold += r.n; out.gold = r.n; }
  else if (o.reward === "dust") { out.dust = dustIncome(content, run, r.n, "marsh"); run.dust += out.dust; }
  else if (o.reward === "platinum") run.platinum = (run.platinum ?? 0) + r.n;
  return out;
}

/** 苦難之種還沒選的選項珠在這個房間（world 出口要鎖住；src/sim/lucid_dreams.js 讀 world.loot.props）。 */
export const marshPending = (props) => (props ?? []).some((p) => p.kind === "choice" && p.source === "marsh" && !p.used);

// ---------------------------------------------------------------- 房間 → 一局

/** session syncPersist：把房內的魚鱗量、宿命沼的擊殺時間寫回 run。 */
export function syncLucidFromWorld(run, world) {
  const fx = world?.lucidFx;
  if (!fx || !run.lucidDreams?.length) return;
  const st = (run.lucidState ??= {});
  if (fx.fishScales) st[scalesKey(run)] = Math.round(fishScalesOf(world, world.heroes[run.playerIndex ?? 0]) * 100) / 100; // 多人：run＝那位玩家的視角，各存各的
  const m = st.marsh, samples = fx.marsh?.killSamples;
  if (m && samples?.length) {
    for (const v of samples.splice(0)) { // 規格 _killTimes：最多 200 筆，滿了循環覆蓋
      if (m.kills.length < MARSH.killSamples) m.kills.push(v);
      else { m.kills[m.killIndex] = v; m.killIndex = (m.killIndex + 1) % m.kills.length; }
    }
  }
}

/**
 * 指引祭壇用完（session）：魚鱗恢復 20%（祝福 60%）×(累積＋目前最大生命)；閃夢瓶＝不回血、改給夢塵（特殊夢塵 × Random(0.9,1.1) × 1.2）。
 * 回傳要回復的生命量（沒選清醒夢＝原本的 heal）。
 */
export function lucidGuidance(content, run, world, prop, heal) {
  const fx = world?.lucidFx;
  if (!fx) return heal;
  const hero = world.hero;
  const scales = fx.fishScales ? fishScalesOf(world, hero) : 0; // 用祭壇的那位英雄自己的魚鱗量
  if (scales > 0) {
    const fs = fx.fishScales, k = prop.blessed ? fs.blessedGuidanceRestore : fs.guidanceRestore;
    setFishScales(world, hero, scales - k * (scales + hero.maxHp)); // 累積量減少 → 最大生命加回來
    heal = hero.maxHp * (prop.healRatio ?? 0);
  }
  if (fx.flask) {
    const rng = createRng(hashSeed(`${run.seed}:flask:${run.zoneIndex}:${run.currentNode}:${prop.index ?? 0}`));
    const [lo, hi] = fx.flask.deviation, v = specialDust(content, run) * range(rng, lo, hi) * fx.flask.shrineAmount;
    const n = Math.floor(v) + (nextFloat(rng) < v - Math.floor(v) ? 1 : 0); // 規格 DewMath.RandomRoundToInt
    run.dust += dustIncome(content, run, n, "flask");
    return 0;
  }
  return heal;
}
