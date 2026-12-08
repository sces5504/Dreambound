# 第三方程式（vendor）

- `pixelfx/` — https://github.com/patch-gg/pixelfx （MIT，見 `pixelfx/LICENSE`）。
  244 個程式像素特效。本專案只在**顯示層**使用（`src/render/fx_bridge.js`），不影響模擬結果。
  原樣複製，不要直接改；需要客製化時在 `src/render/` 包一層。
- `peerjs/` — https://github.com/peers/peerjs 1.5.5（MIT，見 `peerjs/LICENSE`；2026-12-01 經使用者同意，從 npm 套件的 `dist/peerjs.min.js` 原樣下載，86,948 bytes）。
  WebRTC 資料通道＋公開信令伺服器（0.peerjs.com）的包裝。只有多人連線用（`src/net/transport_webrtc.js` 需要時才載入），單人不會載入它。
  原樣複製，不要直接改。
- `three/` — https://github.com/mrdoob/three.js r170（MIT，見 `three/LICENSE`；2026-12-08 經使用者同意，從 npm 套件的 `build/three.module.min.js` 原樣下載，691,648 bytes）。
  3D 繪圖函式庫。只有 HD-2D 的畫面用（分支 `hd2d`，docs/HD2D.md）；模擬不會載入它。原樣複製，不要直接改。
