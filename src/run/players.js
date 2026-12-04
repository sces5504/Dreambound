// 多人：一局裡「每位玩家各自一份」的狀態（配裝、生命、等級、手上物品、金幣、夢塵、星座…），其餘（地圖、房間、地上物品、祭壇、詛咒…）全隊共用。
//
// 單人的 run 完全不變（這些欄位就放在 run 上，存檔格式照舊）。
// 多人的 run 多一個 run.players＝[{ id, name, ...PLAYER_FIELDS }]，而 run 本身不放這些欄位。
// 現有的一局邏輯（src/run/run.js 等）都寫成 run.equipment、run.gold…，所以多人時給它一個「玩家視角」：
//   playerRun(run, i) → 讀寫 PLAYER_FIELDS 的欄位＝第 i 位玩家的；讀寫其他欄位＝共用的 run。
//   單人時 playerRun(run, 0) 就是 run 自己。
// 這跟模擬的「焦點英雄」（src/sim/heroes.js）是同一個想法：舊程式不用改，就知道現在是在處理哪一位玩家。
// 新程式請直接收「玩家視角」當參數。呼叫者：src/run/session.js（每位玩家的互動、提交、建房）、tests/coop_run.test.mjs。

import { newRun } from "./run.js";

/** 每位玩家各自一份的欄位（其餘都是全隊共用）。新增一局狀態時要決定放哪邊：跟「這個人」有關的才放這裡。 */
export const PLAYER_FIELDS = [
  "heroId", "stars", "equipment", "hp", "level", "exp", "held", "gold", "dust", "platinum",
  "chaos", "smallSoul", "permStats", "itemState", "gemState", "starState", "tradePotions", // tradePotions：買賣藥香每位商人用了幾次（依節點）；starState：星座的跨房狀態（依星 id，src/sim/stars.js）
  "roomEntry", // 進房時的快照（生命、等級、經驗每人不同；nodeIndex、roomSeed 每人存一樣的值）
  "ingredients", "compassQuest", "starRerolls", "firstGemDone", "firstColdGemDone", "firstBossGemDone", "dejavu",
  "knockedOut", // 倒地中（帶到下一個房間，直到被救起或換區；src/sim/knockout.js）
  "shops", // 商人的貨架：每位玩家各一份、各付各的（規格 COOP_RULES 第 3 節「商人以玩家穩定身分保存各自商品陣列」）
];
const PLAYER_FIELD_SET = new Set(PLAYER_FIELDS);
const BASE = Symbol("baseRun");

export const isCoop = (run) => Array.isArray(run?.players);
/** 共用的那份 run（傳進來的可能是玩家視角）。存檔、比對用。 */
export const baseRun = (run) => run?.[BASE] ?? run;
export const playerCount = (run) => (isCoop(run) ? baseRun(run).players.length : 1);

const views = new WeakMap(); // 玩家物件 → 玩家視角（同一位玩家永遠拿到同一個視角）

/** 第 index 位玩家的視角（單人：run 自己）。 */
export function playerRun(run, index = 0) {
  const base = baseRun(run);
  if (!isCoop(base)) return base;
  const player = base.players[index];
  if (!player) throw new Error(`沒有第 ${index} 位玩家`);
  let view = views.get(player);
  if (!view) {
    view = new Proxy(base, {
      get: (target, key) => (key === BASE ? target : key === "playerIndex" ? target.players.indexOf(player) : key === "playerId" ? player.id : PLAYER_FIELD_SET.has(key) ? player[key] : target[key]),
      set: (target, key, value) => { if (PLAYER_FIELD_SET.has(key)) player[key] = value; else target[key] = value; return true; },
      has: (target, key) => (PLAYER_FIELD_SET.has(key) ? key in player : key in target),
      deleteProperty: (target, key) => { if (PLAYER_FIELD_SET.has(key)) delete player[key]; else delete target[key]; return true; },
    });
    views.set(player, view);
  }
  return view;
}

/** 每位玩家的視角（單人：[run]）。 */
export const playerRuns = (run) => (isCoop(run) ? baseRun(run).players.map((_, i) => playerRun(run, i)) : [baseRun(run)]);

/** 第 index 位玩家看到的一局（一般物件：共用欄位＋他自己的欄位）。給客端的地圖、結算畫面與 HUD 用；改它不會改到真的 run。 */
export function flatRun(run, index = 0) {
  const base = baseRun(run);
  if (!isCoop(base)) return base;
  const { players, ...shared } = base;
  return { ...shared, ...players[index], playerIndex: index, playerCount: players.length };
}

/**
 * 多人：把自己的金幣／夢塵給一位隊友（使用者指示 2026-12-03；規格沒有這個功能，細節是假設：只能給整數、不能超過自己有的、不觸發「獲得金幣」類的效果）。
 * run＝給的人的玩家視角；to＝收的人的座位；currency＝"gold"｜"dust"。呼叫者：src/run/session.js edit（op.type "give"）。
 */
export function giveCurrency(run, to, currency, amount) {
  const base = baseRun(run);
  if (!isCoop(base) || run === base) return { ok: false, reason: "not-coop" };
  const from = run.playerIndex;
  if (!Number.isInteger(to) || to === from || !base.players[to]) return { ok: false, reason: "bad-target" };
  if (currency !== "gold" && currency !== "dust") return { ok: false, reason: "bad-currency" };
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, reason: "bad-amount" };
  if ((run[currency] ?? 0) < amount) return { ok: false, reason: "not-enough" };
  const mate = playerRun(base, to);
  run[currency] -= amount;
  mate[currency] = (mate[currency] ?? 0) + amount;
  return { ok: true, from, to, currency, amount };
}

/** 把配裝與手上物品的實例 uid 全部加上 offset（多人建局時讓每位玩家的物品 uid 不重複）。 */
function shiftUids(fields, offset) {
  const bump = (item) => { if (item && Number.isInteger(item.uid)) item.uid += offset; };
  for (const slot of Object.values(fields.equipment?.slots ?? {})) bump(slot);
  for (const gems of Object.values(fields.equipment?.gems ?? {})) for (const g of gems) bump(g);
  bump(fields.held);
  for (const key of ["itemState", "gemState"]) {
    if (!fields[key]) continue;
    fields[key] = Object.fromEntries(Object.entries(fields[key]).map(([uid, v]) => [Number(uid) + offset, v]));
  }
}

/**
 * 開一局多人。opts：{ seed, difficulty, lucidDreams, limbo, mirageSkin（全隊共用，房主決定）,
 *   players: [{ id, name, heroId, picks, stars, dejavu }]（每人自己的；照座位順序，2–4 位）}。
 * 做法：每位玩家各用 newRun 算出自己的起始狀態（配裝、生命、星座的起始金幣…），第一位的那一局同時當共用的 run。
 */
export function newCoopRun(content, { seed, difficulty = "normal", lucidDreams = [], limbo = 0, mirageSkin, players }) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 4) throw new Error("多人一局要 1–4 位玩家");
  const solo = players.map((p) => newRun(content, { seed, difficulty, lucidDreams, limbo, mirageSkin, heroId: p.heroId, picks: p.picks ?? {}, stars: p.stars ?? [], dejavu: p.dejavu ?? null }));
  const base = solo[0];
  let uidSeq = 0;
  base.players = solo.map((run, i) => {
    const fields = {};
    for (const key of PLAYER_FIELDS) if (key in run) fields[key] = run[key];
    shiftUids(fields, uidSeq); // 第一位 offset 0；之後的接在前一位用掉的 uid 後面
    uidSeq += run.uidSeq ?? 0;
    return { id: players[i].id ?? `p${i + 1}`, name: players[i].name ?? "", ...fields };
  });
  for (const key of PLAYER_FIELDS) delete base[key];
  base.uidSeq = uidSeq;
  base.coop = { ruleset: "friends_coop_v1" }; // 規則集（規格 COOP_RULES）
  return base;
}

/** 舊的多人存檔：補上後來才改成「每人一份」的欄位。商店以前全隊共用一份 → 留給第一位，其他人下次進商人房時進自己的貨。 */
export function migrateCoopRun(run) {
  const base = baseRun(run);
  if (!isCoop(base)) return;
  base.players.forEach((p, i) => { if (!p.shops) p.shops = i === 0 && base.shops ? base.shops : {}; });
  delete base.shops;
}

/** 續玩時排除沒到場的玩家（只留 ids 裡的；順序照存檔）。回傳留下幾位。 */
export function keepPlayers(run, ids) {
  const base = baseRun(run);
  if (!isCoop(base)) return 1;
  base.players = base.players.filter((p) => ids.includes(p.id));
  return base.players.length;
}

/** 進房後：把共用的進房快照（節點、種子）配上每位玩家自己的生命／等級／經驗。enterNode 由第一位玩家的視角呼叫之後用。 */
export function spreadRoomEntry(run) {
  if (!isCoop(run)) return;
  const [first, ...rest] = playerRuns(run);
  for (const p of rest) p.roomEntry = { ...first.roomEntry, hp: p.hp, level: p.level, exp: p.exp };
}
