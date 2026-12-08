// HD-2D 的畫面回饋（issue #47）：事件 → 鏡頭震動、暴擊的畫面推近（zoomKick），以及閃光、色差、波紋、褪色的數值（juice；畫出來交給 #36 的後製）。
// 跟 1.10 用同一份事件對應（src/render/event_fx.js 與它的子模組：幻膚、小頭目、詛咒、技能特效、範圍命中），不另外寫一份「哪個事件震多少」。
// 多人：隊友造成的只留一點點（src/render/mate_feedback.js，舊畫面同一個函式）。震動值存在鏡頭上（camera_rig.js 的 rig.shake，衰減、換算成位移都在那裡）。
// 呼叫者：hd2d/view.js（handleEvents、每幀 update、juice 給鏡頭的推近）。
// 特效橋接 fx 可以換：#34 之前新畫面沒有特效，預設是「什麼都不畫」的橋接（inertFx）；#34 合併時改成把真的橋接交進來，整個新畫面只留一份事件對應（docs/hd2d/S11_CAMERA_FX.md「合併」）。

import { createEventFx } from "../event_fx.js";
import { createFxPlayer } from "../fx_player.js";
import { createVfx } from "../vfx.js";
import { createMirageFx } from "../mirage_fx.js";
import { createMiniBossFx } from "../miniboss_fx.js";
import { createCurseFx } from "../curse_fx.js";
import { dispatchWithMateFeedback } from "../mate_feedback.js";

/** 震動值的上限（同 1.10 renderer.js 的 shake）。 */
const SHAKE_MAX = 1.2;

/** 什麼都不畫的特效橋接：介面跟 fx_bridge.js 一樣，spawn 回傳一個立刻結束的實例（播放器會改它的位置、選項，所以每次給新的）。 */
export function inertFx() {
  return {
    has: () => false,
    meta: () => null,
    paletteSize: () => 6,
    spawn: (name, x, y, opts = {}, extra = {}) => ({ name, x, y, follow: extra.follow ?? null, until: extra.until ?? null, layer: extra.layer ?? "front", speed: extra.speed ?? 1, fx: { options: opts, stop() {}, done: () => true, update() {} } }),
    stop() {},
    update() {},
  };
}

/**
 * rig＝鏡頭（camera_rig.js；震動加在 rig.shake）；assets＝素材清單（事件對應查素材綁定）；fx＝特效橋接（預設 inertFx）。
 * 回傳 { juice, vfx, hooks, handleEvents(events, world, who), update(dt, world), setAssets }。
 */
export function createScreenFeedback({ rig, assets, fx = inertFx() }) {
  const juice = { flash: 0, flashColor: [1, 1, 1], aberration: 0, wave: null, desat: 0, zoomKick: 0, time: 0 };
  const vfx = createVfx(); // 預警表：範圍命中要查出手者（首領的範圍攻擊震比較大、隊友規則看出手者是不是首領）
  let bindings = indexBindings(assets);
  const hooks = {
    juice,
    shake(amount) { rig.shake = Math.min(SHAKE_MAX, rig.shake + amount); },
    flash(amount, color = [1, 1, 1]) { juice.flash = Math.max(juice.flash, amount); juice.flashColor = color; },
    wave(x, y, strength = 1) { juice.wave = { x, y, t: 0, strength }; },
  };
  // 事件對應要的共用畫面狀態（跟 renderer.js 的 rc 同一個形狀）。新畫面還沒有的東西（光源、標記、屍體、殘影…）收下就丟（update 清掉），不會越積越多。
  const rc = {
    fx, juice, vfx, looping: new Map(), cam: rig, markers: [], flashUntil: new Map(), transientLights: [], afterimages: [], ghosts: [], corpses: [], recoil: new Map(), sustains: [],
    shake: hooks.shake, flash: hooks.flash, wave: hooks.wave, addLight() {}, playEffect: () => null,
    asset: (contentId, event) => bindings.get(`${contentId}|${event}`) ?? bindings.get(`*|${event}`) ?? null,
    entityById: (world, id) => world.entities.find((e) => e.id === id),
    spriteOf: () => null, heroSpriteOf: () => null, headTopOf: () => 1,
  };
  rc.fxp = createFxPlayer(rc);
  rc.mirage = createMirageFx(rc);
  rc.miniboss = createMiniBossFx(rc);
  rc.curseFx = createCurseFx(rc);
  const { handleEvents: eventFx } = createEventFx(rc);
  const state = { get shake() { return rig.shake; }, set shake(v) { rig.shake = v; }, juice };

  /** 事件 → 畫面回饋。who＝多人才給（{ localId, mate }，src/net/mp_session.js drawEvents）。 */
  function handleEvents(events, world, who = null) {
    dispatchWithMateFeedback(events, world, who, { run: (list) => eventFx(list, world), state, areaSourceOf: (areaId) => vfx.telegraphs.get(areaId)?.sourceId });
  }

  /** 每幀：回饋衰減（同 1.10 renderer.js update；震動在 rig.update 衰減）、預警表的後援清理、新畫面還沒用到的東西清掉。 */
  function update(dt, world) {
    juice.time += dt;
    juice.flash = Math.max(0, juice.flash - dt * 3.5);
    juice.aberration = Math.max(0, juice.aberration - dt * 4);
    juice.zoomKick = Math.max(0, juice.zoomKick - dt * 0.25);
    if (juice.desat > 0 && juice.desat < 0.85) juice.desat = Math.min(0.85, juice.desat + dt * 0.6);
    if (juice.wave) { juice.wave.t += dt; if (juice.wave.t > 0.6) juice.wave = null; }
    vfx.update(dt);
    if (world) vfx.reconcile(world, juice.time);
    fx.update?.(dt);
    rc.markers.length = 0; rc.corpses.length = 0; rc.afterimages.length = 0; rc.transientLights.length = 0; rc.sustains.length = 0;
    rc.flashUntil.clear(); rc.recoil.clear();
  }

  /** 換房（同 1.10 renderer.js setWorld）：預警表清空、褪色歸零；其餘照常衰減。 */
  function reset() {
    vfx.clear();
    rc.fxp.clear();
    rc.looping.clear();
    juice.desat = 0;
  }

  return { juice, vfx, hooks, handleEvents, update, reset, setAssets(manifest) { bindings = indexBindings(manifest); } };
}

function indexBindings(manifest) {
  const map = new Map();
  for (const b of manifest?.bindings ?? []) map.set(`${b.contentId}|${b.event}`, b.asset);
  return map;
}
