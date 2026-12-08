// 共用的「測試場地」：把房間、英雄、敵人擺好、準備開打。測試只說要哪一種場景、有什麼不同。
// 負責：建房間（createWorld 只在這裡呼叫）、「什麼都不按」的輸入 idle、推進 N 個 tick 的 advance。
// 呼叫者：tests/*.test.mjs。整局流程的測試走 tests/harness.mjs／multi_harness.mjs，不經過這裡。
// 缺場景或缺選項就擴充這個檔，不要在測試檔裡另外建房間（tests/arena.test.mjs 是它自己的測試）。

import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { createEnemy } from "../src/sim/enemies/common.js";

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
 * 或直接給整份 heroSetup（從一局導出的，例 heroSetupOf(run, hp)）。world＝其他要原樣交給 createWorld 的房間設定（mods、props、mirage…）。
 */
function build({ content = sharedContent(), room = "room.grove_crossing", seed = 5, depth = 1, nodeType = "combat", heroId = "hero.verdedge", equipment = null, hero = {}, heroSetup = null, log = false, world = {} }, encounter) {
  const setup = heroSetup ?? { heroId, equipment: equipment ?? startingGear(heroId, { content }), hp: null, ...hero };
  const w = createWorld({ content, roomId: room, roomSeed: seed, nodeType, depth, encounter, heroSetup: setup, ...world });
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

/**
 * 技能測試場：英雄帶著要測的記憶／精華／星座，一波敵人已經出來，暖身完成（往前走 40 tick 觸發封門＋站 90 tick）。
 * enemies＝這一波的敵人 id（預設兩隻鈕甲＋一隻板鉗）；scale＝怪物倍率（預設生命 ×20、不會打痛人）；
 * warmup＝false 就不暖身（敵人還沒出來）；line＝暖身後把敵人排在英雄前方幾格（沒給＝不排，留在出生的位置）；
 * log＝true 在暖身前開始記事件。配裝用 startingGear＋equip 準備好再傳 equipment。其餘選項見 build。
 */
export function skillArena({ enemies = PRACTICE_FOES, scale = { hp: 20, damage: 0 }, warmup = true, line = null, encounterExtra = {}, ...rest } = {}) {
  const wave = { enemies: enemies.map((id) => ({ id })), nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 };
  const w = build(rest, { kind: "waves", scale, initialDelay: 0.1, waves: [wave], ...encounterExtra });
  if (warmup) { advance(w, 40, idle({ my: -1 })); advance(w, 90); }
  if (line !== null) lineUp(w, line);
  return w;
}
