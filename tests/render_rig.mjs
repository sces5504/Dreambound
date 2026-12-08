// 舊畫面（src/render/renderer.js）在 node 裡跑的測試台：假的畫布、假的視窗、假的後製，真的畫面程式與特效庫。
// 每張畫布記下「畫了什麼」（呼叫名稱＋參數，貼上去的圖用內容的雜湊代表），所以兩次畫出來的東西可以逐筆比。
// 真實時間 performance.now 也固定成 0（預警邊框的閃爍用它，不是畫面狀態）。
// 呼叫者：tests/render_update.test.mjs（HD-2D 第 1 階段：更新狀態跟畫一幀分開）。只在測試期間裝假的全域物件，結束就還原（同一個行程還有其他測試）。
// 不測畫得好不好看，只測「同樣的狀態畫出同樣的東西」。

import { createHash } from "node:crypto";

const r3 = (n) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : String(n));
const sha = (data) => createHash("sha1").update(data).digest("hex").slice(0, 12);
/** 32 位元 FNV 雜湊（字串串起來：畫布的內容簽名用；比每筆都算 sha1 快）。 */
function fnv(prev, text) {
  let h = prev >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

class FakeImageData {
  constructor(a, b, c) {
    if (typeof a === "number") { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); }
    else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b; }
  }
}

/**
 * 建一個測試台：install() 裝上假的 window／OffscreenCanvas／ImageData，restore() 還原。
 * frameLog＝打開 capture 時，畫面四張畫布（後製收到的那四張）上的每一筆呼叫＋後製收到的參數。
 */
export function createRenderRig() {
  const frameCanvases = new Set();
  const rig = { capture: false, frameLog: [], post: null, canvas: null };
  const describe = (v) => {
    if (typeof v === "number") return r3(v);
    if (v instanceof FakeCanvas) return `img${v.width}x${v.height}:${v.sig.toString(16)}`;
    if (v instanceof FakeImageData) return `data${v.width}x${v.height}:${sha(v.data)}`;
    if (v && v.isGradient) return `grad(${v.desc})`;
    if (Array.isArray(v)) return `[${v.map(describe).join(",")}]`;
    if (v && typeof v === "object") return JSON.stringify(v);
    return String(v);
  };

  function record(canvas, name, args) {
    const text = `${name}(${args.map(describe).join(",")})`;
    canvas.sig = fnv(canvas.sig, text);
    if (rig.capture && frameCanvases.has(canvas)) rig.frameLog.push(`${canvas.width}x${canvas.height} ${text}`);
  }

  function fakeContext(canvas) {
    const defaults = { globalAlpha: 1, globalCompositeOperation: "source-over", fillStyle: "#000000", strokeStyle: "#000000", lineWidth: 1, font: "10px sans-serif", textAlign: "start", textBaseline: "alphabetic", imageSmoothingEnabled: true, lineDashOffset: 0, filter: "none", lineCap: "butt", lineJoin: "miter", shadowBlur: 0, shadowColor: "rgba(0,0,0,0)" };
    let state = { ...defaults };
    const stack = [];
    const special = {
      save() { stack.push({ ...state }); record(canvas, "save", []); },
      restore() { if (stack.length) state = stack.pop(); record(canvas, "restore", []); },
      measureText: (t) => ({ width: String(t).length * 6 }),
      createImageData: (w, h) => new FakeImageData(w, h),
      getImageData(x, y, w, h) {
        const out = new FakeImageData(w, h);
        if (canvas.pixels && x === 0 && y === 0 && w === canvas.width && h === canvas.height) out.data.set(canvas.pixels);
        return out;
      },
      putImageData(img, dx, dy) {
        if (dx === 0 && dy === 0 && img.width === canvas.width && img.height === canvas.height) { canvas.pixels = img.data.slice(); canvas.sig = 0; } // 整張換掉：內容只看這次貼上的
        record(canvas, "putImageData", [img, dx, dy]);
      },
      createLinearGradient: (...a) => gradient("lin", a),
      createRadialGradient: (...a) => gradient("rad", a),
      createPattern: (img, rep) => gradient("pat", [img, rep]),
      isPointInPath: () => false,
      getLineDash: () => [],
    };
    const gradient = (kind, a) => { const g = { isGradient: true, desc: `${kind}:${a.map(describe).join(",")}`, addColorStop(o, c) { g.desc += `|${r3(o)}:${c}`; } }; return g; };
    return new Proxy({}, {
      get(_, prop) {
        if (prop === "canvas") return canvas;
        if (prop in special) return special[prop];
        if (prop in state) return state[prop];
        return (...args) => record(canvas, String(prop), args);
      },
      set(_, prop, value) { state[prop] = value; record(canvas, `=${String(prop)}`, [value]); return true; },
    });
  }

  class FakeCanvas {
    constructor(w = 300, h = 150) { this.width = w; this.height = h; this.sig = 0; this.pixels = null; this.style = {}; this.clientWidth = w; this.clientHeight = h; this.ctx2d = null; }
    getContext(kind) { return kind === "2d" ? (this.ctx2d ??= fakeContext(this)) : null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight, right: this.clientWidth, bottom: this.clientHeight }; }
  }

  const saved = {};
  const GLOBALS = ["window", "OffscreenCanvas", "ImageData"];
  rig.install = () => {
    for (const k of GLOBALS) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
    set("window", { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} });
    set("OffscreenCanvas", FakeCanvas);
    set("ImageData", FakeImageData);
    saved.now = performance.now;
    performance.now = () => 0; // 畫面裡用到真實時間的地方（預警邊框的閃爍 vfx.js）：固定住，兩次畫出來才比得了
  };
  rig.restore = () => {
    if (saved.now) { delete performance.now; if (performance.now !== saved.now) performance.now = saved.now; }
    for (const k of GLOBALS) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; }
  };
  /** 主畫布（交給 createRenderer 的那張；小框模式照它的大小）。 */
  rig.makeCanvas = (w = 1280, h = 720) => (rig.canvas = new FakeCanvas(w, h));
  /** 假的後製：記下四張畫布（之後只記它們上面的呼叫）與每幀的參數。 */
  rig.post = {
    render(scene, light, emissive, overlay, params) {
      for (const c of [scene, light, emissive, overlay]) frameCanvases.add(c);
      if (rig.capture) rig.frameLog.push(`post ${describe(Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v.map(r3) : r3(v)])))}`);
    },
  };
  /** 錄下 fn 期間畫面四張畫布上的呼叫，回傳那一串。 */
  rig.captureFrame = (fn) => {
    rig.frameLog = [];
    rig.capture = true;
    try { fn(); } finally { rig.capture = false; }
    return rig.frameLog;
  };
  return rig;
}
