// HD-2D 的戰鬥特效（票 #34）：模擬事件 → 同一份事件特效對應（event_fx.js、skill_fx.js、mirage／小頭目／詛咒）→ 同一個特效播放器（fx_player.js）
// → 這裡的特效橋接（fx_store.js）；每幀把看得到的特效畫進特效頁（fx_paint.js），產生場景描述的 effects（純資料：擺法、腳底、大小、錨點）。
// 呼叫者：view.js（handleEvents、update、setWorld、describe）。不碰 three.js；畫成網格在 fx_mesh.js。做法：docs/hd2d/S6_FX_PLACEMENT.md。
// 共用畫面狀態 rc 跟 1.10 舊畫面 renderer.js 的同一個形狀；這一版只有特效真的會畫出來。震動、閃光、標記、傷害數字、光源先記在 rc 裡照時間收掉，
// 之後的票（#36 光影、#37 覆蓋層、#47 震動）從這裡讀——不要另外再建一份事件對應（同一個事件會播兩次特效）。
// #36：view.js 把 rc 的 juice（白閃、色差、推近、衝擊波、褪色）交給後製參數、transientLights 交給光源清單、cam.shake 與 juice.zoomKick 交給鏡頭；多人的隊友調輕在 view.js（mate_feedback.js）。

import { PX } from "../ground.js";
import { createFxPlayer } from "../fx_player.js";
import { createEventFx } from "../event_fx.js";
import { createVfx } from "../vfx.js";
import { createMirageFx } from "../mirage_fx.js";
import { createMiniBossFx } from "../miniboss_fx.js";
import { createCurseFx } from "../curse_fx.js";
import { allFxNames } from "../../content/fx_recipes.js";
import { directFx } from "../../content/fx_facts.js";
import { fxNamesIn } from "../skill_fx.js";
import { ZONE_PROJECTILES } from "../zone_packs/index.js";
import { groundToScreen, PITCH } from "./camera.js";
import { createFxStore } from "./fx_store.js";
import { createFxPage, groundStretch, layersOf } from "./fx_paint.js";
import { heroFrame, enemyFrame } from "./frames.js";

/** 看得到的範圍（螢幕比例 0–1 往外多留這麼多）：特效的原點在這外面就不畫（大特效的原點在畫面外一點點還是要畫）。 */
const CULL = 0.6;
const r3 = (n) => Math.round(n * 1000) / 1000;

/**
 * assets＝素材清單（綁在事件上的特效）；content＝內容（技能配方的特效名稱，預載用）；atlas＝立牌的貼圖集（配方寫 actor 的特效拿角色自己的圖當身體）；
 * spriteAsset(contentId)、poseOf(e)＝立牌用的精靈與姿勢（view.js 給）；modules＝已載入的特效模組（node 測試給；不給＝瀏覽器，用到才載入）。
 * onNumber(x, y, amount, opts)＝event_fx.js 的傷害數字交給誰（view.js 給覆蓋層的 store.number）。
 * hold＝一次性特效照 30 fps 畫（fx_paint.js 的 HOLD_FPS；使用者同意的效能選項，票 #53）：預設打開；要每幀都畫（量測對照、逐幀比像素的測試）給 false。
 */
export function createFxLayer({ assets, content = null, atlas, spriteAsset, poseOf = () => null, time = () => 0, modules = null, hold = true, onNumber }) {
  const store = createFxStore({ modules: modules ?? new Map(), autoLoad: !modules });
  const page = createFxPage({ hold });
  const juice = { flash: 0, flashColor: [1, 1, 1], aberration: 0, wave: null, desat: 0, zoomKick: 0, time: 0 };
  const vfx = createVfx({ onNumber }); // event_fx 自己的預警表（挑範圍命中的特效要看預警在不在；畫預警的是 telegraphs.js，不共用，不然持續區域的外框會畫兩次）；傷害數字交給 onNumber（view.js 給覆蓋層）
  const cam = { x: 0, y: 0, shake: 0, zoom: 1 };
  const markers = [], transientLights = [], afterimages = [], ghosts = [], corpses = [], sustains = [];
  const flashUntil = new Map(), recoil = new Map(), looping = new Map();
  const bindings = new Map();
  const setAssets = (manifest) => { bindings.clear(); for (const b of manifest.bindings) bindings.set(`${b.contentId}|${b.event}`, b.asset); };
  setAssets(assets);
  const asset = (contentId, event) => bindings.get(`${contentId}|${event}`) ?? bindings.get(`*|${event}`) ?? null;

  // 配方寫 actor 的特效（死亡溶解、閃現、凍住…）要角色自己的圖當身體：貼圖集那一格包成播放器讀得懂的樣子（有寬高、getImageData 的「畫布」）
  const cellCanvas = new Map();
  function spriteOfCell(cell) {
    if (!cell) return null;
    let s = cellCanvas.get(cell.key);
    if (!s) {
      const pg = atlas.pages[cell.page], w = cell.w, h = cell.h;
      const canvas = { width: w, height: h, getContext: () => ({ getImageData: () => { const data = new Uint8ClampedArray(w * h * 4); for (let r = 0; r < h; r++) data.set(pg.data.subarray(((cell.y + r) * pg.size + cell.x) * 4, ((cell.y + r) * pg.size + cell.x + w) * 4), r * w * 4); return { data }; } }) };
      s = { canvas, ax: cell.ax, ay: cell.ay, top: cell.meta?.top ?? cell.ay };
      cellCanvas.set(cell.key, s);
    }
    return s;
  }

  const rc = {
    vfx, fx: store, juice, cam, markers, flashUntil, transientLights, afterimages, ghosts, looping, corpses, recoil, sustains,
    asset, entityById: (world, id) => world.entities.find((e) => e.id === id),
    shake(amount) { cam.shake = Math.min(1.2, cam.shake + amount); },
    flash(amount, color = [1, 1, 1]) { juice.flash = Math.max(juice.flash, amount); juice.flashColor = color; },
    addLight(x, y, r, color, intensity, life) { transientLights.push({ x, y, r, color, intensity, life, t: 0 }); },
    wave(x, y, strength = 1) { juice.wave = { x, y, t: 0, strength }; },
    playEffect(contentId, event, x, y, opts = {}, extra = {}) {
      const a = asset(contentId, event);
      return a?.type === "effect" && store.has(a.effect) ? store.spawn(a.effect, x * PX, y * PX, { light: 0.4, ...(a.palette ? { palette: a.palette } : {}), ...opts }, extra) : null;
    },
    spriteOf: (e) => (e?.contentId ? spriteOfCell(enemyFrame(atlas, e, spriteAsset(e.contentId), poseOf(e))) : null),
    heroSpriteOf: (e) => (e ? spriteOfCell(heroFrame(atlas, e, spriteAsset(e.contentId), time()).cell) : null),
    headTopOf: (e) => (e.r ?? 0.5) * PX * 2, // 頭上的記號（#37 換成真的身高）
    get W() { return 0; }, get H() { return 0; },
  };
  rc.fxp = createFxPlayer(rc);
  rc.mirage = createMirageFx(rc);
  rc.miniboss = createMiniBossFx(rc);
  rc.curseFx = createCurseFx(rc);
  const { handleEvents: eventFx } = createEventFx(rc);

  const preloadNames = () => [...new Set([...allFxNames(), ...directFx(), ...(content ? fxNamesIn(content) : []), ...assets.bindings.filter((b) => b.asset?.type === "effect").map((b) => b.asset.effect)])];

  return {
    rc, store, page,
    /** 讀取畫面：載入所有會用到的特效模組。 */
    preloadAll(onEach = () => {}) {
      const names = preloadNames();
      let done = 0;
      onEach(0, names.length);
      return Promise.all(names.map((n) => store.preload([n]).then(() => onEach(++done, names.length))));
    },
    setAssets,
    /** 事件 → 特效（同舊畫面 event_fx.js）。 */
    handleEvents(events, world) { eventFx(events, world); },
    /** 換房間：還沒播完的全部收掉（同 renderer.setWorld）。 */
    clear() {
      vfx.clear(); store.clear(); rc.fxp.clear(); looping.clear(); cellCanvas.clear();
      markers.length = 0; transientLights.length = 0; afterimages.length = 0; corpses.length = 0; sustains.length = 0;
      flashUntil.clear(); recoil.clear(); juice.desat = 0; page.reset();
    },
    /** 更新步驟（同 renderer.update 裡特效那幾行）：畫面時間、特效時間、持續效果、投射物本體；回饋照時間收掉。不畫。 */
    update(world, dt) {
      juice.time += dt;
      if (world) vfx.reconcile(world, juice.time);
      store.update(dt);
      for (let i = transientLights.length - 1; i >= 0; i--) { transientLights[i].t += dt; if (transientLights[i].t >= transientLights[i].life) transientLights.splice(i, 1); }
      for (let i = markers.length - 1; i >= 0; i--) { markers[i].t += dt; if (markers[i].t >= markers[i].life) markers.splice(i, 1); }
      for (let i = sustains.length - 1; i >= 0; i--) { if (juice.time > sustains[i].until) { sustains[i].end?.(); sustains.splice(i, 1); } else sustains[i].fn(dt); }
      for (let i = corpses.length - 1; i >= 0; i--) if (juice.time - corpses[i].born > corpses[i].life) corpses.splice(i, 1);
      for (let i = afterimages.length - 1; i >= 0; i--) if (juice.time > afterimages[i].until) afterimages.splice(i, 1);
      for (const [id, until] of flashUntil) if (juice.time > until) flashUntil.delete(id);
      for (const [id, r] of recoil) if ((juice.time - r.t) / (r.heavy ? 0.2 : 0.14) >= 1) recoil.delete(id);
      juice.flash = Math.max(0, juice.flash - dt * 3.5);
      juice.aberration = Math.max(0, juice.aberration - dt * 4);
      juice.zoomKick = Math.max(0, juice.zoomKick - dt * 0.25);
      if (juice.desat > 0 && juice.desat < 0.85) juice.desat = Math.min(0.85, juice.desat + dt * 0.6); // 英雄倒下的褪色慢慢加深（同 renderer.update；#36 的後製讀它）
      if (juice.wave) { juice.wave.t += dt; if (juice.wave.t > 0.6) juice.wave = null; }
      cam.shake = Math.max(0, cam.shake - dt * 2.2);
      if (!world) return;
      for (const e of world.entities) if (e.type === "projectile" && e.alive !== false && !ZONE_PROJECTILES[e.style]) rc.fxp.ensureProjectile(e, world); // 投射物本體（同 draw_world.update）
    },
    /** 這個投射物有沒有特效本體（有的話場景描述不畫暫代的光球）。 */
    hasBody(p) { return store.live.some((inst) => inst.projectileId === p.id); },

    /**
     * 畫一幀的時候呼叫：看得到的特效畫進特效頁，回傳場景描述的 effects（純資料）。pose＝這一幀的鏡頭（camera.js）。
     * 每一筆：{ id, fx, place, foot: { x, y }（世界）, size: { w, h }（世界單位）, anchor: { x, y }（原點在那一塊裡的比例，從左上）, layer（-1 在同一個腳底的東西後面、+1 前面）, sortY,
     *          height?（貼地：離地多高）, offset?（立起來：沿著立牌往上抬多少，世界單位）, part?（拆成兩層的那一塊：ground／rise／back／front）,
 *          shift?（立起來：排前後時腳底當成往北幾個單位；sortY 已經減掉，fx_mesh.js 的深度也減） }。像素在 page.slots.get(id)。
     * 拆成兩層的特效（票 #35，fx_paint.js 的 layersOf）一個實例出好幾筆，id 是字串（"實例:part"），各有各的擺法。
     */
    describe(world, pose) {
      const list = [];
      for (const inst of store.live) {
        const at = footOf(inst);
        if (pose) { const s = groundToScreen(pose, at.x, at.y); if (s.nx < -CULL || s.nx > 1 + CULL || s.ny < -CULL || s.ny > 1 + CULL) continue; }
        list.push(inst);
      }
      const sq = r3(Math.sin(((pose?.pitch ?? PITCH) * Math.PI) / 180)); // 立牌面向鏡頭：地上往北 1 格在畫面上是 sin 俯角 格
      const key = `${store.version}|${sq}|${list.map((inst) => inst.id).join(",")}`;
      const slots = page.paint(list, key, sq, juice.time); // 畫面時間：hold 照它切 1/30 秒的格
      const out = [];
      for (const inst of list) for (const ly of layersOf(inst, sq)) {
        const s = slots.get(ly.key);
        if (!s) continue;
        const at = footOf(inst, ly.place);
        const e = { id: ly.key, fx: inst.name, place: ly.place, foot: { x: r3(at.x), y: r3(at.y) }, size: { w: s.w / PX, h: (s.h / PX) * (ly.stretch ?? groundStretch(inst, ly.place)) }, anchor: { x: s.ox / s.w, y: s.oy / s.h }, layer: ly.layer === "back" ? -1 : 1, sortY: r3(at.y) };
        if (ly.part) e.part = ly.part;
        if (inst.behind && ly.place !== "ground") { e.shift = r3(inst.behind); e.sortY = r3(at.y - inst.behind); } // 排前後時腳底當成往北 behind 單位（fx_mesh.js 的深度也照這個）
        if (ly.place === "ground") { if (at.height) e.height = r3(at.height); }
        else if (at.up) e.offset = { x: 0, y: r3(at.up) };
        out.push(e);
      }
      return out;
    },
  };
}

/**
 * 實例的腳底（世界座標）。實例的 y 含「往上抬」的像素（lift：手的高度、投射物飛行的高度、漂浮球的補正），要拿掉才是地上那一點：
 * 立起來＝立牌沿著自己往上抬 −lift（lift 是正的＝圖樣畫在原點上方、往下補回來）；貼地＝往上抬的那一段當成離地的高度，往下補的那一段照舊畫面留在地面上。
 */
function footOf(inst, place = inst.place) {
  const lift = inst.lift ?? 0, x = inst.x / PX;
  if (place === "ground") return lift < 0 ? { x, y: (inst.y - lift) / PX, height: -lift / PX } : { x, y: inst.y / PX };
  return { x, y: (inst.y - lift) / PX, up: -lift / PX };
}
