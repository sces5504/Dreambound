// 假的 2D 畫布（node 裡沒有 OffscreenCanvas）：給「進房畫一張圖」的畫面程式在測試裡跑，例如 ground.js buildGround（HD-2D 的地面貼圖）。
// 只裝 OffscreenCanvas／ImageData；畫的呼叫什麼都不做（不測畫得好不好看），putImageData 整張貼上的像素留著、getImageData 拿得回來。
// 從 G 段（#50）刪掉的舊畫面測試台 render_rig.mjs 縮出來的。呼叫者：tests/hd2d_clutter.test.mjs。

class FakeImageData {
  constructor(a, b, c) {
    if (typeof a === "number") { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); }
    else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b; }
  }
}

function fakeContext(canvas) {
  const state = { globalAlpha: 1, globalCompositeOperation: "source-over", fillStyle: "#000000", strokeStyle: "#000000", lineWidth: 1, font: "10px sans-serif", imageSmoothingEnabled: true };
  const gradient = () => ({ addColorStop() {} });
  const special = {
    measureText: (t) => ({ width: String(t).length * 6 }),
    createImageData: (w, h) => new FakeImageData(w, h),
    getImageData(x, y, w, h) {
      const out = new FakeImageData(w, h);
      if (canvas.pixels && x === 0 && y === 0 && w === canvas.width && h === canvas.height) out.data.set(canvas.pixels);
      return out;
    },
    putImageData(img, dx, dy) { if (dx === 0 && dy === 0 && img.width === canvas.width && img.height === canvas.height) canvas.pixels = img.data.slice(); },
    createLinearGradient: gradient, createRadialGradient: gradient, createPattern: gradient,
    isPointInPath: () => false, getLineDash: () => [],
  };
  return new Proxy({}, {
    get(_, prop) {
      if (prop === "canvas") return canvas;
      if (prop in special) return special[prop];
      if (prop in state) return state[prop];
      return () => {};
    },
    set(_, prop, value) { state[prop] = value; return true; },
  });
}

class FakeCanvas {
  constructor(w = 300, h = 150) { this.width = w; this.height = h; this.pixels = null; this.ctx2d = null; }
  getContext(kind) { return kind === "2d" ? (this.ctx2d ??= fakeContext(this)) : null; }
}

/** 裝上假的 OffscreenCanvas／ImageData；回傳 restore()（同一個行程還有其他測試，用完一定要還原）。 */
export function installFakeCanvas() {
  const GLOBALS = ["OffscreenCanvas", "ImageData"], saved = {};
  for (const k of GLOBALS) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  Object.defineProperty(globalThis, "OffscreenCanvas", { value: FakeCanvas, configurable: true, writable: true });
  Object.defineProperty(globalThis, "ImageData", { value: FakeImageData, configurable: true, writable: true });
  return { restore() { for (const k of GLOBALS) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; } } };
}
