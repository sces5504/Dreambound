// 替代素材清單（驗收 5 用）：
//   alt     — 換掉女武神的色盤（緋紅版）與命中特效（鈍擊），其餘沿用預設
//   missing — 指向不存在的繪製器與特效，測試「缺檔替代」仍能顯示玩法資訊
// 換清單後重跑同一回放，關鍵玩法事件必須完全相同（見 tests/assets_swap.test.mjs 與瀏覽器 ?replay= 模式）。

import { ASSETS_DEFAULT } from "./assets.js";

const replace = (base, name, overrides) => ({
  ...base,
  name,
  assetVersion: base.assetVersion + 1,
  bindings: base.bindings.map((b) => overrides.find((o) => o.contentId === b.contentId && o.event === b.event) ?? b),
});

export const ASSETS_ALT = replace(ASSETS_DEFAULT, "alt", [
  { contentId: "hero.verdedge", event: "sprite", asset: { type: "sprite", painter: "hero", palette: { dark: "#4a1622", mid: "#9a2f3a", light: "#f4dcc8", copper: "#e0b04a" } } },
  { contentId: "hero.verdedge", event: "hit", asset: { type: "effect", effect: "impacts/blunt-hit" } },
]);

export const ASSETS_MISSING = replace(ASSETS_DEFAULT, "missing", [
  { contentId: "hero.verdedge", event: "sprite", asset: { type: "sprite", painter: "does-not-exist" } },
  { contentId: "enemy.bristlefoot", event: "sprite", asset: { type: "sprite", painter: "does-not-exist" } },
  { contentId: "hero.verdedge", event: "hit", asset: { type: "effect", effect: "impacts/does-not-exist" } },
]);

export const ASSET_SETS = { default: ASSETS_DEFAULT, alt: ASSETS_ALT, missing: ASSETS_MISSING };
