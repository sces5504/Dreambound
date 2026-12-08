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
 * scale＝怪物倍率（之後自己放的敵人會用到）；initialDelay＝進場到開戰的秒數；encounterExtra＝其他遭遇欄位（difficulty、zoneIndex…）。
 * enemies＝額外放的敵人 [{ id, dx, dy, ...createEnemy 的選項 }]（相對英雄的位置）。其餘選項見 build。
 */
export function emptyRoom({ encounter = "empty", scale = { hp: 1, damage: 1 }, initialDelay, encounterExtra = {}, enemies = [], ...rest } = {}) {
  if (encounter !== "empty" && encounter !== "none") throw new Error(`emptyRoom 的 encounter 只能是 "empty" 或 "none"（收到 ${encounter}）`);
  const enc = { kind: encounter === "none" ? "none" : "waves", scale, ...(initialDelay === undefined ? {} : { initialDelay }), ...(encounter === "none" ? {} : { waves: [] }), ...encounterExtra };
  const w = build(rest, enc);
  for (const { id, dx, dy, ...opts } of enemies) placeEnemy(w, id, dx, dy, opts);
  return w;
}
