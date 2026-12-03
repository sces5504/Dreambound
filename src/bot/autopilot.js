// 自動駕駛（測試用機器人）：只讀 world 狀態，產生和玩家一樣格式的命令。
// 完全確定性（不用亂數），所以「同種子＋機器人」= 同一組輸入，可錄下來重播。
// 用途：驗收案例自動玩完整局；也可在瀏覽器按 F9 觀看示範。

import { dist, angleTo, quantize, wrapAngle } from "../sim/geometry.js";
import { shapeHits, clockNow } from "../sim/areas.js";
import { skillReady } from "../sim/skills/skill_common.js";
import { isWalkable } from "../sim/room_grid.js";
import { nextWaypoint, routeTarget, lineOfSight, pathSteps } from "../sim/room_path.js";

const Q = (v) => quantize(v, 1 / 16);

function command(mx = 0, my = 0, ax = 0, ay = 0, extra = {}) {
  return { mx: Q(mx), my: Q(my), ax: Q(ax), ay: Q(ay), attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra };
}

/** 某點附近是否被障礙物擋住。 */
function blockedAt(world, x, y, r) {
  const room = world.room;
  if (room.grid) return !isWalkable(room.grid, x, y); // 原版房間：可走格（實體中心不能進牆）
  if (x < r || y < r || x > room.w - r || y > room.h - r) return !(Math.abs(x - room.w / 2) < 2 && (y < 1 || y > room.h - 1));
  for (const c of room.circleObstacles) if (dist(x, y, c.x, c.y) < c.r + r) return true;
  for (const q of room.rectObstacles) {
    const nx = Math.max(q.x, Math.min(x, q.x + q.w)), ny = Math.max(q.y, Math.min(y, q.y + q.h));
    if (dist(x, y, nx, ny) < r) return true;
  }
  return false;
}

/** 朝目標走：從最接近目標的方向開始，左右交替試，挑第一個前方沒被擋住的方向。回傳單位方向。 */
function steer(world, hero, tx, ty) {
  if (world.room.grid && !lineOfSight(world.room.grid, hero.x, hero.y, tx, ty)) return navigate(world, hero, tx, ty); // 原版房間：看不到就繞路
  const goal = angleTo(hero.x, hero.y, tx, ty);
  const near = dist(hero.x, hero.y, tx, ty);
  for (let i = 0; i <= 16; i++) {
    const a = goal + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
    const look = Math.min(1.4, near);
    let clear = true;
    for (const k of [0.5, 1]) {
      if (blockedAt(world, hero.x + Math.cos(a) * look * k, hero.y + Math.sin(a) * look * k, hero.r + 0.05)) { clear = false; break; }
    }
    if (clear) return { mx: Math.cos(a), my: Math.sin(a) };
  }
  return { mx: Math.cos(goal), my: Math.sin(goal) };
}

/** 最近的回復球。 */
function nearestOrb(world, hero) {
  let best = null, bestD = Infinity;
  for (const p of world.entities) {
    if (p.type !== "pickup" || !p.alive) continue;
    const d = dist(hero.x, hero.y, p.x, p.y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

/** 依行為找技能所在的槽（技能可以被換到任何槽）。回傳 [槽, 技能] 或 [null, null]。 */
function skillBy(hero, behavior) {
  for (const slot of ["q", "w", "e", "r"]) if (hero.skills[slot]?.def.behavior === behavior) return [slot, hero.skills[slot]];
  return [null, null];
}

// ---- 格狀尋路（非戰鬥時走向祭壇、物品、回復球、出口用；避免卡在長牆後面）----
const CELL = 0.5;
const gridCache = new WeakMap(); // room → { cols, rows, blocked }

function gridOf(world, r) {
  let g = gridCache.get(world.room);
  if (g) return g;
  const cols = Math.ceil(world.room.w / CELL), rows = Math.ceil(world.room.h / CELL);
  const blocked = new Uint8Array(cols * rows);
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) blocked[cy * cols + cx] = blockedAt(world, (cx + 0.5) * CELL, (cy + 0.5) * CELL, r) ? 1 : 0;
  g = { cols, rows, blocked };
  gridCache.set(world.room, g);
  return g;
}

/** 走向目標：直線沒被擋就直走；否則用 BFS 找格子路徑，朝路徑上看得到的最遠點走。 */
function navigate(world, hero, tx, ty) {
  if (world.room.grid) { // 原版房間：共用的 BFS 流場（含房門開關、島與島之間先去傳送祭壇）
    const via = routeTarget(world, hero.x, hero.y, tx, ty) ?? { x: tx, y: ty };
    const wp = nextWaypoint(world, hero.x, hero.y, via.x, via.y) ?? via;
    const a = angleTo(hero.x, hero.y, wp.x, wp.y);
    return { mx: Math.cos(a), my: Math.sin(a) };
  }
  const g = gridOf(world, hero.r + 0.05);
  const cell = (x, y) => [Math.max(0, Math.min(g.cols - 1, Math.floor(x / CELL))), Math.max(0, Math.min(g.rows - 1, Math.floor(y / CELL)))];
  const [sx, sy] = cell(hero.x, hero.y), [gx, gy] = cell(tx, ty);
  const clearLine = (x0, y0, x1, y1) => {
    const n = Math.ceil(dist(x0, y0, x1, y1) / 0.25);
    for (let i = 1; i <= n; i++) if (blockedAt(world, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, hero.r + 0.05)) return false;
    return true;
  };
  if (clearLine(hero.x, hero.y, tx, ty)) return steer(world, hero, tx, ty);
  const prev = new Int32Array(g.cols * g.rows).fill(-1);
  const start = sy * g.cols + sx, goal = gy * g.cols + gx;
  const queue = [start];
  prev[start] = start;
  for (let qi = 0; qi < queue.length && prev[goal] < 0; qi++) {
    const c = queue[qi], cx = c % g.cols, cy = (c - cx) / g.cols;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
      const n = ny * g.cols + nx;
      if (prev[n] >= 0 || (g.blocked[n] && n !== goal)) continue;
      if (dx && dy && (g.blocked[cy * g.cols + nx] || g.blocked[ny * g.cols + cx])) continue; // 不切牆角
      prev[n] = c;
      queue.push(n);
    }
  }
  if (prev[goal] < 0) return steer(world, hero, tx, ty);
  const path = [];
  for (let c = goal; c !== start; c = prev[c]) path.push(c);
  path.reverse();
  // 路徑上「直線走得到」的最遠點（最多看 12 格）
  let target = path[0];
  for (let i = 0; i < Math.min(path.length, 12); i++) {
    const c = path[i], px = ((c % g.cols) + 0.5) * CELL, py = (Math.floor(c / g.cols) + 0.5) * CELL;
    if (clearLine(hero.x, hero.y, px, py)) target = c; else break;
  }
  const px = ((target % g.cols) + 0.5) * CELL, py = (Math.floor(target / g.cols) + 0.5) * CELL;
  const a = angleTo(hero.x, hero.y, px, py);
  return { mx: Math.cos(a), my: Math.sin(a) };
}

/** 0..1 的確定性雜湊（模擬「人類偶爾沒注意到」用，不消耗 RNG）。 */
const noticed = (id, skill) => skill >= 1 || ((Math.imul(id + 1, 2654435761) >>> 0) / 4294967296) < skill;

/** 找出即將命中英雄的危險（敵方預警、飛來的投射物）。skill < 1 時會漏看一部分。 */
function findDanger(world, hero, skill = 1) {
  for (const a of world.entities) {
    if (a.type !== "area" || !a.alive || a.team === "hero" || a.style === "aim" || a.style === "safe") continue;
    if (!noticed(a.id, skill)) continue;
    const left = a.hitTick - clockNow(world, a.clock);
    if (left > 22 || left < 0) continue;
    if (shapeHits(a.shape, hero.x, hero.y, hero.r + 0.35)) {
      const cx = a.shape.kind === "rect" ? a.shape.x + Math.cos(a.shape.dir) * a.shape.offset : a.shape.x;
      const cy = a.shape.kind === "rect" ? a.shape.y + Math.sin(a.shape.dir) * a.shape.offset : a.shape.y;
      return { area: a, x: cx, y: cy, left, rectDir: a.shape.kind === "rect" ? a.shape.dir : null, sourceId: a.sourceId };
    }
  }
  for (const p of world.entities) {
    if (p.type !== "projectile" || !p.alive || p.team === "hero") continue;
    if (!noticed(p.id, skill)) continue;
    // 沿飛行方向：前方距離 along、橫向距離 side；橫向小於兩者半徑和（加一點餘裕）就會打中
    const dx = hero.x - p.x, dy = hero.y - p.y;
    const along = dx * Math.cos(p.dir) + dy * Math.sin(p.dir);
    const side = Math.abs(-dx * Math.sin(p.dir) + dy * Math.cos(p.dir));
    if (along < -0.2 || along > 3.4 || side > hero.r + p.r + 0.25) continue;
    return { x: p.x, y: p.y, left: Math.max(1, Math.round((along / Math.max(p.speed, 1)) * 60)), rectDir: p.dir, sourceId: p.sourceId };
  }
  return null;
}

/**
 * 多人：晚到的英雄（hero.lateEntry）可以穿過開戰區段關著的門 → 尋路時把那幾格門當成開的（算完馬上還原；流場快取另外放，不弄亂敵人的）。
 */
function throughDoors(world, fn) {
  const room = world.room, grid = room.grid, cells = (room.activeSection?.doorCells ?? []).filter((i) => grid.closed[i]);
  const flows = room.flows;
  for (const i of cells) grid.closed[i] = 0;
  room.flows = new Map();
  try { return fn(); } finally { for (const i of cells) grid.closed[i] = 1; room.flows = flows; }
}

export function autopilot(world, options = {}) {
  const hero = world.hero;
  if (!hero.alive) return command();
  if (hero.lateEntry && world.room.activeSection) { // 隊友先進了戰鬥區段、門關了：自己走進去
    const goal = world.room.activeSection.goal;
    const m = throughDoors(world, () => navigate(world, hero, goal.x, goal.y));
    return command(m.mx, m.my, goal.x, goal.y);
  }
  // 原版房間：只理會走得到的敵人（被房門隔開、在別座島上的先不管；用「從敵人走到英雄」查同一張以英雄為終點的流場）
  const enemies = world.entities.filter((e) => e.alive && e.type === "enemy" && !e.spawning && (!world.room.grid || pathSteps(world, e.x, e.y, hero.x, hero.y) >= 0));
  const sealedYet = world.flags.sealed || world.encounter.state !== "idle";
  // passive：只走進房間後站著不動（測試「英雄倒下 → 結算」用）
  const nextSection = world.room.sections?.find((sc) => sc.state === "idle"); // 原版房間：下一個還沒打的戰鬥區段
  if (options.passive) {
    if (sealedYet) return command(0, 0, hero.x, hero.y - 2);
    if (nextSection) { const m = navigate(world, hero, nextSection.goal.x, nextSection.goal.y); return command(m.mx, m.my, nextSection.goal.x, nextSection.goal.y); }
    return command(0, -1, hero.x, hero.y - 4);
  }

  // 回復球：沒血時去撿（清房後一律撿；戰鬥中低於一半且在 5 格內才去）
  const orb = nearestOrb(world, hero);
  if (orb && hero.hp < hero.maxHp && (!enemies.length || (hero.hp < hero.maxHp * 0.5 && dist(hero.x, hero.y, orb.x, orb.y) < 5))) {
    const m = enemies.length ? steer(world, hero, orb.x, orb.y) : navigate(world, hero, orb.x, orb.y);
    return command(m.mx, m.my, orb.x, orb.y);
  }

  // 非戰鬥或已清：用祭壇 → 撿物品（放進槽）→ 走出口
  if (!enemies.length) {
    const loot = world.loot;
    const pulse = world.tick % 20 === 0; // 每 20 tick 按一次（避免連按）
    if (loot.held) {
      // 手上有東西：技能 → 放進最後一個槽（假設：機器人保留起始技能）；精華 → 第一個有空插槽的技能槽；都不行就拆
      if (loot.held.kind === "skill") return command(0, 0, hero.x, hero.y - 2, { e: pulse });
      const slot = ["q", "r", "w", "e"].find((k) => loot.equipment.slots[k] && loot.equipment.gems[k].some((g) => !g));
      return command(0, 0, hero.x, hero.y - 2, slot ? { [slot]: pulse } : { dismantle: pulse });
    }
    const item = loot.items.find((i) => !i.fromHero);
    const goal = world.flags.altarReady ? (loot.shrine ?? world.room.altar) : item;
    if (goal) {
      const d = dist(hero.x, hero.y, goal.x, goal.y);
      if (d > (goal === item ? 0.9 : 1.6)) { const m = navigate(world, hero, goal.x, goal.y); return command(m.mx, m.my, goal.x, goal.y); }
      return command(0, 0, goal.x, goal.y, { interact: pulse });
    }
    if (world.flags.exitOpen && world.flags.cleared && world.room.exitAt) { // 原版房間：走到出口旁按 F
      const ex = world.room.exitAt;
      if (dist(hero.x, hero.y, ex.x, ex.y) > 1.2) { const m = navigate(world, hero, ex.x, ex.y); return command(m.mx, m.my, ex.x, ex.y); }
      // 出口旁有自己換下來的物品：F 會先撿它（撿了又換、換了又掉，永遠走不出去）→ 先拆掉
      if (loot.items.some((i) => dist(hero.x, hero.y, i.x, i.y) <= 1.6)) return command(0, 0, ex.x, ex.y, { dismantle: pulse });
      return command(0, 0, ex.x, ex.y, { interact: pulse });
    }
    if (nextSection && !sealedYet && !world.flags.cleared) { const m = navigate(world, hero, nextSection.goal.x, nextSection.goal.y); return command(m.mx, m.my, nextSection.goal.x, nextSection.goal.y); }
    if (world.flags.exitOpen && world.flags.cleared) {
      const ex = world.room.w / 2, ey = -2;
      const m = hero.y > 3 ? navigate(world, hero, ex, 1.5) : steer(world, hero, ex, ey); // 先尋路到門口，再直直走出去
      return command(m.mx, m.my, ex, ey);
    }
    if (!sealedYet) return command(0, -1, hero.x, hero.y - 4); // 往房間裡走，觸發開戰
    return command(0, 0, hero.x, hero.y - 2);
  }

  // 目標：最近的敵人（首領優先）
  // 打不動的（無敵中，例：熔脊首領的立柱護盾）先略過，去打其他敵人；全都打不動才回到首領
  const hittable = (e) => !(e.invulnUntil > world.tick) && e.hittable !== false;
  let target = enemies.find((e) => e.boss && hittable(e)) ?? null;
  if (!target) {
    let best = Infinity;
    for (const e of enemies) {
      if (!hittable(e)) continue;
      const d = dist(hero.x, hero.y, e.x, e.y);
      if (d < best) { best = d; target = e; }
    }
  }
  target = target ?? enemies.find((e) => e.boss) ?? enemies[0];
  const d = dist(hero.x, hero.y, target.x, target.y) - target.r;
  const aimX = target.x, aimY = target.y;
  const dodge = hero.skills.movement; // 充能在技能上（charges／maxCharges）
  const busy = !!hero.action;
  const range = hero.skills.basic.params.range ?? 3; // 普攻射程（遠程角色會保持距離）
  // 蓄力中的技能（定星射、鑄霜投）：蓄到 botRelease 就再按一次放出
  if (hero.action?.kind === "charge" && hero.action.t >= (hero.action.botRelease ?? 60)) return command(0, 0, aimX, aimY, { [hero.action.slot]: true });

  // 安全圈（燧紋守者「封印崩解」）：跑進最近的安全圈（圈外才會被打）
  const safes = world.entities.filter((a) => a.type === "area" && a.alive && a.style === "safe");
  if (safes.length && !options.noDodge) {
    const best = safes.reduce((b, a) => (dist(hero.x, hero.y, a.shape.x, a.shape.y) < dist(hero.x, hero.y, b.shape.x, b.shape.y) ? a : b));
    const d0 = dist(hero.x, hero.y, best.shape.x, best.shape.y);
    if (d0 > best.shape.r * 0.6) {
      const a = angleTo(hero.x, hero.y, best.shape.x, best.shape.y), left = best.hitTick - clockNow(world, best.clock);
      return command(Math.cos(a), Math.sin(a), aimX, aimY, { dodge: dodge.charges > 0 && d0 > 4 && left < 90 });
    }
    return command(0, 0, aimX, aimY, { attack: false });
  }

  // 刻輪光掃（燧紋守者）：旋轉長楔沒有逐格預警，退到光楔長度外
  const sweeper = world.entities.find((e) => e.alive && e.type === "enemy" && e.action?.name === "wheelSweep" && ["warn", "sweep"].includes(e.action.phaseName));
  if (sweeper && !options.noDodge && dist(hero.x, hero.y, sweeper.x, sweeper.y) < sweeper.moves.wheelSweep.length * (sweeper.raging ? 1.6 : 1) + 1.5) {
    const a = angleTo(sweeper.x, sweeper.y, hero.x, hero.y);
    return command(Math.cos(a), Math.sin(a), aimX, aimY, { dodge: dodge.charges > 0 && dist(hero.x, hero.y, sweeper.x, sweeper.y) < 6 });
  }

  // 持續中的危險地面（箭雨、落地矛區…，world.hazards）：站在裡面就往外走
  const hz = (world.hazards ?? []).find((z) => z.until > world.tick && dist(hero.x, hero.y, z.x, z.y) < z.r + hero.r + 0.3);
  if (hz && !options.noDodge) {
    const a = angleTo(hz.x, hz.y, hero.x, hero.y);
    return command(Math.cos(a), Math.sin(a), aimX, aimY, { attack: true });
  }

  // 危險 → 迴避（或格擋）
  const danger = findDanger(world, hero, options.skill ?? 1);
  if (danger && !options.noDodge) {
    const [rpSlot, rp] = skillBy(hero, "riposte");
    const source = world.entities.find((e) => e.id === danger.sourceId);
    if (rp && skillReady(world, rp) && source && danger.left <= 14 && !busy && !danger.area?.tags?.unblockable) {
      return command(0, 0, source.x, source.y, { [rpSlot]: true });
    }
    let away;
    if (danger.rectDir !== null) {
      // 直線攻擊：往垂直方向閃
      const side = wrapAngle(angleTo(danger.x, danger.y, hero.x, hero.y) - danger.rectDir) > 0 ? 1 : -1;
      away = danger.rectDir + (Math.PI / 2) * side;
    } else {
      away = angleTo(danger.x, danger.y, hero.x, hero.y);
    }
    const mx = Math.cos(away), my = Math.sin(away);
    if (dodge.charges > 0 && danger.left <= 12) return command(mx, my, aimX, aimY, { dodge: true });
    return command(mx, my, aimX, aimY);
  }

  // 首領放射飛彈：越遠縫隙越大，退到約 7 格外等它結束（閃避交給上面的危險判斷）
  if (target.boss && target.action?.name === "missiles") {
    if (d < 6.5) {
      const away = angleTo(target.x, target.y, hero.x, hero.y);
      const m = steer(world, hero, hero.x + Math.cos(away) * 3, hero.y + Math.sin(away) * 3);
      return command(m.mx, m.my, aimX, aimY);
    }
    return command(0, 0, aimX, aimY);
  }

  // 凜決：被包圍或面對首領時開
  const [rsSlot, rs] = skillBy(hero, "resolve");
  if (rs && skillReady(world, rs)) {
    const near = enemies.filter((e) => dist(e.x, e.y, hero.x, hero.y) < 5).length;
    if (near >= 3 || (target.boss && d < 4)) return command(0, 0, aimX, aimY, { [rsSlot]: true });
  }
  // 躍刺：拉近距離
  const [lgSlot, lg] = skillBy(hero, "lunge");
  if (lg && skillReady(world, lg) && d > 3 && d < 7) return command(0, 0, aimX, aimY, { [lgSlot]: true });
  // 其他主動技能（撿來的常見技能、閃刺）：近身就放（凜決、迎刃、躍刺有自己的時機）
  if (!busy && d < (range > 4 ? 7 : 4.5)) {
    for (const slot of ["q", "w", "e", "r"]) {
      const sk = hero.skills[slot];
      // 會扣自己生命的技能（伊芮的暖裂、銅芒）：血量夠才放
      const hpCost = { aurenaWarmRift: 0.5, aurenaCopperGlint: 0.3, epFinalExplosion: 0.6 }[sk?.def.behavior]; // 殉光的犧牲會致死
      if (hpCost && hero.hp / hero.maxHp < hpCost) continue;
      // 劫火隕星會砸到落點範圍內的自己：目標離自己夠遠才放
      if (sk?.def.id === "skill.doomsday_meteor" && d < (sk.def.params.radius ?? 7) + 1) continue;
      if (sk && !["lunge", "resolve", "riposte"].includes(sk.def.behavior) && skillReady(world, sk)) return command(0, 0, aimX, aimY, { [slot]: true });
    }
  }

  // 遠程普攻（射程 > 4）：保持在射程 60–90% 的距離邊走邊射；近戰：貼上去打
  if (range > 4) {
    const want = range * (target.boss ? 0.85 : 0.75);
    if (d > range * 0.9) { const m = steer(world, hero, target.x, target.y); return command(m.mx, m.my, aimX, aimY, { attack: d < range }); }
    if (d < want * 0.6) {
      const away = angleTo(target.x, target.y, hero.x, hero.y);
      const m = steer(world, hero, hero.x + Math.cos(away) * 2, hero.y + Math.sin(away) * 2);
      return command(m.mx, m.my, aimX, aimY, { attack: true });
    }
    // 在理想距離：繞著目標橫移（每 1.5 秒換方向），不站樁（首領的預測攻擊會打站著不動的人）
    const side = Math.floor(world.tick / 90) % 2 ? 1 : -1;
    const tang = angleTo(target.x, target.y, hero.x, hero.y) + (Math.PI / 2) * side;
    const m = steer(world, hero, hero.x + Math.cos(tang) * 2, hero.y + Math.sin(tang) * 2);
    return command(m.mx * 0.7, m.my * 0.7, aimX, aimY, { attack: true });
  }
  if (d > 1.7) {
    const m = steer(world, hero, target.x, target.y);
    return command(m.mx, m.my, aimX, aimY, { attack: d < 2.4 });
  }
  return command(0, 0, aimX, aimY, { attack: true });
}
