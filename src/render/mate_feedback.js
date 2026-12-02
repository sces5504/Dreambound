// 多人：隊友造成的「畫面回饋」（鏡頭震動、全螢幕閃光、色差、縮放衝擊、衝擊波、褪色）要留多少。
// 使用者 2026-12-02：「隊友造成的鏡頭震動要調低到最輕微，不然多人遊戲會狂震」。特效本身照播，只有晃動整個畫面的部分變輕。
// 留全額的：打到自己的、自己倒下、首領的招式（全隊一起面對）。單人不經過這裡。
// 呼叫者：src/render/renderer.js handleEvents（who 由 src/net/mp_session.js drawEvents 給）；tests/mate_feedback.test.mjs。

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
