// 批次 memories_rare_b 的共用小工具（只給 memories_rare_b_*.js 用）：選目標、地面瞄準點、依最大冷卻比例縮減、
// 投射物消失時回呼、暫時屬性（護甲／暴擊率）、「目前的英雄」（rebuildHero 之後換了新物件）。
// 呼叫者：src/sim/batches/memories_rare_b_rare.js、_legendary.js、_unique.js；polyArea（規格多邊形範圍）也給 memories_common_rare_a_rare.js 用。

import { ticks, schedule, enemiesOf, solidRects } from "../world.js";
import { isSolidForShots } from "../room_grid.js";
import { dist, dist2 } from "../geometry.js";
import { int } from "../rng.js";
import { cutCooldown, cutCooldownMaxRatio } from "../skills/skill_common.js";

/** rebuildHero 之後英雄是新物件（同 id）：排程裡用這個拿到目前的英雄。 */
export const curHero = (w, hero) => (w.hero && w.hero.id === hero.id ? w.hero : hero);

/** 技能等級（規格 ScalingValue 的 lvlFactor 用）。 */
export const lvl = (skill) => skill.level ?? 1;
/** 規格「base + lvl×L」型數值（不乘成長）。 */
export const byLevel = (skill, base, perLevel) => base + perLevel * lvl(skill);

export const circle = (x, y, r) => ({ kind: "circle", x, y, r });

/** 地面瞄準點（規格 castMethod 4）：游標位置，超過射程就夾在射程上。 */
export function aimPoint(hero, range) {
  const dx = hero.input.ax - hero.x, dy = hero.input.ay - hero.y;
  const d = Math.hypot(dx, dy);
  const k = d > range ? range / d : 1;
  return { x: hero.x + dx * k, y: hero.y + dy * k };
}

/** 目標施放（規格 castMethod 3）：射程內最靠近游標的敵人；沒有就回傳 null。 */
export function pickTarget(world, hero, range) {
  let best = null, bd = Infinity;
  for (const e of enemiesOf(world, hero.team)) {
    if (dist(hero.x, hero.y, e.x, e.y) > range + e.r) continue;
    const d = dist2(hero.input.ax, hero.input.ay, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/** 範圍內的敵人（不含 exclude），用世界亂數洗牌。 */
export function enemiesNear(world, hero, x, y, r, exclude = null) {
  return enemiesOf(world, hero.team).filter((e) => e !== exclude && dist(x, y, e.x, e.y) <= r + e.r);
}
export function randomOf(world, list) {
  return list.length ? list[int(world.rng, list.length)] : null;
}
export function shuffled(world, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = int(world.rng, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** 規格 ApplyCooldownReductionByRatio：縮減「最大冷卻 × 比例」秒。 */
export function cutByMaxRatio(world, skill, ratio) {
  if (skill.ultimate) { cutCooldownMaxRatio(world, skill, ratio); return; } // 終極技：需求 × 比例（src/sim/ultimate_charge.js）
  cutCooldown(world, skill, (skill.cooldownTotal / 60) * ratio);
}

/** 投射物消失（命中、射程盡頭、撞牆）時呼叫 fn(world, x, y)。 */
export function whenGone(world, p, fn) {
  const check = (w) => { if (p.alive) schedule(w, 1 / 60, check); else fn(w, p.x, p.y); };
  schedule(world, 1 / 60, check);
}

/** 暫時護甲（直接改 hero.armor，到時間扣回；英雄重建後舊物件不再影響）。 */
export function timedArmor(world, hero, amount, seconds) {
  hero.armor += amount;
  schedule(world, seconds, (w) => { if (w.hero === hero) hero.armor -= amount; });
}

/** 暫時暴擊率。 */
export function timedCrit(world, hero, amount, seconds) {
  hero.stats.critChance += amount;
  schedule(world, seconds, (w) => { if (w.hero === hero) hero.stats.critChance -= amount; });
}

/** 無敵 seconds 秒（不算迴避）。 */
export function invuln(world, hero, seconds) {
  hero.invulnUntil = Math.max(hero.invulnUntil, world.tick + ticks(seconds));
  hero.dodgeInvuln = false;
}

/** 接上致死攔截（星座也用 onFatal）：先問原本的，再問 fn。 */
export function chainFatal(hero, fn) {
  const prev = hero.onFatal;
  hero.onFatal = (w, h) => (prev?.(w, h) ? true : fn(w, h));
}

/** 目前持有的金幣（房間外的 run.gold＋本房間獲得；測試場沒有 loot 時為 0）。 */
export const currentGold = (world) => (world.loot?.gold ?? 0) + (world.stats.goldGained ?? 0);

/** 反應傷害的標記：多重箭、熔心龍、芒童的攻擊帶這個標記，本批次的攻擊效果鉤子都略過它，避免互相無限觸發。 */
export const REACTION = { reaction: true };
export const isReaction = (info) => !!info?.hit?.tags?.reaction;

// ---- 2026-11-30 必做核對（docs/batches/required_audit_d.md）：規格多邊形範圍、牆面距離 ----

/** 圓 (tx,ty,tr) 是否碰到多邊形 pts（世界座標 [{x,y}]）：圓心在內，或到任一邊的距離 ≤ tr。 */
export function circleHitsPolygon(pts, tx, ty, tr) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > ty) !== (b.y > ty) && tx < ((b.x - a.x) * (ty - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    const vx = b.x - a.x, vy = b.y - a.y, len2 = vx * vx + vy * vy || 1e-9;
    const k = Math.max(0, Math.min(1, ((tx - a.x) * vx + (ty - a.y) * vy) / len2));
    const dx = a.x + vx * k - tx, dy = a.y + vy * k - ty;
    if (dx * dx + dy * dy <= tr * tr) return true;
  }
  return inside;
}

/**
 * 規格的多邊形碰撞範圍（DewCollider shapeCode 2）：points＝資料 params 的 [[右, 前], …]（規格本地 x／y），
 * 以 (x,y) 為原點、dir 為前方轉成世界座標。回傳 strike 用的 { shape（涵蓋整個多邊形的圓）, filter, pts }。
 */
export function polyArea(x, y, dir, points) {
  const c = Math.cos(dir), s = Math.sin(dir);
  const pts = points.map(([lx, ly]) => ({ x: x + c * ly + s * lx, y: y + s * ly - c * lx }));
  const r = Math.max(...points.map(([lx, ly]) => Math.hypot(lx, ly)));
  return { pts, shape: { kind: "arc", x, y, r, dir, halfArc: Math.PI }, filter: (e) => circleHitsPolygon(pts, e.x, e.y, e.r ?? 0) };
}

/**
 * 從 (x,y) 沿 dir 到第一面牆／障礙的距離（規格 Raycast；最多 max 格，每 0.2 格取樣）。
 * 牆的定義跟投射物一樣（projectiles.js 的 hitsWall）：原版房間的牆與關上的房門（可走格 grid）＋矩形、圓形障礙。
 * 原本漏了可走格，裂界光束在原版房間會穿牆（2026-12-03 修）。
 */
export function wallDistance(world, x, y, dir, max) {
  const c = Math.cos(dir), s = Math.sin(dir);
  const rects = solidRects(world), circles = world.room?.circleObstacles ?? [], grid = world.room?.grid ?? null;
  for (let d = 0.2; d <= max; d += 0.2) {
    const px = x + c * d, py = y + s * d;
    if (grid && isSolidForShots(grid, px, py)) return d;
    if (rects.some((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h)) return d;
    if (circles.some((o) => dist2(px, py, o.x, o.y) <= o.r * o.r)) return d;
  }
  return max;
}

/**
 * 「這個加成是加在哪一個英雄物件上」的記號：房內換配裝會換一個新的英雄物件（屬性重算），舊的加成自然不見，不能再扣一次。
 * 用 WeakMap 記，**不要把英雄物件存進技能狀態**（例：st.armorHero = hero）——那是循環參照，多人同步打包狀態時會無限遞迴、整個丟錯
 * （2026-12-02：房主的畫面掉事件、預警留在地上，客端收不到狀態）。
 */
const buffOwner = new WeakMap();
export const setBuffOwner = (st, hero) => { buffOwner.set(st, hero); };
export const isBuffOwner = (st, hero) => buffOwner.get(st) === hero;
