// 共用的「測試場地」：把房間、英雄、敵人擺好、準備開打。測試只說要哪一種場景、有什麼不同。
// 負責：建房間（七種場景：emptyRoom／skillArena／enemyArena／bossArena＋bossReady／zoneArena／markedRoom（幻膚、獵人、小頭目、靈薄獄）／runRoom（從真的一局走進某種節點，例：商人房）；技能特效的施放場 castWorld＋castTick＋castScript）、「什麼都不按」的輸入 idle、推進 N 個 tick 的 advance、
// 配裝與擺敵人的小工具（startingGear／equip／fullStars／foesOf／lineUp／placeEnemy）。別的測試檔不直接呼叫 createWorld（例外清單在 tests/arena_guard.mjs）。
// 呼叫者：tests/*.test.mjs；施放場也給特效工具與 HD-2D 的技能對照頁（demos/hd2d_fx/）；首領場也給絕望首領環形預警的對照頁（demos/hd2d_despair/）——兩頁都在瀏覽器裡跑：這個檔不能 import node 的模組。整局流程的測試走 tests/harness.mjs／multi_harness.mjs，不經過這裡。
// 缺場景或缺選項就擴充這個檔，不要在測試檔裡另外建房間（tests/arena.test.mjs 是它自己的測試）。

import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { generateEncounter, withSectionWaves } from "../src/run/encounters.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { applyMirageSkin } from "../src/sim/mirage_skin.js";
import { applyHunterBuff } from "../src/sim/hunted.js";
import { applyCurses } from "../src/sim/curses.js";

let shared = null;
/** 遊戲內容（全部測試共用一份，第一次用到才建）。會改內容或登錄表的測試自己另外 createContent()。 */
export const sharedContent = () => (shared ??= createContent());

/** 「什麼都不按」的輸入；extra 蓋過個別欄位（例：idle({ q: true })）。 */
export const idle = (extra = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra });

/** 推進 n 個 tick。input＝每個 tick 都用的輸入，或 (i) => 第 i 個 tick 的輸入；沒給＝什麼都不按。 */
export function advance(world, n, input = null) {
  for (let i = 0; i < n; i++) stepWorld(world, typeof input === "function" ? input(i) : input ?? idle());
  return world;
}

/** 角色的起始配裝（每次新的一份，可以直接改 slots／gems／identity）。picks＝起始記憶的選擇，seed＝那一局的種子。 */
export function startingGear(heroId = "hero.verdedge", { seed = 1, picks, content = sharedContent() } = {}) {
  return newRun(content, { seed, heroId, ...(picks ? { picks } : {}) }).equipment;
}

/** 記憶放進槽裡時用的固定物品編號（沒有自己指定 uid 的時候）。 */
const SLOT_UID = { q: 91, r: 92, w: 93, e: 94 };

/**
 * 改配裝：slots＝{ q, w, e, r }，每個槽可以是記憶 id（等級 1）、{ id, level, uid }、null（清空）；沒寫的槽不動（保留起始記憶）。
 * identity／movement／basic＝換掉那個固定槽的記憶。回傳同一份 equipment。
 */
export function equip(equipment, { identity, movement, basic, ...slots } = {}) {
  for (const [slot, v] of Object.entries(slots)) {
    if (!(slot in SLOT_UID)) throw new Error(`equip：沒有 ${slot} 這個槽（只有 q／w／e／r／identity／movement／basic）`);
    if (v === undefined) continue;
    equipment.slots[slot] = v === null ? null : typeof v === "string" ? { uid: SLOT_UID[slot], id: v, level: 1 } : { uid: v.uid ?? SLOT_UID[slot], id: v.id, level: v.level ?? 1 };
  }
  if (identity !== undefined) equipment.identity = identity;
  if (movement !== undefined) equipment.movement = movement;
  if (basic !== undefined) equipment.basic = basic;
  return equipment;
}

/** 星座 id 清單 → 每顆都點到最高等級的星座設定（給英雄設定的 stars）。 */
export const fullStars = (ids) => ids.map((id) => ({ id, level: sharedContent().get(id).params.values.length }));

/** 場上活著的敵人（照出生順序）。 */
export const foesOf = (world) => world.entities.filter((e) => e.type === "enemy" && e.alive);

/**
 * 把活著的敵人排成一排，放在英雄前方 dist 格（左右間隔 gap），並結束牠們的出生演出。
 * hold＝true：另外取消牠們正在出的招、生命補到至少一半（每個 tick 呼叫一次＝敵人釘在原地、不出招、不會死）。
 */
export function lineUp(world, dist = 2.5, { gap = 1.2, hold = false } = {}) {
  const h = world.hero;
  foesOf(world).forEach((e, i) => {
    e.x = h.x + (i - 1) * gap; e.y = h.y - dist; e.spawning = false;
    if (hold) { e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); }
  });
  return world;
}

/** 在英雄旁邊（dx, dy）放一隻敵人；opts 照 createEnemy（scale、spawnTime、miniBoss…）。回傳那隻敵人。 */
export function placeEnemy(world, enemyId, dx, dy, opts = {}) {
  return createEnemy(world, enemyId, world.hero.x + dx, world.hero.y + dy, opts);
}

/**
 * 所有場景共用的建房間。每種場景只決定「遭遇長什麼樣」，其餘照這裡的預設。
 * 英雄：heroId＋equipment（沒給＝起始配裝）＋hero（其他英雄設定：stars、starState、level、runFx…）；
 * 或直接給整份 heroSetup（從一局導出的，例 heroSetupOf(run, hp)）；多位英雄＝heroSetups（每位一份，照座位順序）。
 * world＝其他要原樣交給 createWorld 的房間設定（mods、props、mirage、lucid、limbo…）。
 */
function build({ content = sharedContent(), room = "room.grove_crossing", seed = 5, depth = 1, nodeType = "combat", heroId = "hero.verdedge", equipment = null, hero = {}, heroSetup = null, heroSetups = null, log = false, world = {} }, encounter) {
  const heroes = heroSetups ? { heroSetups } : { heroSetup: heroSetup ?? { heroId, equipment: equipment ?? startingGear(heroId, { content }), hp: null, ...hero } };
  const w = createWorld({ content, roomId: room, roomSeed: seed, nodeType, depth, encounter, ...heroes, ...world });
  if (log) w.eventLog = [];
  return w;
}

/**
 * 空房間：只有英雄。
 * encounter："empty"（預設；空的波次：走進去才開始、過一下才算清完）或 "none"（沒有遭遇：一建好就已清、出口開）。
 * scale＝怪物倍率（之後自己放的敵人會用到；null＝遭遇設定裡不帶倍率）；initialDelay＝進場到開戰的秒數；encounterExtra＝其他遭遇欄位（difficulty、zoneIndex…）。
 * enemies＝額外放的敵人 [{ id, dx, dy, ...createEnemy 的選項 }]（相對英雄的位置）。其餘選項見 build。
 */
export function emptyRoom({ encounter = "empty", scale = { hp: 1, damage: 1 }, initialDelay, encounterExtra = {}, enemies = [], ...rest } = {}) {
  if (encounter !== "empty" && encounter !== "none") throw new Error(`emptyRoom 的 encounter 只能是 "empty" 或 "none"（收到 ${encounter}）`);
  const enc = { kind: encounter === "none" ? "none" : "waves", ...(scale === null ? {} : { scale }), ...(initialDelay === undefined ? {} : { initialDelay }), ...(encounter === "none" ? {} : { waves: [] }), ...encounterExtra };
  const w = build(rest, enc);
  for (const { id, dx, dy, ...opts } of enemies) placeEnemy(w, id, dx, dy, opts);
  return w;
}

/** 技能測試場預設的三隻敵人。 */
const PRACTICE_FOES = ["enemy.buttonback", "enemy.buttonback", "enemy.slatepincer"];

/** 一波敵人的遭遇設定。enemies＝敵人 id、{ id, miniBoss… }，或它們的陣列（物件原樣交出去，不補欄位）。 */
function waveOf(enemies, spawnInterval = 0.05, extra = {}) {
  return { enemies: [].concat(enemies).map((e) => (typeof e === "string" ? { id: e } : e)), nextAtPopulation: 0, timeout: 999, spawnInterval, ...extra };
}

/**
 * 技能測試場：英雄帶著要測的記憶／精華／星座，一波敵人已經出來，暖身完成（往前走 40 tick 觸發封門＋站 90 tick）。
 * enemies＝這一波的敵人 id（預設兩隻鈕甲＋一隻板鉗）；scale＝怪物倍率（預設生命 ×20、不會打痛人）；
 * warmup＝false 就不暖身（敵人還沒出來）；line＝暖身後把敵人排在英雄前方幾格（沒給＝不排，留在出生的位置）；
 * log＝true 在暖身前開始記事件。配裝用 startingGear＋equip 準備好再傳 equipment。其餘選項見 build。
 */
export function skillArena({ enemies = PRACTICE_FOES, scale = { hp: 20, damage: 0 }, warmup = true, line = null, encounterExtra = {}, ...rest } = {}) {
  const w = build(rest, { kind: "waves", scale, initialDelay: 0.1, waves: [waveOf(enemies)], ...encounterExtra });
  if (warmup) { advance(w, 40, idle({ my: -1 })); advance(w, 90); }
  if (line !== null) lineUp(w, line);
  return w;
}

/**
 * 區域敵人場：英雄對上指定的敵人，敵人照原本的 AI 打（不暖身：走進去才開戰）。
 * enemies＝第一波：敵人 id、{ id, miniBoss: true }，或它們的陣列；laterWaves＝後面幾波（每波一份同樣寫法的清單）。
 * scale＝整份怪物倍率（預設生命 ×1、傷害 ×0.3；困難版另外帶 hardBoss／specialSkill）；
 * initialDelay＝進場到開戰的秒數（null＝遭遇設定裡不帶）；spawnInterval＝同一波每隻之間隔幾秒；waveExtra＝每一波另外帶的欄位（timeout、miniBoss…）；
 * encounterExtra＝其他遭遇欄位（difficulty…）。房間用 room 指定，其餘選項見 build。
 */
export function enemyArena(enemies, { laterWaves = [], scale = { hp: 1, damage: 0.3 }, initialDelay = 0.1, spawnInterval = 0.05, waveExtra = {}, encounterExtra = {}, ...rest } = {}) {
  const waves = [enemies, ...laterWaves].map((list) => waveOf(list, spawnInterval, waveExtra));
  return build(rest, { kind: "waves", scale, ...(initialDelay === null ? {} : { initialDelay }), waves, ...encounterExtra });
}

/**
 * 首領場：首領房＋指定的首領（還沒開戰；用 bossReady 走到開戰）。
 * scale＝整份怪物倍率（困難版帶 hardBoss、特殊招式帶 specialSkill）；initialDelay 與 encounterExtra 同 enemyArena。
 * 房間用 room 指定（每位首領自己的房間），其餘選項見 build。
 */
export function bossArena(bossId, { scale = { hp: 1, damage: 0.3 }, initialDelay = 0.1, encounterExtra = {}, ...rest } = {}) {
  return build({ nodeType: "boss", ...rest }, { kind: "boss", boss: bossId, scale, ...(initialDelay === null ? {} : { initialDelay }), ...encounterExtra });
}

/**
 * 區域原版房間：這一區戰鬥房池（boss＝首領房池）的第一間，波次照一局的生成（generateEncounter＋區段波次）——量測頁 demos/perf/scenes.js 的固定場景同一個做法。
 * seed＝房間種子（也是起始配裝的種子）；cleared＝已清房數；zoneIndex＝區域索引（越高波數與人口越多）；tough＝敵人生命再乘幾倍（場上才會累積很多隻）；
 * 首領房：首領 6 倍血、0.2 秒開戰。英雄 5 級、不會倒（devGod）；戰鬥房的英雄放在第一個戰鬥區段的中心。其餘選項見 build（heroId…）。
 */
export function zoneArena(zoneId, { boss = false, room: roomId = null, seed = 1, cleared = 0, zoneIndex = 0, tough = 0, heroId = "hero.verdedge", content = sharedContent(), ...rest } = {}) {
  const zone = content.get(zoneId), room = roomId ?? (boss ? zone.params.roomPools.boss[0] : zone.params.roomPools.combat[0]); // room＝指定那一區的哪一間（#39；不給＝第一間）
  const opts = { nodeType: boss ? "boss" : "combat", roomSeed: seed, clearedCount: cleared, difficulty: "normal", zoneIndex };
  let enc = withSectionWaves(content, zone, generateEncounter(content, zone, opts), opts, content.get(room).params.combatSections ?? 0);
  if (boss) enc = { ...enc, initialDelay: 0.2, scale: { ...enc.scale, bossHp: (enc.scale.bossHp ?? 1) * 6 } };
  if (tough) enc = { ...enc, scale: { ...enc.scale, hp: (enc.scale.hp ?? 1) * tough } };
  const equipment = newRun(content, { seed, heroId }).equipment;
  const w = build({ content, room, seed, depth: 3, nodeType: opts.nodeType, heroSetup: { heroId, equipment, hp: null, level: 5 }, ...rest }, enc);
  const sec = w.room.sections?.find((x) => x.combat);
  if (sec?.pivot && !boss) { w.hero.x = sec.pivot.x; w.hero.y = sec.pivot.y; }
  w.devGod = true;
  return w;
}

/**
 * 首領場走到開戰：往前走 walk 個 tick 再站著，直到首領「準備好了」，回傳首領。
 * until(首領, world)＝什麼叫準備好了（預設：AI 已初始化 ai.init；要另外等過場結束、出生完成的自己寫）；
 * keepAlive＝每個 tick 把英雄補滿血；each(首領, world)＝首領在場的每個 tick、檢查之前先做的事。
 * 每個 tick 的順序：走一步 → 補血 → 找首領 → each → until。10 秒內沒準備好就丟錯。
 */
export function bossReady(world, bossId, { walk = 50, keepAlive = false, until = (b) => b.ai.init, each = null } = {}) {
  for (let i = 0; i < 600; i++) {
    stepWorld(world, idle({ my: i < walk ? -1 : 0 }));
    if (keepAlive) world.hero.hp = world.hero.maxHp;
    const b = world.entities.find((e) => e.alive && e.contentId === bossId);
    if (!b) continue;
    each?.(b, world);
    if (until(b, world)) return b;
  }
  throw new Error(`首領 ${bossId} 沒有開始`);
}

/**
 * 「頭上有記號的敵人」房間（HD-2D 畫面測試用）：暮穗林第一間原版戰鬥房，英雄在第一個戰鬥區段的中心，身邊擺好：
 *   聖庇幻膚（mirage.sanctification）＋旁邊兩隻會被庇護的鈕甲、迷惘幻膚（mirage.delusion）、獵人、獵人＋幻膚、帶指定特技的小頭目。
 * 敵人不會打痛人（傷害 ×0）；limbo＝靈薄獄深度（0＝沒開；開了小頭目有首領裝飾、房間外圍有結晶）；effect＝小頭目的特技 id；
 * curses＝英雄身上的詛咒 [{ id, strength }]（預設「心錨」：站著 1.25 秒後地上出現錨）。
 * 回傳 world（已經推進 settle 個 tick：出生演出結束、聖庇開始連線、心錨落下）。其餘選項見 build（heroId、seed…）。
 */
export function markedRoom({ limbo = 0, effect = "ice_aura", curses = [{ id: "anchor_of_mind", strength: 1 }], settle = 90, content = sharedContent(), seed = 4103, ...rest } = {}) {
  const room = content.get("zone.duskhusk").params.roomPools.combat[0];
  const w = emptyRoom({ room, seed, content, scale: { hp: 4, damage: 0 }, world: limbo ? { limbo: { depth: limbo } } : {}, ...rest });
  const sec = w.room.sections?.find((x) => x.combat);
  if (sec?.pivot) { w.hero.x = sec.pivot.x; w.hero.y = sec.pivot.y; }
  const put = (id, dx, dy, opts = {}) => placeEnemy(w, id, dx, dy, { scale: { hp: 4, damage: 0 }, ...opts });
  applyMirageSkin(w, put("enemy.slatepincer", -3, -3), "mirage.sanctification");
  put("enemy.buttonback", -4.5, -2); put("enemy.buttonback", -1.8, -4.2);
  applyMirageSkin(w, put("enemy.mossbladder", 3, -3), "mirage.delusion");
  applyHunterBuff(w, put("enemy.bristlefoot", 0, -5), 2);
  applyMirageSkin(w, applyHunterBuff(w, put("enemy.buttonback", 4, 1), 1), "mirage.oblivion");
  put("enemy.bristlefoot", -4, 2, { miniBoss: true, spec: { miniBossEffect: effect } });
  for (const e of foesOf(w)) e.hp = Math.max(1, e.hp - 1); // 受傷才有血條：讓頭上的記號整組疊起來
  if (curses.length) applyCurses(w, w.hero, curses);
  advance(w, settle);
  return w;
}

/**
 * 從真的一局（session，跟瀏覽器同一份流程）走進地圖上第一個 nodeType 的節點（"merchant"＝商人房、"combat"…），回傳 { session, world }。
 * 房間裡的祭壇、地上物品、商人、攤位、房間道具（world.loot）都是 session 同步的，不是手寫的。difficulty＝難度。
 */
export function runRoom(nodeType, { seed = 7, heroId = "hero.verdedge", difficulty = "normal", content = sharedContent() } = {}) {
  const session = createSession({ content, storage: createMemoryStorage() });
  session.newRun({ seed, heroId, picks: {}, difficulty });
  const node = session.run.map.nodes.findIndex((n) => n.type === nodeType);
  if (node < 0) throw new Error(`runRoom：這一局的地圖沒有 ${nodeType} 節點`);
  const r = session.dev({ type: "tp", node });
  if (!r.ok || !session.world) throw new Error(`runRoom：走不進 ${nodeType} 節點（${r.reason ?? ""}）`);
  return { session, world: session.world };
}

// ---------- 技能特效的施放場（特效解析快照、特效大小檢查、HD-2D 對照頁共用） ----------

const ownerOf = (skillId, content) => content.all("hero").find((h) => Object.values(h.slots).some((list) => list.includes(skillId))) ?? content.get("hero.verdedge");

/** 技能測試場：記憶裝在它的槽（可替換的裝 Q），W 放一把秘法匕首（「施放記憶後」的被動、回溯刻度要先放別的記憶）；gems＝插在 Q 槽的精華 id。 */
export function castWorld(skillId, gems = [], { content = sharedContent() } = {}) {
  const def = content.get(skillId), hero = ownerOf(skillId, content);
  const eq = startingGear(hero.id, { content });
  eq.gems.q = [0, 1, 2].map((i) => (gems[i] ? { uid: 800 + i, id: gems[i], quality: 50 } : null));
  if (def.slot === "identity") eq.identity = skillId; else if (def.slot === "movement") eq.movement = skillId; else if (def.slot === "basic") eq.basic = skillId; else eq.slots.q = { uid: 99, id: skillId, level: 1 };
  if (skillId !== "skill.mystic_dagger") eq.slots.w = { uid: 98, id: "skill.mystic_dagger", level: 1 };
  return skillArena({ heroId: hero.id, equipment: eq, scale: { hp: 4, damage: 1 }, line: 2.5, log: true, content });
}

/**
 * 施放場的按鍵腳本 { total, keys(i) }：每種槽位一份（記憶 def）；精華（gem: true）＝插在秘法匕首上，一直普攻＋放三次 Q。
 * minCharge: true＝蓄力類「按下馬上放開」（最小蓄力）的那一輪（特效大小檢查用）。
 */
export function castScript(def, { gem = false, minCharge = false } = {}) {
  if (gem) return { total: 260, keys: (i) => ({ attack: i < 200, q: i === 0 || i === 70 || i === 140 }) };
  if (def.slot === "basic") return { total: 200, keys: (i) => ({ attack: i < 150 }) }; // 普攻按住 2.5 秒（連段、第四下的被動）
  if (def.slot === "movement") return { total: 160, keys: (i) => ({ dodge: i === 0 || i === 80, mx: 1 }) };
  if (def.slot === "identity") return { total: 260, keys: (i) => ({ attack: i < 200, w: i === 30 }) }; // 被動：一直普攻＋放一次別的記憶
  if (minCharge) return { total: 120, keys: (i) => ({ q: i === 0 || i === 3 }) };
  return { total: 240, keys: (i) => ({ q: i === 0 || i === 70 }) }; // 按一下 → 70 tick 後再按（再按／蓄力放開）
}

/** 施放場的一個 tick：英雄與敵人都不會死（每 tick 補血），瞄準第一隻敵人。回傳這一 tick 新發的事件。 */
export function castTick(w, cmd) {
  const n0 = w.eventLog.length;
  const target = w.entities.find((e) => e.type === "enemy" && e.alive);
  stepWorld(w, idle({ ax: target?.x ?? w.hero.x, ay: target?.y ?? w.hero.y - 3, ...cmd }));
  for (const e of w.entities) if (e.type === "enemy" && e.alive) e.hp = Math.max(e.hp, e.maxHp * 0.5);
  w.hero.hp = Math.max(w.hero.hp, w.hero.maxHp * 0.6);
  return w.eventLog.slice(n0);
}
