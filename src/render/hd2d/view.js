// HD-2D 畫面（網址 ?view=hd2d）：對外的介面跟舊畫面 renderer.js 一樣（設定世界、更新、畫一幀、處理事件、螢幕 ↔ 世界、改大小、鏡頭跟隨），
// 呼叫端（main.js、量測頁）不用知道是哪一套。建立的地方：src/render/create_view.js。
// 每幀：update（畫面時間、震動衰減、敵人姿勢、預警）→ drawFrame（scene_desc.js 產生場景描述 → 後端畫出來）。後端預設是 three.js（three_scene.js），測試給假的。
// 不碰舊畫面的任何內部狀態。這一版（#31）：立牌都在貼圖集（atlas.js）裡；預警（#33，telegraphs.js）；特效（#34，fx_layer.js：照擺法貼地或立起來）；光影在之後的票。
// stats＝這一幀每一段花了多久（量測頁拆解用）。
// 覆蓋層（#37，overlay.js）：血條、傷害數字、互動提示、頭上的記號；資料放進場景描述的 overlay，畫在 three.js 之後的另一張 2D 畫布（overlayLayer）。
// #32：進房時建這間房的景物（scenery.js：地形＋樹，樹的格也在貼圖集裡），之後每幀的場景描述帶同一份。#58：景物多了地面小物（草叢，clutter.js）。
// #36：光影與後製——畫面回饋（fx_layer.js 的 rc：白閃、色差、震動、暫時光源，數字同 1.10；震動與推近交給鏡頭）、光源清單（lights.js → 描述的 lights）、
//   後製參數（post_desc.js → 描述的 post：景深、影子、霧、泛光…）、景物的影子（shadows.js，進房算一次 → 描述的 sceneShadow）；
//   畫面品質（玩家設定的景深、影子開關）：quality 選項＋setQuality，立刻生效。docs/hd2d/S8_LIGHT_POST.md。
// #46：景物擋住角色時淡出（occlusion.js）：更新步驟算每棵樹的淡出值，場景描述多一個 sceneryFade（只列不是 1 的樹）。
// #38：房間物件（room_objects.js）與特殊記號（marks_special.js）：更新步驟多算遙憶幻影的姿勢、迷惘畫面邊緣的強度；
//   房門／出口／傳送祭壇／營火／祭壇光柱的 pixelfx 用舊畫面同一份 room_fx.js，接到特效層的 rc。
// #45：區域包的 draws（zone_marks.js）：update 照舊畫面每幀呼叫（特效、光源），覆蓋層用 marks（三誓斷界者終局的白幕、光柱提示）。
// #61：螢火蟲與光柱（ambient_desc.js：1.10 ambient.js 同一份資料，進房跟景物一起建；描述的 ambient、光源清單多螢火蟲的光；three.js 那一層 three_ambient.js）。
// #48：小框預覽（box）也用這一套：大小跟著畫布、拉近、不出 DOM 疊層；多人客端讀觀看世界（src/net/client_view.js）不用特別處理。
// #47：震動換算跟 1.10 的像素一樣大（camera_rig.js）；首領登場、推鏡、略過照運鏡導演；過場的黑邊與首領名稱字卡是運鏡導演的 DOM 疊層（不受後製影響）。docs/hd2d/S11_CAMERA_FX.md。

import { createCameraDirector } from "../camera_director.js";
import { enemyPose } from "../enemy_pose.js";
import { createCameraRig } from "./camera_rig.js";
import { createAtlas } from "./atlas.js";
import { describeScene } from "./scene_desc.js";
import { buildScenery, sceneryKey } from "./scenery.js";
import { describeAmbient } from "./ambient_desc.js";
import { createTelegraphs } from "./telegraphs.js";
import { describeLights, roomLightProps } from "./lights.js";
import { describePost } from "./post_desc.js";
import { bakeShadows } from "./shadows.js";
import { nextDarkness } from "../light_sources.js";
import { createFxLayer } from "./fx_layer.js";
import { dispatchWithMates } from "../mate_feedback.js";
import { createOverlay, headTopOf } from "./overlay.js";
import { createSceneryFade } from "./occlusion.js";
import { updateSpecialMarks } from "./marks_special.js";
import { createRoomFx, propFireFx, altarBeamFx } from "../room_fx.js";
import { updateZoneDraws } from "./zone_marks.js";

/** 遙憶的幻影不跟著房間的時鐘（同 1.10 draw_world.js 的 PHANTOM_WORLD）。 */
const PHANTOM_WORLD = { tick: 0, enemyClock: Infinity };

/**
 * 內部解析度的寬上限（像素）：照裝置的全解析度畫（場景是高解析度的），但最寬到 2480＝1.10 的畫布寬（1024×768、dpr 2 的視窗＝2048，照全解析度）；
 * 更大的視窗（例：1920 寬、dpr 2）照 2480 畫再由瀏覽器放大，花費不超過 1.10 的畫布。S13 效能優化決定（原本 1240）；景深與泛光的模糊照 three_post.js 的 POST_REF_W。
 * 量測頁可以用 renderW: Infinity 量裝置的全解析度、&res=1240 量原本的內部解析度。
 */
export const RENDER_W = 2480;
/**
 * 關著的房門線上每幾格一個符文圈（room_fx.js）：1.10 是 3.2；新畫面放寬一點、符文圈少一點（使用者 2026-12-09 同意的效能選項，票 #53）。
 * 門線要看得出來：關門時的荊棘只長一下就收（一次性），之後門線上只有符文圈。符文圈約 3.75 格寬，暮穗林的門 20 格長：
 * 每 5 格一個＝4 個、圈與圈之間空約 1.25 格，還連得成一條線（6 格＝3 個、空 2.9 格，看起來是三個點）。
 */
export const DOOR_RUNE_SPACING = 5;
/** 小框預覽（圖鑑、大廳；#48）：焦點那一排看到幾個世界單位寬（主畫面 38.75；1.10 的小框約 300 像素寬＝18.75 單位）。 */
export const BOX_VIEW_W = 20;
/** 小框預覽的內部解析度寬上限（框最寬 760 CSS 像素；dpr 2 也只畫到 1240 寬，省顯示卡）。 */
export const BOX_RENDER_W = 1240;
/**
 * 貼圖集最多留幾頁（一頁 2048²＝記憶體與顯示卡各 16 MB；#49）：進「另一間」房時已經這麼多頁，就整個清掉，這間房用到的格（景物、角色的姿勢）照鍵重畫。
 * #31 原本不丟舊格；第六輪的量測房間每間有上百種自己的植物格，一局連續走很多間房頁數會一直長（量到 143 間房兩圈長到 9 頁）。
 * 清的時機只在換房（進房本來就在建景物），同一間房（重進、圖鑑的預覽）不清。
 */
export const ATLAS_KEEP_PAGES = 3;

const now = () => (typeof performance !== "undefined" ? performance.now() : 0);

/**
 * canvas＝#game；assets＝素材清單；backend＝繪製後端（不給＝three.js，src/render/hd2d/three_scene.js；node 的測試給假的，tests/hd2d_rig.mjs）。
 * renderW＝內部解析度的寬（預設 RENDER_W；Infinity＝照裝置像素，量測頁比較用）；atlas＝貼圖集（測試可以給一份暖好的）。
 * quality＝畫面品質 { dof, shadows }（玩家設定的景深、影子；不給＝都開）。
 * overlayLayer＝覆蓋層的畫布（hd2d/overlay_canvas.js；疊在 #game 上面、畫在後製之後）；不給＝不畫（node 的測試），覆蓋層的資料照樣進場景描述。
 * box＝圖鑑／大廳的小框預覽（#48）：大小跟著畫布元素（不是視窗）、拉近（BOX_VIEW_W）、不出過場黑邊與字卡、three.js 不改畫布的 CSS 大小。
 * fxHold＝一次性特效照 30 fps 畫（fx_paint.js 的 hold；預設打開，票 #53）；false＝每幀都畫（量測頁 &fxhold=0 對照、逐幀比像素的測試）。
 * three.js 的後端要先載入：用 create_view.js 的 createView（會先 import three_scene.js 再交給這裡）。
 */
export function createHd2dView(canvas, { assets, content = null, backend, box = false, renderW = box ? BOX_RENDER_W : RENDER_W, atlas = createAtlas(), quality: q0 = {}, overlayLayer = null, fxModules = null, fxHold = true }) {
  if (!backend) throw new Error("createHd2dView 要給 backend（瀏覽器裡用 create_view.js 的 createView）");
  const director = createCameraDirector({ dom: !box }); // 過場的電影黑邊、首領名稱字卡（DOM 疊層；小框預覽不出，不然會蓋住整個圖鑑）
  const rig = createCameraRig({ director, ...(box ? { viewW: BOX_VIEW_W } : {}) }); // 小框：拉近（同 1.10 小框的約兩倍）
  const telegraphs = createTelegraphs(); // 預警（敵人招式、持續區域、蓄力範圍）：出現與收掉的時機、跟著模擬的範圍移動，src/render/hd2d/telegraphs.js
  const overlay = createOverlay(); // 覆蓋層：血條、傷害數字、互動提示、頭上的記號（hd2d/overlay.js）
  const sceneryFade = createSceneryFade({ atlas }); // 每棵樹這一刻的淡出值（景物擋住角色時淡出；不改景物本身），src/render/hd2d/occlusion.js
  const poses = new Map(); // 實體 id → 這一幀的姿勢（敵人、召喚物；更新步驟算，會記「最後一次出手」所以不在畫的時候算）
  let bindings = indexBindings(assets);
  const quality = { dof: q0.dof !== false, shadows: q0.shadows !== false };
  let lightProps = [], darkness = 0; // 這間房會發光的場景物件（營火…）、暗場的程度
  let shadowBake = null; // 這間房的景物影子（shadows.js）：照景物的鍵記住；影子關著不算
  const shadowOf = (sc) => {
    if (!quality.shadows || !sc) return null;
    if (shadowBake?.key !== sc.key) shadowBake = bakeShadows(sc);
    return shadowBake;
  };
  let world = null;
  let scenery = null; // 這間房的景物（地形＋樹）：進房時建一次，照「房間＋種子」記住
  let ambient = null; // 這間房的螢火蟲與光柱（#61，ambient_desc.js）：跟景物一起建（螢火蟲的高度照地形）
  function sceneryOf(w) {
    if (!w?.room) return null;
    if (!scenery || scenery.key !== sceneryKey(w)) { scenery = buildScenery(w, { atlas }); ambient = describeAmbient(w, scenery.terrain); }
    return scenery;
  }
  // 戰鬥特效（#34，fx_layer.js）：事件 → 配方 → 播放器 → 特效頁。fxModules＝已載入的特效模組（node 測試給；不給＝用到才載入，讀取畫面 preloadAllFx 先載好）
  const effects = createFxLayer({ assets, content, atlas, spriteAsset: (id) => spriteAsset(id), poseOf: (e) => poses.get(e.id) ?? null, time: () => rig.time, modules: fxModules, hold: fxHold }); // fxHold：一次性特效照 30 fps 畫（票 #53；量測頁 &fxhold=0 可以關掉對照）
  const roomFx = createRoomFx(effects.rc, { runeSpacing: DOOR_RUNE_SPACING }); // 房門、出口、傳送祭壇的 pixelfx（跟舊畫面同一份 room_fx.js，畫進新畫面的特效層；#38）
  let size = { W: 0, H: 0, scale: 1 };
  const stats = { update: 0, describe: 0, paint: 0, uploads: 0, uploadBytes: 0, upload: 0, billboards: 0, submit: 0, cards: 0, overlay: 0, fx: 0, fxPaint: 0, fxPixels: 0 };

  function indexBindings(manifest) {
    const map = new Map();
    for (const b of manifest.bindings) if (b.event === "sprite") map.set(b.contentId, b.asset);
    return map;
  }
  const spriteAsset = (contentId) => bindings.get(contentId) ?? null;

  let lastWin = "";
  const viewSize = () => (box ? { w: canvas.clientWidth || 640, h: canvas.clientHeight || 360 } : { w: window.innerWidth, h: window.innerHeight }); // 小框：跟著畫布元素（還沒放進頁面時先當 640×360）
  const sizeKey = () => { const v = viewSize(); return `${v.w}x${v.h}x${window.devicePixelRatio || 1}`; };
  function resize() {
    lastWin = sizeKey();
    const { w, h } = viewSize(), dpr = window.devicePixelRatio || 1;
    const pixelRatio = Math.min(dpr, renderW / w);
    size = { W: Math.round(w * pixelRatio), H: Math.round(h * pixelRatio), scale: pixelRatio };
    rig.aspect = w / h;
    backend.resize({ width: w, height: h, pixelRatio, keepStyle: box }); // 小框：CSS 大小由頁面決定
    overlayLayer?.resize({ width: w, height: h, pixelRatio });
  }
  resize();
  window.addEventListener("resize", resize);

  function setWorld(w) {
    if (atlas.pages.length >= ATLAS_KEEP_PAGES && w?.room && sceneryKey(w) !== scenery?.key) { atlas.clear(); scenery = null; ambient = null; shadowBake = null; } // 換房時貼圖集太大：清掉重畫（ATLAS_KEEP_PAGES）
    world = w ?? null;
    poses.clear();
    sceneryOf(world); // 進房就建好（不在戰鬥中的某一幀才建）
    shadowOf(world ? sceneryOf(world) : null); // 景物的影子也是進房算
    lightProps = roomLightProps(world);
    darkness = 0;
    rig.setWorld(world);
    telegraphs.clear();
    overlay.clear();
    effects.clear();
    roomFx.reset(world);
    for (const p of lightProps) propFireFx(effects.rc, world, p); // 營火、火盆（起點房的障礙物、商人房攤位中間的營火）的火焰：pixelfx（同 1.10 renderer.setWorld 的 props；#59）
    backend.setWorld(world);
  }

  /** 更新步驟：畫面時間、震動衰減、敵人姿勢、預警（跟著模擬的範圍移動、後援收掉）、景物的淡出。不畫。 */
  function update(w, dt, view) {
    const t0 = now();
    if (lastWin !== sizeKey()) resize();
    rig.update(dt);
    poses.clear();
    if (w && w === world) {
      for (const e of w.entities) {
        if (e.alive && e.type === "prop" && e.kind === "phantom" && !e.look) { poses.set(e.id, enemyPose({ ...e, kind: undefined }, PHANTOM_WORLD, spriteAsset(e.contentId)?.painter, rig.time)); continue; } // 遙憶的幻影：每幀一份複本（同 1.10）
        if (!e.alive || (e.type !== "enemy" && e.type !== "summon") || e.hidden || e.look) continue;
        poses.set(e.id, enemyPose(e, w, spriteAsset(e.contentId)?.painter, rig.time));
      }
    }
    updateSpecialMarks(w && w === world ? w : null, dt); // 迷惘時畫面邊緣的粉紅（強度慢慢跟上）
    telegraphs.update(w && w === world ? w : null, rig.time);
    if (w && w === world) darkness = nextDarkness(w, darkness);
    overlay.update(dt, view);
    effects.update(w && w === world ? w : null, dt);
    if (w && w === world) { altarBeamFx(effects.rc, w); roomFx.update(w); updateZoneDraws(w, effects.rc); } // 祭壇光柱、房門／出口／傳送祭壇的特效、區域包照狀態生成的特效（三誓斷界者的刃、適應球、終局光柱；同 1.10 的更新步驟）
    rig.shake = Math.max(rig.shake, effects.rc.cam.shake); // 事件的震動（fx_layer.js 的 rc 照 1.10 衰減）→ 畫出來的鏡頭；兩邊衰減一樣，取大的＝外面直接設的震動（view.camera.shake）也不會被蓋掉
    rig.kick = effects.rc.juice.zoomKick; // 打擊的推近：乘進鏡頭縮放（瞄準不受影響）
    if (w && w === world) sceneryFade.update(w, sceneryOf(w), rig.aimPose(), dt); // 用不含震動的鏡頭：震動不會讓淡出閃
    else sceneryFade.clear();
    stats.update = now() - t0;
  }
  /** 畫一幀：產生場景描述交給後端。只讀（貼圖集是快取：第一次用到的姿勢在這裡畫進去）。 */
  function drawFrame(w) {
    const t0 = now(), paint0 = atlas.stats.paintMs;
    const fxPainted = effects.page.version;
    const desc = w && w === world ? describeScene(w, { time: rig.time, pose: rig.drawPose(), atlas, spriteAsset, poses, telegraphs, effects, scenery: sceneryOf(w), sceneryFade: sceneryFade.faded(), ambient }) : null;
    if (desc) desc.overlay = overlay.describe(w, { pose: desc.camera, headTop: (e) => headTopOf(atlas, e, spriteAsset(e.contentId)) }); // 覆蓋層：同一個鏡頭（含震動、縮放）
    if (desc) { // #36：光源、後製參數、景物的影子（同一間房每一幀同一份）
      desc.lights = describeLights(w, { time: rig.time, darkness, props: lightProps, telegraphs: desc.telegraphs, transient: effects.rc.transientLights, scenery: desc.scenery, ambient: desc.ambient });
      desc.post = describePost(w, { pose: desc.camera, focus: rig.camHero(w), juice: effects.rc.juice, quality, darkness });
      desc.sceneShadow = shadowOf(desc.scenery);
    }
    stats.describe = now() - t0;
    stats.paint = atlas.stats.paintMs - paint0;
    stats.cards = desc?.billboards.length ?? 0;
    stats.fx = desc?.effects.length ?? 0;
    stats.fxPaint = effects.page.version !== fxPainted ? effects.page.stats.ms : 0; // 這一幀重畫特效頁花的時間（沒重畫＝0）
    stats.fxPixels = effects.page.version !== fxPainted ? effects.page.stats.pixels : 0;
    const b = backend.draw(desc, atlas, effects.page, desc ? { time: rig.time, hero: w.hero } : null) ?? {}; // 草叢擺動用的畫面時間與焦點英雄（不在場景描述裡，快照不變）
    stats.upload = b.upload ?? 0; stats.billboards = b.billboards ?? 0; stats.submit = b.submit ?? 0;
    stats.uploads = b.uploads ?? 0; stats.uploadBytes = b.uploadBytes ?? 0;
    const t1 = now();
    overlayLayer?.draw(desc, overlay); // 後製之後：另一張 2D 畫布
    stats.overlay = now() - t1;
  }

  return {
    setWorld, update, drawFrame,
    /** 每幀：更新＋畫。view（"game"／"title"…）這一版用不到。 */
    render(w, dt, view) { update(w, dt, view); drawFrame(w); },
    /** 事件：運鏡（過場、推鏡）、預警（telegraphs.js）、覆蓋層（傷害數字、浮空字、準星、橫幅）、特效與畫面回饋（fx_layer.js：白閃、色差、震動、暫時光源，數字同 1.10）。who＝多人才給：隊友造成的回饋只留一點點（mate_feedback.js）。 */
    handleEvents(events, w = world, who = null) {
      for (const ev of events) if (ev.kind.startsWith("cutscene.") || ev.kind === "camera.cue") director.handle(ev);
      telegraphs.handleEvents(events);
      if (w) overlay.handleEvents(events, w);
      if (w && w === world) dispatchWithMates(events, w, who, { run: effects.handleEvents, juice: effects.rc.juice, cam: effects.rc.cam, areaSourceOf: (areaId) => effects.rc.vfx.telegraphs.get(areaId)?.sourceId });
    },
    /** 畫面品質（玩家設定的景深、影子）：下一幀就生效。q＝{ dof?, shadows? }（沒給的不變）。 */
    setQuality(q) { for (const k of ["dof", "shadows"]) if (k in q) quality[k] = q[k] !== false; },
    get quality() { return { ...quality }; },
    /** 畫面回饋（白閃、色差、暫時光源…＝fx_layer.js 的 rc；測試用）。 */
    get feedback() { return effects.rc; },
    tickCamera(w) { if (w && w === world) rig.tick(w); },
    screenToWorld: (sx, sy) => rig.screenToWorld(canvas.getBoundingClientRect(), sx, sy),
    worldToScreen: (x, y) => rig.worldToScreen(canvas.getBoundingClientRect(), x, y),
    resize,
    setShakeScale(k) { rig.shakeScale = k; },
    setHoldMarker(m) { overlay.setHold(m); }, // 按住分解的進度圈（覆蓋層畫）
    get holdMarker() { return overlay.hold; },
    setAssets(manifest) { bindings = indexBindings(manifest); atlas.clear(); scenery = null; ambient = null; shadowBake = null; effects.setAssets(manifest); }, // 貼圖集清掉了：景物下一幀重建（樹的格也在貼圖集裡）
    get size() { return size; },
    fxReady: Promise.resolve(),
    /** 讀取畫面：載入所有會用到的 pixelfx 模組（每載完一個呼叫 onEach(done, total)）。 */
    preloadAllFx(onEach = () => {}) { return effects.preloadAll(onEach); },
    /** 戰鬥特效（fx_layer.js：共用畫面狀態 rc、特效頁 page；#47 從 rc 讀震動、閃光）。 */
    effects,
    /** 鏡頭（除錯；shake 跟舊畫面的 camera.shake 一樣可以直接設）。 */
    camera: rig,
    /** 運鏡導演（測試與除錯：active＝過場中、letterbox＝黑邊 0..1、zoom）。 */
    director,
    setFollow(entity) { rig.follow = entity ?? null; },
    get corpseCount() { return 0; },
    /** 繪製後端的 WebGL context（量測頁等顯示卡做完用）。 */
    get gl() { return backend.gl ?? null; },
    get backend() { return backend; },
    /** 這間房的景物（地形＋樹；除錯、測試）。 */
    get scenery() { return scenery; },
    /** 貼圖集（量測頁看格數、頁數；測試看有沒有新格）。 */
    atlas,
    /** 覆蓋層（測試與除錯：overlay.store 是數字與標記的狀態）。 */
    overlay,
    /** 這一幀每一段的毫秒數與上傳次數（量測頁的拆解）：update、describe（含 paint＝畫新格）、upload、billboards、submit（three.js render 送出指令）。 */
    stats,
  };
}
