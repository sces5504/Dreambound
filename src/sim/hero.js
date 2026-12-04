// 英雄：由「角色＋配裝（四個技能槽＋精華）＋目前生命」建出，每 tick 把輸入命令變成移動、普攻、迴避與招式。
// 技能槽（規格 docs/spec/SKILL_SYSTEM.md）：
//   basic（普攻，固定）、movement（迴避，固定）、identity（被動，固定）、q／w／e／r（可替換的主動技能）。
// 招式本身的行為在 sim/skills/；精華怎麼改技能在 sim/essences.js。
//
// 命令格式（每 tick 一份）：
//   { mx, my: 移動方向 -1..1, ax, ay: 瞄準的世界座標, attack: 按住普攻, q, w, e, r, dodge, interact, dismantle: 這 tick 是否按下 }
//   預設按鍵：右鍵＝q、Q＝w、E＝e、R＝r（規格觀察到的一組，可改）。

import { addEntity, emit, ticks, DT } from "./world.js";
import { seatHero, pushFocus, popFocus } from "./heroes.js";
import { moveEntity } from "./world.js";
import { angleTo, clamp } from "./geometry.js";
import { SKILL_HANDLERS } from "./skills/index.js";
import { applyEssences, gemMaxHpMultiplier } from "./essences.js";
import { statAtLevel } from "./progression.js";
import { applyStars } from "./stars.js";
import { applyRoomModsToHero } from "./room_mods.js";
import { slowFactor } from "./statuses.js";
import { tickCharges, skillReady } from "./skills/skill_common.js";
import { initUltimate } from "./ultimate_charge.js"; // 終極技戰鬥充能（跨房保存）
import { slotLocked } from "./curses.js"; // 詛咒的技能封鎖

const BUFFER_TICKS = 12; // 按鍵緩衝 0.2 秒：忙碌時按下的技能，空出來會自動放出
export const ACTIVE_SLOTS = ["q", "w", "e", "r"];
const PRESS_KEYS = ["q", "w", "e", "r", "dodge", "interact", "dismantle", "attack"];

/** 建立一個技能實例（掛在英雄的某個槽）。 */
function makeSkill(world, slot, skillId, level = 1, uid = 0) {
  const def = world.content.get(skillId);
  const p = structuredClone(def.params);
  return {
    id: skillId, uid, def, params: p, slot, level, state: {},
    cooldownUntil: 0, cooldownTotal: 1,
    maxCharges: p.charges ?? 1, charges: p.charges ?? 1, rechargeAt: 0, refillAll: def.behavior === "frostFan",
    haste: 0, hitMods: [], onCast: [], onSkillHit: [],
    ultimate: def.skillType === "ultimate", // 終極技：靠戰鬥充能（src/sim/ultimate_charge.js）；星座可改（stars_more_skill.js skillType）
  };
}

/**
 * @param {object} setup { heroId, equipment, hp, level?, exp?, stars? }
 *   equipment = { slots: { q,w,e,r: {uid,id,level}|null }, gems: { q:[gem|null×3], ... }, identity, movement? }
 */
export function createHero(world, setup) {
  const def = world.content.get(setup.heroId);
  const level = Math.max(1, setup.level ?? 1);
  const base = statAtLevel(def.params, def.growth, level); // 等級成長（規格），見 progression.js
  const spawn = world.room.heroSpawn;
  const eq = setup.equipment;
  const hero = addEntity(world, {
    type: "hero", team: "hero", contentId: def.id, body: true, hittable: true,
    x: spawn.x, y: spawn.y, r: base.radius, mass: 1,
    dir: -Math.PI / 2, // 面向北方（房間內側）
    hp: 0, maxHp: base.maxHp, baseMaxHp: base.maxHp, armor: base.armor,
    stats: {
      maxHp: base.maxHp, attackDamage: base.attackDamage, abilityPower: base.abilityPower, armor: base.armor,
      critChance: base.critChance, critMultiplier: base.critMultiplier, moveSpeed: base.moveSpeed, attackSpeed: base.attackSpeed,
    },
    statuses: {}, shields: [], buffs: [], permanentMoveBonus: 0,
    invulnUntil: 0, uncollidableUntil: 0, dodgeInvuln: false, hurtTick: -999, cameraInvulnFrom: 0, cameraInvulnUntil: 0, // 首領推鏡拉走鏡頭時的無敵區間（src/sim/cutscene.js）
    input: { mx: 0, my: 0, ax: spawn.x, ay: spawn.y - 3, attack: false },
    buffer: Object.fromEntries(PRESS_KEYS.map((k) => [k, -999])),
    action: null, // 目前動作：{ kind, slot, ... }，null = 自由
    forcedCrits: 0,
    // 被動與技能掛的觸發點：onBasic＝普攻開始、onBasicFire＝射出普攻彈、onBasicHit＝普攻命中、onDisplace＝任何位移／瞬移
    hooks: { onHit: [], onCrit: [], onKill: [], onDodge: [], onPerfectDodge: [], onCast: [], onBasic: [], onBasicFire: [], onBasicHit: [], onDisplace: [], onLevelUp: [], onAttackEffect: [] },
    globalHitMods: [],
    skills: {}, // slot → 技能實例
    combo: { index: 0, lastSwingTick: -999 },
    hasteUntil: 0, haste: 0,
    level, exp: setup.exp ?? 0,
  });
  hero.currentMoveMultiplier = (w) => currentMoveSpeed(w, hero) / hero.stats.moveSpeed;

  // 固定槽：普攻、迴避、被動
  hero.skills.basic = makeSkill(world, "basic", def.refs.basicAttack);
  hero.skills.movement = makeSkill(world, "movement", eq.movement ?? def.refs.movement);
  if (eq.identity) hero.skills.identity = makeSkill(world, "identity", eq.identity, eq.identityLevel ?? 1); // 被動也有等級（規格：Identity 是一般記憶，升級之井可升；equipment.identityLevel，沒有＝1）
  // 可替換槽
  for (const slot of ACTIVE_SLOTS) {
    const s = eq.slots?.[slot];
    if (s) hero.skills[slot] = makeSkill(world, slot, s.id, s.level ?? 1, s.uid ?? 0);
    // 跨房保留的技能狀態（技能資料 persistKeys，例：屠刃的肉增傷、金爆的倍率）：從 run.itemState 帶回（session 會寫回）
    // 星座也能讓技能保留狀態（skill.params.persistKeys，例：「宿印」的墨釘增幅）：存檔裡有這個 uid 的紀錄就照存的鍵帶回
    const keys = hero.skills[slot]?.def.persistKeys ?? (s && setup.itemState?.[s.uid] ? Object.keys(setup.itemState[s.uid]) : null);
    if (keys && setup.itemState?.[s.uid]) for (const k of keys) if (setup.itemState[s.uid][k] !== undefined) hero.skills[slot].state[k] = setup.itemState[s.uid][k];
  }

  setup.inheritSkillState?.(hero.skills); // 房內重建：先把舊英雄的技能狀態物件接過來（rebuildHero），下面的星座／精華／init 才會抓到同一個物件

  // 精華（改技能參數、掛命中修正與施放觸發）
  // 星座（局外成長）先套，再套精華
  // 永久屬性（獵首牙等精華的 run 層累積，src/run/run_events.js）
  for (const [stat, v] of Object.entries(setup.permStats ?? {})) if (stat in hero.stats) hero.stats[stat] += v;
  applyStars(world, hero, setup.stars, setup.starState); // starState：星座跨房狀態（run.starState，依星 id）
  applyRoomModsToHero(world, hero, setup); // 房間修飾器（加速時空…、小魂）
  applyEssences(world, hero, eq, setup.gemState); // gemState：精華跨房狀態（run.gemState，依 uid）
  hero.stats.maxHp *= gemMaxHpMultiplier(world.content, eq, setup.runFx?.curses); // 引路針的詛咒、金屬晶（run.js heroMaxHp 用同一個函式）
  if (setup.healRaw !== undefined && setup.healRaw !== 1) hero.healAmp = (hero.healAmp ?? 1) * setup.healRaw; // 難度的受治療倍率（規格 healRawMultiplier：夢魘 ×0.55，src/run/difficulty.js）

  // 招式初始化（例如迴避充能數）
  for (const [slot, skill] of Object.entries(hero.skills)) SKILL_HANDLERS[skill.def.behavior].init?.(world, hero, skill, slot);
  for (const skill of Object.values(hero.skills)) initUltimate(world, hero, skill); // 終極技：跨房的充能進度（run.itemState）

  hero.maxHp = Math.round(hero.stats.maxHp);
  hero.armor = hero.stats.armor;
  hero.hp = clamp(setup.hp ?? hero.maxHp, 1, hero.maxHp);
  emit(world, "hero.spawn", { heroId: hero.id, x: hero.x, y: hero.y });
  return hero;
}

/**
 * 換技能或精華後，在房間裡原地重建英雄（保留位置、生命、護盾、狀態與各技能冷卻）。
 */
export function rebuildHero(world, setup, old = world.hero) {
  pushFocus(world, old); // 建立新英雄的過程中 world.hero＝舊的那位（星座等會讀舊值，例：保留冷卻）
  const gemState = old.gemState ? { ...(setup.gemState ?? {}), ...old.gemState } : setup.gemState; // 精華狀態跟著 uid 走（房內的最新值優先）
  const starState = old.starState ? { ...(setup.starState ?? {}), ...old.starState } : setup.starState; // 星座狀態（房內的最新值優先）
  // 冷卻、充能與技能狀態跟著「技能」走（可替換槽用 uid 對應；固定槽用槽＋ID），交換 Q↔R 不會重置冷卻
  const oldByUid = new Map(Object.values(old.skills).filter((sk) => sk.uid).map((sk) => [sk.uid, sk]));
  const prevOf = (slot, sk) => (sk.uid ? oldByUid.get(sk.uid) : old.skills[slot]?.id === sk.id ? old.skills[slot] : null) ?? null;
  // 技能狀態要用「同一個物件」接過來，而且要在 init 之前：init（與星座、精華）會把 skill.state 抓進閉包，
  // 事後才換物件的話，閉包寫的是沒人看的舊物件——換一次配裝後，緋印不再上流血、亡者四重奏不再引爆、星聚的攻擊加成不再生效…（2026-12-02 稽核）。
  // init 自己設的初始值之後再用重建前的值蓋回去（跟原本「整個沿用舊狀態」的結果一樣）。
  const carried = [];
  const inheritSkillState = (skills) => {
    for (const [slot, sk] of Object.entries(skills)) {
      const prev = prevOf(slot, sk);
      if (!prev) continue;
      carried.push([sk, { ...prev.state }]);
      sk.state = prev.state;
    }
  };
  const hero = createHero(world, { ...setup, gemState, starState, hp: old.hp, level: old.level, exp: old.exp, inheritSkillState });
  for (const [sk, before] of carried) Object.assign(sk.state, before);
  // 同一個實體 id：敵人的目標、追蹤投射物、計時器都繼續指向英雄
  world.entities = world.entities.filter((e) => e !== hero && e !== old);
  hero.id = old.id;
  world.entities.push(hero);
  Object.assign(hero, {
    x: old.x, y: old.y, dir: old.dir, shields: old.shields, statuses: old.statuses, invulnUntil: old.invulnUntil, hurtTick: old.hurtTick, cameraInvulnFrom: old.cameraInvulnFrom ?? 0, cameraInvulnUntil: old.cameraInvulnUntil ?? 0,
    buffs: old.buffs, hasteUntil: old.hasteUntil, haste: old.haste, forcedCrits: old.forcedCrits, bleedEmpowerUntil: old.bleedEmpowerUntil,
    combo: old.combo, regenTicks: old.regenTicks, input: old.input, buffer: old.buffer, moving: old.moving, lastMoveDir: old.lastMoveDir, lastMoveTick: old.lastMoveTick,
    oneShot: old.oneShot, // 單次致命傷害保護的狀態（這個房間用掉了沒；src/sim/one_shot_protection.js）
    mirageHits: old.mirageHits, // 幻膚・碎岳的擊退／碎盾冷卻（src/sim/mirage_skin.js）
  });
  if (old.lateEntry) hero.lateEntry = true; // 多人：還在走進戰鬥區段的路上（src/sim/room_sections.js）
  for (const [slot, sk] of Object.entries(hero.skills)) {
    const prev = prevOf(slot, sk);
    if (!prev) continue;
    Object.assign(sk, {
      cooldownUntil: prev.cooldownUntil, cooldownTotal: prev.cooldownTotal, rechargeAt: prev.rechargeAt,
      charges: Math.min(prev.charges, sk.maxCharges),
    });
  }
  old.alive = false;
  popFocus(world);
  seatHero(world, hero, old); // 換掉座位上的物件（焦點如果是舊的也一起換）
  emit(world, "hero.rebuild", { heroId: hero.id });
  return hero;
}

/** 這個按鍵最近 0.2 秒內有沒有按（含緩衝），有的話消耗掉。 */
export function consumePress(world, hero, key) {
  if (world.tick - hero.buffer[key] <= BUFFER_TICKS) {
    hero.buffer[key] = -999;
    return true;
  }
  return false;
}

export function aimAngle(hero) {
  return angleTo(hero.x, hero.y, hero.input.ax, hero.input.ay);
}

const buffTotal = (world, hero, stat) => {
  let total = 0;
  for (const b of hero.buffs) {
    if (b.stat !== stat || b.until <= world.tick) continue;
    total += b.decay ? b.amount * ((b.until - world.tick) / Math.max(1, b.until - b.start)) : b.amount;
  }
  return total;
};

/** 目前移速（含冰緩、加速類效果；規格「速度 +N」＝ +N%）。 */
export function currentMoveSpeed(world, hero) {
  let bonus = hero.permanentMoveBonus + buffTotal(world, hero, "moveSpeed");
  if (hero.hasteUntil > world.tick) bonus += hero.haste;
  return hero.stats.moveSpeed * (1 + bonus) * slowFactor(hero);
}

/** 目前攻速倍率（規格：Haste/100 加到攻速；寒冷 −25%）。 */
export function currentAttackSpeed(world, hero) {
  let s = hero.stats.attackSpeed + buffTotal(world, hero, "attackSpeed") + (hero.attackHaste ?? 0);
  if (hero.statuses.el_cold && !hero.coldSlowImmune) s *= 1 - 0.25 * 0.6; // coldSlowImmune：星座「寒中自在」
  if (hero.statuses.cripple) s *= 1 - hero.statuses.cripple.amount; // 攻速降低（詛咒「痛滯」，src/sim/curses.js）
  // 攻速上限（鉚影「鋒勢」：超過的部分另外轉成攻擊力）
  if (hero.attackSpeedCap) { hero.attackSpeedExcess = Math.max(0, s - hero.attackSpeedCap); s = Math.min(s, hero.attackSpeedCap); }
  s += hero.uncappedHaste ?? 0; // 上限之後才加的攻速（規格：斷潮架式優先序 11，在鋒勢轉換之後）
  return s;
}

const NOCD_SLOTS = new Set(["q", "w", "e", "r"]);

export function updateHero(world, hero, command, dt) {
  if (command) for (const key of PRESS_KEYS) if (command[key]) hero.buffer[key] = world.tick;
  if (hero.buffs.length && world.tick % 60 === 0) hero.buffs = hero.buffs.filter((b) => b.until > world.tick);
  const input = hero.input;
  const stunned = !!hero.statuses.stun;
  const silenced = !!hero.statuses.silenced; // 幻膚・忘語的封語：Q/W/E/R 不能施放（普攻、迴避可以；src/sim/mirage_skin.js）
  const castLocked = !!hero.castLock; // 全能力施放鎖（普攻、迴避、Q/W/E/R 都不行，走路與互動可以；三誓斷界者的終局 src/sim/batches/zone_special_primus_ending.js）

  // 每個招式的被動更新（冷卻、充能、被動掃描）
  for (const [slot, skill] of Object.entries(hero.skills)) {
    tickCharges(world, skill);
    if (world.devNoCd && NOCD_SLOTS.has(slot)) { // 測試控制台 nocd：記憶（Q/W/E/R）冷卻歸零、充能補滿
      if (skill.cooldownUntil > world.tick) skill.cooldownUntil = world.tick;
      if (skill.maxCharges > 1) { skill.charges = skill.maxCharges; skill.rechargeAt = 0; }
    }
    SKILL_HANDLERS[skill.def.behavior].tick?.(world, hero, skill, slot, dt);
  }

  // 進行中的動作（揮刀、迴避、衝刺、格擋…）
  if (hero.action) {
    // 動作可自帶處理器（例如架式替換的普攻）；否則用動作所屬技能的處理器
    const handler = hero.action.handler ?? SKILL_HANDLERS[hero.skills[hero.action.slot]?.def.behavior];
    // 迴避可以取消普攻（讓操作更跟手）
    if (hero.action.cancelableByDodge && !stunned && !castLocked && !slotLocked(world, "movement", hero) && world.tick - hero.buffer.dodge <= BUFFER_TICKS) {
      if (SKILL_HANDLERS.dodgeDash.canUse(world, hero, hero.skills.movement)) hero.action = null;
    }
    // 普攻判定之後，可以直接接技能
    if (hero.action?.kind === "swing" && hero.action.hit && !stunned && !silenced && !castLocked) {
      for (const slot of ACTIVE_SLOTS) {
        const skill = hero.skills[slot];
        if (skill && world.tick - hero.buffer[slot] <= BUFFER_TICKS && !slotLocked(world, slot, hero) && SKILL_HANDLERS[skill.def.behavior].canUse(world, hero, skill)) { hero.action = null; break; }
      }
    }
    if (hero.action) {
      if (handler) handler.step(world, hero, hero.skills[hero.action.slot], dt);
      else hero.action = null; // 動作所屬技能被換掉了
      if (hero.action && !hero.action.allowMove) return;
    }
  }
  if (stunned) return;

  // 自由狀態：依優先順序處理輸入：迴避 > R > E > W > Q > 普攻 > 互動
  if (!hero.action) {
    const tryUse = (slot, key) => {
      const skill = hero.skills[slot];
      if (!skill || (silenced && slot !== "movement")) return false;
      if (slotLocked(world, slot, hero)) return false; // 詛咒封住的槽（淡憶、靜夜、僵夢病；src/sim/curses.js）
      if (hero.stanceSkillLock?.until > world.tick && ACTIVE_SLOTS.includes(slot) && slot !== hero.stanceSkillLock.except) return false; // 架式鎖住主要技能（冰拳架式，規格 CETUS_R）
      const handler = SKILL_HANDLERS[skill.def.behavior];
      if (world.tick - hero.buffer[key] > BUFFER_TICKS) return false;
      // 再按（迴刃停止、霜牙第二段…）
      if (handler.recast && skill.state.recastUntil > world.tick) { hero.buffer[key] = -999; handler.recast(world, hero, skill); return true; }
      if (!handler.canUse(world, hero, skill)) return false;
      hero.buffer[key] = -999;
      handler.use(world, hero, skill, slot);
      return true;
    };
    const wantsAttack = input.attack || world.tick - hero.buffer.attack <= BUFFER_TICKS; // 點一下也算（緩衝 0.2 秒）
    const used = !castLocked && (tryUse("movement", "dodge") || ["r", "e", "w", "q"].some((slot) => tryUse(slot, slot)));
    if (!used && wantsAttack && !castLocked) {
      const basic = hero.skills.basic;
      // 架式／被動可暫時替換普攻（冰拳架式、風痕）：hero.basicOverride = { until, handler }
      const override = hero.basicOverride && hero.basicOverride.until > world.tick ? hero.basicOverride.handler : null;
      const handler = override ?? SKILL_HANDLERS[basic.def.behavior];
      if (handler.canUse(world, hero, basic)) {
        hero.buffer.attack = -999;
        handler.use(world, hero, basic, "basic");
        if (override && hero.action) hero.action.handler = override;
      }
    }
    if (consumePress(world, hero, "interact")) world.flags.interactRequested = hero.interactRequested = true; // hero.*：多人時 session 看是誰按的
    if (consumePress(world, hero, "dismantle")) world.flags.dismantleRequested = hero.dismantleRequested = true;
  } else if (hero.action.allowMove && !silenced) {
    // 動作進行中（可移動的招式）也能按再按鍵——只限「這個動作自己的技能」或普攻中。
    // 別的技能的動作進行中不行：再按的處理器會直接換掉 hero.action，那個動作收尾時要還的護甲、不可阻擋、隱身就永遠留在身上
    // （例：霜牙第二段打斷鑄擲蓄力 → 護甲 +20 留一整間房；2026-12-02 稽核）。按鍵留在緩衝裡，動作結束後照一般流程處理。
    const own = hero.action.slot;
    for (const slot of ACTIVE_SLOTS) {
      if (own !== slot && own !== "basic") continue;
      const skill = hero.skills[slot];
      const handler = skill && SKILL_HANDLERS[skill.def.behavior];
      if (!handler?.recast || !(skill.state.recastUntil > world.tick) || world.tick - hero.buffer[slot] > BUFFER_TICKS) continue;
      if (slotLocked(world, slot, hero) || (hero.stanceSkillLock?.until > world.tick && slot !== hero.stanceSkillLock.except)) continue; // 跟一般施放同樣的封鎖
      hero.buffer[slot] = -999;
      handler.recast(world, hero, skill);
    }
  }

  // 移動（使用者要求：普攻與招式都不影響移動）
  if (!hero.action || hero.action.allowMove) {
    let mx = input.mx, my = input.my;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const speed = currentMoveSpeed(world, hero);
    if (len > 0.01) {
      moveEntity(world, hero, mx * speed * dt, my * speed * dt);
      hero.moving = true;
      hero.lastMoveDir = Math.atan2(my, mx);
      hero.lastMoveTick = world.tick;
    } else {
      hero.moving = false;
    }
    if (!hero.action) hero.dir = aimAngle(hero);
  }

  // 走出出口
  const exit = world.room.exitTrigger;
  if (world.flags.exitOpen && !world.flags.exitLocked && hero.x > exit.x && hero.x < exit.x + exit.w && hero.y < exit.y + exit.h) {
    world.flags.exitReached = true;
  }
}

export { DT, skillReady };
