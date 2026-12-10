// HD-2D 覆蓋層的畫布：一張疊在 #game（WebGL）正上方的 2D 畫布（CSS .hd2d-overlay：不擋滑鼠），每幀在三維場景畫完之後畫覆蓋層（hd2d/overlay.js）。
// 跟 WebGL 畫布分開，所以之後的後製（景深、泛光，#36）不會碰到它；也不用每幀把覆蓋層上傳成貼圖。放在 #hud／#ui 前面：介面與過場黑邊在它上面。
// 呼叫者：create_view.js（瀏覽器裡建立、交給 view.js 的 overlayLayer）。node 的測試不建立它（覆蓋層的資料照樣進場景描述）。
// 座標：畫布的實際像素＝視窗大小 × pixelRatio（跟 three.js 的畫布一樣）；畫的時候換成覆蓋層像素（寬 OVERLAY_W＝620，字與血條跟 1.10 一樣大）。

import { OVERLAY_W } from "./overlay.js";

// box（#48）＝圖鑑／大廳的小框預覽：小框的畫布會在不同的框之間搬來搬去（main.js previewSkill），覆蓋層改成同一個框裡的 absolute（CSS .hd2d-overlay.box），
//   每次畫之前看一下有沒有跟著畫布搬過去；大小用 CSS 的 100%，不照視窗位置擺。
export function createOverlayCanvas(gameCanvas, { box = false } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = box ? "hd2d-overlay box" : "hd2d-overlay";
  const follow = () => { if (gameCanvas.parentNode && (canvas.parentNode !== gameCanvas.parentNode || canvas.previousSibling !== gameCanvas)) gameCanvas.after(canvas); };
  follow();
  const ctx = canvas.getContext("2d");
  let W = OVERLAY_W, H = OVERLAY_W, k = 1, dirty = true;

  return {
    canvas,
    /** 跟著 three.js 的畫布改大小（view.js resize）：位置與大小貼齊 #game。 */
    resize({ width, height, pixelRatio }) {
      if (!box) {
        const r = gameCanvas.getBoundingClientRect();
        Object.assign(canvas.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      }
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      W = OVERLAY_W; H = (OVERLAY_W * height) / width; k = canvas.width / W;
      dirty = true;
    },
    /** 畫一幀：desc＝場景描述（overlay＋camera）；overlay＝覆蓋層（paint）。沒有東西要畫、上一幀也沒畫＝什麼都不做（不清畫布）。 */
    draw(desc, overlay) {
      if (box) follow();
      const items = desc?.overlay?.items;
      if (!items?.length && !dirty) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dirty = false;
      if (!items?.length) return;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.imageSmoothingEnabled = false;
      overlay.paint(ctx, desc.overlay, { W, H, pose: desc.camera, k });
      dirty = true;
    },
  };
}
