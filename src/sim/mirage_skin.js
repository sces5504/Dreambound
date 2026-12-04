// 幻膚（規格 GameMod_MirageSkin、MirageSkinEffect、Se_MirageSkin_*）的模擬：
//   run 層：這一區的幻膚池（依種子，不用存檔）、這個房間的機率 → mirageRoomConfig（src/run/run.js roomSetup 呼叫）。
//   房內：一般怪物生成時擲骰披上幻膚（enemies/common.js createEnemy 呼叫 rollMirageSkin）、每 tick 的特殊攻擊與聖庇
//         （world.js stepWorld 呼叫 tickMirage）、護盾破掉（combat.js）、怪物打到英雄的效果（combat.js 呼叫 mirageOnHeroHit）、
//         英雄身上的迷惘（治療減少，combat.js heal 呼叫 delusionHealFactor）與封語（hero.js 讀 statuses.silenced）。
// 亂數一律用 world.mirage.rng（房間種子衍生的獨立亂數流）：沒開幻膚時完全不碰 world.rng，原本的重播不變。
// 資料在 src/content/mirage_skins.js；畫面在 src/render/mirage_fx.js（只看這裡發出的 mirage.* 事件）。

import { passesThrough } from "./uncollidable.js";
import { emit, ticks, findEntity } from "./world.js";
import { focusOn, pushFocus, popFocus } from "./heroes.js";
import { createRng, hashSeed, nextFloat, range, int } from "./rng.js";
import { angleTo, clamp, dist, lerp } from "./geometry.js";
import { applyStatus } from "./statuses.js";
import { spawnArea } from "./areas.js";
import { spawnProjectile } from "./projectiles.js";
import { dealDamage } from "./combat.js";
import { enemyDamage, interruptEnemy, startAction } from "./enemies/common.js";
import { MIRAGE_RULES, MIRAGE_STATUS } from "../content/mirage_skins.js";

// ---------- run 層 ----------

/** 本作設計：困難／夢魘預設開，簡單／普通預設關（選角畫面可切換）。 */
export const mirageDefaultOn = (difficulty) => !!MIRAGE_RULES.defaultOn[difficulty ?? "normal"];

/** 本作第 zoneIndex 區對應的規格區域索引（開啟時才用）。 */
const specZoneIndex = (zoneIndex) => MIRAGE_RULES.zoneIndexWhenOn[Math.min(zoneIndex, MIRAGE_RULES.zoneIndexWhenOn.length - 1)];

/**
 * 這一區的幻膚池（規格 GameMod_MirageSkin.RefreshPool，每進一區重抽）：
 *   索引 ≤2：迷惘；≤5：迷惘＋隨機一個 tier 0；≤8：tier 0＋tier 1 各一；之後：兩個隨機（先依各 tier 剩餘數量加權選 tier）。
 * 依 `${seed}:mirage:${zoneIndex}` 決定（讀檔後一樣），回傳幻膚 id 陣列。
 */
export function mirageZonePool(content, seed, zoneIndex) {
  const index = specZoneIndex(zoneIndex);
  const rng = createRng(hashSeed(`${seed}:mirage:${zoneIndex}`));
  const byTier = new Map();
  for (const d of content.all("mirage").slice().sort((a, b) => a.id.localeCompare(b.id))) {
    if (!byTier.has(d.tier)) byTier.set(d.tier, []);
    byTier.get(d.tier).push(d.id);
  }
  const pool = [];
  const addById = (id) => { pool.push(id); const list = byTier.get(content.get(id).tier); list?.splice(list.indexOf(id), 1); };
  const addByTier = (tier) => { const list = byTier.get(tier); if (list?.length) pool.push(list.splice(int(rng, list.length), 1)[0]); };
  const addRandom = () => {
    const tiers = [...byTier.entries()];
    const total = tiers.reduce((s, [, l]) => s + l.length, 0);
    if (!total) return;
    let roll = nextFloat(rng) * total;
    for (const [tier, list] of tiers) { roll -= list.length; if (roll < 0) return addByTier(tier); }
  };
  if (index <= 2) addById("mirage.delusion");
  else if (index <= 5) { addById("mirage.delusion"); addByTier(0); }
  else if (index <= 8) { addByTier(0); addByTier(1); }
  else { addRandom(); addRandom(); }
  return pool;
}

/**
 * 房間的幻膚設定（run.mirageSkin 沒開就是 null）：{ seed, chance, pool }。
 * chance＝規格基礎機率（依規格區域索引）＋房間修飾器（墜星、艱難戰鬥、強敵試煉）＋被獵人佔領（獵殺等級）。
 */
export function mirageRoomConfig(content, run, node, entry) {
  if (!run.mirageSkin || !content.all("mirage").length) return null;
  const zoneIndex = run.zoneIndex ?? 0;
  const table = MIRAGE_RULES.specChanceByZone;
  const base = table[Math.min(specZoneIndex(zoneIndex), table.length - 1)];
  let chance = base;
  for (const id of node.mods ?? []) {
    const add = MIRAGE_RULES.roomModChance[id];
    if (add && (!add.gated || base > 0.001)) chance += add.chance;
  }
  if (entry.hunted && base > 0.001) chance += MIRAGE_RULES.huntedChance(entry.huntLevel ?? 0);
  return { seed: hashSeed(`${entry.roomSeed}:mirage`), chance, pool: mirageZonePool(content, run.seed, zoneIndex) };
}

// ---------- 房內：建立與生成 ----------

/** createWorld 呼叫：world.mirage＝{ rng, chance, pool }（沒開就是 null）。 */
export function initMirage(world, config) {
  world.mirage = config ? { rng: createRng(config.seed), chance: config.chance, pool: config.pool } : null;
}

/** 規格 OnAfterSpawn：不是首領／小頭目／弱小怪（Lesser）、還沒有幻膚 → 擲骰，中了就從池裡隨機挑一種。 */
export function rollMirageSkin(world, e) {
  const m = world.mirage;
  if (!m || !m.pool.length || e.boss || e.miniBoss || e.monsterType === "lesser" || e.mirage) return;
  if (nextFloat(m.rng) >= m.chance) return;
  applyMirageSkin(world, e, m.pool[int(m.rng, m.pool.length)]);
}

/**
 * 披上幻膚（規格 MirageSkinEffect.OnCreate）：護盾＝原本生命上限 ×1.75（先算），再把生命上限降到 ×0.35（比例不變）；
 * 幻膚在身時不可阻擋。測試與除錯也可以直接呼叫（world.mirage 沒開也行，會臨時建一個亂數流）。
 */
export function applyMirageSkin(world, e, skinId, { customAmount = null } = {}) {
  // 清醒夢「溫甲犰狳」（規格 LucidDream_KindArmadillo）：原本的幻膚換成堅殼、護盾量不變、生命上限不降（customAmount 不加生命上限的 StatBonus）
  if (world.lucidFx?.kindArmadillo && skinId !== "mirage.armor" && customAmount === null) { customAmount = e.maxHp * world.content.get(skinId).params.shieldMaxHealthRatio; skinId = "mirage.armor"; }
  const def = world.content.get(skinId);
  const p = def.params;
  world.mirage = world.mirage ?? { rng: createRng(hashSeed(`${world.roomSeed}:mirage`)), chance: 0, pool: [] };
  const origMaxHp = e.maxHp;
  const shield = customAmount ?? origMaxHp * p.shieldMaxHealthRatio;
  const ratio = e.hp / Math.max(1, e.maxHp);
  if (customAmount === null) e.maxHp = Math.max(1, Math.round(origMaxHp * p.maxHealthRatio)); // 規格 customAmount 有值時不降生命上限（無害低語、溫甲犰狳）
  e.hp = ratio * e.maxHp;
  e.shields.push({ amount: shield, until: Infinity, mirage: true });
  e.mirage = {
    id: skinId, origMaxHp, shieldMax: shield, wasUnstoppable: !!e.unstoppable,
    nextSpecial: p.specialAttack ? world.enemyClock + ticks(range(world.mirage.rng, ...p.specialAttack.interval)) : Infinity,
    nextSearch: 0, lastStun: -Infinity,
  };
  e.unstoppable = true;
  emit(world, "mirage.apply", { entityId: e.id, skin: skinId, x: e.x, y: e.y });
}

/** 幻膚護盾還剩多少（顯示用）。 */
export const mirageShieldLeft = (e) => (e.shields ?? []).filter((s) => s.mirage).reduce((sum, s) => sum + s.amount, 0);

/**
 * combat.js 在護盾吸收傷害後呼叫：幻膚的護盾沒了 → 幻膚消失（規格：特殊攻擊、命中效果、聖庇一起停），
 * 生命上限恢復（比例不變）、硬直＋暈眩 1 秒。
 */
export function checkMirageBreak(world, e, dir = 0) {
  if (!e.mirage || !e.alive || e.shields.some((s) => s.mirage)) return;
  const m = e.mirage, p = world.content.get(m.id).params;
  e.mirage = null;
  releaseProtected(world, e.id);
  const ratio = e.hp / Math.max(1, e.maxHp);
  e.maxHp = m.origMaxHp;
  e.hp = ratio * e.maxHp;
  e.unstoppable = m.wasUnstoppable; // 先恢復，暈眩才不會被「不可阻擋」擋掉
  emit(world, "mirage.break", { entityId: e.id, skin: m.id, x: e.x, y: e.y, dir });
  if (p.breakStunDuration > 0.001) {
    (e.interrupt ?? interruptEnemy)(world, e); // e.interrupt＝這隻敵人自己包過的版本（區域包會多取消計時器）
    applyStatus(world, e, "stun", { duration: p.breakStunDuration });
  }
}

// ---------- 房內：每 tick ----------

/** world.js 每個敵方 tick 呼叫：特殊攻擊計時、聖庇掃描、庇護斷線、忘語之球變大。 */
export function tickMirage(world) {
  if (!world.mirage) return;
  pushFocus(world, null);
  for (const e of world.entities) {
    if (e.type === "projectile" && e.alive && e.mirageOrb) growOrb(world, e);
    if (e.type !== "enemy" || !e.alive) continue;
    focusOn(world, e); // 處理這隻敵人時 world.hero＝牠的目標（下面的特殊攻擊、預測位置都讀它）
    const hero = world.focus;
    // 庇護：施放者沒了、幻膚破了、或離太遠（7 格）就斷
    const prot = e.statuses?.mirageProtected;
    if (prot) {
      const src = findEntity(world, prot.sourceId);
      if (!src || src.mirage?.id !== "mirage.sanctification" || dist(src.x, src.y, e.x, e.y) > MIRAGE_STATUS.protected.unleashDist) removeProtected(world, e);
    }
    if (!e.mirage || e.spawning) continue;
    const p = world.content.get(e.mirage.id).params;
    if (e.mirage.id === "mirage.sanctification") sanctify(world, e, p);
    const sa = p.specialAttack;
    if (!sa || world.enemyClock < e.mirage.nextSpecial || !hero.alive) continue;
    if (!sa.allowWhenChanneling && e.action) continue; // 規格：出招中就等（不重擲時間）
    e.mirage.nextSpecial = world.enemyClock + ticks(range(world.mirage.rng, ...sa.interval));
    SPECIAL_ATTACKS[e.mirage.id]?.(world, e, p);
  }
  popFocus(world);
}

const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

/** 忘語之球：沿路徑變大（半徑 ×1→×4，ease out）。 */
function growOrb(world, p) {
  const o = p.mirageOrb;
  p.r = o.baseR * lerp(1, o.finalScale, easeOutQuad(clamp(p.traveled / o.endDistance, 0, 1)));
}

/** 規格的難度預測強度（GameManager.GetPredictionStrength；普通難度曲線），用幻膚自己的亂數流。 */
function predictionStrength(rng, world = null) {
  const x = nextFloat(rng);
  if (world?.lucidFx?.madLife) return world.lucidFx.madLife.base + x * world.lucidFx.madLife.random; // 清醒夢「狂命」
  const pts = [[0, 0], [0.33, 0], [0.921, 0.41], [1, 1]];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  return 1;
}

/** 預測英雄 seconds 秒後的位置（強度 0＝不預測）。 */
function predictHero(world, seconds, strength) {
  const h = world.hero;
  if (!h.moving || h.lastMoveTick < world.tick - 3) return { x: h.x, y: h.y };
  const v = (h.stats?.moveSpeed ?? 5) * seconds * strength;
  return { x: h.x + Math.cos(h.lastMoveDir) * v, y: h.y + Math.sin(h.lastMoveDir) * v };
}

const clampRoom = (world, x, y, m = 1.2) => ({ x: clamp(x, m, world.room.w - m), y: clamp(y, m, world.room.h - m) });
const heroWithin = (world, e, r) => world.hero.alive && dist(e.x, e.y, world.hero.x, world.hero.y) - world.hero.r <= r;

const SPECIAL_ATTACKS = {
  /** 迷惘：25% 瞄準英雄（預測＋隨機偏移 3.5），否則隨機方向 10 格；至少 4 格遠；拋物線飛 0.7 秒落地爆炸。 */
  "mirage.delusion"(world, e, p) {
    const rng = world.mirage.rng;
    let end;
    if (heroWithin(world, e, p.missileRange) && nextFloat(rng) < p.targetedChance) {
      const at = predictHero(world, p.missileLandTime, range(rng, ...p.predictionStrength));
      const a = nextFloat(rng) * Math.PI * 2, r = Math.sqrt(nextFloat(rng)) * p.randomMag;
      end = { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r };
    } else {
      const a = nextFloat(rng) * Math.PI * 2;
      end = { x: e.x + Math.cos(a) * p.missileRange, y: e.y + Math.sin(a) * p.missileRange };
    }
    end = clampRoom(world, end.x, end.y);
    if (dist(e.x, e.y, end.x, end.y) < p.minDist) {
      const a = angleTo(e.x, e.y, end.x, end.y);
      end = clampRoom(world, e.x + Math.cos(a) * p.minDist, e.y + Math.sin(a) * p.minDist);
    }
    if (dist(e.x, e.y, end.x, end.y) < 1) return;
    const seconds = p.missileLandTime + p.explode.delay;
    spawnArea(world, {
      source: e, shape: { kind: "circle", x: end.x, y: end.y, r: p.explode.radius }, delay: seconds,
      damage: enemyDamage(e, p.explode.ad, "ad"), type: "physical", style: "mirage", tags: { skill: "mirage.delusion", unblockable: true },
    });
    emit(world, "mirage.missile", { entityId: e.id, x: e.x, y: e.y, tx: end.x, ty: end.y, seconds: p.missileLandTime, skin: e.mirage.id });
  },

  /** 忘語：10 格內有英雄就朝預測方向，否則隨機方向，放出一顆減速、變大、穿牆的球。 */
  "mirage.oblivion"(world, e, p) {
    const rng = world.mirage.rng, o = p.orb;
    let dir;
    if (heroWithin(world, e, p.searchRange)) {
      const d = dist(e.x, e.y, world.hero.x, world.hero.y);
      const at = predictHero(world, d / ((o.initialSpeed + o.targetSpeed) / 2), range(rng, ...p.predictionStrength));
      dir = angleTo(e.x, e.y, at.x, at.y);
    } else dir = nextFloat(rng) * Math.PI * 2;
    const sourceId = e.id;
    const born = world.enemyClock;
    const proj = spawnProjectile(world, {
      source: e, team: "enemy", x: e.x + Math.cos(dir) * o.startInFront, y: e.y + Math.sin(dir) * o.startInFront, dir,
      speed: o.initialSpeed, maxSpeed: o.initialSpeed, accel: -o.acceleration, minSpeed: o.targetSpeed,
      r: o.radius, maxDist: o.endDistance, passWalls: true, style: "mirageOrb",
      onHitRaw(w, target) {
        const retry = () => { proj.hitIds = proj.hitIds.filter((id) => id !== target.id); return false; };
        if (w.enemyClock - born < ticks(o.hitGracePeriod)) return retry(); // 規格：出手 0.8 秒內不會撞到人
        const t = clamp(proj.traveled / o.endDistance, 0, 1);
        const result = dealDamage(w, {
          source: findEntity(w, sourceId), target, base: lerp(o.maxHpDamage[0], o.maxHpDamage[1], t) * target.maxHp,
          type: "physical", tags: { skill: "mirage.oblivion" }, dir: proj.dir, origin: { x: proj.x, y: proj.y },
        });
        if (!result && passesThrough(w, target)) return retry(); // 迴避穿過
        return true;
      },
    });
    proj.mirageOrb = { baseR: o.radius, finalScale: o.finalScale, endDistance: o.endDistance };
  },

  /** 重壓：身上蓄力 1.5 秒（跟著怪物）後爆開。 */
  "mirage.oppression"(world, e, p) {
    spawnArea(world, {
      source: e, shape: { kind: "circle", x: e.x, y: e.y, r: p.explode.radius }, delay: p.explode.delay, follow: true,
      damage: enemyDamage(e, p.explode.ad, "ad"), type: "physical", style: "mirage", tags: { skill: "mirage.oppression", unblockable: true },
    });
    emit(world, "mirage.charge", { entityId: e.id, seconds: p.explode.delay, r: p.explode.radius, skin: e.mirage.id });
  },

  /** 碎岳：6.5 格內有英雄 → 取消出招、停住 1.5 秒朝英雄踩出震波（1 秒後命中，跟著怪物位置）。 */
  "mirage.pulverization"(world, e, p) {
    if (!heroWithin(world, e, p.searchRange)) return;
    const at = predictHero(world, p.stomp.delay, predictionStrength(world.mirage.rng, world));
    const dir = angleTo(e.x, e.y, at.x, at.y);
    (e.interrupt ?? interruptEnemy)(world, e); // e.interrupt＝這隻敵人自己包過的版本（區域包會多取消計時器）
    e.dir = dir;
    startAction(world, e, "mirageStomp", [{ name: "windup", seconds: p.stomp.delay + 0.5 }]);
    spawnArea(world, {
      source: e, shape: { kind: "rect", x: e.x, y: e.y, dir, offset: p.stomp.length / 2, length: p.stomp.length, width: p.stomp.width },
      delay: p.stomp.delay, follow: true, damage: enemyDamage(e, p.stomp.ad, "ad"), type: "physical", style: "mirage",
      tags: { skill: "mirage.pulverization", unblockable: true },
    });
    emit(world, "mirage.stomp", { entityId: e.id, dir, seconds: p.stomp.delay });
  },
};

/** 聖庇：每 0.45 秒讓 5.5 格內的其他怪物（不含首領、小頭目、其他聖庇）得到 1 秒庇護（有就刷新）；最多 8 隻。 */
function sanctify(world, e, p) {
  if (world.enemyClock < e.mirage.nextSearch) return;
  e.mirage.nextSearch = world.enemyClock + ticks(p.searchInterval);
  const S = MIRAGE_STATUS.protected;
  let children = world.entities.filter((x) => x.alive && x.statuses?.mirageProtected?.sourceId === e.id).length;
  for (const t of world.entities) {
    if (t === e || !t.alive || t.type !== "enemy" || t.boss || t.miniBoss || t.spawning || t.mirage?.id === "mirage.sanctification") continue;
    if (dist(e.x, e.y, t.x, t.y) - t.r > p.leashDist) continue;
    const cur = t.statuses.mirageProtected;
    if (cur) { cur.until = world.tick + ticks(S.duration); continue; }
    if (children >= S.maxChildren) continue;
    children++;
    t.statuses.mirageProtected = { until: world.tick + ticks(S.duration), sourceId: e.id, amount: 0, dps: 0 };
    emit(world, "status", { targetId: t.id, status: "mirageProtected", on: true });
    emit(world, "mirage.protect", { entityId: t.id, sourceId: e.id });
  }
}

function removeProtected(world, t) {
  delete t.statuses.mirageProtected;
  emit(world, "status", { targetId: t.id, status: "mirageProtected", on: false });
}

/** 施放者的幻膚破了：它給的庇護全部解除（規格 DestroyOnDestroy(parentActor)）。 */
function releaseProtected(world, sourceId) {
  for (const t of world.entities) if (t.alive && t.statuses?.mirageProtected?.sourceId === sourceId) removeProtected(world, t);
}

/** combat.js：庇護中的怪物免疫傷害（規格 ProtectedEffect＝damage immunity）；每 0.3 秒發一次特效事件。 */
export function mirageProtectedHit(world, target) {
  const s = target.statuses?.mirageProtected;
  if (!s) return false;
  if (world.tick - (s.lastFx ?? -999) >= ticks(0.3)) { s.lastFx = world.tick; emit(world, "mirage.protectedHit", { entityId: target.id, sourceId: s.sourceId, x: target.x, y: target.y }); }
  return true;
}

// ---------- 怪物打到英雄 ----------

/** combat.js 在披著幻膚的怪物打到英雄後呼叫（規格 OnDealDamage；燃燒等持續傷害不算）。 */
export function mirageOnHeroHit(world, source, hero, hit) {
  const id = source.mirage?.id;
  if (!id || hero.type !== "hero" || hit.tags?.dot || !hero.alive) return;
  const p = world.content.get(id).params;
  if (id === "mirage.delusion") addDelusional(world, hero, isRangedHero(hero) ? MIRAGE_STATUS.delusional.rangedStack : MIRAGE_STATUS.delusional.meleeStack);
  else if (id === "mirage.oblivion") {
    applyStatus(world, hero, "silenced", { duration: p.silenceDuration }); // 已經有就刷新時間
    emit(world, "mirage.silenced", { x: hero.x, y: hero.y, seconds: p.silenceDuration });
  } else if (id === "mirage.oppression") {
    if (world.tick - source.mirage.lastStun <= ticks(p.stunCooldownTime)) return;
    source.mirage.lastStun = world.tick;
    applyStatus(world, hero, "stun", { duration: p.stunDuration, source });
    emit(world, "mirage.heroStun", { x: hero.x, y: hero.y, seconds: p.stunDuration });
  } else if (id === "mirage.pulverization") {
    const last = (hero.mirageHits ??= { knock: -Infinity, shield: -Infinity });
    if (!hero.unstoppable && !hero.airborne && world.tick - last.knock > ticks(p.knockback.cooldown)) {
      last.knock = world.tick;
      hero.knock = { dir: angleTo(source.x, source.y, hero.x, hero.y), remaining: p.knockback.distance, speed: p.knockback.distance / p.knockback.duration };
    }
    const shield = hero.shields.reduce((s, x) => s + x.amount, 0);
    if (shield > 0.5 && world.tick - last.shield > ticks(p.breakShieldStun + 0.25)) {
      last.shield = world.tick;
      hero.shields = []; // 規格：對護盾造成超大傷害（只打護盾）＝整個打碎
      applyStatus(world, hero, "stun", { duration: p.breakShieldStun, source });
      emit(world, "mirage.shieldBreak", { x: hero.x, y: hero.y, amount: Math.round(shield) });
    }
  }
}

/** 假設：普攻是遠程射擊（rangedBasic）的角色＝遠程英雄（規格 IsMeleeHero）。 */
export const isRangedHero = (hero) => hero.skills?.basic?.def.behavior === "rangedBasic";

// ---------- 迷惘（英雄身上） ----------

const delusionSeconds = (stacks) => MIRAGE_STATUS.delusional.duration.base + MIRAGE_STATUS.delusional.duration.perStack * stacks;

/**
 * 迷惘（Se_MirageSkin_Delusion_Delusional）：已有就加層（上限 90）並重設時間，沒有就新建（清明之星可以擋下「新建」）。
 * 效果：受到的治療 −層數%（delusionHealFactor），畫面邊緣泛粉紅（render/mirage_fx.js）。
 */
export function addDelusional(world, hero, amount) {
  const S = MIRAGE_STATUS.delusional;
  const cur = hero.statuses.delusional;
  if (cur) {
    cur.stacks = Math.min(S.maxStack, cur.stacks + amount);
    cur.until = world.tick + ticks(delusionSeconds(cur.stacks));
    emit(world, "mirage.delusional", { x: hero.x, y: hero.y, stacks: cur.stacks, first: false });
    return cur;
  }
  if (ignoreDelusion(world, hero)) {
    emit(world, "mirage.delusionIgnored", { x: hero.x, y: hero.y });
    return null;
  }
  const stacks = Math.min(S.maxStack, amount);
  hero.statuses.delusional = { until: world.tick + ticks(delusionSeconds(stacks)), stacks, amount: 0, dps: 0 };
  emit(world, "status", { targetId: hero.id, status: "delusional", on: true, stacks });
  emit(world, "mirage.delusional", { x: hero.x, y: hero.y, stacks, first: true });
  return hero.statuses.delusional;
}

/**
 * 清明之星（Se_Star_L_IgnoreDelusion）：hero.ignoreDelusion＝{ cooldown(秒), ready, last, protectUntil }（stars_more.js 的處理器建立）。
 * 準備好時擋下一次新的迷惘，之後 0.55 秒內的也擋；冷卻從最後一次擋下起算。
 */
function ignoreDelusion(world, hero) {
  const g = hero.ignoreDelusion;
  if (!g) return false;
  if (!g.ready && world.tick - g.last > ticks(g.cooldown)) g.ready = true;
  if (world.tick < g.protectUntil) { g.last = world.tick; return true; }
  if (!g.ready) return false;
  g.ready = false;
  g.last = world.tick;
  g.protectUntil = world.tick + ticks(MIRAGE_STATUS.ignoreDelusionGrace);
  return true;
}

/** combat.js heal：迷惘時治療 ×(1 − 層數/100)；每 0.35 秒提示一次「治療被削弱」。 */
export function delusionHealFactor(world, target) {
  const d = target.statuses?.delusional;
  if (!d) return 1;
  if (world.tick - (d.lastText ?? -999) >= ticks(MIRAGE_STATUS.delusional.healTextCooldown)) {
    d.lastText = world.tick;
    emit(world, "mirage.healReduced", { x: target.x, y: target.y, stacks: d.stacks });
  }
  return Math.max(0, 1 - d.stacks / 100);
}
