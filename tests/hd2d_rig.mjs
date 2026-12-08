// HD-2D 畫面（src/render/hd2d/view.js）在 node 裡跑的測試台：假的視窗與畫布（會收滑鼠事件）、假的繪製後端（記下每一幀交給 three.js 的場景描述）。
// 呼叫者：tests/hd2d_view.test.mjs、tests/hd2d_scene.mjs（場景描述快照）。只在用的期間裝假的全域 window，結束就還原。
// 真的畫面程式、真的鏡頭、真的場景描述；只有「把描述畫出來」的那一層換成假的（three.js 要顯示卡）。

/** 假的畫布：可以收事件（createInput 掛 mousemove／mousedown），畫面上的位置可以不在 (0, 0)。 */
export class FakeCanvas extends EventTarget {
  constructor({ left = 0, top = 0, width = 1024, height = 768 } = {}) {
    super();
    this.rect = { left, top, width, height };
    this.style = {};
    this.width = width; this.height = height;
  }
  getBoundingClientRect() { const r = this.rect; return { ...r, right: r.left + r.width, bottom: r.top + r.height }; }
}

/** 假的繪製後端：介面跟 hd2d/three_scene.js 一樣，只記下收到的東西。 */
export function fakeBackend() {
  return {
    descs: [], worlds: [], sizes: [], gl: null, lastFrames: null, uploads: [],
    resize(size) { this.sizes.push(size); },
    setWorld(world) { this.worlds.push(world); },
    /** desc＝這一幀的場景描述；atlas＝貼圖集（hd2d/atlas.js）。跟真的後端一樣每幀拿走新格的上傳清單，uploads 記每幀幾筆。 */
    draw(desc, atlas) { this.descs.push(desc); this.lastFrames = atlas; this.uploads.push(atlas.takeUploads().length); },
    get last() { return this.descs[this.descs.length - 1]; },
  };
}

/** 裝上假的 window（EventTarget＋視窗大小），回傳還原的函式。 */
export function installFakeWindow({ innerWidth = 1024, innerHeight = 768, devicePixelRatio = 1 } = {}) {
  const saved = Object.getOwnPropertyDescriptor(globalThis, "window");
  const win = Object.assign(new EventTarget(), { innerWidth, innerHeight, devicePixelRatio });
  Object.defineProperty(globalThis, "window", { value: win, configurable: true, writable: true });
  return { win, restore() { if (saved) Object.defineProperty(globalThis, "window", saved); else delete globalThis.window; } };
}

/** 對 target 發一個滑鼠事件（clientX／clientY）。 */
export function mouse(target, type, clientX, clientY, button = 0) {
  const ev = new Event(type);
  Object.assign(ev, { clientX, clientY, button });
  target.dispatchEvent(ev);
}
