// 多人：隊友造成的「畫面回饋」（鏡頭震動、全螢幕閃光、色差、縮放衝擊、衝擊波、褪色）要留多少。
// 使用者 2026-12-02：「隊友造成的鏡頭震動要調低到最輕微，不然多人遊戲會狂震」。特效本身照播，只有晃動整個畫面的部分變輕。
// 留全額的：打到自己的、自己倒下、首領的招式（全隊一起面對）。單人不經過這裡。
// 呼叫者：src/render/renderer.js handleEvents、HD-2D src/render/hd2d/view.js handleEvents（兩套畫面都經過 dispatchWithMates；who 由 src/net/mp_session.js drawEvents 給）；tests/mate_feedback.test.mjs。

/** 隊友的事件只留這個比例的畫面回饋。 */
export const MATE_FEEDBACK = 0.12;

/**
 * @param ev    事件
 * @param world 目前畫面上的世界（找實體用）
 * @param who   { localId：自己的英雄 id, mate：這一段事件是不是隊友的（事件的 heroId 不是自己）}
 * @param areaSourceOf(areaId) 範圍攻擊的出手者 id（畫面的預警表裡查；area.hit 事件自己沒有帶）
 * @returns 1＝照常；MATE_FEEDBACK＝只留一點點
 */
export function feedbackScale(ev, world, who, areaSourceOf = () => undefined) {
  const byId = (id) => (id === undefined || id === null ? null : world.entities.find((e) => e.id === id) ?? world.heroes?.find((h) => h.id === id) ?? null);
  if (ev.kind === "hit" && ev.targetType === "hero") return ev.targetId === who.localId ? 1 : MATE_FEEDBACK; // 英雄受傷：被打的是不是自己
  if (ev.kind === "hero.death") { const me = byId(who.localId); return me && Math.hypot(me.x - ev.x, me.y - ev.y) < 0.5 ? 1 : MATE_FEEDBACK; } // 倒下的是不是自己
  if (!who.mate || ev.targetId === who.localId) return 1;
  if (ev.kind.startsWith("boss") || ev.boss) return 1; // 首領的招式、首領倒下（death 事件帶 boss: true）：全隊一起的時刻
  const src = byId(ev.entityId ?? ev.sourceId ?? areaSourceOf(ev.areaId));
  return src?.boss ? 1 : MATE_FEEDBACK;
}

/**
 * 把一批事件交給畫面的事件處理（run(事件陣列, world)），多人時隊友造成的畫面回饋只留 feedbackScale 的比例。
 * juice＝畫面回饋狀態（flash、flashColor、aberration、zoomKick、wave、desat）；cam＝有 shake 的鏡頭狀態；areaSourceOf(areaId)＝範圍攻擊的出手者 id。
 * who 不給（單人）＝整批直接交出去。
 */
export function dispatchWithMates(events, world, who, { run, juice, cam, areaSourceOf = () => undefined }) {
  if (!who) { run(events, world); return; }
  for (const ev of events) {
    const k = feedbackScale(ev, world, who, areaSourceOf);
    if (k >= 1) { run([ev], world); continue; }
    // 記下處理前的畫面回饋，處理完只留增加量的一小部分
    const b = { shake: cam.shake, flash: juice.flash, color: juice.flashColor, ab: juice.aberration, zoom: juice.zoomKick, wave: juice.wave, desat: juice.desat };
    run([ev], world);
    cam.shake = b.shake + Math.max(0, cam.shake - b.shake) * k;
    if (juice.flash > b.flash) { juice.flash = b.flash + (juice.flash - b.flash) * k; if (b.flash > 0) juice.flashColor = b.color; }
    if (juice.aberration > b.ab) juice.aberration = b.ab + (juice.aberration - b.ab) * k;
    if (juice.zoomKick > b.zoom) juice.zoomKick = b.zoom + (juice.zoomKick - b.zoom) * k;
    juice.wave = b.wave; juice.desat = b.desat;
  }
}
