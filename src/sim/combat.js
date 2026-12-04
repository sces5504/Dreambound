// 傷害結算：暴擊、護甲、易傷、護盾、無敵、格擋、擊退、打擊停頓、死亡。
// 所有「誰受傷、扣多少、誰死」都在這裡裁決，顯示層只看 hit / death 事件。
// 英雄的被動與獎勵透過 hero.hooks（onHit / onCrit / onKill）接進來。

import { missesUncollidable } from "./uncollidable.js";
import { onMiniBossDeath } from "./miniboss_effects.js";
import { onEnemyKilled } from "./progression.js";
import { breakProp } from "./room_mods.js";
import { emit, ticks } from "./world.js";
import { nextFloat } from "./rng.js";
import { cameraProtected } from "./cutscene.js"; // 首領推鏡拉走鏡頭時的英雄無敵
import { angleTo, wrapAngle } from "./geometry.js";
import { applyStatus, applyElement, elementStacks, castUnstoppable } from "./statuses.js";
import { chargeFromDamage, chargeFromKill } from "./ultimate_charge.js"; // 終極技戰鬥充能（規格 SkillTrigger.ChargeUltimate）
import { checkMirageBreak, mirageOnHeroHit, mirageProtectedHit, delusionHealFactor } from "./mirage_skin.js";
import { limboOnHeroHit } from "./limbo.js"; // 靈薄獄
import { lucidDamageAmp, lucidOnKill } from "./lucid_dreams.js"; // 清醒夢（擁抱凡軀、宿命沼／至暗衝動的擊殺；src/sim/lucid_dreams.js）
import { creditedHero, heroById, pushFocus, popFocus } from "./heroes.js";
import { applyOneShot } from "./one_shot_protection.js"; // 單次致命傷害保護（規格 Se_HeroOneShotProtection）
import { knockOut, reviveAfterBoss } from "./knockout.js"; // 多英雄：這一下算誰的、誰受傷

/**
 * @param {object} world
 * @param {object} hit
 *   source   出手者（可為 null，例如環境）
 *   target   受擊者
 *   base     基礎傷害（已乘過係數）
 *   type     "physical" | "magic" | "true"
 *   canCrit  是否可暴擊；forceCrit 必定暴擊
 *   tags     { basic, heavy, skill, proc }（獎勵與被動依此判斷）
 *   knockback { dist, dir? } 擊退距離（會依質量縮減）
 *   hitstop  打擊停頓（秒）
 *   origin   { x, y } 傷害來源位置（格擋判定與擊退方向用）
 *   procs    是否觸發命中效果（預設 true；連鎖效果自己造成的傷害設 false 避免無限循環）
 * @returns {null | {amount:number, crit:boolean, killed:boolean}}
 */
export function dealDamage(world, hit) {
  // 焦點英雄（world.hero）在結算這一下的期間：英雄這邊出手 → 出手的英雄（他的精華、命中效果、擊殺效果）；
  // 敵人打英雄 → 受傷的那位（他的受傷反應、致命保護）。其他情況維持原本的焦點。
  const { target, source = null } = hit;
  const owner = source && source.team === "hero" ? creditedHero(world, source) : target?.type === "hero" ? (heroById(world, target.id) ?? target) : null;
  if (!owner) return resolveDamage(world, hit);
  pushFocus(world, owner);
  const result = resolveDamage(world, hit);
  popFocus(world);
  return result;
}

function resolveDamage(world, hit) {
  const { target, source = null } = hit;
  if (!target || !target.alive || !target.hittable || target.spawning) return null;
  const origin = hit.origin ?? (source ? { x: source.x, y: source.y } : { x: target.x, y: target.y });

  if (target.type === "hero" && world.cutscene) return null; // 過場演出中英雄不受傷（src/sim/cutscene.js）
  if (cameraProtected(world, target)) return null; // 首領推鏡把鏡頭拉離英雄：鏡頭回來＋0.2 秒前不受傷（cutscene.js cameraCue）
  // 地面的持續傷害（毒霧、熔岩地、吐息…，tags.dot）打在英雄身上：每位英雄 0.3 秒最多吃一跳（所有地面傷害共用）。
  // 使用者指示（2026-12-03）：「改成沒有受擊無敵，但傷害 0.3 秒才會跳一次（也就是傷害不變）」。還沒輪到的那一跳直接不算（沒有任何副作用）。
  // 之後（同日）整個受擊無敵都拿掉了；每個地面來源本來就有自己的跳傷間隔（照規格），這個共用的 0.3 秒是使用者的決定，保留。
  const groundTick = target.type === "hero" && !!hit.tags?.dot && !hit.tags?.statusTick;
  if (groundTick && (target.groundTickUntil ?? 0) > world.tick) return null;
  // 無敵（含迴避中）
  if (target.invulnUntil > world.tick) {
    if (target.type === "hero" && target.dodgeInvuln && target.team !== source?.team) {
      target.onEvade?.(world, target, hit);
    }
    return null;
  }
  // 不可碰撞（迴避、衝刺類位移；規格 UncollidableEffect，src/sim/uncollidable.js）：敵方的碰撞判定選不到它；身上狀態的跳傷害照吃
  if (missesUncollidable(world, target, hit)) {
    if (target.dodgeInvuln) target.onEvade?.(world, target, hit);
    return null;
  }
  // 幻膚・聖庇的庇護：免疫傷害（src/sim/mirage_skin.js）
  if (target.statuses?.mirageProtected && mirageProtectedHit(world, target)) return null;

  // 格擋（迎刃）：來源在正面範圍內就擋下。從天而降的地面範圍攻擊（unblockable）無法格擋，只能迴避。
  if (target.guard && target.guard.until > world.tick && source && source.team !== target.team && !hit.tags?.unblockable) {
    const facing = Math.abs(wrapAngle(angleTo(target.x, target.y, origin.x, origin.y) - target.guard.dir));
    // 規格（迎刃 MIST_LUNGE_PARRY.md）：傷害原點或來源實體任一在正面（點積 > 0）即可格擋（2026-11-30 A 組：加來源位置）
    const srcFacing = target.guard.checkSource ? Math.abs(wrapAngle(angleTo(target.x, target.y, source.x, source.y) - target.guard.dir)) : Infinity;
    if (facing <= target.guard.halfArc || srcFacing < target.guard.halfArc) {
      target.guard.onBlock(world, target, hit);
      return null;
    }
  }

  // 暴擊
  let crit = !!hit.forceCrit;
  const stats = source?.stats;
  if (!crit && source?.forcedCrits > 0 && hit.tags?.basic) {
    source.forcedCrits--;
    crit = true;
  }
  if (!crit && hit.canCrit && stats) crit = nextFloat(world.rng) < stats.critChance;

  // 精華與元素修正（只對英雄的招式）：
  //   slotSkill.hitMods ——鑲在該技能槽的精華（近磐、破曉楔…），回傳 { amp, critFlag, flat }
  //   source.globalHitMods ——角色全域的精華效果
  //   光／暗：目標同元素層數 × 0.05 放大，≥3 層標為暴擊（規格）
  const slotSkill = source?.type === "hero" && hit.tags?.slot ? source.skills[hit.tags.slot] : null;
  let element = slotSkill?.convertElement ?? hit.element ?? null;
  if (world.elementFilter) element = world.elementFilter(world, source, hit, element); // 房間修飾器「逆印」（src/sim/batches/roommods_more.js）
  if (world.lucidFx?.noEnemyElement && source?.team === "enemy") element = null; // 清醒夢「淡星湯」：怪物的傷害不帶元素（規格 dealtDamageProcessor 優先 1000，在最後）
  let amp = 1 + (hit.amp ?? 0), flat = 0, critFlag = !!hit.critFlag, zeroed = false, shieldMul = 1;
  for (const mod of [...(slotSkill?.hitMods ?? []), ...(source?.globalHitMods ?? [])]) {
    const r = mod(world, source, target, hit, element);
    if (!r) continue;
    amp *= 1 + (r.amp ?? 0);
    flat += r.flat ?? 0;
    if (r.critFlag) critFlag = true;
    if (r.shieldAmp) shieldMul *= r.shieldAmp; // 只放大打在護盾上的那部分（星座破盾打擊：規格 ApplyDamageToShieldMultiplier）
    if (r.zero) zeroed = true;
    if (r.element !== undefined) element = r.element; // 精華改寫這一下的元素（逆序法環翻轉、暮光交界普攻轉暗；2026-11-30 F 組）
  }
  if (element === "light" || element === "dark") {
    const stacks = elementStacks(target, element);
    amp *= 1 + stacks * (0.05 + (source?.elementAmp?.[element] ?? 0));
    if (stacks >= 3) critFlag = true;
  }
  let amount = (hit.base + flat) * amp;
  if (source?.outgoingAmp) amount *= 1 + source.outgoingAmp; // 造成傷害加成（靛痕庭首領狂暴 +20%）
  if (world.lucidFx) amount *= lucidDamageAmp(world, source, target); // 清醒夢「擁抱凡軀」：實體打別的實體 ×2
  if (world.blackRain && hit.type !== "true" && !hit.tags?.self) amount *= 1 + (element ? world.blackRain.elementalTaken : world.blackRain.plainTaken); // 黑雨（靛痕庭修飾器）
  // 規格：普攻暴擊 ×2，再 ×(1+暴擊增幅)；精華給的「暴擊旗標」只標記與觸發效果，不再加倍
  if (crit) amount *= stats?.critMultiplier ?? 2;
  if (critFlag) crit = true;

  // 易傷、硬直易傷、護甲
  if (target.statuses?.vulnerable) amount *= 1 + target.statuses.vulnerable.amount;
  if (target.staggerVulnerable && target.staggerUntil > world.tick) amount *= 1 + target.staggerVulnerable;
  // 規格：護甲對物理與魔法都有效（只有純傷害略過）；負護甲會增傷
  const softSkin = !!target.softSkin && !!source && source.team !== target.team; // 詛咒「軟膚」：敵方傷害無視護甲與護盾（src/sim/curses.js）
  if (hit.type !== "true" && !softSkin) amount *= 100 / Math.max(10, 100 + (target.armor ?? 0)); // 分母最少 10（護甲 −90 以下都當 −90＝10 倍）：−100 會除以零（一擊必死），更低會變成負數
  amount = zeroed ? 0 : Math.max(1, Math.round(amount)); // zeroed：修正回傳 zero（三誓斷界者轉換中 ApplyRawMultiplier(0)）＝0 傷害，其他最少 1

  if (target.oneDamage) amount = 1; // 道具（金礦石）：每次命中只扣 1
  // 護盾先吸收
  // hit.shieldAmp：對護盾的倍率（規格黯樁 damageToShieldAmp：有盾時對盾 ×2）；扣盾量 ÷ 倍率＝抵掉的傷害（2026-11-30 A 組新增）
  let absorbed = 0;
  if (target.shields?.length && !softSkin && !hit.ignoreShield) { // ignoreShield：無視護盾的傷害（星座「噬印」落空的代價）
    const sAmp = (hit.shieldAmp ?? 1) * shieldMul;
    let used = 0;
    for (const s of target.shields) {
      const take = Math.min(s.amount, amount * sAmp - used);
      s.amount -= take;
      used += take;
      if (used >= amount * sAmp) break;
    }
    absorbed = used / sAmp;
    target.shields = target.shields.filter((s) => s.amount > 0.5);
  }
  let dealt = amount - absorbed;
  // 受傷修正（星座：定時免傷等）
  for (const mod of target.incomingMods ?? []) dealt = Math.max(0, mod(world, target, hit, dealt));
  target.hp -= dealt;
  const discarded = Math.max(0, -target.hp); // 規格 discardedAmount：打死時超出剩餘生命的部分（息戰露、陰影棲所的治療不算這段）
  applyOneShot(world, target, hit); // 單次致命傷害保護：生命 80% 以上 0.7 秒內被打到 ≤15% → 留 15%（每房一次）
  // 致命保護（星座）
  if (target.hp <= 0 && target.onFatal?.(world, target)) target.hp = Math.max(1, target.hp); // onFatal 可以自己設生命（不屈之星：25%），沒設就留 1
  if (target.hp < 1 && target.type === "hero" && world.devGod) target.hp = 1; // 測試控制台 god：鎖一滴血
  if (target.mirage && absorbed > 0 && target.hp > 0) checkMirageBreak(world, target, hit.dir ?? angleTo(origin.x, origin.y, target.x, target.y)); // 幻膚護盾破了
  if (element) applyElement(world, target, element, hit.proc ?? 1, source);

  const dir = hit.dir ?? angleTo(origin.x, origin.y, target.x, target.y);
  emit(world, "hit", {
    targetId: target.id, targetType: target.type, sourceId: source?.id ?? 0, amount, absorbed, crit,
    dmgType: hit.type, x: target.x, y: target.y, dir,
    heavy: !!hit.tags?.heavy, tag: hit.tags?.skill ?? (hit.tags?.basic ? "basic" : "other"),
    targetTeam: target.team, element, slot: hit.tags?.slot ?? null, dot: !!hit.tags?.dot,
  });

  chargeFromDamage(world, hit, source, target, amount); // 終極技充能：對怪物造成傷害、普攻命中、英雄受傷
  if (source?.team === "hero") world.stats.damageDealt += dealt;
  if (target.type === "hero") {
    world.stats.damageTaken += dealt;
    // 沒有受擊無敵（規格沒有；使用者 2026-12-03：「移除每次受到攻擊後，玩家都會獲得 0.3 秒的無敵時間」）。
    // 持續傷害的間隔由每個來源自己管（照規格的 tick 間隔）；地面的持續傷害另外有上面的「0.3 秒一跳」（groundTickUntil）。
    if (groundTick) target.groundTickUntil = world.tick + ticks(0.3);
    else if (!hit.tags?.statusTick) target.dodgeInvuln = false; // 吃到一下＝之後的無敵不再算「迴避」（原本跟著受擊無敵一起清；不清的話衝刺技的無敵會觸發迴避效果）
    target.hurtTick = world.tick;
  }

  // 可打斷的蓄力：累積受擊量
  if (target.breakable) {
    target.breakable.taken += dealt;
    if (target.breakable.taken >= target.breakable.threshold) target.breakable.onBreak(world, target);
  }

  // 擊飛（本作以短暫失去控制表示：0.25 + 0.1×高度 秒，假設）；不可阻擋的目標不受影響
  if (hit.knockup && !target.unstoppable && !castUnstoppable(target) && target.alive) applyStatus(world, target, "stun", { duration: 0.25 + 0.1 * hit.knockup, source });

  // 擊退（不可阻擋的目標不受影響）
  if (hit.knockback && (target.mass ?? 1) < 50 && !target.unstoppable && !castUnstoppable(target)) {
    const kdir = hit.knockback.dir ?? dir;
    const distance = hit.knockback.dist / Math.sqrt(target.mass ?? 1);
    target.knock = { dir: kdir, remaining: distance, speed: distance / (hit.knockback.time ?? 0.18) };
  }

  if (hit.hitstop) world.hitstop = Math.max(world.hitstop, ticks(hit.hitstop));

  const result = { amount, crit, killed: false, element, discarded }; // element＝結算後的元素；discarded＝溢出（打死時）
  if (source?.mirage && target.type === "hero") mirageOnHeroHit(world, source, target, hit); // 幻膚怪物打到英雄（迷惘、封語、暈眩、擊退）
  if (world.limbo && target.type === "hero") limboOnHeroHit(world, source, target, hit); // 靈薄獄深度 6：首領打到英雄 → 迷惘

  // 英雄的命中效果（被動、獎勵）
  if (source?.type === "hero" && hit.procs !== false && source.hooks) {
    for (const fn of source.hooks.onHit) fn(world, source, target, hit, result);
    if (crit) for (const fn of source.hooks.onCrit) fn(world, source, target, hit, result);
    // 攻擊效果（規格 TriggerAttackEffects）：強度 > 0.001 才觸發；普攻主目標＝basicMain、其他＝basicSub、技能＝others
    const strength = hit.tags?.effect ?? 0;
    if (strength > 0.001) {
      const type = hit.tags?.basic ? (hit.tags.primary === false ? "basicSub" : "basicMain") : "others";
      for (const fn of source.hooks.onAttackEffect ?? []) fn(world, source, target, { strength, type, hit, result });
    }
  }
  // 鑲在該技能的精華「命中後」效果（回鋒鉚追斬、迴響鉚、滯環…）
  if (slotSkill && hit.procs !== false) for (const fn of slotSkill.onSkillHit ?? []) fn(world, source, target, hit, result);
  // 每一筆傷害之後（不看 procs：連鎖、持續傷害也算；星座「汲寒」的魔法吸血）
  if (source?.afterDamage) for (const fn of source.afterDamage) fn(world, source, target, hit, result);

  if (target.hp <= 0) {
    result.killed = true;
    killEntity(world, target, source);
  }
  return result;
}

/**
 * 只觸發攻擊效果、不造成傷害（規格 TriggerAttackEffects(施放者, 目標, 強度, Others)；星座「副矢」）。
 * 跟真的命中一樣跑英雄的 onHit（有些攻擊效果是讀 tags.effect 的命中掛點）與 onAttackEffect，但傷害 0：不扣血、不吃護盾、不發 hit 事件。
 */
export function triggerAttackEffects(world, source, target, strength, tags = {}) {
  if (!source?.hooks || !target?.alive || !target.hittable || target.spawning || strength <= 0.001) return;
  const hit = { source, target, base: 0, type: "physical", tags: { effect: strength, effectOnly: true, ...tags } };
  const result = { amount: 0, crit: false, killed: false, element: null, discarded: 0 };
  pushFocus(world, creditedHero(world, source) ?? source);
  for (const fn of source.hooks.onHit) fn(world, source, target, hit, result);
  for (const fn of source.hooks.onAttackEffect ?? []) fn(world, source, target, { strength, type: "others", hit, result });
  popFocus(world);
}

export function killEntity(world, target, killer) {
  if (!target.alive) return;
  if (target.type === "hero" && world.heroes.length > 1) return knockOut(world, target, killer); // 多人：生命歸零＝倒地，不是死亡（src/sim/knockout.js）
  target.hp = 0;
  target.alive = false;
  if (target.type === "prop") { breakProp(world, target); return; } // 道具：不給經驗、不算擊殺
  target.onDeath?.(world, target, killer); // 死亡鉤子（任何死法都會呼叫，例：寂鐘原裂囊奔鼠死後爆炸）
  emit(world, "death", {
    targetId: target.id, contentId: target.contentId, x: target.x, y: target.y,
    team: target.team, boss: !!target.boss, miniBoss: !!target.miniBoss,
  });
  if (target.miniBoss) world.flags.miniBossDrops.push({ x: target.x, y: target.y }); // session 依此掉落獎勵
  if (target.mbEffect) onMiniBossDeath(world, target); // 小頭目的特技：還沒落下的招式一起消失（src/sim/miniboss_effects.js）
  if (target.type === "hero") {
    world.flags.heroDead = world.heroes.every((h) => !h.alive); // 全員倒下才算（單人＝那一位；多人的倒地／復活在 M4）
    emit(world, "hero.death", { x: target.x, y: target.y });
    world.hitstop = Math.max(world.hitstop, ticks(0.4));
    return;
  }
  if (target.team === "enemy") {
    world.stats.kills++;
    // 召喚物隨召喚者一起死（磐鉗小頭目的鈕甲、首領召喚）
    for (const x of world.entities) if (x.alive && x.summonerId === target.id) killEntity(world, x, null);
    world.hitstop = Math.max(world.hitstop, ticks(target.boss ? 0.8 : 0.06));
    if (target.boss) {
      // 雙首領（靛痕庭隱藏挑戰）：兩隻都倒下才算勝利；另一隻還活著就讓牠狂暴
      const partner = world.entities.find((x) => x.alive && x.boss && x !== target);
      if (partner || world.encounter?.dualPending) { if (partner) partner.ai.partnerDied = true; emit(world, "boss.partnerDown", { x: target.x, y: target.y, survivorId: partner?.id ?? 0 }); }
      else { world.flags.bossDefeated = true; if (world.heroes.length > 1) reviveAfterBoss(world); } // 多人：首領倒下 → 倒地的隊友站起來
    }
    onEnemyKilled(world, target); // 經驗、升級、回復球（規格）
    if (world.lucidFx) lucidOnKill(world, target, killer); // 清醒夢：宿命沼的擊殺時間、至暗衝動的升級
    chargeFromKill(world, target, killer); // 終極技充能：擊殺怪物
    // 擊殺效果算在「出手的英雄」頭上（召喚物、投射物算擁有者；只有一位英雄時查不到也算他的，跟以前一樣）
    const hero = killer ? creditedHero(world, killer) : null;
    if (killer && !(world.lucidFx?.urge && killer.team === "enemy") && hero?.alive && hero.hooks) {
      pushFocus(world, hero);
      for (const fn of hero.hooks.onKill) fn(world, hero, target); // 至暗衝動：怪物殺怪物不算英雄的擊殺效果
      popFocus(world);
    }
  }
}

/**
 * opts（可省略）：{ skill } 來源技能（精華的「此技能的治療」歸屬用）。
 * target.healMods：治療處理器 fn(world, target, amount, reason, opts) → 新的量（精華：此技能治療 +x%）。
 * target.onHealResult：治療結算後 fn(world, target, { amount, gained, overflow, reason, opts })（含滿血時的溢補；餘澤盞、極寒中樞）。
 */
export function heal(world, target, amount, reason = "heal", opts = null) {
  if (!target.alive || amount <= 0) return 0;
  for (const fn of target.healMods ?? []) amount = Math.max(0, fn(world, target, amount, reason, opts) ?? amount);
  amount *= target.healAmp ?? 1;
  if (target.statuses?.delusional) amount *= delusionHealFactor(world, target); // 幻膚・迷惘：治療 −層數%
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  const gained = target.hp - before;
  if (gained > 0) emit(world, "heal", { targetId: target.id, amount: Math.round(gained), x: target.x, y: target.y, reason });
  if (gained > 0 && target.onHealed) for (const fn of target.onHealed) fn(world, target, gained, reason); // 受到治療的掛點（星座「分光」）
  if (target.onHealResult) for (const fn of target.onHealResult) fn(world, target, { amount, gained, overflow: Math.max(0, amount - gained), reason, opts });
  return gained;
}

/** opts（可省略）：{ skill } 來源技能。target.shieldMods：護盾處理器 fn(world, target, amount, opts) → 新的量（封緘秘術：低血時此技能的護盾 +50%）。 */
export function addShield(world, target, amount, seconds, opts = null) {
  if (!target.alive || amount <= 0) return;
  for (const fn of target.shieldMods ?? []) amount = Math.max(0, fn(world, target, amount, opts) ?? amount);
  amount *= target.shieldAmp ?? 1;
  if (target.shieldCap) { amount = Math.min(amount, Math.max(0, target.shieldCap(world, target) - target.shields.reduce((sum, x) => sum + x.amount, 0))); if (amount <= 0) return; } // 清醒夢「魚鱗」：護盾總量上限
  target.shields.push({ amount, until: world.tick + ticks(seconds) });
  emit(world, "shield", { targetId: target.id, amount: Math.round(amount) });
  if (target.onShielded) for (const fn of target.onShielded) fn(world, target, amount); // 得到護盾的掛點（連枝扣）
}
