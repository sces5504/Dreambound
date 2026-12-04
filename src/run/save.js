// 存檔：把 run（純資料）包成有版本的外層，寫進可替換的儲存介面。
// 瀏覽器用 localStorage；測試用 createMemoryStorage()。兩邊跑的是同一份程式。
// 讀檔流程：解析 → 逐版遷移 → 完整驗證 → 才交給遊戲。任何一步失敗都不動原本的存檔。

import { REMOVED_CONTENT } from "../content/removed.js";
import { RUN_SCHEMA, ACTIVE_SLOTS } from "./run.js";
import { SOCKETS_PER_SLOT } from "../content/essences.js";
import { CONTENT_VERSION } from "../content/index.js";
import { hardBossZonesFor } from "./loop.js";
import { playerRuns } from "./players.js";

export const SAVE_KEY = "dreambound.continue";
export const RESULT_KEY = "dreambound.lastResult";
/** 多人存檔（房主的瀏覽器）：跟單人續玩分開，互不覆蓋（使用者指示）。 */
export const COOP_SAVE_KEY = "dreambound.coop.continue";
export const COOP_RESULT_KEY = "dreambound.coop.lastResult";
export const SAVE_SCHEMA = 3;

export function createMemoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    dump: () => ({ ...data }),
  };
}

/** 逐版遷移表：MIGRATIONS[n] 把 schema n 的外層轉成 n+1。 */
// 第 1 版（舊的「三選一獎勵」配裝）無法對應到技能槽＋精華，讀檔時清楚拒絕（不刪原檔）。
const MIGRATIONS = {
  0: () => { throw new Error("舊版存檔（配裝系統已改版），請開新局"); },
  1: () => { throw new Error("舊版存檔（配裝系統已改版），請開新局"); },
  // 2 → 3：週目（src/run/loop.js）。舊存檔都在第 1 週目；困難首領區域照新規則補選（規格 SelectHardVariantBossZones，第 1 週目候選 0..3）。
  2: (env) => {
    const run = env.run && typeof env.run === "object" ? { ...env.run } : env.run;
    if (run && typeof run === "object") {
      run.loopIndex = run.loopIndex ?? 0;
      if (!Array.isArray(run.hardBossZones)) run.hardBossZones = hardBossZonesFor(run.seed, run.difficulty ?? "normal", run.loopIndex, -1);
    }
    return { ...env, schemaVersion: 3, run };
  },
};

export function validateRun(content, run) {
  const problems = [];
  const need = (cond, msg) => { if (!cond) problems.push(msg); };
  need(run && typeof run === "object", "run 不是物件");
  if (problems.length) return problems;
  need(run.schema === RUN_SCHEMA, `run.schema 應為 ${RUN_SCHEMA}`);
  need(["map", "room", "concluded"].includes(run.phase), `未知 phase ${run.phase}`);
  need(content.has(run.heroId), `角色不存在 ${run.heroId}`);
  const eq = run.equipment;
  need(eq && eq.slots && eq.gems, "配裝缺失");
  if (problems.length) return problems;
  need(eq.identity == null || content.has(eq.identity), `被動不存在 ${eq.identity}`); // null＝被動被摧毀了（星座「破碎重生」）
  need(content.has(eq.movement), `迴避不存在 ${eq.movement}`);
  for (const slot of ACTIVE_SLOTS) {
    const sk = eq.slots[slot];
    if (sk) need(content.has(sk.id) && content.get(sk.id).kind === "skill" && Number.isInteger(sk.uid), `技能槽 ${slot} 無效`);
    need(Array.isArray(eq.gems[slot]) && eq.gems[slot].length === SOCKETS_PER_SLOT, `精華插槽 ${slot} 損壞`);
    for (const g of eq.gems[slot] ?? []) if (g) need(content.has(g.id) && content.get(g.id).kind === "essence" && g.quality >= 1, `精華無效 ${g.id}`);
  }
  for (const list of Object.values(run.items ?? {})) for (const it of list) need(content.has(it.id), `地上物品不存在 ${it.id}`);
  if (run.held) need(content.has(run.held.id), `手上物品不存在 ${run.held.id}`);
  need(Number.isInteger(run.uidSeq) && run.uidSeq >= 1, "uid 計數損壞");
  need(Number.isInteger(run.level) && run.level >= 1 && run.level <= 30, "英雄等級無效");
  for (const st of run.stars ?? []) need(content.has(st.id) && content.get(st.id).kind === "star", `星座不存在 ${st.id}`);
  need(Array.isArray(run.rng?.loot?.s) && run.rng.loot.s.length === 4, "掉落 RNG 狀態損壞");
  need(Array.isArray(run.map?.nodes) && run.map.nodes.length > 0, "地圖損壞");
  for (const node of run.map?.nodes ?? []) need(node.roomId == null || content.has(node.roomId), `房間不存在 ${node.roomId}`);
  need(run.map?.nodes?.[run.currentNode], "currentNode 無效");
  if (run.phase === "room") need(run.roomEntry && Number.isInteger(run.roomEntry.roomSeed), "進房節點缺少房間種子");
  need(typeof run.hp === "number" && run.hp >= 0, "hp 無效");
  need(Number.isInteger(run.loopIndex ?? 0) && (run.loopIndex ?? 0) >= 0, "週目無效");
  return problems;
}

/** 舊存檔裡被刪除的記憶／精華：配裝、手上、地上、商店、被動都拿掉（被動換回角色的第一個候選）。 */
export function dropRemovedContent(content, run) {
  if (!run) return;
  const gone = (x) => x && REMOVED_CONTENT.has(x.id);
  const eq = run.equipment;
  if (eq) {
    for (const k of Object.keys(eq.slots ?? {})) if (gone(eq.slots[k])) eq.slots[k] = null;
    for (const k of Object.keys(eq.gems ?? {})) eq.gems[k] = eq.gems[k].map((g) => (gone(g) ? null : g));
    if (REMOVED_CONTENT.has(eq.identity)) eq.identity = content.has(run.heroId) ? content.get(run.heroId).slots.identity?.[0] ?? null : null; // 換成角色的第一個被動候選
  }
  if (gone(run.held)) run.held = null;
  if (Array.isArray(run.stars)) run.stars = run.stars.filter((s) => !gone(s)); // 被刪除的星座
  for (const pl of run.players ?? []) if (Array.isArray(pl?.stars)) pl.stars = pl.stars.filter((s) => !gone(s));
  for (const k of Object.keys(run.items ?? {})) run.items[k] = run.items[k].filter((i) => !gone(i));
  for (const k of Object.keys(run.shops ?? {})) run.shops[k] = run.shops[k].map((g) => (gone(g) ? { ...g, sold: true } : g));
}

/** keys（可選）：{ save, result }——多人用自己的存檔 key（COOP_SAVE_KEY），不碰單人續玩。 */
export function createSaveStore(storage, keys = { save: SAVE_KEY, result: RESULT_KEY }) {
  const SAVE_KEY = keys.save, RESULT_KEY = keys.result; // 蓋掉模組層級的同名常數（下面的程式不用改）
  let saveCount = 0;
  return {
    /** 寫入續玩存檔。結算後的 run 不保存續玩（改存結算結果）。 */
    save(run) {
      if (run.phase === "concluded") {
        storage.removeItem(SAVE_KEY);
        storage.setItem(RESULT_KEY, JSON.stringify(run.result));
        return;
      }
      const envelope = { schemaVersion: SAVE_SCHEMA, contentVersion: CONTENT_VERSION, saveIndex: ++saveCount, run };
      storage.setItem(SAVE_KEY, JSON.stringify(envelope));
    },

    hasSave: () => storage.getItem(SAVE_KEY) !== null,

    /** 讀檔：成功回傳 { ok:true, run }；失敗回傳 { ok:false, error }，且不刪除原存檔。 */
    load(content) {
      const raw = storage.getItem(SAVE_KEY);
      if (raw === null) return { ok: false, error: "沒有存檔" };
      let env;
      try { env = JSON.parse(raw); } catch { return { ok: false, error: "存檔無法解析" }; }
      try {
        while ((env.schemaVersion ?? 0) < SAVE_SCHEMA) {
          const migrate = MIGRATIONS[env.schemaVersion ?? 0];
          if (!migrate) return { ok: false, error: `無法從版本 ${env.schemaVersion} 遷移` };
          env = migrate(env);
        }
      } catch (err) {
        return { ok: false, error: `遷移失敗：${err.message}` };
      }
      if (env.schemaVersion > SAVE_SCHEMA) return { ok: false, error: "存檔來自較新的版本" };
      // 多人存檔（run.players）：每位玩家的視角各處理一次（src/run/players.js；共用欄位重複檢查沒關係）
      const views = Array.isArray(env.run?.players) ? playerRuns(env.run) : [env.run];
      for (const v of views) dropRemovedContent(content, v); // 使用者刪除的記憶／精華（src/content/removed.js）：從存檔裡拿掉
      const problems = [...new Set(views.flatMap((v) => validateRun(content, v)))];
      if (Array.isArray(env.run?.players) && !env.run.players.length) problems.push("多人存檔沒有玩家");
      if (problems.length) return { ok: false, error: `存檔驗證失敗：${problems.join("；")}` };
      saveCount = env.saveIndex ?? 0;
      return { ok: true, run: env.run };
    },

    clear: () => storage.removeItem(SAVE_KEY),
    lastResult() {
      const raw = storage.getItem(RESULT_KEY);
      try { return raw ? JSON.parse(raw) : null; } catch { return null; }
    },
    raw: () => storage.getItem(SAVE_KEY),
  };
}
