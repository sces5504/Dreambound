// 清醒夢的房內效果（規格 LucidDream_*.cs；資料 src/content/batches/lucid_dreams.js）。world.lucidFx＝這一局勾選的清醒夢（沒選＝null，
// 下面每個掛點第一行就返回，不碰任何亂數 → 沒選清醒夢時重播完全不變）。亂數用 world.lucidRng（房間種子衍生的獨立流）。
// 掛點（呼叫者）：
//   initLucid ……………… world.js createWorld（設定來自 src/run/lucid_run.js lucidRoomConfig）
//   lucidOnHero …………… batches/roommods_more.js applyRunEffects（建英雄／重建英雄後：深創、魚鱗、慎水母）
//   lucidOnEnemySpawn …… enemies/common.js createEnemy（宿命沼的怪物加成、狂野的獵人增益、慎水母）
//   tickLucid ………………… world.js stepWorld（虛命繩、宿命沼的指定幻膚、無害低語）
//   lucidOnKill …………… combat.js killEntity（宿命沼的擊殺時間、至暗衝動的升級）
//   combat.js（擁抱凡軀的增傷、淡星湯的無元素、魚鱗的護盾上限）、world.js victimsOf（至暗衝動：怪物互傷）、progression.js（閃夢瓶的回復球）、
//   mirage_skin.js（溫甲犰狳）、各 predictionStrength（狂命）、skill_common.js／enemies/common.js（慎水母）、statuses.js（無害低語的韌性）。

// 多人：清醒夢是全隊共用的一份（房主選），效果照到每位英雄——英雄身上的（深創、魚鱗、慎水母）每位各掛一份；
//   魚鱗的累積量每位英雄各算各的（fishScalesOf：第一位用 fishScales.amount，其他人用 fishScales.more[座位]）；虛命繩清房後每位站著的英雄都回復。
import { emit, ticks, schedule } from "./world.js";
import { isActiveHero } from "./heroes.js";
import { createRng, hashSeed, nextFloat, range, randomRound } from "./rng.js";
import { heal } from "./combat.js";
import { applyHunterBuff } from "./hunted.js";
import { applyMirageSkin, isRangedHero } from "./mirage_skin.js";
import { LUCID_BY_ID } from "../content/batches/lucid_dreams.js";

const P = (key) => LUCID_BY_ID[`lucid.${key}`].params;

/**
 * cfg（src/run/lucid_run.js lucidRoomConfig）：{ ids, fresh（第一次進、還沒清的房）, fishScales（已累積的魚鱗量）, specialDust, huntLevel,
 *   marsh: { armor, maxHp, atkSpd, movSpd, mirageAny, mirageTables: [{ 幻膚 id: 機率 }…] } }
 */
export function initLucid(world, cfg) {
  world.lucidFx = null;
  if (!cfg?.ids?.length) return;
  const has = (key) => cfg.ids.includes(`lucid.${key}`);
  world.lucidRng = createRng(hashSeed(`${world.roomSeed}:lucid`));
  const fx = (world.lucidFx = {
    ids: cfg.ids.slice(),
    noEnemyElement: has("bland_star_soup"),
    falseLifeline: has("false_lifeline") && cfg.fresh ? P("false_lifeline") : null,
    kindArmadillo: has("kind_armadillo"),
    fishScales: has("fish_scales") ? { ...P("fish_scales"), amount: cfg.fishScales ?? 0, ...(cfg.fishScalesAll ? { more: cfg.fishScalesAll.slice() } : {}) } : null, // more：多人，每個座位的累積量（第 0 格不用）
    grievous: has("grievous_wounds") ? P("grievous_wounds") : null,
    madLife: has("mad_life") ? { base: P("mad_life").predictionBase, random: P("mad_life").predictionRandom } : null,
    marsh: has("marsh_of_destiny") ? { ...(cfg.marsh ?? {}), killSamples: [] } : null,
    jellyfish: has("prudent_jellyfish") ? P("prudent_jellyfish") : null,
    damageAmp: has("embrace_mortality") ? P("embrace_mortality").damageAmp : 0,
    whispers: has("harmless_whispers") ? P("harmless_whispers") : null,
    flask: has("sparkling_dream_flask") ? { ...P("sparkling_dream_flask"), specialDust: cfg.specialDust ?? 0 } : null,
    urge: has("darkest_urge") ? P("darkest_urge") : null,
    wild: has("wild") ? { huntLevel: cfg.huntLevel ?? 0 } : null,
    popMultiplier: has("overpopulation") ? P("overpopulation").popMultiplier : 1, // 同時在場人口上限（src/sim/encounter.js populationCap）；每波人口在 run.js roomSetup
    healedOnClear: false,
  });
  // 宿命沼「幻膚機率 +N%」：加到這個房間的幻膚機率（規格 Room.monsters.addedMirageChance；只在幻膚開著時有作用）
  if (fx.marsh?.mirageAny && world.mirage) world.mirage.chance += fx.marsh.mirageAny;
}

/** 英雄建好（或重建）後：深創（治療／護盾 ×0.5）、魚鱗（最大生命減少、受傷累積、護盾上限）、慎水母（冷卻下限、減冷卻減半）。 */
export function lucidOnHero(world, hero) {
  const fx = world.lucidFx;
  if (!fx) return;
  if (fx.grievous) {
    hero.healAmp = (hero.healAmp ?? 1) * fx.grievous.healMultiplier;
    hero.shieldAmp = (hero.shieldAmp ?? 1) * fx.grievous.shieldMultiplier;
  }
  if (fx.fishScales) {
    const fs = fx.fishScales;
    hero.stats.maxHp = Math.max(1, hero.stats.maxHp - fishScalesOf(world, hero));
    // 規格 Se_FishScales.EntityEventOnTakeDamage：怪物造成、扣掉護盾後 ≥ 1 的傷害 × 比例（首領／小頭目 0.4、其他 0.3；近戰英雄 ×0.7）
    (hero.incomingMods ??= []).push((w, h, hit, dealt) => {
      const src = hit.source;
      if (!src || src.team !== "enemy" || dealt < 1) return dealt;
      let k = src.boss || src.miniBoss ? fs.bossRatio : fs.normalRatio;
      if (!isRangedHero(h)) k *= fs.meleeMultiplier;
      setFishScales(w, h, fishScalesOf(w, h) + dealt * k);
      return dealt;
    });
    hero.shieldCap = (w, h) => h.maxHp * fs.maxShieldHpRatio; // 規格 TakenShieldProcessor：護盾總量不超過最大生命
  }
  if (fx.jellyfish) {
    const j = fx.jellyfish;
    for (const sk of Object.values(hero.skills)) { sk.cdFloor = { haste: j.hasteFloor, level: j.levelFloor }; sk.cdrStrength = j.reductionStrength; }
  }
}

/** 這位英雄的魚鱗累積量（規格 Se_FishScales 掛在每位英雄身上）。第一位＝fishScales.amount（單人的欄位不變）；多人的其他人＝fishScales.more[座位]。 */
export function fishScalesOf(world, hero) {
  const fs = world.lucidFx?.fishScales;
  if (!fs) return 0;
  const seat = world.heroes.findIndex((h) => h === hero || h.id === hero.id);
  return seat > 0 ? fs.more?.[seat] ?? 0 : fs.amount;
}

/** 這位英雄的魚鱗累積量改成 amount（≥0），他的最大生命跟著變、目前生命不超過上限。 */
export function setFishScales(world, hero, amount) {
  const fs = world.lucidFx?.fishScales;
  if (!fs) return;
  const seat = world.heroes.findIndex((h) => h === hero || h.id === hero.id);
  const next = Math.max(0, amount), delta = next - fishScalesOf(world, hero);
  if (seat > 0) (fs.more ??= [])[seat] = next; else fs.amount = next;
  hero.stats.maxHp = Math.max(1, hero.stats.maxHp - delta);
  hero.maxHp = Math.max(1, Math.round(hero.stats.maxHp));
  hero.hp = Math.min(hero.hp, hero.maxHp);
  if (delta > 0) emit(world, "lucid.scales", { x: hero.x, y: hero.y, amount: Math.round(next) });
}

/** 怪物生成（createEnemy，擲幻膚之前）：宿命沼的屬性加成、狂野的獵人增益、慎水母的冷卻下限。 */
export function lucidOnEnemySpawn(world, e) {
  const fx = world.lucidFx;
  if (!fx) return;
  e.baseMaxHp = e.maxHp; // 至暗衝動：被吃掉時給 135% 的「基礎」生命
  const m = fx.marsh;
  if (m) { // 規格 ClientEventOnEntityAdd：所有怪物（含首領）加上永久＋本區的屬性
    if (m.armor) e.armor = (e.armor ?? 0) + m.armor;
    if (m.maxHp) { e.maxHp = Math.round(e.maxHp * (1 + m.maxHp / 100)); e.hp = e.maxHp; }
    if (m.atkSpd) e.attackSpeed += m.atkSpd / 100;
    if (m.movSpd) e.speed *= 1 + m.movSpd / 100;
  }
  if (fx.wild && !e.boss && !e.miniBoss && !e.hunter) { // 規格 LucidDream_WILD：Se_HunterBuff（enableGoldAndExpDrops）＋獵人屬性與預判
    applyHunterBuff(world, e, fx.wild.huntLevel, { stats: true });
    e.noDrops = false;
    e.wildHunter = true;
  }
  if (fx.jellyfish) e.cdFloor = fx.jellyfish.hasteFloor;
}

/** world.js 每 tick。 */
export function tickLucid(world) {
  const fx = world.lucidFx;
  if (!fx) return;
  // 虛命繩：第一次清房 0.4 秒後回復已損失生命 25%（規格 onRoomClear＋isRevisit 守門）。多人：每位站著的英雄都回復（倒地的不救起：規格的倒地部分列在第二版）
  if (fx.falseLifeline && !fx.healedOnClear && world.flags.cleared && ["combat", "boss"].includes(world.nodeType)) {
    fx.healedOnClear = true;
    schedule(world, fx.falseLifeline.delay, (w) => {
      for (const h of w.heroes) {
        if (!h?.alive || (w.heroes.length > 1 && !isActiveHero(h))) continue;
        const amount = (h.maxHp - h.hp) * fx.falseLifeline.missingHealthHealRatio;
        if (heal(w, h, amount, "lucid") > 0) emit(w, "lucid.lifeline", { x: h.x, y: h.y });
      }
    });
  }
  // 宿命沼：苦難之種還沒選（房裡有 source "marsh" 的選項珠）→ 出口鎖住（規格 Rift_RoomExit.isLocked）
  if (fx.marsh) {
    const pending = (world.loot.props ?? []).some((p) => p.kind === "choice" && p.source === "marsh" && !p.used);
    if (pending) { world.flags.exitLocked = true; fx.marshLocking = true; }
    else if (fx.marshLocking) { fx.marshLocking = false; if (!(world.welcome && world.welcome.state !== "done")) world.flags.exitLocked = false; }
  }
  if (!fx.marsh?.mirageTables?.length && !fx.whispers) return;
  for (const e of world.entities) {
    if (!e.alive || e.type !== "enemy" || e.behavior === "modInert") continue;
    if (!e.lucidSeen) { e.lucidSeen = true; marshSpecificMirage(world, e); } // 規格 OnAfterSpawn（CallDelayed：幻膚擲完之後）
    if (fx.whispers) tickWhispers(world, e, fx.whispers);
  }
}

/** 宿命沼「敵人 N% 機率披上某幻膚」：一般怪物（非首領／小頭目／弱小）、沒有幻膚時；先擲本區的表、沒中再擲永久的表（各一次亂數，依各幻膚累加的機率）。 */
function marshSpecificMirage(world, e) {
  const tables = world.lucidFx.marsh?.mirageTables;
  if (!tables?.length || e.boss || e.miniBoss || e.monsterType === "lesser" || e.mirage) return;
  for (const table of tables) {
    const v = nextFloat(world.lucidRng);
    let acc = 0;
    for (const [id, chance] of Object.entries(table)) {
      acc += chance;
      if (acc >= v && world.content.has(id)) { applyMirageSkin(world, e, id); return; }
    }
  }
}

/** 無害低語（Se_HarmlessWhispers）：出生完的首領／小頭目（會動的）拿掉不可阻擋、+15% 生命、+10% 攻擊／能力強度、韌性 50；被控場累積怒氣。 */
function tickWhispers(world, e, p) {
  if (!(e.boss || e.miniBoss) || e.spawning) return;
  if (!e.whispers) {
    if (!(e.speed > 0.001)) { e.whispers = { off: true }; return; }
    e.whispers = { anger: 0, lastAnger: world.tick };
    e.unstoppable = false;
    const ratio = e.hp / Math.max(1, e.maxHp);
    e.maxHp = Math.round(e.maxHp * (1 + p.healthBonus / 100)); e.hp = ratio * e.maxHp;
    e.ad *= 1 + p.powerBonus / 100; e.ap *= 1 + p.powerBonus / 100;
    e.tenacity = (e.tenacity ?? 0) + p.tenacity;
    emit(world, "lucid.whispers", { entityId: e.id, x: e.x, y: e.y });
    return;
  }
  const w = e.whispers;
  if (w.off) return;
  const s = e.statuses ?? {};
  if ((s.stun || s.silenced || s.root || e.knock) && world.tick - w.lastAnger > ticks(p.angerInterval)) { w.lastAnger = world.tick; w.anger++; }
  if (w.anger > p.angerMax) {
    w.anger = 0;
    w.lastAnger = world.tick + ticks(p.angerCooldown);
    if (e.hp / e.maxHp > p.minHpRatio) {
      emit(world, "lucid.whispersAnger", { entityId: e.id, x: e.x, y: e.y });
      schedule(world, p.shieldDelay, (wd) => {
        if (!e.alive) return;
        const amount = e.maxHp * p.shieldRatio;
        e.hp = Math.max(e.maxHp * p.minHpAfter, Math.min(e.maxHp, e.hp - amount));
        if (!e.mirage) applyMirageSkin(wd, e, "mirage.armor", { customAmount: amount });
        else e.shields.push({ amount, until: Infinity, mirage: true });
      });
    }
  }
  if (e.unstoppable) w.lastAnger = world.tick; // 規格：免疫控場時不累積
}

/** combat.js killEntity（敵人倒下）：宿命沼記錄擊殺時間；至暗衝動：怪物殺了怪物就升級。 */
export function lucidOnKill(world, target, killer) {
  const fx = world.lucidFx;
  if (!fx) return;
  if (fx.marsh && !target.boss && !target.miniBoss && target.monsterType !== "lesser" && target.type === "enemy") {
    fx.marsh.killSamples.push(Math.round(((world.tick - (target.bornTick ?? world.tick)) / 60) * 100) / 100); // 規格 Time.time − creationTime（秒）
  }
  if (fx.urge && killer && killer !== target && killer.alive && killer.type === "enemy" && target.type === "enemy" && !killer.boss && !killer.miniBoss) urgeLevelUp(world, killer, target, fx.urge);
}

/** 至暗衝動（規格 Ad_MonsterLevelUp）：繼承被殺者累積的加成，再加 135% 基礎生命、+25% 攻擊／能力強度、+10% 攻速／移速、+15 急速，回滿生命。 */
function urgeLevelUp(world, e, victim, p) {
  const prev = { ...(e.urge ?? { hp: 0, ad: 0, ap: 0, as: 0, ms: 0, haste: 0 }) };
  const u = (e.urge ??= { hp: 0, ad: 0, ap: 0, as: 0, ms: 0, haste: 0 });
  if (victim.urge) for (const k of Object.keys(u)) u[k] += victim.urge[k];
  u.hp += (victim.baseMaxHp ?? victim.maxHp) * p.bonusMaxHealthMult;
  u.ad += p.ad; u.ap += p.ap; u.as += p.attackSpeed; u.ms += p.moveSpeed; u.haste += p.haste;
  e.maxHp = Math.round(e.maxHp + (u.hp - prev.hp));
  e.ad *= (1 + u.ad / 100) / (1 + prev.ad / 100);
  e.ap *= (1 + u.ap / 100) / (1 + prev.ap / 100);
  e.attackSpeed += (u.as - prev.as) / 100;
  e.speed *= (1 + u.ms / 100) / (1 + prev.ms / 100);
  e.cooldownMult = (e.cooldownMult ?? 1) * (1 + prev.haste / 100) / (1 + u.haste / 100);
  e.hp = e.maxHp;
  e.urgeLevel = (e.urgeLevel ?? 0) + 1;
  emit(world, "lucid.levelUp", { entityId: e.id, x: e.x, y: e.y, level: e.urgeLevel });
}

/** 閃夢瓶：撿到回復球不回血，改得夢塵＝特殊夢塵量 × Random(0.9, 1.1) × 0.4（規格 DewMath.RandomRoundToInt）。回傳 true＝已處理。 */
export function lucidOrbPickup(world, hero, orb) {
  const f = world.lucidFx?.flask;
  if (!f) return false;
  const rng = world.lucidRng;
  const n = randomRound(rng, f.specialDust * range(rng, f.deviation[0], f.deviation[1]) * f.potionAmount);
  if (n > 0) {
    world.stats.dustGained = (world.stats.dustGained ?? 0) + n;
    emit(world, "dust.gain", { x: orb.x, y: orb.y, amount: n });
  }
  return true;
}

/** 擁抱凡軀：實體對「別的」實體的傷害放大倍率（沒有來源實體、打自己＝1）。 */
export const lucidDamageAmp = (world, source, target) => (world.lucidFx?.damageAmp && source && source !== target ? 1 + world.lucidFx.damageAmp : 1);
