// 詛咒的房內效果（規格 Se_Curse_*.cs；資料 src/content/batches/curses.js）。
//   applyCurses：建英雄／重建英雄後套上英雄身上的效果（由 batches/roommods_more.js applyRunEffects 呼叫，session 建房與每次提交都會跑）；
//   tickCurses：需要計時的詛咒（心錨、誘夢病、淡憶、夢遊、永劫），world.js stepWorld 每 tick 呼叫；
//   技能封鎖：world.slotLocks[槽]＝解鎖 tick（hero.js 施放前檢查、session.js 編輯前檢查 editLocked）。
// 計時狀態放在 world.curseState（不放英雄身上：重建英雄不會重設計時）；亂數用 world.curseRng（房間種子衍生的獨立流，沒有詛咒時不碰 world.rng）。
// 單人遊戲不會抽到的（multiplayerOnly：暗慾、間歇爆裂）在這裡沒有效果。
//
// 多人：詛咒是全隊共用的（一份世界狀態，規格 COOP_RULES 第 4 節），但效果是「每位英雄身上各一個」（規格 Se_Curse_* 是掛在英雄身上的狀態）：
//   每位英雄有自己的計時、心錨、冷卻、亂數與技能封鎖 → curseBag(world, hero)。第一位英雄的資料就放在 world 上原本的欄位
//   （slotLocks／curseState／curseRng／curseCd：單人的狀態位置與亂數完全不變），其他人的放在 world.curseBags[英雄 id]。
import { emit, ticks, schedule } from "./world.js";
import { heroById, isActiveHero, withHero } from "./heroes.js";
import { createRng, hashSeed, nextFloat, int, range } from "./rng.js";
import { dist } from "./geometry.js";
import { dealDamage } from "./combat.js";
import { applyStatus } from "./statuses.js";
import { SKILL_HANDLERS } from "./skills/index.js";
import { CURSES } from "../content/batches/curses.js";

const ACTIVE = ["q", "w", "e", "r"];
const fromEnemy = (hit, hero) => !!hit.source && hit.source.team !== hero.team;
/** 規格 isInCombat 的本作近似：場上有活著、出生完的敵人。 */
export const inCombat = (world) => world.entities.some((e) => e.alive && e.type === "enemy" && !e.spawning && e.behavior !== "modInert");
const valueAt = (v, i) => (Array.isArray(v) ? v[Math.min(i, v.length - 1)] : v);

/**
 * 這位英雄的詛咒資料放在哪個物件上（欄位：slotLocks、curseState、curseRng、curseCd）。
 * 第一位（單人的那一位）＝world 本身；多人的其他英雄＝world.curseBags[英雄 id]（重建英雄 id 不變，計時不會重設）。
 */
export function curseBag(world, hero) {
  const first = world.heroes?.[0];
  if (!hero || !first || hero === first || hero.id === first.id) return world;
  return ((world.curseBags ??= {})[hero.id] ??= {});
}
/** 這位英雄的計時狀態與亂數（第一次用到才建立；亂數是房間種子衍生的獨立流，其他英雄再加上自己的 id）。 */
function state(world, hero) {
  const bag = curseBag(world, hero);
  bag.curseRng ??= createRng(hashSeed(bag === world ? `${world.roomSeed}:curse` : `${world.roomSeed}:curse:${hero.id}`));
  return (bag.curseState ??= { cd: {}, anchor: null, grace: CURSES.anchor_of_mind.grace });
}
const rngOf = (world, hero) => curseBag(world, hero).curseRng;
/** 這位英雄看到的那一份金幣／夢塵（多人：每人一份，session 同步在 world.lootByPlayer；單人＝world.loot）。 */
const lootOf = (world, hero) => world.lootByPlayer?.[world.heroes.indexOf(hero)] ?? world.loot;

/** 這位英雄的這個槽現在被詛咒封住（淡憶、靜夜、僵夢病）。hero 沒給＝焦點英雄（world.hero）。 */
export const slotLocked = (world, slot, hero = world.hero) => (curseBag(world, hero).slotLocks?.[slot] ?? -1) > world.tick;
function lockSlot(world, hero, slot, seconds) {
  const locks = (curseBag(world, hero).slotLocks ??= {});
  locks[slot] = seconds === Infinity ? Infinity : Math.max(locks[slot] ?? 0, world.tick + ticks(seconds));
}

/** 編輯配裝的操作會不會動到（這位英雄）被封住的槽（規格 FaintMemory LockAbilityEdit）。 */
export function editLocked(world, op, hero = world?.hero) {
  if (!world || !curseBag(world, hero).slotLocks) return false;
  const slots = [op.a, op.b, op.slot, op.from?.slot, op.to?.slot, op.target?.slot].filter((s) => ACTIVE.includes(s));
  return slots.some((s) => slotLocked(world, s, hero));
}

/** 畫面用：場上每個心錨 [{ hero, anchor: { x, y } }]（多人每位英雄各一個）。 */
export const curseAnchors = (world) => (world.heroes ?? []).map((hero) => ({ hero, anchor: curseBag(world, hero).curseState?.anchor ?? null })).filter((a) => a.anchor && isActiveHero(a.hero));

/**
 * 英雄身上的詛咒效果。curses：[{ id, strength }]。（數值的套用方式與舊的 applyRunEffects 相同，第一批 8 種沒有改。）
 */
export function applyCurses(world, hero, curses = []) {
  const st = hero.stats;
  world.activeCurses = curses.map(({ id, strength }) => ({ id, strength }));
  // 詛咒在房內解除（清房的擊殺數）→ 重建英雄時拿掉永久效果：僵夢病的迴避鎖、永劫的迷惘（重建會沿用舊英雄的狀態）
  const bag = curseBag(world, hero);
  if (bag.slotLocks?.movement === Infinity) delete bag.slotLocks.movement;
  if (hero.statuses?.delusional?.eternal && !curses.some((c) => c.id === "eternal_loop")) delete hero.statuses.delusional;
  for (const curse of curses) {
    const def = CURSES[curse.id], i = Math.max(0, Math.min(2, curse.strength - 1));
    if (!def || def.multiplayerOnly) continue;
    switch (curse.id) {
      case "brain_fog":
        st.maxHp *= 1 - def.hp[i] / 100; st.attackDamage *= 1 - def.ad[i] / 100; st.abilityPower *= 1 - def.ap[i] / 100;
        st.attackSpeed -= def.attackSpeed[i] / 100; st.armor *= 1 - def.armor[i] / 100;
        break;
      case "lethargy": hero.outgoingAmp = (1 + (hero.outgoingAmp ?? 0)) * (1 - def.dealt[i]) - 1; break;
      case "hallucinatory": hero.healAmp = (hero.healAmp ?? 1) * (1 - def.healCut[i]); break;
      case "fragmented_being": hero.oneShotOff = (hero.oneShotOff ?? 0) + 1; (hero.incomingMods ??= []).push((w, h, hit, d) => (fromEnemy(hit, h) ? d * (1 + def.taken[i]) : d)); break;
      case "fragility": hero.oneShotOff = (hero.oneShotOff ?? 0) + 1; (hero.incomingMods ??= []).push((w, h, hit, d) => (fromEnemy(hit, h) && h.hp / h.maxHp < def.threshold[i] ? 9999999 : d)); break;
      case "unstable_energy":
        hero.hooks.onCast.push((w, h, sk) => {
          if (!ACTIVE.includes(sk.slot)) return;
          dealDamage(w, { source: null, target: h, base: h.maxHp * def.selfDamage[i], type: "true", tags: { self: true, skill: "curse" } });
        });
        break;
      case "fate_of_greed": case "vain_dream": {
        const gold = curse.id === "fate_of_greed", key = gold ? "goldGained" : "dustGained", ratio = (gold ? def.goldLoss : def.dustLoss)[i];
        (hero.incomingMods ??= []).push((w, h, hit, d) => {
          if (!fromEnemy(hit, h) || d <= 0) return d;
          const cd = (curseBag(w, h).curseCd ??= {});
          if (w.tick - (cd[curse.id] ?? -1e9) < ticks(def.cooldown)) return d;
          const loot = lootOf(w, h); // 多人：看被打的那位玩家身上有多少（扣的是這個房間全隊要分的那一筆；假設）
          const have = (gold ? loot.gold ?? 0 : loot.dust ?? 0) + (w.stats[key] ?? 0);
          let lost = Math.round(have * ratio);
          if (lost <= 0 && have > 0) lost = 1;
          if (lost > 0) { cd[curse.id] = w.tick; w.stats[key] = (w.stats[key] ?? 0) - lost; emit(w, gold ? "rmm.goldLoss" : "rmm.dustLoss", { x: h.x, y: h.y, amount: lost }); }
          return d;
        });
        break;
      }
      // ---- 第二批 ----
      case "amplified_pain": // 受傷 → 攻速 −50%（hero.js currentAttackSpeed 讀 statuses.cripple），再受傷重設計時
        (hero.incomingMods ??= []).push((w, h, hit, d) => {
          applyStatus(w, h, "cripple", { duration: def.duration[i], amount: def.attackSpeedCut / 100 });
          return d;
        });
        break;
      case "electrified": // 受傷 → 暈眩（每 1.75 秒最多一次）
        (hero.incomingMods ??= []).push((w, h, hit, d) => {
          const s = state(w, h);
          if (w.tick - (s.cd.electrified ?? -1e9) < ticks(def.cooldown)) return d;
          s.cd.electrified = w.tick;
          applyStatus(w, h, "stun", { duration: def.stun[i] });
          emit(w, "curse.zap", { x: h.x, y: h.y, seconds: def.stun[i] });
          return d;
        });
        break;
      case "silent_night": // 用了 Q/W/E/R → 所有主要技能封住
        hero.hooks.onCast.push((w, h, sk) => {
          if (!ACTIVE.includes(sk.slot)) return;
          for (const s of ACTIVE) (curseBag(w, h).slotLocks ??= {})[s] = w.tick + ticks(def.lock[i]); // 規格 ResetTimer：重設成新的時間（只封施放的那位英雄）
          emit(w, "curse.silence", { x: h.x, y: h.y, seconds: def.lock[i] });
        });
        break;
      case "affliction_paralytic": lockSlot(world, hero, "movement", Infinity); break; // 無法迴避
      case "soft_skin": hero.softSkin = true; break; // combat.js：敵方傷害無視護甲與護盾
      case "bliss_of_ignorance": hero.hideHealth = true; break; // HUD 不顯示生命
      case "eternal_loop": keepEternalDelusion(hero, def); break;
      default: break; // 失我：在 run 層拿掉被動（run.js heroSetupOf → src/run/curse_pool.js cursedEquipment）；其餘在 tickCurses
    }
  }
}

/** 永劫：永久迷惘 90 層（幻膚的迷惘會刷新時間，這裡每 tick 拉回永久）。 */
function keepEternalDelusion(hero, def) {
  const d = hero.statuses.delusional;
  if (d && d.until === Infinity && d.stacks >= def.stacks) return;
  hero.statuses.delusional = { until: Infinity, stacks: def.stacks, amount: 0, dps: 0, eternal: true };
}

/** world.js 每 tick：計時類詛咒，每位英雄各算各的（倒地、離開的不算）。沒有詛咒時什麼都不做（不建亂數流）。 */
export function tickCurses(world) {
  const list = world.activeCurses;
  if (!list?.length) return;
  for (const hero of world.heroes) {
    if (!hero?.alive || (world.heroes.length > 1 && !isActiveHero(hero))) continue; // 單人：照舊只看 alive
    const tick = () => {
      for (const c of list) {
        const def = CURSES[c.id], i = Math.max(0, Math.min(2, c.strength - 1));
        if (!def || def.multiplayerOnly) continue;
        if (c.id === "anchor_of_mind") tickAnchor(world, hero, def, i);
        else if (c.id === "affliction_inductive") tickInductive(world, hero, def, i);
        else if (c.id === "faint_memory") tickFaintMemory(world, hero, def, i);
        else if (c.id === "somnambulism") tickSomnambulism(world, hero, def, i);
        else if (c.id === "eternal_loop") keepEternalDelusion(hero, def);
      }
    };
    if (world.heroes.length > 1) withHero(world, hero, tick); // 多人：以這位英雄為焦點（夢遊會替他施放技能、事件記在他身上）
    else tick();
  }
}

// ---------------------------------------------------------------- 心錨

/** Unity Mathf.SmoothDamp（maxSpeed 無限）。回傳 [新值, 新速度]。 */
function smoothDamp(cur, target, vel, smoothTime, dt) {
  const omega = 2 / smoothTime, x = omega * dt, exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target, temp = (vel + omega * change) * dt;
  let v = (vel - omega * temp) * exp, out = target + (change + temp) * exp;
  if ((target - cur > 0) === (out > target)) { out = target; v = (out - target) / dt; }
  return [out, v];
}

function tickAnchor(world, hero, def, i) {
  const s = state(world, hero), dt = 1 / 60;
  if (world.cutscene) { s.anchor = null; s.grace = def.grace; return; } // 規格：過場／換房時錨消失、重設等待
  if (!s.anchor) {
    s.grace -= dt;
    if (s.grace > 0) return;
    s.anchor = { x: hero.x, y: hero.y, vx: 0, vy: 0 };
    emit(world, "curse.anchorDrop", { x: hero.x, y: hero.y });
    return;
  }
  const a = s.anchor;
  [a.x, a.vx] = smoothDamp(a.x, hero.x, a.vx, def.smoothTime, dt);
  [a.y, a.vy] = smoothDamp(a.y, hero.y, a.vy, def.smoothTime, dt);
  if (dist(a.x, a.y, hero.x, hero.y) <= def.radius) return;
  // 錨鍊斷裂：純傷害＝目前生命 × 比例（規格 IgnoreDamageImmunity：無敵中也會中）＋緩速（規格 100% 衰減 2.5 秒，本作以平均 50% 近似）
  emit(world, "curse.anchorSnap", { x: hero.x, y: hero.y, ax: a.x, ay: a.y });
  s.anchor = null; s.grace = def.grace;
  const inv = hero.invulnUntil;
  hero.invulnUntil = 0;
  dealDamage(world, { source: null, target: hero, base: hero.hp * def.damageCurrentHp[i], type: "true", tags: { self: true, skill: "curse", unblockable: true, ignoreImmunity: true } }); // ignoreImmunity：單次致命保護也擋不住（規格 IgnoreDamageImmunity）
  hero.invulnUntil = Math.max(inv, hero.invulnUntil);
  applyStatus(world, hero, "slow", { duration: def.slowSeconds, amount: 0.5 });
}

// ---------------------------------------------------------------- 誘夢病

/** 規格 GetPredictionStrength（普通難度曲線；清醒夢「狂命」覆寫）。 */
export function curvePrediction(world, rng) {
  const x = nextFloat(rng);
  if (world.lucidFx?.madLife) return world.lucidFx.madLife.base + x * world.lucidFx.madLife.random;
  const pts = [[0, 0], [0.33, 0], [0.921, 0.41], [1, 1]];
  for (let k = 1; k < pts.length; k++) if (x <= pts[k][0]) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  return 1;
}

function tickInductive(world, hero, def, i) {
  const s = state(world, hero), [lo, hi] = def.interval[i], rng = rngOf(world, hero);
  if (world.cutscene || !inCombat(world)) { s.inductiveAt = null; return; } // 規格 ShouldBeSuppressed：不在戰鬥時一直重設計時
  if (s.inductiveAt == null) { s.inductiveAt = world.tick + ticks(range(rng, lo, hi)); return; }
  if (world.tick < s.inductiveAt) return;
  s.inductiveAt = world.tick + ticks(range(rng, lo, hi));
  const k = curvePrediction(world, rng);
  const moving = hero.moving && hero.lastMoveTick >= world.tick - 3;
  const v = moving ? hero.stats.moveSpeed * (hero.currentMoveMultiplier?.(world) ?? 1) * def.predictSeconds * k : 0;
  const x = hero.x + Math.cos(hero.lastMoveDir ?? 0) * v, y = hero.y + Math.sin(hero.lastMoveDir ?? 0) * v;
  const heroId = hero.id;
  const id = curseBag(world, hero) === world ? -300000 - world.tick : -400000000 - world.tick * 4 - world.heroes.indexOf(hero); // 多人：同一個 tick 兩位英雄各一個預警，編號不能一樣
  emit(world, "telegraph", { areaId: id, shape: { kind: "circle", x, y, r: def.radius }, style: "curse", clock: "world", startTick: world.tick, hitTick: world.tick + ticks(def.delay) });
  schedule(world, def.delay, (w) => {
    emit(w, "telegraph.cancel", { areaId: id });
    emit(w, "curse.smite", { x, y, r: def.radius });
    const h = heroById(w, heroId); // 追的是被詛咒標記的那位英雄
    if (!h?.alive || (w.heroes.length > 1 && !isActiveHero(h)) || dist(h.x, h.y, x, y) > def.radius + h.r) return;
    dealDamage(w, { source: null, target: h, base: h.maxHp * def.damageMaxHp[i], type: "magic", element: "light", tags: { skill: "curse", unblockable: true }, origin: { x, y } });
  });
}

// ---------------------------------------------------------------- 淡憶

function tickFaintMemory(world, hero, def, i) {
  const s = state(world, hero), rng = rngOf(world, hero);
  s.faint ??= { nextAt: world.tick, last: null };
  if (world.tick < s.faint.nextAt) return;
  s.faint.nextAt = world.tick + ticks(def.refresh);
  const pool = ACTIVE.filter((slot) => hero.skills[slot] && slot !== s.faint.last);
  if (!pool.length) { s.faint.last = null; return; }
  const slot = pool[int(rng, pool.length)];
  s.faint.last = slot;
  lockSlot(world, hero, slot, def.seal[i]);
  emit(world, "curse.seal", { x: hero.x, y: hero.y, slot, seconds: def.seal[i] });
}

// ---------------------------------------------------------------- 夢遊

function tickSomnambulism(world, hero, def, i) {
  const s = state(world, hero), rng = rngOf(world, hero);
  const next = () => world.tick + ticks(def.interval[i] * range(rng, def.jitter[0], def.jitter[1]));
  s.somnAt ??= next();
  if (world.tick < s.somnAt) return;
  s.somnAt = next();
  if (world.cutscene || !inCombat(world) || hero.action || hero.statuses.stun || hero.castLock) return;
  const slots = [...ACTIVE, "movement"].filter((slot) => {
    const sk = hero.skills[slot];
    if (!sk || slotLocked(world, slot, hero) || (hero.statuses.silenced && slot !== "movement")) return false;
    return SKILL_HANDLERS[sk.def.behavior]?.canUse(world, hero, sk);
  });
  if (!slots.length) return;
  const slot = slots[int(rng, slots.length)];
  const sk = hero.skills[slot];
  // 規格依施放方式：方向（錐形／箭頭）隨機角度、點＝身邊射程內隨機一點、目標＝射程內隨機一個。本作的技能都讀英雄的瞄準點 → 一律瞄準射程內的隨機點（假設）
  const reach = sk.params.range ?? sk.params.maxDistance ?? sk.params.distance ?? 6;
  const a = nextFloat(rng) * Math.PI * 2, r = Math.sqrt(nextFloat(rng)) * reach;
  const saved = hero.input;
  hero.input = { ...saved, ax: hero.x + Math.cos(a) * Math.max(0.5, r), ay: hero.y + Math.sin(a) * Math.max(0.5, r), mx: Math.cos(a), my: Math.sin(a) };
  SKILL_HANDLERS[sk.def.behavior].use(world, hero, sk, slot);
  hero.input = { ...hero.input, ax: saved.ax, ay: saved.ay, mx: saved.mx, my: saved.my };
  emit(world, "curse.sleepwalk", { x: hero.x, y: hero.y, slot });
}

/** 說明與 HUD 用：這個詛咒在某強度的數值（陣列取那一格；誘夢病的區間寫成「4–7」）。 */
export function curseValues(id, strength) {
  const def = CURSES[id] ?? {}, i = Math.max(0, Math.min(2, (strength ?? 1) - 1)), out = {};
  for (const [k, v] of Object.entries(def)) {
    if (typeof v === "number") out[k] = v;
    else if (Array.isArray(v) && typeof v[0] === "number") out[k] = valueAt(v, i);
    else if (Array.isArray(v) && Array.isArray(v[0])) out[k] = `${v[i][0]}–${v[i][1]}`;
  }
  return out;
}
