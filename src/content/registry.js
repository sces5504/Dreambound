import { checkContentRules } from "./content_rules.js";
// 內容登錄器：把所有資料（角色、招式、敵人、房間、區域、獎勵）載入成一張 ID 表，
// 並在載入時檢查：ID 重複、種類錯誤、行為處理器未登錄、參數不合法、引用不存在、在地化缺鍵。
// 任何錯誤都會丟出例外（遊戲不會帶著壞資料開跑）。
// 呼叫者：src/content/index.js（預設內容）、tests/（測試壞資料）。

export const KINDS = ["hero", "skill", "enemy", "room", "zone", "essence", "star", "roommod", "mirage"]; // mirage：幻膚（src/content/mirage_skins.js）

/** 從一筆定義裡找出所有「看起來是 ID 的引用」，用來做跨內容檢查。 */
function collectRefs(def) {
  const refs = [];
  const visit = (value, path) => {
    if (typeof value === "string" && /^(hero|skill|enemy|room|zone|essence)\.[a-z0-9_]+$/.test(value)) {
      refs.push({ id: value, path });
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => visit(v, `${path}[${i}]`));
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) visit(v, path ? `${path}.${k}` : k);
    }
  };
  visit(def.refs ?? {}, "refs");
  visit(def.params ?? {}, "params");
  visit(def.loadouts ?? [], "loadouts");
  visit(def.requires ?? [], "requires");
  return refs;
}

/**
 * @param {object} input
 * @param {object[]} input.definitions 所有內容定義
 * @param {Record<string,{kinds:string[], validate?:(params:object, def:object)=>string[]}>} input.behaviors 行為處理器登錄表
 * @param {Record<string,string>} [input.strings] 在地化表（檢查 nameKey/descKey）
 * @param {object} [input.assets] 素材清單（檢查 bindings 指向存在的內容）
 */
export function loadContent({ definitions, behaviors, strings = null, assets = null }) {
  const errors = [];
  const byId = new Map();

  for (const def of definitions) {
    if (!def || typeof def.id !== "string") {
      errors.push(`定義缺少 id：${JSON.stringify(def)?.slice(0, 80)}`);
      continue;
    }
    if (byId.has(def.id)) errors.push(`ID 重複：${def.id}`);
    if (!KINDS.includes(def.kind)) errors.push(`${def.id}：未知種類 "${def.kind}"`);
    if (!def.id.startsWith(`${def.kind}.`)) errors.push(`${def.id}：ID 前綴應為 "${def.kind}."`);
    const behavior = behaviors[def.behavior];
    if (!behavior) {
      errors.push(`${def.id}：行為處理器 "${def.behavior}" 未登錄`);
    } else {
      if (!behavior.kinds.includes(def.kind)) errors.push(`${def.id}：處理器 "${def.behavior}" 不支援種類 ${def.kind}`);
      for (const problem of behavior.validate?.(def.params ?? {}, def) ?? []) errors.push(`${def.id}：${problem}`);
    }
    if (strings) {
      for (const key of [def.nameKey, def.descKey]) {
        if (key && !(key in strings)) errors.push(`${def.id}：在地化缺少鍵 "${key}"`);
      }
    }
    for (const problem of checkContentRules(def, strings)) errors.push(`${def.id}：${problem}`);
    byId.set(def.id, def);
  }

  // 全部登錄後才檢查跨內容引用
  for (const def of byId.values()) {
    for (const ref of collectRefs(def)) {
      if (!byId.has(ref.id)) errors.push(`${def.id}：${ref.path} 引用了不存在的 ${ref.id}`);
    }
  }

  if (assets) {
    for (const binding of assets.bindings ?? []) {
      if (binding.contentId !== "*" && !byId.has(binding.contentId)) {
        errors.push(`素材綁定 ${binding.contentId}/${binding.event}：內容不存在`);
      }
    }
  }

  if (errors.length) {
    const err = new Error(`內容載入失敗（${errors.length} 項）：\n- ${errors.join("\n- ")}`);
    err.problems = errors;
    throw err;
  }

  return {
    get(id) {
      const def = byId.get(id);
      if (!def) throw new Error(`找不到內容：${id}`);
      return def;
    },
    has: (id) => byId.has(id),
    all: (kind) => [...byId.values()].filter((d) => !kind || d.kind === kind),
    size: byId.size,
  };
}
