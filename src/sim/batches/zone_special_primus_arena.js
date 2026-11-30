// 三誓斷界者的場地片塊（規格 Primus_Pizza0／Primus_Pizza1 共 8 塊、Se_Primus_Pizza_Fly）：開口環外圈 8 塊 45° 扇環（內半徑 9.2、外半徑 20），
// 斷域墜刃與轉階會打碎它們；碎的瞬間站在上面的人被「救回」中央平台（暈眩、扣 (生命＋護盾)×50% 純傷害、1.5 秒位移；CC 免疫者 0.5 秒移回、不受傷）。
// 本作設計：已破碎的片塊是虛空，走進去一樣被救回（規格靠導航網格擋住）；首領倒下後片塊全部復原。
// 原版首領房（room.spec_0054）：片塊角度照規格 Primus_Pizza 的朝向（房間 params.arena.sliceOffsetDeg）；外半徑＋2 以外不算片塊（終局區在場地外）。
// 畫面：每塊破碎片塊用一個長效的純預警（扇形，aim 淡紅）表示（顯示層沒有動態地板，見交接文件的掛點）。
// 呼叫者：zone_special_primus.js（建立、每 tick 檢查）、zone_special_primus_moves.js（斷域墜刃、轉階的打碎）。

import { emit, ticks, findEntity } from "../world.js";
import { angleTo, dist } from "../geometry.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { spawnArea, cancelArea } from "../areas.js";
import { DEG, insideCircle, shieldOf, displace, arenaOf } from "./zone_special_kit.js";

const SLICE = 45 * DEG;
const FOREVER = 100000; // 秒：長效預警（實際上不會到時間）

/** 建立場地（每個首領房 world 一份）：片塊 i 的中心角＝偏移＋i×45°（手做開口環偏移 0：i=2 朝下，英雄從那裡進場）。 */
export function createArena(world, boss) {
  const a = arenaOf(world), p = boss.params.arena;
  const offset = (world.content.get(world.roomId)?.params?.arena?.sliceOffsetDeg ?? 0) * DEG;
  world.primusArena = {
    x: a.x, y: a.y, inner: p.inner, outer: p.outer, flying: {}, offset,
    edge: world.room.grid ? p.outer + 2 : Infinity, // 原版房間：場地外（終局區）不屬於任何片塊
    slices: Array.from({ length: p.slices }, (_, i) => ({ index: i, angle: offset + i * SLICE, broken: false, area: null })),
    safe: null,
  };
  return world.primusArena;
}

export const arenaState = (world) => world.primusArena ?? null;

/** (x, y) 在哪一塊片塊上（中央平台回傳 null）。 */
export function sliceAt(world, x, y) {
  const A = world.primusArena;
  const d = A ? dist(A.x, A.y, x, y) : 0;
  if (!A || d < A.inner || d > (A.edge ?? Infinity)) return null;
  const n = A.slices.length, k = Math.round((angleTo(A.x, A.y, x, y) - (A.offset ?? 0)) / SLICE);
  return A.slices[((k % n) + n) % n];
}

/** 片塊中心點（規格 centerPoint：半徑 14.24）。 */
export function sliceCenter(world, slice, boss) {
  const A = world.primusArena, r = boss?.params?.arena?.centerRadius ?? (A.inner + A.outer) / 2;
  return { x: A.x + Math.cos(slice.angle) * r, y: A.y + Math.sin(slice.angle) * r };
}

/** 片塊的扇形判定（畫預警用；判定請用 sliceAt）。 */
export const sliceShape = (world, slice, r = Number.isFinite(world.primusArena.edge) ? world.primusArena.outer + 1 : 30) => ({ kind: "arc", x: world.primusArena.x, y: world.primusArena.y, r, dir: slice.angle, halfArc: SLICE / 2 });

export const unbrokenSlices = (world) => (world.primusArena?.slices ?? []).filter((s) => !s.broken);

/** 打碎片塊（規格 Primus_Pizza0.Break：先標記、再取範圍內全部實體救回，沒有敵我篩選）。 */
export function breakSlice(world, slice, boss) {
  const A = world.primusArena;
  if (!A || slice.broken) return false;
  slice.broken = true;
  emit(world, "boss.sealStrike", { x: sliceCenter(world, slice, boss).x, y: sliceCenter(world, slice, boss).y }); // 碎裂：琥珀雷光＋震動
  slice.area = spawnArea(world, { source: null, team: "enemy", shape: sliceShape(world, slice), delay: FOREVER, damage: 0, visualOnly: true, style: "aim" }); // aim 樣式：淡紅、不會被 lighting.js 打成大片紅光（其他預警樣式會）
  for (const e of world.entities) {
    if (!e.alive || (e.type !== "hero" && e.type !== "enemy") || e.spawning) continue;
    if (sliceAt(world, e.x, e.y) === slice) flyBack(world, e, boss);
  }
  return true;
}

/** 復原全部片塊（規格 Unbreak；本作：首領倒下後）。 */
export function restoreSlices(world) {
  const A = world.primusArena;
  if (!A) return;
  for (const s of A.slices) { s.broken = false; if (s.area) cancelArea(world, s.area); s.area = null; }
  if (A.safe) cancelArea(world, A.safe);
  A.safe = null;
}

/**
 * 救回（規格 Se_Primus_Pizza_Fly）：目標點＝中心＋(位置−中心)方向×6＋隨機 1.5。
 * CC 免疫（不可阻擋）：0.5 秒友善位移、無傷。其他：暈眩、無碰撞、純傷害 (生命＋護盾)×0.5、1.5 秒位移。
 */
export function flyBack(world, e, boss) {
  const A = world.primusArena, p = boss.params.arena;
  if ((A.flying[e.id] ?? -1) > world.tick) return;
  const a = angleTo(A.x, A.y, e.x, e.y), j = insideCircle(world, p.flyJitter);
  const tx = A.x + Math.cos(a) * p.flyRadius + j.x, ty = A.y + Math.sin(a) * p.flyRadius + j.y;
  const immune = !!e.unstoppable;
  const seconds = immune ? p.immuneSeconds : p.flySeconds;
  A.flying[e.id] = world.tick + ticks(seconds);
  emit(world, "enemy.blink", { entityId: e.id, fromX: e.x, fromY: e.y, toX: tx, toY: ty });
  if (!immune) {
    applyStatus(world, e, "stun", { duration: seconds, source: null });
    const amount = (Math.max(0, e.hp) + shieldOf(e)) * p.flyRatio;
    // 規格：施放者是被救回者自己、純傷害走共用管線（迴避中的無敵照樣擋得掉）。本作 source 留空，避免英雄自己的命中被動被觸發。
    if (e.type === "hero" && !e.dodgeInvuln && e.invulnUntil > world.tick) e.invulnUntil = world.tick; // 本作：受擊後的短暫無敵擋不住墜落（迴避的無敵可以）
    if (amount >= 1) dealDamage(world, { source: null, target: e, base: amount, type: "true", tags: { skill: "primusFly", unblockable: true }, origin: { x: A.x, y: A.y } });
  }
  e.phasing = true;
  displace(world, e, tx, ty, seconds, { force: true });
  const id = e.id;
  // 落地：恢復碰撞（用世界時鐘；英雄的位移也走世界時鐘）
  world.timers.push({ at: world.tick + ticks(seconds), seq: world.seq++, fn: (w) => { const x = findEntity(w, id); if (x) x.phasing = false; } });
}

/** 每 tick：站在已碎片塊上的人掉下去（本作設計，見檔頭）；首領自己被移回平台。 */
export function tickArena(world, boss) {
  const A = world.primusArena;
  if (!A || !A.slices.some((s) => s.broken)) return;
  for (const e of world.entities) {
    if (!e.alive || (e.type !== "hero" && e.type !== "enemy") || e.spawning || e.hidden) continue;
    if (e === boss && boss.action) continue; // 首領正在位移（斷步、躍擊）：落地後才檢查
    if ((A.flying[e.id] ?? -1) > world.tick) continue;
    const s = sliceAt(world, e.x, e.y);
    if (s?.broken) flyBack(world, e, boss);
  }
}
