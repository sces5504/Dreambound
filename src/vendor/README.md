# 第三方程式（vendor）

- `pixelfx/` — https://github.com/patch-gg/pixelfx （MIT，見 `pixelfx/LICENSE`）。
  244 個程式像素特效。本專案只在**顯示層**使用（`src/render/fx_bridge.js`），不影響模擬結果。
  原樣複製，不要直接改；需要客製化時在 `src/render/` 包一層。
