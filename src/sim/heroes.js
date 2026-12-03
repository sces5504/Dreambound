// 多英雄的共用函式（多人合作的基礎；單人＝只有一位英雄，行為跟以前完全一樣）。
//
// world.heroes ＝ 房間裡每一位英雄（照座位順序；第一位＝單人的那一位）。
// world.hero   ＝「這段程式現在在處理的那位英雄」（焦點英雄），是一個唯讀屬性（world.js 定義），規則只有這幾條：
//   1. 更新某位英雄（他的輸入、招式、被動）時 → 他自己。
//   2. 更新某隻敵人時 → 牠現在的目標（targetHero）。所以敵人 AI 裡寫的 world.hero 就是「我在打的那位英雄」。
//   3. 延遲執行的東西（schedule 計時器、範圍判定、投射物）→ 建立它的那一方：敵人建立的＝那隻敵人「現在」的目標（敵人不在了就用建立當下的目標）；
//      英雄建立的＝那位英雄。建立時記下 focusEnemyId／focusHeroId，執行時還原（focusOn、pushTimerFocus）。
//   4. 其他地方（房間層級的系統）沒有焦點 → 只有一位英雄時就是他；多位英雄時是「沒指定」：
//      測試開 world.strictHero＝直接丟錯誤（抓出漏改的地方）；正式遊戲回傳第一位並記在 world.unfocusedReads（除錯用）。
//      房間層級的系統應該用 heroesOf／primaryHero／nearestHero，不要讀 world.hero。
// 這是一座「橋」：60 多個敵人與招式檔案不用改就能支援多位英雄。新程式請直接把英雄當參數傳，不要依賴焦點。
// 呼叫者：world.js（步進）、combat.js、areas.js、projectiles.js、statuses.js、enemies/common.js，以及各房間層級系統。

import { createRng, hashSeed, range } from "./rng.js";
import { dist2 } from "./geometry.js";

/** 房間裡的每一位英雄（含倒下的）。 */
export const heroesOf = (world) => world.heroes;

/** 第一位英雄（座位 0）。房間層級、目前還只照顧一位英雄的系統用它；多人要改成「每位英雄」的地方列在 docs/PLAN.md M4。 */
export const primaryHero = (world) => world.heroes[0] ?? null;

/** 用實體 id 找英雄（換配裝會重建英雄物件，但 id 不變）。 */
export function heroById(world, id) {
  for (const h of world.heroes) if (h.id === id) return h;
  return null;
}

/** 能被敵人當目標、能參與戰鬥的英雄：活著、沒有倒地（src/sim/knockout.js）、沒有離開這一局（hero.left）。失聯中（hero.away）的英雄還留在場上、會挨打，所以算。 */
export const isActiveHero = (hero) => !!hero && hero.alive && !hero.knockedOut && !hero.left;
/** 「人在線上」的英雄：能作戰而且沒有失聯。發獎、過房準備、區段到齊、物品保留、人數係數的 A 都看這個（規格 COOP_RULES 第 9 節）。 */
export const isPresentHero = (hero) => isActiveHero(hero) && !hero.away;
export const presentHeroes = (world) => world.heroes.filter(isPresentHero);
/**
 * 多人：這位英雄的隊友（在場、沒倒地、不含自己）。at＋r 有給＝只要離 at 在 r 格內的（算上身體半徑）。單人＝[]。
 * 「給友方」的治療／護盾／增益用它找隊友（規格 COOP_CONTENT_RULES「友方範圍」：範圍與條件照各能力自己的規格，不是一律全隊）。
 */
/**
 * 首領招式裡「＋英雄數／玩家數」的數量公式用（規格各首領文件）。單人永遠回傳 1（原本就寫死 1，結果不變）。
 *   playersOf＝這一局的玩家數（已經離開的不算；倒地的算）；standingOf＝還站著的英雄數（至少 1）。
 */
export const playersOf = (world) => (world.heroes.length <= 1 ? 1 : Math.max(1, world.heroes.filter((h) => !h.left).length));
export const standingOf = (world) => (world.heroes.length <= 1 ? 1 : Math.max(1, world.heroes.filter(isActiveHero).length));

export function matesOf(world, hero, at = null, r = Infinity) {
  if (world.heroes.length <= 1) return [];
  return world.heroes.filter((m) => m !== hero && isPresentHero(m) && (!at || Math.hypot(m.x - at.x, m.y - at.y) <= r + m.r));
}
/**
 * 多人的連線狀態（房主端 src/net/host.js 呼叫）：away＝失聯（清掉輸入、留在場上）；left＝保留期到了或主動離開（從這一局移除：
 * 不能行動、打不到、不畫、不算人數）。
 */
export function setHeroPresence(world, hero, { away = hero.away, left = hero.left } = {}) {
  hero.away = !!away;
  if (left && !hero.left) {
    hero.left = true; hero.hittable = false; hero.hidden = true; hero.action = null; hero.knock = null;
    if (!world.heroes.some(isActiveHero)) world.flags.heroDead = true; // 剩下的人都倒了／走了
  }
}

export const activeHeroes = (world) => world.heroes.filter(isActiveHero);

/**
 * 敵人「範圍型」的攻擊自己判定命中時（持續的地面區域、光束、衝撞路線、爆炸、吸引、範圍內上狀態…不走 areas.js 的那些）要檢查的英雄：
 * 每一位能作戰的英雄（座位順序）——站在同一個範圍裡的隊友也要被打到，不能只打焦點英雄（world.hero＝敵人瞄準的那一位）。
 * 單人＝就是那一位（跟以前讀 world.hero 完全一樣，包含他已經倒下的時候；各處原本的 alive 檢查照舊留著）。
 * 用法：for (const h of hitHeroes(world)) if (範圍碰到 h) dealDamage(...)。
 * 不要用在瞄準（走向誰、面向誰、預警放哪）和只打單一目標的招式（追蹤彈、抓住目標）：那些照舊讀 world.hero。
 */
/**
 * 留給 run 層的事件（world.flags：永久屬性、敲竹槓的金幣…）要標「算哪一位玩家的」：回傳要併進事件的欄位 { seat }。
 * 單人不標（事件資料跟以前完全一樣）。只記座位編號，不能記英雄物件（狀態裡不能有實體物件，見 docs/MULTIPLAYER_STATUS.md 第 5 節）。
 */
export const seatTag = (world, hero = world.hero) => (world.heroes.length > 1 ? { seat: Math.max(0, world.heroes.indexOf(hero)) } : {});

export const hitHeroes = (world) => (world.heroes.length <= 1 ? world.heroes : activeHeroes(world));

/** 離 (x, y) 最近的可作戰英雄；一樣近時取座位在前的（不抽亂數）。沒有就回傳 null。 */
export function nearestHero(world, x, y) {
  let best = null, bestD = Infinity;
  for (const h of world.heroes) {
    if (!isActiveHero(h)) continue;
    const d = dist2(x, y, h.x, h.y);
    if (d < bestD) { best = h; bestD = d; }
  }
  return best;
}

// 規格 ENEMY_AI.md：取得目標後 1–4 秒重新選敵。只有多位英雄時才用得到（單人不建立這個亂數產生器、不抽亂數）。
const RETARGET_SECONDS = [1, 4];

/**
 * 這隻敵人現在的目標英雄。
 *   單人：永遠是那一位（跟以前讀 world.hero 一樣，包含他已經倒下的時候）。
 *   多人：記在 enemy.targetHeroId；目標失效（倒下）才重選，或過了重新選敵時間且不在出招中才重選；選最近的（規格 web_decision）。
 * 假設（M4 再補）：規格的首領 40% 隨機選目標、距離評分的 0.3 擾動、「誰打我就打誰」的仇恨傳播還沒做。
 */
export function targetHero(world, enemy) {
  const heroes = world.heroes;
  if (heroes.length <= 1) return heroes[0] ?? null;
  // 嘲諷（燼泉禮）：期間內一直打嘲諷他的那位英雄（規格 COOP_CONTENT_RULES「原指定仇恨／強制嘲諷優先；目標失效時才重選」）。不抽亂數。
  if (enemy.tauntHeroId && enemy.tauntUntil > world.tick) {
    const taunter = heroById(world, enemy.tauntHeroId);
    if (isActiveHero(taunter)) { enemy.targetHeroId = taunter.id; return taunter; }
  }
  let target = enemy.targetHeroId ? heroById(world, enemy.targetHeroId) : null;
  const due = !enemy.action && world.tick >= (enemy.retargetAt ?? 0);
  if (!isActiveHero(target) || due) {
    const next = nearestHero(world, enemy.x, enemy.y);
    if (next) {
      target = next;
      enemy.targetHeroId = next.id;
      world.targetRng = world.targetRng ?? createRng(hashSeed(`${world.roomSeed}:target`));
      enemy.retargetAt = world.tick + Math.round(range(world.targetRng, ...RETARGET_SECONDS) * 60);
    }
  }
  return target ?? heroes[0];
}

/** 用實體 id 找實體（含剛死、還沒被清掉的）。 */
function entityById(world, id) {
  for (const e of world.entities) if (e.id === id) return e;
  return null;
}

/**
 * 把焦點對準「處理這個實體」的情境（直接設定，不進堆疊；迴圈裡每個實體呼叫一次，迴圈前後用 pushFocus／popFocus 包住）：
 *   英雄 → 自己；敵人 → 牠與牠現在的目標；
 *   其他（投射物、範圍判定、召喚物…）→ 建立它的敵人還在的話＝那隻敵人與牠現在的目標；不然＝擁有者／建立當下的焦點英雄。
 */
export function focusOn(world, entity) {
  if (entity.type === "hero") { world.focus = heroById(world, entity.id) ?? entity; world.focusEnemy = null; return; }
  if (entity.type === "enemy" && entity.team === "enemy") { world.focus = targetHero(world, entity); world.focusEnemy = entity; return; }
  const maker = entity.focusEnemyId ? entityById(world, entity.focusEnemyId) : null;
  if (maker) { world.focus = targetHero(world, maker); world.focusEnemy = maker; return; }
  const id = entity.ownerId ?? entity.focusHeroId;
  world.focus = (id ? heroById(world, id) : null) ?? null;
  world.focusEnemy = null;
}

/**
 * 這次命中／擊殺算在哪位英雄頭上：出手的是英雄 → 他；是英雄的召喚物或投射物 → 擁有者；都不是 → null。
 * 只有一位英雄時，查不到擁有者也算他的（跟以前一樣）。
 */
export function creditedHero(world, source) {
  if (source?.type === "hero") return heroById(world, source.id) ?? source;
  const id = source?.ownerId ?? source?.focusHeroId;
  const owner = id ? heroById(world, id) : null;
  return owner ?? (world.heroes.length === 1 ? world.heroes[0] : null);
}

/**
 * 進入一段「以 hero 為焦點」的程式（enemy＝正在處理的敵人，沒有就 null）。用完一定要 popFocus。
 * 期間排的計時器（schedule）、建立的實體（addEntity）會記下這個焦點，之後執行時還原。
 */
export function pushFocus(world, hero, enemy = null) {
  world.focusStack.push(world.focus, world.focusEnemy);
  world.focus = hero ?? null;
  world.focusEnemy = enemy ?? null;
}

export function popFocus(world) {
  world.focusEnemy = world.focusStack.pop();
  world.focus = world.focusStack.pop();
}

/** 以 hero 為焦點執行 fn。 */
export function withHero(world, hero, fn) {
  pushFocus(world, hero);
  try { return fn(); } finally { popFocus(world); }
}

/** 以「這隻敵人」為主體執行 fn：world.hero＝牠現在的目標。（敵人的登場掛點等不在敵人更新裡呼叫的程式用。） */
export function withEnemy(world, enemy, fn) {
  pushFocus(world, targetHero(world, enemy), enemy);
  try { return fn(); } finally { popFocus(world); }
}

/** 計時器執行時還原焦點：敵人排的 → 那隻敵人（還在的話）與牠現在的目標；英雄排的 → 那位英雄；都不是 → 沒有焦點。 */
export function pushTimerFocus(world, timer) {
  const enemy = timer.enemyId ? entityById(world, timer.enemyId) : null;
  if (enemy) pushFocus(world, targetHero(world, enemy), enemy);
  else pushFocus(world, timer.heroId ? heroById(world, timer.heroId) : null);
}

/** world.hero 的讀取（world.js 的屬性定義呼叫）。 */
export function focusedHero(world) {
  if (world.focus) return world.focus;
  if (world.focus === false) return null; // 正在建立英雄：還沒有「這位英雄」（跟以前建房時 world.hero 是 null 一樣）
  const heroes = world.heroes;
  if (heroes.length <= 1) return heroes[0] ?? null;
  if (world.strictHero) throw new Error("world.hero：多位英雄的房間裡，這裡沒有指定是哪一位（請用 heroesOf／primaryHero／nearestHero，或把英雄當參數傳進來）");
  world.unfocusedReads = (world.unfocusedReads ?? 0) + 1;
  return heroes[0];
}

/** 把英雄放進（或換掉）座位。rebuildHero 換新物件時用。 */
export function seatHero(world, hero, old = null) {
  const i = old ? world.heroes.indexOf(old) : -1;
  if (i >= 0) world.heroes[i] = hero; else world.heroes.push(hero);
  if (old && world.focus === old) world.focus = hero;
  for (let k = 0; k < world.focusStack.length; k += 2) if (old && world.focusStack[k] === old) world.focusStack[k] = hero;
}
