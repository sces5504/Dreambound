// HD-2D 畫面（網址 ?view=hd2d）：對外的介面跟舊畫面 renderer.js 一樣（設定世界、更新、畫一幀、處理事件、螢幕 ↔ 世界、改大小、鏡頭跟隨），
// 呼叫端（main.js、量測頁）不用知道是哪一套。建立的地方：src/render/create_view.js。
// 每幀：update（畫面時間、震動衰減）→ drawFrame（scene_desc.js 產生場景描述 → 後端畫出來）。後端預設是 three.js（three_scene.js），測試給假的。
// 不碰舊畫面的任何內部狀態。目前有地面、英雄立牌、敵人等的圓點替身、預警（#33，telegraphs.js）；特效、光影在之後的票。
// #32：進房時建這間房的景物（scenery.js：地形＋樹），之後每幀的場景描述帶同一份。

import { createCameraDirector } from "../camera_director.js";
import { createCameraRig } from "./camera_rig.js";
import { createFrames } from "./frames.js";
import { describeScene } from "./scene_desc.js";
import { createTelegraphs } from "./telegraphs.js";
import { buildScenery } from "./scenery.js";

/** 內部解析度的寬（像素）：像素圖的 1 格像素＝畫面上 2×2（620 的兩倍）。螢幕比這個窄就照螢幕。 */
export const RENDER_W = 1240;

/**
 * canvas＝#game；assets＝素材清單；backend＝繪製後端（不給＝three.js，src/render/hd2d/three_scene.js；node 的測試給假的，tests/hd2d_rig.mjs）。
 * three.js 的後端要先載入：用 create_view.js 的 createView（會先 import three_scene.js 再交給這裡）。
 */
export function createHd2dView(canvas, { assets, backend }) {
  if (!backend) throw new Error("createHd2dView 要給 backend（瀏覽器裡用 create_view.js 的 createView）");
  const director = createCameraDirector({ dom: true }); // 過場的電影黑邊、首領名稱字卡（DOM 疊層）
  const rig = createCameraRig({ director });
  const frames = createFrames();
  const telegraphs = createTelegraphs(); // 預警（敵人招式、持續區域、蓄力範圍）：出現與收掉的時機，src/render/hd2d/telegraphs.js
  let bindings = indexBindings(assets);
  let world = null, holdMarker = null;
  let scenery = null; // 這間房的景物（地形＋樹）：進房時建一次，照「房間＋種子」記住
  const sceneryKey = (w) => `${w.roomId}|${w.roomSeed >>> 0}`;
  function sceneryOf(w) {
    if (!w?.room) return null;
    if (!scenery || scenery.key !== sceneryKey(w)) scenery = buildScenery(w, { frames });
    return scenery;
  }
  let size = { W: 0, H: 0, scale: 1 };

  function indexBindings(manifest) {
    const map = new Map();
    for (const b of manifest.bindings) if (b.event === "sprite") map.set(b.contentId, b.asset);
    return map;
  }
  const spriteAsset = (contentId) => bindings.get(contentId) ?? null;

  let lastWin = "";
  const sizeKey = () => `${window.innerWidth}x${window.innerHeight}x${window.devicePixelRatio || 1}`;
  function resize() {
    lastWin = sizeKey();
    const w = window.innerWidth, h = window.innerHeight, dpr = window.devicePixelRatio || 1;
    const pixelRatio = Math.min(dpr, RENDER_W / w);
    size = { W: Math.round(w * pixelRatio), H: Math.round(h * pixelRatio), scale: pixelRatio };
    rig.aspect = w / h;
    backend.resize({ width: w, height: h, pixelRatio });
  }
  resize();
  window.addEventListener("resize", resize);

  function setWorld(w) {
    world = w ?? null;
    sceneryOf(world); // 進房就建好（不在戰鬥中的某一幀才建）
    rig.setWorld(world);
    telegraphs.clear();
    backend.setWorld(world);
  }

  /** 更新步驟：畫面時間、震動衰減、預警。不畫。 */
  function update(w, dt) {
    if (lastWin !== sizeKey()) resize();
    rig.update(dt);
    telegraphs.update(w && w === world ? w : null, rig.time);
  }
  /** 畫一幀：產生場景描述交給後端。只讀。 */
  function drawFrame(w) {
    const desc = w && w === world ? describeScene(w, { time: rig.time, pose: rig.drawPose(), frames, spriteAsset, telegraphs, scenery: sceneryOf(w) }) : null;
    backend.draw(desc, frames);
  }

  return {
    setWorld, update, drawFrame,
    /** 每幀：更新＋畫。view（"game"／"title"…）這一版用不到。 */
    render(w, dt) { update(w, dt); drawFrame(w); },
    /** 事件：運鏡（過場、推鏡）、預警；特效、震動、閃光在之後的票（#34、#47）。who＝多人才給。 */
    handleEvents(events) {
      for (const ev of events) if (ev.kind.startsWith("cutscene.") || ev.kind === "camera.cue") director.handle(ev);
      telegraphs.handleEvents(events);
    },
    tickCamera(w) { if (w && w === world) rig.tick(w); },
    screenToWorld: (sx, sy) => rig.screenToWorld(canvas.getBoundingClientRect(), sx, sy),
    worldToScreen: (x, y) => rig.worldToScreen(canvas.getBoundingClientRect(), x, y),
    resize,
    setShakeScale(k) { rig.shakeScale = k; },
    setHoldMarker(m) { holdMarker = m; }, // 按住分解的進度圈：之後的票才畫（#37）
    get holdMarker() { return holdMarker; },
    setAssets(manifest) { bindings = indexBindings(manifest); frames.clear(); scenery = null; }, // 格清掉了：景物下一幀重建（它的樹也在格裡）
    get size() { return size; },
    fxReady: Promise.resolve(),
    /** 讀取畫面：這一版沒有特效要載。 */
    preloadAllFx(onEach = () => {}) { onEach(0, 0); return Promise.resolve(); },
    /** 鏡頭（除錯；shake 跟舊畫面的 camera.shake 一樣可以直接設）。 */
    camera: rig,
    setFollow(entity) { rig.follow = entity ?? null; },
    get corpseCount() { return 0; },
    /** 繪製後端的 WebGL context（量測頁等顯示卡做完用）。 */
    get gl() { return backend.gl ?? null; },
    get backend() { return backend; },
    /** 這間房的景物（地形＋樹；除錯、測試）。 */
    get scenery() { return scenery; },
  };
}
