// 模擬處理器批次「roommods_more」：其餘房間修飾器的房內效果（roomMods，格式同 src/sim/room_mods.js 的 ROOM_MOD_HANDLERS），
// 以及「跨房的局內效果」applyRunEffects（混沌祭壇的屬性、憎恨祭壇的詛咒），由 src/run/session.js 在建英雄後呼叫。
// 規格：behavior/csharp/RoomMod_*.cs、Se_RoomMod_*.cs、Se_PureDream*.cs、Se_DistantMemories.cs、Mon_Special_AmbushSpawner.cs、Se_Curse_*.cs。
// 道具、獎勵與互動在 src/run/run.js（roomMods 段）與 session.js；數值在 src/content/batches/roommods_more.js。
// 注意循環 import：這個檔案只在函式裡使用 import 進來的東西（world.js → room_mods.js → batches → 這裡）。

import { addEntity, emit, ticks, schedule, moveEntity, DT } from "../world.js";
import { nextFloat, int, range } from "../rng.js";
import { dist } from "../geometry.js";
import { dealDamage } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { createEnemy } from "../enemies/common.js";
import { rollMirageSkin } from "../mirage_skin.js";
import { ENEMY_AI, updateEnemy } from "../enemies/index.js";
import { CURSES } from "../../content/batches/roommods_more.js";

const ACTIVE = ["q", "w", "e", "r"];
const ELEMENTS = ["fire", "cold", "light", "dark"]; // 規格 ElementalType 順序
const INVERT = { fire: "cold", cold: "fire", light: "dark", dark: "light" };
const fresh = (world) => world.encounter.kind !== "none"; // 已清的房間（重新整理後）不再擺道具、不再刷東西

/** 不會動的敵方實體（夢魘之石、伏擊召喚陣、夢之雕像）：AI 什麼都不做，機器人與技能會把它當目標。 */
function ensureInertAI() {
  ENEMY_AI.modInert ??= { think: () => false, act: () => {} };
}

/** 房間內隨機可走的位置（推出障礙物）。 */
function randomSpot(world, { minHero = 0, margin = 2, r = 0.6 } = {}) {
  const room = world.room, h = world.hero ?? { x: room.heroSpawn.x, y: room.heroSpawn.y };
  let p = null;
  for (let i = 0; i < 12; i++) {
    p = { x: range(world.rng, margin, room.w - margin), y: range(world.rng, margin, room.h - margin), r };
    moveEntity(world, p, 0, 0);
    if (dist(p.x, p.y, h.x, h.y) >= minHero) break;
  }
  return { x: p.x, y: p.y };
}

/** 建一個不會動的敵方實體。look：畫面外觀（draw_world.js drawModLook）。 */
function spawnInert(world, { x, y, r, hp, look, oneDamage = false }) {
  ensureInertAI();
  return addEntity(world, {
    type: "enemy", team: "enemy", contentId: null, behavior: "modInert", look, monsterType: "lesser", noDrops: true,
    x, y, r, mass: 999, body: true, hittable: true, hp, maxHp: hp, armor: 0, oneDamage, unstoppable: true,
    ad: 0, ap: 0, speed: 0, speedBonus: 0, speedBonusUntil: 0, attackSpeed: 1, postScale: 1, params: { cost: 0, radius: r }, moves: {}, mods: {},
    statuses: {}, shields: [], marks: {}, dir: Math.PI / 2, action: null, cooldowns: {}, charges: {}, ai: { nextThink: Infinity },
    spawning: false, spawnUntil: 0, invulnUntil: 0,
  });
}

/** 夢塵／金幣直接入帳（清房時寫回 run；清房後 session 也會同步）。 */
function gainDust(world, amount, x, y) {
  if (amount <= 0) return;
  world.stats.dustGained = (world.stats.dustGained ?? 0) + amount;
  emit(world, "dust.gain", { x, y, amount });
}

/** 讓遭遇停在「不刷波次」的狀態（遙憶、伏擊），結束時改成清房倒數。 */
const holdEncounter = (world) => { world.encounter.state = "hold"; };
function releaseEncounter(world, seconds) {
  world.encounter.state = "clearing";
  world.encounter.clearDelay = ticks(seconds);
}

/** 不給獎勵地移除敵人（規格 Monster.Destroy）：只留死亡特效。 */
function vanish(world, e) {
  if (!e.alive) return;
  e.alive = false;
  emit(world, "death", { targetId: e.id, contentId: e.contentId, x: e.x, y: e.y, team: e.team, boss: false, miniBoss: false, vanish: true });
}

export const ROOMMODS_MORE = {
  // ---- 逆印：所有傷害的元素反轉，無元素的隨機給一種（規格 RoomMod_InversionSigil；元素狀態本身的傷害除外）----
  mod_inversion_sigil: {
    init(world) {
      world.elementFilter = (w, source, hit, element) => {
        if (!source || hit.tags?.dot || hit.tags?.self) return element;
        return element ? INVERT[element] ?? element : ELEMENTS[int(w.rng, 4)];
      };
    },
  },

  // ---- 亂時帷：隨機一個技能冷卻 ×0.15，其餘 ×5（英雄 Q/W/E/R；敵人每個招式）----
  mod_unstable_veil: {
    init(world) { world.veilRoll = nextFloat(world.rng); }, // 在 init 擲（hero() 每次重建都會重跑，不能在那裡擲）
    hero(world, hero, p) {
      const slots = ACTIVE.filter((s) => hero.skills[s]);
      if (!slots.length) return;
      const lucky = slots[Math.floor(world.veilRoll * slots.length)];
      for (const s of slots) {
        const sk = hero.skills[s], k = s === lucky ? p.good : p.bad, L = ((sk.level ?? 1) - 1) * 6;
        // 冷卻倍率 1/(1+(L+haste)/100) 乘 k：換算成等效急速（之後精華再加的急速照常疊加，假設）
        sk.haste = (100 + L + (sk.haste ?? 0)) / k - 100 - L;
        sk.veil = s === lucky ? "good" : "bad";
      }
    },
    tick(world, def) {
      const p = def.params;
      for (const e of world.entities) {
        if (!e.alive || e.type !== "enemy" || !e.cooldowns || e.behavior === "modInert") continue;
        if (!e.veil) {
          const moves = Object.keys(e.moves ?? {});
          e.veil = { lucky: moves.length ? moves[int(world.rng, moves.length)] : null, seen: {} };
        }
        // 敵人的招式冷卻寫在 e.cooldowns[招式]＝敵方時鐘到期值：新設的值把剩餘時間乘倍率
        for (const [k, v] of Object.entries(e.cooldowns)) {
          if (e.veil.seen[k] === v) continue;
          const left = v - world.enemyClock;
          const nv = left > 0 ? world.enemyClock + Math.round(left * (k === e.veil.lucky ? p.good : p.bad)) : v;
          e.cooldowns[k] = nv; e.veil.seen[k] = nv;
        }
      }
    },
  },

  // ---- 扭曲力場：清房前每 tick 1% 機率把生物扭到 3–5 格外（0.25 秒位移；英雄扭曲中無敵）----
  mod_warping_field: {
    tick(world, def) {
      const p = def.params;
      if (world.flags.cleared) return;
      for (const e of world.entities) {
        if (!e.alive || (e.type !== "hero" && e.type !== "enemy") || e.spawning || e.unstoppable || e.knock || e.behavior === "modInert") continue;
        if (nextFloat(world.rng) > p.chancePerTick) continue;
        const dir = nextFloat(world.rng) * Math.PI * 2, d = range(world.rng, ...p.distance);
        e.knock = { dir, speed: d / p.duration, remaining: d };
        if (e.type === "hero") e.invulnUntil = Math.max(e.invulnUntil ?? 0, world.tick + ticks(p.duration));
        emit(world, "rmm.warp", { id: e.id, x: e.x, y: e.y, dir, d });
      }
    },
  },

  // ---- 星塵遍地：星塵（走過去撿）＋清房前不斷落下的星屑 ----
  mod_stardust_everywhere: {
    init(world, def) {
      const p = def.params;
      world.starfallAt = ticks(range(world.rng, ...p.fallInterval));
      if (!fresh(world)) return;
      for (let i = 0; i < p.crystals; i++) {
        const at = randomSpot(world, { r: 0.4 });
        addEntity(world, { type: "pickup", kind: "stardust", team: "neutral", x: at.x, y: at.y, r: 0.3, amount: p.amount });
      }
    },
    tick(world, def) {
      const p = def.params, h = world.hero;
      if (h.alive) for (const s of world.entities) {
        if (s.type !== "pickup" || s.kind !== "stardust" || !s.alive || dist(s.x, s.y, h.x, h.y) > 0.9 + h.r) continue;
        s.alive = false;
        gainDust(world, Math.round(s.amount * p.dustPerStardust), s.x, s.y);
        emit(world, "rmm.stardust", { x: s.x, y: s.y });
      }
      if (world.flags.cleared || world.tick < world.starfallAt || !h.alive || world.encounter.state === "idle") return;
      world.starfallAt = world.tick + ticks(range(world.rng, ...p.fallInterval));
      const targeted = nextFloat(world.rng) < p.targetedChance;
      const [lo, hi] = targeted ? p.targetedRange : p.nonTargetedRange;
      const a = nextFloat(world.rng) * Math.PI * 2, r = range(world.rng, lo, hi);
      const probe = { x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r, r: 0.3 };
      moveEntity(world, probe, 0, 0);
      const { x, y } = probe, id = -100000 - world.tick;
      emit(world, "telegraph", { areaId: id, shape: { kind: "circle", x, y, r: p.radius }, style: "star", clock: "world", startTick: world.tick, hitTick: world.tick + ticks(p.delay) });
      schedule(world, p.delay, (w) => {
        emit(w, "telegraph.cancel", { areaId: id });
        emit(w, "rmm.starfall", { x, y, r: p.radius });
        for (const e of w.entities) {
          if (!e.alive || (e.type !== "hero" && e.type !== "enemy") || e.behavior === "modInert" || dist(e.x, e.y, x, y) > p.radius + e.r) continue;
          dealDamage(w, { source: null, target: e, base: e.maxHp * p.damageRatio * (e.type === "enemy" ? p.monsterMult : 1), type: "true", tags: { skill: "starfall", unblockable: true }, origin: { x, y } });
        }
      });
    },
  },

  // ---- 純夢：夢塵石、夢之雕像、敵人倒下掉夢塵（敵人加成在 encounters.js 由 params.monster 套用）----
  mod_pure_dream: {
    init(world, def) {
      if (!fresh(world)) return;
      const p = def.params, zone = world.encounter.zoneIndex ?? 0;
      world.dreamWatch = [];
      const stones = p.stones[0] + int(world.rng, p.stones[1] - p.stones[0] + 1);
      for (let i = 0; i < stones; i++) {
        const at = randomSpot(world, { minHero: 4 });
        const s = addEntity(world, { type: "prop", kind: "dreamStone", team: "enemy", hittable: true, body: true, mass: 999, x: at.x, y: at.y, r: 0.55, hp: p.stoneHits, maxHp: p.stoneHits, armor: 0, oneDamage: true, statuses: {}, shields: [], gold: 0, unstoppable: true });
        world.dreamWatch.push({ e: s, dust: p.stoneDust[0] + p.stoneDust[1] * zone });
      }
      world.dreamStatuesPending = true; // 雕像是敵人實體，要等英雄建好（第一個 tick）
    },
    tick(world, def) {
      const p = def.params;
      if (!world.dreamWatch) return;
      if (world.dreamStatuesPending) { world.dreamStatuesPending = false; spawnStatues(world, p); }
      // 新出現的敵人也登記（倒下掉 1–2 夢塵，次級怪 ×0.5）
      for (const e of world.entities) {
        if (e.type !== "enemy" || !e.alive || e.dreamTagged) continue;
        e.dreamTagged = true;
        if (e.statue || e.behavior === "modInert") continue;
        let n = p.deathDust[0] + int(world.rng, p.deathDust[1] - p.deathDust[0] + 1);
        if (e.monsterType === "lesser") n *= p.lesserDust;
        world.dreamWatch.push({ e, dust: n });
      }
      for (const wch of world.dreamWatch) {
        if (wch.paid || wch.e.alive) continue;
        wch.paid = true;
        if (wch.e.vanished) continue;
        const n = Math.floor(wch.dust) + (nextFloat(world.rng) < wch.dust % 1 ? 1 : 0);
        gainDust(world, n, wch.e.x, wch.e.y);
        emit(world, "rmm.dreamBurst", { x: wch.e.x, y: wch.e.y, big: wch.e.type === "prop" || !!wch.e.statue });
      }
    },
  },

  // ---- 遙憶：沒有戰鬥；打不倒的幻影遊蕩，打碎出口旁的夢魘之石才清房（獎勵：腐化的混沌祭壇，run.js）----
  mod_distant_memories: {
    init(world, def) {
      if (!fresh(world)) return;
      const p = def.params, room = world.room;
      holdEncounter(world);
      const sx = room.w / 2 + (nextFloat(world.rng) < 0.5 ? -1 : 1) * range(world.rng, 3, 6), probe = { x: sx, y: Math.min(room.h * 0.3, 6), r: 0.8 };
      moveEntity(world, probe, 0, 0);
      world.dm = { stone: spawnInert(world, { x: probe.x, y: probe.y, r: 0.8, hp: p.stoneHits, look: "nightmareStone", oneDamage: true }), phantoms: [], done: false, pending: true };
    },
    tick(world, def) {
      const dm = world.dm;
      if (!dm) return;
      if (dm.pending) { dm.pending = false; spawnPhantoms(world, def.params); } // 幻影是敵人 AI，要等英雄建好
      const enemyTurn = !(world.slowmo > 0) || world.tick % 3 === 0;
      if (!dm.done && enemyTurn) for (const e of dm.phantoms) if (e.alive) updateEnemy(world, e, DT);
      if (dm.done || dm.stone.alive) return;
      dm.done = true;
      for (const e of dm.phantoms) vanish(world, e);
      world.flags.modRewardAt = { x: dm.stone.x, y: dm.stone.y, kind: "corrupted" };
      emit(world, "rmm.stoneBroken", { x: dm.stone.x, y: dm.stone.y });
      releaseEncounter(world, def.params.delay);
    },
  },

  // ---- 伏擊：伏擊召喚陣每 12 秒召來越來越強的獵手；打碎它就清房（獎勵：混沌祭壇，run.js）----
  mod_ambush: {
    init(world, def) {
      if (!fresh(world)) return;
      const p = def.params, room = world.room;
      holdEncounter(world);
      const probe = { x: room.w / 2 + range(world.rng, -4, 4), y: Math.max(3, room.h * 0.28), r: 1 };
      moveEntity(world, probe, 0, 0);
      const hp = Math.round(p.spawnerHp * (world.encounter.scale?.hp ?? 1));
      world.ambush = { spawner: spawnInert(world, { x: probe.x, y: probe.y, r: 1, hp, look: "ambushSpawner" }), wave: 0, nextAt: ticks(p.firstCast), done: false };
    },
    tick(world, def) {
      const a = world.ambush, p = def.params;
      if (!a) return;
      const sp = a.spawner;
      if (sp.alive && world.hero.alive && world.tick >= a.nextAt) {
        a.nextAt = world.tick + ticks(p.interval);
        const alive = world.entities.filter((e) => e.alive && e.type === "enemy" && e.behavior !== "modInert").length;
        if (alive < p.aliveCap) {
          const wave = a.wave++;
          const count = wave < p.waveCounts.length ? p.waveCounts[wave] : wave > 10 && wave % 10 === 0 ? 2 + int(world.rng, 8) : 1;
          const pool = world.encounter.pool ?? [];
          for (let i = 0; i < count && pool.length; i++) {
            let id = pool[0];
            for (let k = 0; k < 10; k++) { id = pool[int(world.rng, pool.length)]; if (world.content.get(id).monsterType !== "lesser") break; }
            const ang = nextFloat(world.rng) * Math.PI * 2, d = range(world.rng, ...p.spawnDistance);
            const probe = { x: sp.x + Math.cos(ang) * d, y: sp.y + Math.sin(ang) * d, r: 0.6 };
            moveEntity(world, probe, 0, 0);
            emit(world, "rmm.ambushShot", { x: sp.x, y: sp.y, tx: probe.x, ty: probe.y });
            schedule(world, 0.6, (w) => { if (sp.alive) spawnHunter(w, p, id, probe.x, probe.y, wave); });
          }
        }
      }
      if (a.done || sp.alive) return;
      a.done = true;
      for (const e of world.entities) if (e.alive && e.type === "enemy") vanish(world, e);
      world.flags.modRewardAt = { x: sp.x, y: sp.y, kind: "chaos" };
      emit(world, "rmm.spawnerBroken", { x: sp.x, y: sp.y });
      releaseEncounter(world, 0.9);
    },
  },

  // 下列修飾器沒有房內效果：道具與獎勵在 run.js、互動在 session.js、敵人加成在 encounters.js
  mod_stray_memory: {}, mod_fallen_star: {}, mod_challenging_fight: {},
  mod_blessed_guidance: {}, mod_pot_of_greed: {}, mod_spawn_disintegration: {}, mod_hidden_stash: {},
  mod_spawn_destiny: {}, mod_maw_of_doom: {}, mod_spawn_ascension: {}, mod_spawn_hatred: {},
};

/** 純夢的夢之雕像（規格 Se_PureDream_Statue）：從刷怪池抽的敵人，不會動、不可阻擋、生命 −50%、體型 ×1.2–1.3；打碎掉 5–15 夢塵。 */
function spawnStatues(world, p) {
  const pool = world.encounter.pool ?? [];
  const n = pool.length ? p.statues[0] + int(world.rng, p.statues[1] - p.statues[0] + 1) : 0;
  ensureInertAI();
  for (let i = 0; i < n; i++) {
    const at = randomSpot(world, { minHero: 5 });
    const e = createEnemy(world, pool[int(world.rng, pool.length)], at.x, at.y, { scale: world.encounter.scale, spawnTime: 0.05, mirage: false });
    const k = range(world.rng, ...p.statueScale);
    Object.assign(e, { behavior: "modInert", statue: true, unstoppable: true, r: e.r * k, mass: 999, params: { ...e.params, cost: 0 } });
    e.maxHp = e.hp = Math.max(1, Math.round(e.maxHp * (1 + p.statueHp / 100)));
    world.dreamWatch.push({ e, dust: p.statueDust[0] + int(world.rng, p.statueDust[1] - p.statueDust[0] + 1) });
  }
}

/** 遙憶的幻影（規格 Se_DistantMemories）：緩速 50%、不可被選為目標、受保護、無碰撞。 */
function spawnPhantoms(world, p) {
  const pool = world.encounter.pool ?? [], room = world.room;
  const n = pool.length ? Math.max(p.minPhantoms, Math.round((room.w * room.h) / p.spawnDensity)) : 0;
  for (let i = 0; i < n; i++) {
    const at = randomSpot(world, { minHero: 7 });
    const e = createEnemy(world, pool[int(world.rng, pool.length)], at.x, at.y, { scale: world.encounter.scale, spawnTime: 0.05, mirage: false });
    // 本作：不算敵人實體（type "prop" kind "phantom"，機器人與技能都不會選它），AI 由遙憶的 tick 推進
    Object.assign(e, { type: "prop", kind: "phantom", hittable: false, body: false, noDrops: true, speed: e.speed * p.phantomSlow, spawning: false, unstoppable: true });
    world.dm.phantoms.push(e);
  }
}

/** 伏擊召來的獵手：第 w 波的成長（規格 Ai_Mon_Special_AmbushSpawner_Projectile）＋獵人加成（Se_HunterBuff、Hunted 生命／傷害放大）。 */
function spawnHunter(world, p, id, x, y, wave) {
  const L = world.encounter.huntLevel ?? 0;
  const e = createEnemy(world, id, x, y, { scale: world.encounter.scale, spawnTime: 0.1, mirage: false }); // 幻膚等獵人加成算完再擲（下面）
  const hpK = (1 + Math.min(wave * p.perWave.hp * Math.pow(p.perWave.hpGrowth, wave), 100000) / 100) * (1 + p.hunterHp[0] + p.hunterHp[1] * L);
  e.maxHp = e.hp = Math.round(e.maxHp * hpK);
  const dmgK = (1 + (wave * p.perWave.ad) / 100) * (1 + p.hunterDamage[0] + p.hunterDamage[1] * L);
  e.ad *= dmgK; e.ap *= dmgK;
  e.attackSpeed += (wave * p.perWave.attackSpeed + p.hunterBuff.attackSpeed) / 100;
  e.speed *= 1 + (Math.min(wave * p.perWave.moveSpeed, p.perWave.moveSpeedMax) + p.hunterBuff.moveSpeed) / 100;
  e.hunter = true;
  applyStatus(world, e, "stun", { duration: p.daze });
  rollMirageSkin(world, e); // 幻膚（src/sim/mirage_skin.js）：用加成後的生命算護盾
  emit(world, "rmm.hunterArrive", { x, y, id: e.id });
  return e;
}

/**
 * 跨房的局內效果（session 在每次建英雄／重建英雄後呼叫）：
 *   fx.chaos：混沌祭壇與腐化混沌祭壇累積的屬性 { maxHp, ad, ap, attackSpeed(%), haste, armor, critChance, fireAmp, dodgeHaste, dodgeCharge, moveSpeed(%) }
 *   fx.curses：[{ id, strength(1–3) }]（憎恨祭壇）
 * hp：想要的生命（重建前的生命或進房生命），套完最大生命後再夾住。
 */
export function applyRunEffects(world, hero, fx = {}, hp = hero.hp) {
  const c = fx.chaos ?? {}, st = hero.stats;
  if (c.maxHp) st.maxHp += c.maxHp;
  if (c.ad) st.attackDamage += c.ad;
  if (c.ap) st.abilityPower += c.ap;
  if (c.attackSpeed) st.attackSpeed += c.attackSpeed / 100;
  if (c.armor) st.armor += c.armor;
  if (c.critChance) st.critChance += c.critChance;
  if (c.fireAmp) hero.fireAmp = (hero.fireAmp ?? 0) + c.fireAmp;
  if (c.moveSpeed) hero.permanentMoveBonus += c.moveSpeed / 100;
  if (c.haste) for (const s of ACTIVE) if (hero.skills[s]) hero.skills[s].haste = (hero.skills[s].haste ?? 0) + c.haste;
  const mv = hero.skills.movement;
  if (mv && c.dodgeHaste) mv.haste = (mv.haste ?? 0) + c.dodgeHaste;
  if (mv && c.dodgeCharge && mv.maxCharges) { mv.maxCharges += c.dodgeCharge; if (fx.fillCharges) mv.charges = mv.maxCharges; } // 進房時補滿；重建時不補（避免每次提交都退回一次迴避）

  for (const curse of fx.curses ?? []) {
    const def = CURSES[curse.id], i = Math.max(0, Math.min(2, curse.strength - 1));
    if (!def) continue;
    if (curse.id === "brain_fog") {
      st.maxHp *= 1 - def.hp[i] / 100; st.attackDamage *= 1 - def.ad[i] / 100; st.abilityPower *= 1 - def.ap[i] / 100;
      st.attackSpeed -= def.attackSpeed[i] / 100; st.armor *= 1 - def.armor[i] / 100;
    }
    if (curse.id === "lethargy") hero.outgoingAmp = (1 + (hero.outgoingAmp ?? 0)) * (1 - def.dealt[i]) - 1;
    if (curse.id === "hallucinatory") hero.healAmp = (hero.healAmp ?? 1) * (1 - def.healCut[i]);
    const fromEnemy = (hit) => hit.source && hit.source.team !== hero.team;
    if (curse.id === "fragmented_being") (hero.incomingMods ??= []).push((w, h, hit, d) => (fromEnemy(hit) ? d * (1 + def.taken[i]) : d));
    if (curse.id === "fragility") (hero.incomingMods ??= []).push((w, h, hit, d) => (fromEnemy(hit) && h.hp / h.maxHp < def.threshold[i] ? 9999999 : d));
    if (curse.id === "unstable_energy") hero.hooks.onCast.push((w, h, sk) => {
      if (!ACTIVE.includes(sk.slot)) return;
      dealDamage(w, { source: null, target: h, base: h.maxHp * def.selfDamage[i], type: "true", tags: { self: true, skill: "curse" } });
    });
    if (curse.id === "fate_of_greed" || curse.id === "vain_dream") {
      const gold = curse.id === "fate_of_greed", key = gold ? "goldGained" : "dustGained", ratio = (gold ? def.goldLoss : def.dustLoss)[i];
      (hero.incomingMods ??= []).push((w, h, hit, d) => {
        if (!fromEnemy(hit) || d <= 0) return d;
        const cd = (w.curseCd ??= {});
        if (w.tick - (cd[curse.id] ?? -1e9) < ticks(def.cooldown)) return d;
        const have = (gold ? w.loot.gold ?? 0 : w.loot.dust ?? 0) + (w.stats[key] ?? 0);
        let lost = Math.round(have * ratio);
        if (lost <= 0 && have > 0) lost = 1;
        if (lost > 0) { cd[curse.id] = w.tick; w.stats[key] = (w.stats[key] ?? 0) - lost; emit(w, gold ? "rmm.goldLoss" : "rmm.dustLoss", { x: h.x, y: h.y, amount: lost }); }
        return d;
      });
    }
  }
  hero.maxHp = Math.max(1, Math.round(st.maxHp));
  hero.armor = st.armor;
  hero.hp = Math.max(1, Math.min(hero.maxHp, hp ?? hero.maxHp));
  return hero;
}

export default { skills: {}, essences: {}, stars: {}, roomMods: ROOMMODS_MORE };
