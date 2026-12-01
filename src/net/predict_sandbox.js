// 客端的技能預演沙盒：拿「房主最新送來的狀態」做一份用完就丟的複本，在上面跑**真正的**英雄輸入處理（src/sim/hero.js updateHero）
// 與技能處理器，看「現在按下這個鍵會發生什麼」——會不會施放、擺什麼動作、這一下發出哪些特效事件、接下來幾個 tick 位移多少、冷卻變成多少。
// 這樣幾百個技能不用各寫一份預測（規格：不可以每個技能寫單人版與多人版），暈眩、沉默、封鎖、再按、優先順序也都是模擬自己的判斷。
// 只用在畫面：沙盒裡的傷害、擊殺、掉落、亂數全部丟掉，正式結果一律等房主（參考資料 network_reference：預演只做畫面，不搬命中判定）。
// 任何一步丟錯誤＝這次不預演，照舊等房主（寧可慢，不要錯）。
// 快照不含函式（鉤子、閉包），所以沙盒裡的英雄沒有精華／星座掛的觸發——預演的是「技能本體」的起手。
// 普攻進行中按技能（實戰最常見）：標準普攻的動作是純資料，沙盒照樣跑完它——模擬的規則是「近戰揮擊判定之後才能接技能、遠程射擊不能取消，
// 按鍵緩衝 0.2 秒」，所以結果可能是「再過 delay 個 tick 才起手」或「緩衝過期、根本沒放出來」（＝不預演）。其他進行中的動作帶閉包，不預演。
// 呼叫者：src/net/client_predict.js（按下技能鍵時）、tests/net_predict.test.mjs（逐技能量測預演準不準）。

import { reviveState } from "./snapshot.js";
import { updateHero, currentMoveSpeed } from "../sim/hero.js";
import { createRng, hashSeed } from "../sim/rng.js";
import { focusedHero, pushFocus, popFocus, pushTimerFocus } from "../sim/heroes.js";
import { DT } from "../sim/world.js";

const HOOKS = ["onHit", "onCrit", "onKill", "onDodge", "onPerfectDodge", "onCast", "onBasic", "onBasicFire", "onBasicHit", "onDisplace", "onLevelUp", "onAttackEffect"];
const PRESS = ["q", "w", "e", "r", "dodge", "attack", "interact", "dismantle"];
/** 預演時會先播的事件：只有「起手的畫面」。命中、傷害、狀態、擊殺一律等房主。 */
const COSMETIC = new Set(["skill.fx", "cast", "swing", "dodge"]);
const LOOK_AHEAD = 90; // 往後試跑幾個 tick（1.5 秒）找位移與動作結束
const BUFFER_WAIT = 14; // 普攻進行中按下：最多等幾個 tick 看技能有沒有放出來（模擬的按鍵緩衝是 12 tick）

/** 快照裡被丟掉的函式欄位補成「沒有東西」，讓處理器跑得動。 */
function patchHero(world, hero) {
  hero.hooks = hero.hooks ?? {};
  for (const k of HOOKS) if (!Array.isArray(hero.hooks[k])) hero.hooks[k] = [];
  for (const k of ["globalHitMods", "incomingMods", "buffs", "shields"]) if (!Array.isArray(hero[k])) hero[k] = [];
  hero.statuses = hero.statuses ?? {};
  hero.buffer = hero.buffer ?? Object.fromEntries(PRESS.map((k) => [k, -999]));
  hero.currentMoveMultiplier = (w) => currentMoveSpeed(w, hero) / hero.stats.moveSpeed;
  for (const sk of Object.values(hero.skills ?? {})) {
    if (!sk) continue;
    for (const k of ["hitMods", "onCast", "onSkillHit"]) if (!Array.isArray(sk[k])) sk[k] = [];
    sk.state = sk.state ?? {};
  }
  // 進行中的動作：標準普攻（純資料，處理器照槽位查得到）留著；其他的帶著閉包（快照沒有）→ 預演不了（predictCast 會放棄）
  hero.busyUnknown = !!hero.action && hero.action.slot !== "basic";
}

/**
 * 建沙盒。state＝房主狀態的純資料（客端的鏡像；不會被改到），view＝觀看世界（借它的房間幾何與內容）。
 * 回傳長得像 world 的物件（只能給 updateHero／技能處理器用，不能 stepWorld）。
 */
export function createSandbox({ state, refs, view, seat }) {
  const live = reviveState(state, refs);
  const entities = live.order.map((id) => live.entities[id]).filter(Boolean);
  const heroes = live.heroes.map((id) => live.entities[id]).filter(Boolean);
  const { entities: _e, heroes: _h, order: _o, loot, room: _r, ...rest } = live;
  const world = {
    ...rest,
    isSandbox: true,
    content: view.content, room: view.room,
    entities, heroes,
    tick: state.tick, seq: 0, events: [], eventLog: null, timers: [],
    rng: createRng(hashSeed(`sandbox:${state.tick}`)), // 顯示層自己的亂數：結果不算數
    nextId: 1e9, focus: null, focusEnemy: null, focusStack: [],
    hitstop: 0, enemyClock: live.enemyClock ?? state.tick,
    flags: { ...(live.flags ?? {}) }, stats: { ...(live.stats ?? {}) },
    lootByPlayer: loot ?? [], loot: loot?.[seat] ?? loot?.[0] ?? { items: [], shrine: null, held: null },
    encounter: live.encounter ?? { state: "idle", spawnQueue: [] },
  };
  Object.defineProperty(world, "hero", { get: () => focusedHero(world), enumerable: false, configurable: true });
  for (const h of heroes) patchHero(world, h);
  for (const e of entities) { e.statuses = e.statuses ?? {}; if (!Array.isArray(e.shields)) e.shields = []; }
  return world;
}

/** 沙盒裡跑到期的計時器（技能的延遲段：蓄力後發射、位移結束的收尾…）。 */
function runTimers(world) {
  if (!world.timers.length) return;
  const due = world.timers.filter((t) => t.at <= world.tick).sort((a, b) => a.at - b.at || a.seq - b.seq);
  world.timers = world.timers.filter((t) => t.at > world.tick);
  for (const t of due) { pushTimerFocus(world, t); try { t.fn(world); } finally { popFocus(world); } }
}

const stateText = (state) => { try { return JSON.stringify(state, (k, v) => (typeof v === "function" ? undefined : v)); } catch { return ""; } };
const skillMark = (sk) => (sk ? `${sk.cooldownUntil}|${sk.charges}|${sk.rechargeAt}|${stateText(sk.state)}` : "");
const poseOf = (a) => { // 動作裡給畫面用的資料（不含閉包）
  const out = {};
  for (const [k, v] of Object.entries(a)) if (typeof v !== "function" && (v === null || typeof v !== "object")) out[k] = v;
  return out;
};

/**
 * 預演「現在送出 cmd」。at＝英雄現在在畫面上的位置 { x, y }（預測過的位置，比房主的新）。
 * 回傳 null（不會施放、或沙盒跑不動）或
 *   { slot, skillId, delay: 按下後幾個 tick 才起手（英雄自由＝0；普攻中＝等揮擊判定／射完）, events: [起手那個 tick 的畫面事件], pose: 起手後的動作（純資料）, allowMove,
 *     path: [{ dx, dy }…每個 tick 技能造成的位移], poses: [每個 tick 的動作或 null], ticks: 動作持續幾個 tick,
 *     skill: { cooldownUntil, cooldownTotal, charges, rechargeAt }（相對於 state.tick 的冷卻結果）}
 */
export function predictCast({ state, refs, view, seat, cmd, at = null }) {
  try {
    const world = createSandbox({ state, refs, view, seat });
    const hero = world.heroes[seat];
    if (!hero || !hero.alive || hero.knockedOut || hero.busyUnknown) return null;
    // 架式／被動替換的普攻（冰拳架式、葉綴的鎖定普攻）：它的處理器是閉包，沙盒裡沒有 → 正在打那種普攻時預演不了；沒在普攻就不受影響（沙盒不會自己出普攻）
    if (hero.action && hero.basicOverride && hero.basicOverride.until > world.tick) return null;
    if (at) { hero.x = at.x; hero.y = at.y; }
    hero.input = { mx: 0, my: 0, ax: cmd.ax, ay: cmd.ay, attack: false }; // 位移只算技能造成的（走路由移動預測另外算）
    const before = Object.fromEntries(Object.entries(hero.skills).map(([slot, sk]) => [slot, skillMark(sk)]));
    const press = { ...cmd, mx: 0, my: 0, interact: false, dismantle: false };
    const idle = { ...press, q: false, w: false, e: false, r: false, dodge: false, attack: false };
    const tickHero = (command) => { pushFocus(world, hero); try { updateHero(world, hero, command, DT); } finally { popFocus(world); } };
    /** 這個 tick 施放了哪個槽（普攻不算）：動作所屬的槽 → 發了起手特效的技能 → 冷卻／充能／狀態變了的槽。沒有＝null。 */
    const castSlot = () => {
      const slots = ["q", "w", "e", "r", "movement"].filter((k) => hero.skills[k]); // 被動的狀態自己會變，不算施放
      if (hero.action && hero.action.slot !== "basic" && hero.skills[hero.action.slot]) return hero.action.slot;
      const fxSkill = world.events.find((ev) => ev.tick === world.tick && ev.kind === "skill.fx" && ev.skillId && ev.skillId !== hero.skills.basic?.id)?.skillId;
      return slots.find((k) => hero.skills[k].id === fxSkill) ?? slots.find((k) => skillMark(hero.skills[k]) !== before[k]) ?? null;
    };
    // 按下的那個 tick；英雄正在普攻的話技能會進緩衝，繼續跑到它放出來（或緩衝過期）
    let start = { x: hero.x, y: hero.y }, delay = 0;
    tickHero(press);
    let slot = castSlot();
    while (!slot && hero.action?.slot === "basic" && delay < BUFFER_WAIT) {
      delay++;
      world.tick++;
      runTimers(world);
      start = { x: hero.x, y: hero.y };
      tickHero(idle);
      slot = castSlot();
    }
    if (!slot) return null; // 沒有施放任何東西
    const sk = hero.skills[slot];
    const events = world.events.filter((ev) => ev.tick === world.tick && COSMETIC.has(ev.kind) && (ev.heroId === undefined || ev.heroId === hero.id) && !(ev.kind === "swing" && delay > 0)).map((ev) => ({ ...ev, heroId: hero.id, predicted: true }));
    const result = {
      slot, skillId: sk.id, delay, events, pose: hero.action ? poseOf(hero.action) : null, allowMove: !hero.action || !!hero.action.allowMove,
      path: [{ dx: hero.x - start.x, dy: hero.y - start.y }], poses: [hero.action ? poseOf(hero.action) : null], ticks: 0,
      skill: { cooldownUntil: sk.cooldownUntil, cooldownTotal: sk.cooldownTotal, charges: sk.charges, rechargeAt: sk.rechargeAt },
    };
    // 往後試跑：只跑這位英雄與他排的計時器，記下每個 tick 技能造成的位移與動作
    let last = { x: hero.x, y: hero.y };
    for (let k = 0; k < LOOK_AHEAD && hero.action && hero.action.slot !== "basic"; k++) {
      world.tick++;
      runTimers(world);
      tickHero(idle);
      result.path.push({ dx: hero.x - last.x, dy: hero.y - last.y });
      result.poses.push(hero.action ? poseOf(hero.action) : null);
      last = { x: hero.x, y: hero.y };
      result.ticks = k + 1;
    }
    return result;
  } catch (err) {
    if (globalThis.__predictDebug) globalThis.__predictDebug(err); // 測試：看是哪裡跑不動
    return null; // 跑不動（缺函式、沒預料到的欄位…）：這次不預演
  }
}
