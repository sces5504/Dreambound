// HD-2D 的畫面回饋狀態：白閃、色差、畫面推近（zoomKick）、衝擊波、褪色、暫時光源、鏡頭震動——跟 1.10 同一份數字。
// 呼叫者：view.js（handleEvents、update、setWorld；後製參數 post_desc.js 與光源 lights.js 讀 juice／transientLights）。不碰 three.js，node 裡可以跑。
// 事件 → 回饋的數字不在這裡重寫：交給舊畫面同一份事件對應 event_fx.js（它的 rc 介面；tests/event_snapshots.mjs 的錄製器也是這樣用），
//   特效庫換成「什麼都不播」的假橋接，所以只留下回饋（震動、閃光、光源、波紋、色差類）。多人時隊友的回饋調輕：mate_feedback.js 的 dispatchWithMates。
// 衰減照 renderer.js 的 update（每秒 flash −3.5、aberration −4、zoomKick −0.25、褪色慢慢加深、波紋 0.6 秒、暫時光源照壽命）；震動寫到鏡頭（camera_rig.js 自己衰減）。
// 交接（#34 特效擺法）：新畫面要真的播特效時，把這裡的 juice、shake、flash、addLight、wave、transientLights 交給那一份 rc，再拿掉這裡的假橋接（docs/hd2d/S8_LIGHT_POST.md）。

import { createFxPlayer } from "../fx_player.js";
import { createEventFx } from "../event_fx.js";
import { createVfx } from "../vfx.js";
import { createMirageFx } from "../mirage_fx.js";
import { createMiniBossFx } from "../miniboss_fx.js";
import { createCurseFx } from "../curse_fx.js";
import { dispatchWithMates } from "../mate_feedback.js";

/** 什麼都不播的特效橋接：播放器問什麼都說「沒有」，播出來的實例當場結束。 */
function silentFx() {
  const done = (opts) => ({ x: 0, y: 0, fx: { options: opts ?? {}, stop() {}, done: () => true, update() {} } });
  return { has: () => false, meta: () => null, paletteSize: () => 6, spawn: (name, x, y, opts) => done(opts), stop() {}, count: () => 0 };
}

/** cam＝有 shake 欄位的鏡頭（camera_rig.js；震動加在它上面、由它衰減）；asset(contentId, event)＝素材清單查詢。 */
export function createFeedback({ cam, asset = () => null }) {
  const juice = { flash: 0, flashColor: [1, 1, 1], aberration: 0, wave: null, desat: 0, zoomKick: 0, time: 0 };
  const transientLights = [];
  const rc = {
    fx: silentFx(), juice, looping: new Map(), vfx: createVfx(), cam, markers: [], flashUntil: new Map(), transientLights, afterimages: [], ghosts: [], corpses: [], recoil: new Map(), sustains: [],
    shake(amount) { cam.shake = Math.min(1.2, cam.shake + amount); },
    flash(amount, color = [1, 1, 1]) { juice.flash = Math.max(juice.flash, amount); juice.flashColor = color; },
    addLight(x, y, r, color, intensity, life) { transientLights.push({ x, y, r, color, intensity, life, t: 0 }); },
    wave(x, y, strength = 1) { juice.wave = { x, y, t: 0, strength }; },
    entityById: (world, id) => world.entities.find((e) => e.id === id),
    asset, playEffect: () => null,
  };
  rc.fxp = createFxPlayer(rc);
  rc.mirage = createMirageFx(rc);
  rc.miniboss = createMiniBossFx(rc);
  rc.curseFx = createCurseFx(rc);
  const { handleEvents: eventFx } = createEventFx(rc);

  return {
    juice, transientLights,
    /** 模擬事件 → 回饋。who＝多人才給（{ localId, mate }）：隊友造成的只留一點點。 */
    handleEvents(events, world, who = null) {
      if (!world) return;
      dispatchWithMates(events, world, who, { run: eventFx, juice, cam, areaSourceOf: (areaId) => rc.vfx.telegraphs.get(areaId)?.sourceId });
    },
    /** 每幀的衰減（同 renderer.js update；dt＝秒）。畫面不用的紀錄（標記、屍體、殘影…）每幀清掉，不會越積越多。 */
    update(dt) {
      juice.time += dt;
      rc.vfx.update(dt);
      for (let i = transientLights.length - 1; i >= 0; i--) { transientLights[i].t += dt; if (transientLights[i].t >= transientLights[i].life) transientLights.splice(i, 1); }
      const { sustains } = rc;
      for (let i = sustains.length - 1; i >= 0; i--) { if (juice.time > sustains[i].until) { sustains[i].end?.(); sustains.splice(i, 1); } else sustains[i].fn(dt); }
      juice.flash = Math.max(0, juice.flash - dt * 3.5);
      juice.aberration = Math.max(0, juice.aberration - dt * 4);
      juice.zoomKick = Math.max(0, juice.zoomKick - dt * 0.25);
      if (juice.desat > 0 && juice.desat < 0.85) juice.desat = Math.min(0.85, juice.desat + dt * 0.6);
      if (juice.wave) { juice.wave.t += dt; if (juice.wave.t > 0.6) juice.wave = null; }
      rc.markers.length = 0; rc.corpses.length = 0; rc.afterimages.length = 0; rc.ghosts.length = 0;
      rc.flashUntil.clear(); rc.recoil.clear(); rc.looping.clear();
    },
    /** 換房間（同 renderer.js setWorld）：暫時光源、持續效果清掉，褪色恢復。 */
    reset() {
      rc.fxp.clear(); rc.looping.clear(); rc.vfx.telegraphs.clear();
      transientLights.length = 0; rc.sustains.length = 0;
      juice.desat = 0;
    },
  };
}
