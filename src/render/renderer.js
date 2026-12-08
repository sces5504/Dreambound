// 畫面總管：每幀把 world 畫成四張低解析度畫布（scene／light／emissive／overlay），交給 post.js 合成。
// 也負責：鏡頭（跟隨、震動、縮放衝擊）、事件→特效對應（handleEvents）、素材清單查找與缺檔替代。
// 只讀模擬狀態，不改它。

import { drawHalos, drawMarkers, chaosVortices, drawChaosVortex, drawHoldRing } from "./interact_marks.js";
import { createCameraDirector } from "./camera_director.js";
import { makeCanvas, PixelBuffer } from "./pixel.js";
import { createPost } from "./post.js";
import { buildGround, PX, BORDER } from "./ground.js";
import { createVfx, drawChargePreview } from "./vfx.js";
import { chargePreviewOf } from "../sim/skills/charge_preview.js"; // 蓄力記憶的放出範圍（只讀模擬）
import { createFxBridge } from "./fx_bridge.js";
import { createFxPlayer } from "./fx_player.js";
import { fxNamesIn } from "./skill_fx.js";
import { clockNow } from "../sim/areas.js";
import { createAmbient } from "./ambient.js";
import { createEventFx } from "./event_fx.js";
import { createMirageFx } from "./mirage_fx.js";
import { createMiniBossFx } from "./miniboss_fx.js";
import { feedbackScale } from "./mate_feedback.js";
import { createLimboFx } from "./limbo_fx.js"; // 靈薄獄：房間外圍裝飾、首領光環
import { createCurseFx } from "./curse_fx.js"; // 詛咒與清醒夢（心錨、事件特效）
import { createWorldDrawer } from "./draw_world.js";
import { createLighting } from "./lighting.js";
import { createOverlay } from "./overlay.js";
import { ZONE_DRAWS } from "./zone_packs/index.js";
import { createRoomFx } from "./room_fx.js";

// 鏡頭遠近：畫面橫向固定看到 TARGET_W 個低解析度像素（1 格＝16 像素 → 約 36 格寬）。數字越大＝鏡頭越遠、角色看起來越小。
// 使用者 2026-12-03「視角稍微遠一點」：原本是 480 取整數倍（實際 455–600 不等，看螢幕），改成固定 580（遠約 15–20%）；同日「再稍微拉遠一點點」→ 620。只影響畫面，不影響模擬。
const TARGET_W = 620;

/**
 * box：畫在頁面上的小框（圖鑑特效預覽），大小跟著畫布元素而不是整個視窗。
 * post：後製（不給＝WebGL，src/render/post.js；node 裡的測試給假的，tests/render_rig.mjs）。
 */
export function createRenderer(canvas, { assets, content = null, box = false, post: postOverride = null }) {
  const post = postOverride ?? createPost(canvas);
  const vfx = createVfx();
  const fx = createFxBridge();
  const extraFx = [...(content ? fxNamesIn(content) : []), ...assets.bindings.filter((b) => b.asset?.type === "effect").map((b) => b.asset.effect)]; // 技能／精華配方＋素材清單（營火、祭壇、狀態…）的特效
  fx.preload(extraFx);
  const spriteCache = new Map();
  let W = 0, H = 0, scale = 1;
  let scene, light, emissive, overlay;
  let ground = null, groundWorld = null, props = [], ambient = null;
  const cam = { x: 0, y: 0, tx: 0, ty: 0, shake: 0, zoom: 1 };
  let follow = null; // 鏡頭改跟這個實體（多人：自己倒地後觀看隊友，setFollow）；null＝跟自己的英雄
  const camHero = (world) => (follow && follow.alive !== false && world.heroes?.includes(follow) ? follow : world.hero);
  let shakeScale = 1;
  let holdMarker = null; // { x, y, p }：按住 G 分解的物品與進度
  const director = createCameraDirector({ dom: !box }); // 運鏡（過場演出、推鏡），src/render/camera_director.js
  const juice = { flash: 0, flashColor: [1, 1, 1], aberration: 0, wave: null, desat: 0, zoomKick: 0, time: 0 };
  const flashUntil = new Map(); // 實體受擊白閃
  const transientLights = [];
  const afterimages = [];
  const looping = new Map(); // 持續特效（燃燒、暈眩、營火…）
  let bindings = indexBindings(assets);
  const markers = []; // 首領標記等覆蓋物
  const ghosts = []; // 殘影
  const corpses = []; // 死亡溶解中的敵人（純顯示）
  const recoil = new Map(); // 敵人受擊的擠壓與後仰：id → { t, dir }

  function indexBindings(manifest) {
    const map = new Map();
    for (const b of manifest.bindings) map.set(`${b.contentId}|${b.event}`, b.asset);
    return map;
  }
  const asset = (contentId, event) => bindings.get(`${contentId}|${event}`) ?? bindings.get(`*|${event}`) ?? null;

  let lastWin = "";
  const sizeKey = () => (box ? `${canvas.clientWidth}x${canvas.clientHeight}` : `${window.innerWidth}x${window.innerHeight}`) + `x${window.devicePixelRatio || 1}`;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    lastWin = sizeKey();
    const vw = box ? canvas.clientWidth || 640 : window.innerWidth, vh = box ? canvas.clientHeight || 360 : window.innerHeight;
    const cw = Math.max(320, Math.floor(vw * dpr)), ch = Math.max(180, Math.floor(vh * dpr));
    if (box) { // 小框（圖鑑預覽）：拉近一點，看得清楚特效；整數倍
      scale = Math.max(1, Math.round(cw / 300));
      W = Math.ceil(cw / scale);
      H = Math.ceil(ch / scale);
    } else {
      // 主畫面：橫向固定 TARGET_W 個像素。螢幕寬不是它的整數倍時，內部用「大一級」的整數倍畫，再交給瀏覽器平滑縮小——
      // 每個像素一樣大（用最近點縮放會有的粗有的細、捲動時閃）。剛好整數倍時維持銳利的像素。
      const per = cw / TARGET_W; // 一個像素佔幾個螢幕點（可以不是整數）
      scale = Math.max(1, Math.ceil(per - 0.01));
      W = TARGET_W;
      H = Math.ceil(ch / per);
      canvas.style.imageRendering = Math.abs(W * scale - cw) < 2 ? "pixelated" : "auto";
    }
    canvas.width = W * scale;
    canvas.height = H * scale;
    if (!box) { canvas.style.width = `${window.innerWidth}px`; canvas.style.height = `${window.innerHeight}px`; }
    scene = makeCanvas(W, H); light = makeCanvas(W, H); emissive = makeCanvas(W, H); overlay = makeCanvas(W, H);
  }
  resize();
  window.addEventListener("resize", resize);

  /** 取得（或畫出並快取）一張精靈圖。缺繪製器時用替代圖。top＝身體站著的高度（頭上的記號用；新風格的圖會因為舉手而變高，ay 不能當身高）。 */
  function sprite(key, make) {
    let s = spriteCache.get(key);
    if (!s) {
      const r = make();
      s = { canvas: r.buf.toCanvas(), white: r.buf.silhouette("#ffffff").toCanvas(), ghost: r.buf.silhouette("#2f8fa0").toCanvas(), ax: r.ax, ay: r.ay, top: r.top ?? r.ay, meta: r };
      spriteCache.set(key, s);
      if (spriteCache.size > 2500) spriteCache.delete(spriteCache.keys().next().value);
    }
    return s;
  }

  function fallbackSprite(radius, color) {
    const r = Math.max(4, Math.round(radius * PX));
    const b = new PixelBuffer(r * 2 + 4, r * 2 + 4);
    b.ellipse(r + 2, r + 2, r, r, color);
    b.rect(r + 2, 2, 1, r, "#ffffff"); // 方向記號（實際朝向另畫）
    b.outline("#000000");
    return { buf: b, ax: r + 2, ay: r * 2 + 2 };
  }

  // ---------- 房間切換 ----------
  function setWorld(world) {
    groundWorld = world;
    director.reset();
    ground = world ? buildGround(world) : null;
    ambient = world ? createAmbient(world, ground) : null;
    vfx.clear();
    fx.clear();
    rc.fxp?.clear();
    looping.clear();
    transientLights.length = 0;
    afterimages.length = 0;
    markers.length = 0;
    sustains.length = 0; // 上一間房還沒播完的持續效果（箭雨落點、落地震波、光掃）：不然會在新房間的舊座標繼續播
    corpses.length = 0;
    recoil.clear();
    juice.desat = 0;
    props = [];
    roomFx.reset(world);
    if (!world) return;
    const room = world.room;
    for (const c of room.circleObstacles) props.push({ kind: c.type, x: c.x, y: c.y, r: c.r, variant: c.variant ?? Math.round(c.x * 7 + c.y * 3) });
    for (const r of room.rectObstacles) props.push({ kind: r.type, x: r.x, y: r.y, w: r.w, h: r.h, variant: Math.round(r.x * 5 + r.y * 11) });
    // 商人房：攤位中間放一堆營火（只是外觀，沒有碰撞；取代原本地上的貨，使用者 2026-12-05）
    const fire = shopFire(world);
    if (fire) props.push({ kind: "campfire", x: fire.x, y: fire.y, r: 0.6, variant: 0, decor: true });
    // 持續特效：營火、火盆
    for (const p of props) {
      if (p.kind === "campfire") looping.set(`fire${p.x}`, fx.spawn(asset(world.roomId, "fire")?.effect ?? "fire/campfire", p.x * PX, p.y * PX + 2, { light: 0.35 }, { layer: "front" }));
      if (p.kind === "brazier") looping.set(`fire${p.x}`, fx.spawn("fire/brazier", p.x * PX, p.y * PX + 4, { light: 0.4 }, { layer: "front" }));
    }
    const h = world.hero;
    cam.x = cam.tx = h.x * PX - W / 2;
    cam.y = cam.ty = h.y * PX - H / 2;
  }

  // ---------- 事件 → 特效 ----------
  function shake(amount) { cam.shake = Math.min(1.2, cam.shake + amount); }
  function flash(amount, color = [1, 1, 1]) { juice.flash = Math.max(juice.flash, amount); juice.flashColor = color; }
  function addLight(x, y, r, color, intensity, life) { transientLights.push({ x, y, r, color, intensity, life, t: 0 }); }
  function wave(x, y, strength = 1) { juice.wave = { x, y, t: 0, strength }; }
  const entityById = (world, id) => world.entities.find((e) => e.id === id);

  function playEffect(contentId, event, x, y, opts = {}, extra = {}) {
    const a = asset(contentId, event);
    if (a?.type === "effect" && fx.has(a.effect)) return fx.spawn(a.effect, x * PX, y * PX, { light: 0.4, ...(a.palette ? { palette: a.palette } : {}), ...opts }, extra);
    return null; // 缺檔：不畫（特效一律走配方表，見 docs/FX_PIPELINE.md）
  }




  // ---------- 共用畫面狀態（交給拆出去的模組）----------
  const sustains = []; // 每幀持續繪製的效果（例：刻輪光掃的旋轉光楔）：{ until, fn(dt), end?() }（end：到期時呼叫一次）
  const rc = {
    sustains,
    vfx, fx, juice, cam, markers, flashUntil, transientLights, afterimages, ghosts, looping, corpses, recoil,
    sprite, fallbackSprite, asset, shake, flash, addLight, wave, entityById, playEffect,
    get W() { return W; }, get H() { return H; }, get ground() { return ground; }, get props() { return props; }, get ambient() { return ambient; },
  };
  rc.fxp = createFxPlayer(rc); // 特效配方播放器（src/render/fx_player.js）：所有戰鬥特效都經過它
  rc.mirage = createMirageFx(rc); // 幻膚的標記與特效（src/render/mirage_fx.js）
  rc.miniboss = createMiniBossFx(rc); // 小頭目隨機特技的特效與頭上的名稱（src/render/miniboss_fx.js）
  rc.limboFx = createLimboFx(rc); // 靈薄獄的房間裝飾與首領光環（src/render/limbo_fx.js；沒選靈薄獄時什麼都不畫）
  rc.curseFx = createCurseFx(rc); // 詛咒與清醒夢（src/render/curse_fx.js）
  const roomFx = createRoomFx(rc); // 原版房間的房門、出口、傳送祭壇特效（src/render/room_fx.js）
  const { handleEvents: eventFx } = createEventFx(rc);
  /** who：多人才給（src/net/mp_session.js drawEvents：{ localId, mate }）；單人不給＝全部照常。隊友造成的畫面回饋調輕（src/render/mate_feedback.js）。 */
  function handleEvents(events, world, who = null) {
    for (const ev of events) if (ev.kind.startsWith("cutscene.") || ev.kind === "camera.cue") director.handle(ev);
    if (!who) { eventFx(events, world); return; }
    for (const ev of events) {
      const k = feedbackScale(ev, world, who, (areaId) => vfx.telegraphs.get(areaId)?.sourceId);
      if (k >= 1) { eventFx([ev], world); continue; }
      // 記下處理前的畫面回饋，處理完只留增加量的一小部分
      const b = { shake: cam.shake, flash: juice.flash, color: juice.flashColor, ab: juice.aberration, zoom: juice.zoomKick, wave: juice.wave, desat: juice.desat };
      eventFx([ev], world);
      cam.shake = b.shake + Math.max(0, cam.shake - b.shake) * k;
      if (juice.flash > b.flash) { juice.flash = b.flash + (juice.flash - b.flash) * k; if (b.flash > 0) juice.flashColor = b.color; }
      if (juice.aberration > b.ab) juice.aberration = b.ab + (juice.aberration - b.ab) * k;
      if (juice.zoomKick > b.zoom) juice.zoomKick = b.zoom + (juice.zoomKick - b.zoom) * k;
      juice.wave = b.wave; juice.desat = b.desat;
    }
  }
  const draw = createWorldDrawer(rc);
  rc.headTopOf = draw.headTopOf; // 敵人頭頂的高度：血條、護盾條、頭上的記號共用
  rc.heroSpriteOf = draw.heroSpriteOf; // fx_player：配方寫 actor: "hero" 的特效用英雄自己的精靈當身體（不然會畫出 pixelfx 的替身人形）
  rc.spriteOf = draw.spriteOf; // fx_player：死亡、閃現等特效用敵人自己的精靈當身體
  const { updateLighting, drawLighting } = createLighting(rc);
  const { drawOverlayUi } = createOverlay(rc);
  const { blit, shadow, drawTufts, drawProp, drawHero, drawEnemy, drawProjectile, drawAltar, drawGroundItem, drawHeldItem, drawDoors, drawCanopies } = draw;

  // ---------- 每幀：更新狀態（update）→ 畫一幀（drawFrame）----------
  // 畫面狀態（特效時間、預警、持續效果、房門特效、殘影、樹冠淡出…）只在 update 改；drawFrame 只讀、只畫。
  // 這樣跳過畫一幀（只 update）再畫，結果跟每幀都畫一樣（tests/render_update.test.mjs），之後的 HD-2D 畫面也能共用同一份狀態（docs/hd2d/S1_UPDATE_DRAW_SPLIT.md）。
  let frameCam = null; // 這一幀的鏡頭左上角 { x, y }（世界像素，含震動、取整數）；update 算、drawFrame 用；null＝沒有房間（畫黑底）

  /** 更新步驟：推進畫面時間 dt 秒、照模擬狀態更新畫面狀態。不畫任何東西。render 每幀呼叫一次；只想更新不畫（跳幀、背景）也可以直接呼叫。 */
  function update(world, dt, view) {
    rc.noText = view === "title"; // 標題示範戰鬥：不畫浮空字（overlay.js）
    if (lastWin !== sizeKey()) resize();
    juice.time += dt;
    vfx.update(dt);
    vfx.reconcile(world, juice.time); // 後援：範圍已經不在了的預警收掉（src/render/vfx.js）
    fx.update(dt);
    for (let i = transientLights.length - 1; i >= 0; i--) { transientLights[i].t += dt; if (transientLights[i].t >= transientLights[i].life) transientLights.splice(i, 1); }
    for (let i = markers.length - 1; i >= 0; i--) { markers[i].t += dt; if (markers[i].t >= markers[i].life) markers.splice(i, 1); }
    for (let i = sustains.length - 1; i >= 0; i--) { if (juice.time > sustains[i].until) { sustains[i].end?.(); sustains.splice(i, 1); } else sustains[i].fn(dt); }
    juice.flash = Math.max(0, juice.flash - dt * 3.5);
    juice.aberration = Math.max(0, juice.aberration - dt * 4);
    juice.zoomKick = Math.max(0, juice.zoomKick - dt * 0.25);
    if (juice.desat > 0 && juice.desat < 0.85) juice.desat = Math.min(0.85, juice.desat + dt * 0.6);
    if (juice.wave) { juice.wave.t += dt; if (juice.wave.t > 0.6) juice.wave = null; }

    if (!world || world !== groundWorld) { frameCam = null; return; }

    cam.shake = Math.max(0, cam.shake - dt * 2.2);
    // 讓英雄與鏡頭的相對位移是整數像素，英雄在畫面上不會 ±1 像素閃動
    const ch = camHero(world), hx = ch.x * PX, hy = ch.y * PX;
    frameCam = { x: Math.round(hx) - Math.round(hx - cam.x) + Math.round(shakeOffset(0)), y: Math.round(hy) - Math.round(hy - cam.y) + Math.round(shakeOffset(1)) };
    const c = frameCam;

    // 預警：追蹤踩踏之類會移動的範圍，形狀跟著模擬實體（持續範圍 zone 不用）
    for (const tele of vfx.telegraphs.values()) {
      if (tele.zone) continue;
      const area = world.entities.find((e) => e.id === tele.areaId);
      if (area?.alive) tele.shape = area.shape;
    }
    // 死亡溶解播完的屍體收掉
    for (let i = corpses.length - 1; i >= 0; i--) if (juice.time - corpses[i].born > corpses[i].life) corpses.splice(i, 1);
    draw.update(world, c); // 殘影、受擊彈性、投射物本體、祭壇光柱、敵人姿勢、樹冠淡出（src/render/draw_world.js）
    roomFx.update(world); // 房門、出口、傳送祭壇的特效（src/render/room_fx.js）
    for (const d of ZONE_DRAWS) d.update?.(world, rc); // 區域包照模擬狀態生成的特效（例：三誓斷界者的適應球、終局光柱）
    rc.mirage.update(world); // 迷惘時畫面邊緣的粉紅
    updateLighting(world); // 暗場
    ambient.update(dt, c, W, H); // 飄葉
  }

  /** 畫一幀：把畫面狀態與模擬狀態畫到四張畫布，交給後製。只讀，不改任何狀態（先呼叫過 update）。 */
  function drawFrame(world) {
    const sctx = scene.ctx, lctx = light.ctx, ectx = emissive.ctx, octx = overlay.ctx;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, W, H);
    ectx.globalCompositeOperation = "source-over";
    ectx.fillStyle = "#000"; ectx.fillRect(0, 0, W, H);

    if (!frameCam || !world || world !== groundWorld) {
      sctx.fillStyle = "#0b1012"; sctx.fillRect(0, 0, W, H);
      lctx.fillStyle = "#808080"; lctx.fillRect(0, 0, W, H);
      post.render(scene.canvas, light.canvas, emissive.canvas, overlay.canvas, { time: juice.time, flash: juice.flash, flashColor: juice.flashColor });
      return;
    }

    const c = frameCam, camX = c.x, camY = c.y;

    // 1. 地面
    sctx.fillStyle = "#0c1210"; sctx.fillRect(0, 0, W, H);
    sctx.drawImage(ground.canvas, -camX - BORDER * PX, -camY - BORDER * PX);

    // 2. 預警（預警進度用對應時鐘）
    vfx.drawGround(sctx, ectx, c, (tele) => {
      const now = clockNow(world, tele.clock);
      return (now - tele.startTick) / Math.max(1, tele.hitTick - tele.startTick);
    });
    const charging = world.hero?.alive ? chargePreviewOf(world, world.hero) : null; // 蓄力記憶：放開會打到哪裡（只畫自己的英雄）
    if (charging) drawChargePreview(sctx, ectx, c, charging);
    fx.draw(sctx, ectx, camX, camY, W, H, "back");

    // 3. 草叢；可互動東西腳下的光圈（src/render/interact_marks.js）
    drawTufts(sctx, world, c);
    drawHalos(ectx, world, c, juice.time);

    // 4. 影子＋排序物件
    const drawables = [];
    for (const p of props) drawables.push({ y: p.y + (p.h ?? 0), draw: () => drawProp(sctx, ectx, p, c, world) });
    for (const d of rc.limboFx.shards(world)) drawables.push({ y: d.y, draw: () => rc.limboFx.drawShard(sctx, ectx, d, c) }); // 靈薄獄的外圍結晶
    for (const e of world.entities) {
      if (!e.alive) continue;
      if (e.type === "hero") drawables.push({ y: e.y, draw: () => drawHero(sctx, ectx, e, c, world) });
      else if (e.type === "enemy") drawables.push({ y: e.y, draw: () => drawEnemy(sctx, ectx, e, c, world) });
      else if (e.type === "summon") drawables.push({ y: e.y, draw: () => drawEnemy(sctx, ectx, e, c, world) }); // 召喚物（輕語的葉犬等）用敵人的畫法
      else if (e.type === "projectile") drawables.push({ y: e.y, draw: () => drawProjectile(sctx, ectx, e, c, world) });
      else if (e.type === "pickup") drawables.push({ y: e.y, draw: () => draw.drawPickup(sctx, ectx, e, c) });
      else if (e.type === "prop" && e.look) drawables.push({ y: e.y, draw: () => drawEnemy(sctx, ectx, e, c, world) }); // 有 look 的道具（多人的遺魂）：走 drawModLook
      else if (e.type === "prop" && e.kind !== "merchantBody") drawables.push( /* 商人身體（敲竹槓）不畫：商人本身另外畫 */{ y: e.y, draw: () => draw.drawGoldStone(sctx, ectx, e, c) });
    }
    if (world.loot.shrine) drawables.push({ y: world.loot.shrine.y, draw: () => drawAltar(sctx, ectx, world, c) });
    for (const item of world.loot.items) drawables.push({ y: item.y, draw: () => drawGroundItem(sctx, ectx, item, c, world) });
    // 地上的貨不畫了（使用者 2026-12-05：干擾；改在攤位中間放一堆營火，見 setWorld 的 shopFire）
    for (const p of world.loot.props ?? []) drawables.push({ y: p.y, draw: () => draw.drawRoomProp(sctx, ectx, p, c) });
    for (const v of chaosVortices(world)) drawables.push({ y: v.y, draw: () => drawChaosVortex(sctx, ectx, v, c, juice.time) }); // 混沌漩渦（3 選 1 的上方）
    for (const t of world.burningTrees ?? []) drawables.push({ y: t.y + 0.1, draw: () => draw.drawTreeFire(sctx, ectx, t, c) });
    if (world.loot.merchant && !world.loot.merchantHidden) drawables.push({ y: world.loot.merchant.y, draw: () => draw.drawMerchant(sctx, ectx, world.loot.merchant, c, world) }); // 無人商店（樞光庭起點房）不畫商人
    for (const cp of corpses) drawables.push({ y: cp.y, draw: () => draw.drawCorpse(sctx, ectx, cp, c) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    drawMarkers(ectx, world, c, juice.time); // 沒用過的祭壇／道具頭上的小菱形
    if (holdMarker) drawHoldRing(ectx, holdMarker, c, juice.time); // 按住 G 分解的進度圈
    drawHeldItem(sctx, ectx, world, c);
    drawDoors(sctx, ectx, world, c);

    // 5. 前景特效（pixelfx）、預警以外的 vfx 只剩傷害數字（覆蓋層）
    fx.draw(sctx, ectx, camX, camY, W, H, "front");
    rc.mirage.drawTop(sctx, ectx, c, world);
    rc.curseFx.drawTop(sctx, ectx, c, world); // 心錨的錨與錨鍊
    for (const d of ZONE_DRAWS) d.top?.(sctx, ectx, c, world, rc); // 區域包的額外畫面（例：三誓斷界者的適應球、終局光柱）

    // 6. 樹冠（英雄在下方時半透明）、光柱、飄葉、螢火蟲
    drawCanopies(sctx, world, c);
    ambient.drawTop(sctx, ectx, c, juice.time);
    if (!rc.limboFx.decorated(world)) ambient.drawFireflies(ectx, c, juice.time); // 靈薄獄裝飾：關掉其他環境粒子（規格 disableOtherEnvParticles）

    // 7. 光照圖
    drawLighting(lctx, world, c);

    // 8. 覆蓋層：傷害數字、血條、標記、文字
    drawOverlayUi(octx, world, c);
    vfx.drawOverlay(octx, c);
    for (const d of ZONE_DRAWS) d.overlay?.(octx, world, rc); // 區域包的覆蓋層（例：三誓斷界者終局的白幕）

    const z = director.zoom * (1 + juice.zoomKick);
    post.render(scene.canvas, light.canvas, emissive.canvas, overlay.canvas, {
      time: juice.time, aberration: juice.aberration, flash: juice.flash, flashColor: juice.flashColor,
      bloom: 0.85, zoom: z, desat: juice.desat,
      wave: juice.wave ? [(juice.wave.x * PX - camX) / W, 1 - (juice.wave.y * PX - camY) / H, juice.wave.t * 0.9, juice.wave.strength * (1 - juice.wave.t / 0.6)] : [0, 0, 0, 0],
    });
  }

  /** 每幀：更新＋畫（主程式、圖鑑小框、標題、量測頁都呼叫這個）。 */
  function render(world, dt, view) {
    update(world, dt, view);
    drawFrame(world);
  }

  function shakeOffset(axis) {
    const t = cam.shake * cam.shake * shakeScale; // shakeScale：玩家設定的鏡頭震動強度（src/ui/settings.js）
    return t * 5 * Math.sin(juice.time * (axis ? 53 : 61) + axis * 2.1) * (0.6 + 0.4 * Math.sin(juice.time * 17 + axis));
  }

  /**
   * 鏡頭跟隨：在「模擬 tick」上更新（每 tick 一次），和英雄的移動同步，
   * 所以不管螢幕更新率是多少，英雄在畫面上都不會相對鏡頭抖動。不跟滑鼠前瞻（避免回授晃動）。
   */
  function tickCamera(world) {
    if (!world || world !== groundWorld) return;
    const h = camHero(world);
    director.tick();
    const shot = director.target(world); // 過場演出／推鏡：看指定目標
    cam.tx = (shot ? shot.x : h.x) * PX - W / 2;
    cam.ty = (shot ? shot.y : h.y) * PX - H / 2 - (shot ? 0 : 8);
    const room = world.room;
    const minX = -BORDER * PX + 8, maxX = (room.w + BORDER) * PX - W - 8;
    const minY = -BORDER * PX + 8, maxY = (room.h + BORDER) * PX - H - 8;
    cam.tx = maxX < minX ? (minX + maxX) / 2 : Math.max(minX, Math.min(maxX, cam.tx));
    cam.ty = maxY < minY ? (minY + maxY) / 2 : Math.max(minY, Math.min(maxY, cam.ty));
    const k = shot ? shot.k : 0.14; // 每 tick 追上 14%（約 0.12 秒的平順延遲）；演出時照鏡頭腳本的速度
    cam.x += (cam.tx - cam.x) * k;
    cam.y += (cam.ty - cam.y) * k;
    if (Math.abs(cam.tx - cam.x) < 0.05) cam.x = cam.tx;
    if (Math.abs(cam.ty - cam.y) < 0.05) cam.y = cam.ty;
  }

  /** 螢幕座標 → 世界座標（輸入用；不含震動，所以瞄準不會抖）。 */
  function screenToWorld(sx, sy) {
    const rect = canvas.getBoundingClientRect();
    const lx = ((sx - rect.left) / rect.width) * W, ly = ((sy - rect.top) / rect.height) * H;
    return { x: (lx + cam.x) / PX, y: (ly + cam.y) / PX };
  }

  /** 世界座標 → 螢幕座標（多人 HUD 的隊友名牌用；src/ui/hud_coop.js）。 */
  function worldToScreen(x, y) {
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + ((x * PX - cam.x) / W) * rect.width, y: rect.top + ((y * PX - cam.y) / H) * rect.height, left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  }

  // ---------- 各類繪製：見 draw_world.js ----------



















  return {
    setWorld, render, update, drawFrame, handleEvents, screenToWorld, worldToScreen, resize, tickCamera,
    setShakeScale(k) { shakeScale = k; },
    /** HD-2D 試作（demos/hd2d/）借用現有的精靈與特效畫法：共用畫面狀態 rc 與各種「畫一個東西」的函式 draw。正式版會改成正式的介面。 */
    internals: { rc, draw },
    /** 按住分解的進度圈（main.js 每幀設；null＝不畫）。 */
    setHoldMarker(m) { holdMarker = m; },
    setAssets(manifest) { bindings = indexBindings(manifest); spriteCache.clear(); fx.preload(manifest.bindings.filter((b) => b.asset?.type === "effect").map((b) => b.asset.effect)); },
    get size() { return { W, H, scale }; },
    fxReady: fx.load,
    /** 讀取畫面：載入所有會用到的 pixelfx 模組，每載完一個呼叫 onEach(done, total)。 */
    preloadAllFx(onEach = () => {}) {
      const names = [...new Set([...fx.allNames(), ...extraFx])];
      let done = 0;
      onEach(0, names.length);
      return Promise.all(names.map((n) => fx.preload([n]).then(() => onEach(++done, names.length)))).then(() => fx.load);
    },
    camera: cam,
    /** 鏡頭改跟某個實體（多人倒地後觀看隊友）；null＝跟回自己的英雄。 */
    setFollow(entity) { follow = entity ?? null; },
    get corpseCount() { return corpses.length; }, // 除錯用
  };
}

/** 商人房的裝飾營火位置＝房間攤位（前 4 個）的中心；沒有商人或沒有攤位＝null。 */
function shopFire(world) {
  if (!world.loot?.merchant) return null;
  const params = world.room?.def?.params?.shopStands ? world.room.def.params : world.content?.get?.(world.roomId)?.params;
  const st = (params?.shopStands ?? []).slice(0, 4);
  if (!st.length) return null;
  return { x: st.reduce((a, p) => a + p.x, 0) / st.length, y: st.reduce((a, p) => a + p.y, 0) / st.length };
}
