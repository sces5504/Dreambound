// 多人同步：把房主的房間狀態變成「純資料」、算出跟上一份的差異、在客端還原。
//   captureState(world, refs)   房主：世界 → 純資料（沒有函式；內容定義換成 { "$c": id } 這類參照；Infinity 換成記號）
//   diffState(prev, next)       房主：只留有變的欄位（巢狀比對；陣列有變就整個換）。沒有變＝undefined
//   applyDiff(state, diff)      客端：把差異套進自己那份
//   reviveState(state, refs)    客端：把參照與記號換回真的物件（給畫面用）
// 為什麼用「通用」的做法而不是一個個欄位挑：敵人、招式、區域包有上百種自己的欄位，漏掉一個畫面就會錯；
// 通用做法新增內容時不用改這裡。保險：tests/net_snapshot.test.mjs 用 29 份凍結的腳本逐 tick 驗證「還原出來的＝房主的」。
// 這個檔案只處理資料，不碰網路（傳輸在 src/net/transport_*.js）。呼叫者：src/net/host.js、src/net/client.js。

import { currentMoveSpeed } from "../sim/hero.js";

const DELETED = "\u0001del"; // 差異裡表示「這個欄位沒了」
const INF = "\u0001+inf", NEG_INF = "\u0001-inf", NAN = "\u0001nan"; // JSON 存不了的數字

/** 世界上不送的欄位：內容表、房間幾何（客端自己建）、實體（另外處理）、模擬內部用的東西。 */
const SKIP_WORLD = new Set(["content", "room", "entities", "heroes", "hero", "timers", "events", "eventLog", "focus", "focusEnemy", "focusStack", "rng", "targetRng", "loot", "elementFilter"]);
/** 實體上不送的欄位：只有模擬用得到、又大又常變的。 */
const SKIP_ENTITY = new Set(["input", "buffer", "hooks", "focusHeroId", "focusEnemyId"]);

const isRng = (v) => Array.isArray(v?.s) && typeof v.draws === "number";

/**
 * 內容參照表：內容定義、它的 params、params.moves 這三種物件在客端都有一模一樣的一份，送 id 就好。
 * 回傳 { toRef: Map(物件 → 參照), fromRef(參照) }。房主與客端各建一次（createContent() 之後）。
 */
export function contentRefs(content) {
  const toRef = new Map(), defs = new Map();
  for (const def of content.all()) {
    defs.set(def.id, def);
    toRef.set(def, { $c: def.id });
    if (def.params && typeof def.params === "object") {
      toRef.set(def.params, { $p: def.id });
      if (def.params.moves && typeof def.params.moves === "object") toRef.set(def.params.moves, { $m: def.id });
    }
  }
  const fromRef = (ref) => {
    const def = defs.get(ref.$c ?? ref.$p ?? ref.$m);
    return ref.$c ? def : ref.$p ? def?.params : def?.params?.moves;
  };
  return { toRef, fromRef };
}

/** 任意值 → 純資料。函式、亂數產生器、TypedArray、Map／Set 丟掉；內容物件換成參照。 */
// path＝目前正在處理的物件鏈：遇到「自己包含自己」的循環參照（例：技能狀態裡存了英雄物件）就略過那個欄位，
// 不然會無限遞迴、整個同步丟錯（房主每個 tick 都出錯：自己的畫面掉事件、客端收不到狀態）。
const path = new Set();
function plain(value, refs, skip = null) {
  if (value === null || value === undefined) return value ?? null;
  const t = typeof value;
  if (t === "number") return Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : Number.isNaN(value) ? NAN : value > 0 ? INF : NEG_INF;
  if (t === "string" || t === "boolean") return value;
  if (t !== "object") return undefined; // 函式、symbol
  const ref = refs.toRef.get(value);
  if (ref) return ref;
  if (path.has(value)) return undefined; // 循環參照：略過
  if (Array.isArray(value)) {
    if (value.length && value.every((x) => typeof x === "function")) return undefined; // 鉤子清單
    path.add(value);
    try { return value.map((x) => plain(x, refs) ?? null); } finally { path.delete(value); }
  }
  if (ArrayBuffer.isView(value) || value instanceof Map || value instanceof Set || value instanceof WeakMap || isRng(value)) return undefined;
  const out = {};
  path.add(value);
  try {
    for (const key of Object.keys(value)) {
      if (skip?.has(key)) continue;
      const v = plain(value[key], refs);
      if (v !== undefined) out[key] = v;
    }
  } finally { path.delete(value); }
  return out;
}

/** 單一值 → 純資料（事件等零散資料用）。 */
export const plainValue = (value, refs) => plain(value, refs);

/** 房間裡會變的部分：每個區段的狀態、目前在打的區段、關著的房門格。 */
function roomState(room) {
  const closed = [];
  const c = room.grid?.closed;
  if (c) for (let i = 0; i < c.length; i++) if (c[i]) closed.push(i);
  return { sections: (room.sections ?? []).map((s) => s.state ?? null), active: room.activeSection ? room.sections.indexOf(room.activeSection) : -1, closed };
}

/**
 * 房主：整個房間 → 純資料。entities 用 id 當 key（差異才對得起來），order＝world.entities 的順序（畫面的繪製順序）。
 * lootByPlayer：每位玩家看到的祭壇／物品／手上物品／配裝（session 同步過來的）。
 */
export function captureState(world, refs) {
  const state = plain(world, refs, SKIP_WORLD);
  state.room = roomState(world.room);
  state.order = world.entities.map((e) => e.id);
  state.heroes = world.heroes.map((h) => h.id);
  state.entities = {};
  for (const e of world.entities) state.entities[e.id] = plain(e, refs, SKIP_ENTITY);
  // 給客端預測自己的移動用：這位英雄現在的移速、能不能自由移動（沒被暈、不在不能動的動作裡）
  for (const h of world.heroes) state.entities[h.id] ??= plain(h, refs, SKIP_ENTITY); // 倒下的英雄會被清出 world.entities，但還在 world.heroes 裡
  for (const h of world.heroes) state.entities[h.id].net = { speed: currentMoveSpeed(world, h), free: h.alive && !h.statuses?.stun && !h.knock && (!h.action || !!h.action.allowMove) && !world.cutscene }; // 打擊停頓不算「不能動」：停頓期間房主不吃這位玩家的輸入（留到停頓結束再補走，src/net/host.js），客端的預測照常往前走，不會被拉回
  state.loot = plain(world.lootByPlayer ?? [world.loot], refs);
  return state;
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** prev → next 的差異；完全一樣回傳 undefined。 */
export function diffState(prev, next) {
  if (prev === next) return undefined;
  if (isObj(prev) && isObj(next)) {
    let out;
    for (const key of Object.keys(next)) {
      const d = key in prev ? diffState(prev[key], next[key]) : next[key];
      if (d !== undefined) (out ??= {})[key] = d;
    }
    for (const key of Object.keys(prev)) if (!(key in next)) (out ??= {})[key] = DELETED;
    return out;
  }
  if (Array.isArray(prev) && Array.isArray(next)) return sameArray(prev, next) ? undefined : next;
  return next;
}

function sameArray(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x === y) continue;
    if (typeof x !== "object" || typeof y !== "object" || x === null || y === null) return false;
    if (JSON.stringify(x) !== JSON.stringify(y)) return false;
  }
  return true;
}

/** 把差異套進 state（就地修改並回傳）。物件遞迴合併；其他值直接換掉。 */
export function applyDiff(state, diff) {
  if (!isObj(diff) || !isObj(state)) return diff;
  for (const key of Object.keys(diff)) {
    const d = diff[key];
    if (d === DELETED) delete state[key];
    else if (isObj(d) && isObj(state[key])) applyDiff(state[key], d);
    else state[key] = d;
  }
  return state;
}

/** 客端：純資料 → 給畫面用的值（參照換回內容物件、記號換回 Infinity）。回傳新的物件，不動原本那份。 */
export function reviveState(value, refs) {
  if (value === INF) return Infinity;
  if (value === NEG_INF) return -Infinity;
  if (value === NAN) return NaN;
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((x) => reviveState(x, refs));
  if (value.$c !== undefined || value.$p !== undefined || value.$m !== undefined) return refs.fromRef(value) ?? null;
  const out = {};
  for (const key of Object.keys(value)) out[key] = reviveState(value[key], refs);
  return out;
}
