// 三誓斷界者的三相轉換與適應（規格 portable/OATH_PHASE_TRANSITIONS.md、OATH_ADAPTATION.md；數值 content params.phaseSwitch／adaptation／rageShield）。
//   致死攔截：重刃／術式相生命設 1 並開始轉換；轉換中只設 1；雙刃相不攔截（真正死亡，交給 zone_special_primus_ending.js）。
//   轉換序列：爆震（r7 擊退＋暈 1，沒有傷害）→ 拋巨刃 → 等 2 秒 → 片塊請求（每 0.35 秒一把墜刃）→ 術式：適應球 → 起身 1 秒 → 準備 0.65／1.5
//     → 寫入新相位（術式：5 跳治療；雙刃：生命 5%＋衰減護盾）→ 再 postDaze 2.5 秒才解鎖與解除無敵。
//   適應：首領受傷時記時間、重刃相累計戰鬥秒數 T 與輸出因子 F；首領的傷害（處理器＝e.globalHitMods，在護甲與護盾之前）
//     轉換中 ×0，其他時候加 (目標最大生命×0.02＋目前生命×0.04＋護盾×0.1)×(原始傷害÷首領 AP)。
// 呼叫者：zone_special_primus.js（init、onFatal、preUpdate）。

import { emit, schedule } from "../world.js";
import { dist, angleTo } from "../geometry.js";
import { heal } from "../combat.js";
import { applyStatus } from "../statuses.js";
import { startCutscene } from "../cutscene.js";
import { ready } from "../enemies/common.js";
import { lerp, clamp, rollRange, shieldOf, clearTransient, displace, banner } from "./zone_special_kit.js";
import { sliceAt, sliceCenter, arenaState } from "./zone_special_primus_arena.js";
import { throwGreatBlade } from "./zone_special_primus_blades.js";
import { dropSword } from "./zone_special_primus_moves.js";

const FORMS = { force: "greatsword", adapt: "spells", rage: "dual" };
/** 武器模組：e.form（模擬用）＋e.drawFlags.form（draw_world 傳給繪製器 pose.flags、也進精靈快取鍵）。 */
export const setForm = (e, form) => { e.form = form; e.drawFlags = { form }; };
/** 規格「面向鏡頭角＋180」：本作鏡頭從畫面下方看，首領面向畫面下方。 */
const FACE_CAMERA = Math.PI / 2;

// ================================================================ 致死攔截（規格死亡攔截優先序零）

/** 回傳 true＝攔截（combat.js 把生命設 1）。轉換在下一個 preUpdate 開始（不在傷害結算中途換相）。 */
export function onFatal(world, e) {
  const ph = e.ai.phase;
  if (ph === "transition") return true; // 轉換中：設 1，不再啟動轉階
  if (ph === "force" || ph === "adapt") {
    if (!e.ai.pending) e.ai.pending = ph === "force" ? "adapt" : "rage";
    e.invulnUntil = Infinity;
    return true;
  }
  return false; // 雙刃相：真正死亡（共用死亡流程 → onDeath）
}

// ================================================================ 適應（規格 Se_..._Adaptation）

/** 建立：T＝0、F＝0、一份可修改的加成；訂閱首領受傷（incomingMods 只讀）與首領的傷害處理器（globalHitMods）。 */
export function installAdaptation(world, e) {
  e.ai.base = { maxHp: e.maxHp, ad: e.ad, ap: e.ap, speed: e.speed, attackSpeed: e.attackSpeed };
  e.ai.bonus = { hp: 0, damage: 0, speed: 0, rageHp: 0 };
  e.ai.combatTime = 0; e.ai.dealtFactor = 0; e.ai.lastHurt = -Infinity; e.ai.adaptation = true;
  e.incomingMods = [...(e.incomingMods ?? []), (w, self, hit, dealt) => { self.ai.lastHurt = w.enemyClock; return dealt; }];
  const A = e.params.adaptation;
  e.globalHitMods = [...(e.globalHitMods ?? []), (w, src, target, hit) => {
    if (src !== e || !e.ai.adaptation || target.team === e.team) return null; // 只處理首領對敵方／中立的傷害
    if (e.ai.phase === "transition") return { amp: -1, zero: true }; // ApplyRawMultiplier(0)：含元素狀態來源（combat.js 讀 zero＝0 傷害）
    if (hit.tags?.dot || hit.tags?.proc) return null; // 元素狀態來源：不計因子、不加值
    const c = (hit.base ?? 0) / e.ap; // 原始量 ÷ 首領當下 AP（沒有分母下限）
    if (e.ai.phase === "force") e.ai.dealtFactor += c / 1; // ÷ 存活英雄數（單人 1）
    return { flat: (target.maxHp * A.maxHp + Math.max(0, target.hp) * A.currentHp + shieldOf(target) * A.currentShield) * c };
  }];
}

/** 每個敵方 tick：只有重刃相、沒有傷害免疫、不在過場、距上次受傷嚴格小於 8 秒，才把 dt 加進 T。 */
export function trackCombat(world, e) {
  const A = e.params.adaptation;
  if (e.ai.phase !== "force" || e.invulnUntil > world.tick || world.cutscene) return;
  if ((world.enemyClock - e.ai.lastHurt) / 60 < A.hurtWindow) e.ai.combatTime += 1 / 60;
}

/** 三類球的請求量與球數（生命→傷害→速度）：球數＝ceil(請求÷每球量)，實際加值＝球數×每球量。T＝0 時 90/0＝∞ 由 clamp 取上限。 */
export function adaptationPlan(e) {
  const A = e.params.adaptation;
  const t = e.ai.combatTime, f = e.ai.dealtFactor;
  const request = {
    hp: clamp((A.desiredCombatTime / t) * 100 - 100, A.hpPctMin, A.hpPctMax) * A.hpScale,
    damage: lerp(A.damagePct[0], A.damagePct[1], (f - A.highFactor[0]) / (A.highFactor[1] - A.highFactor[0])),
    speed: lerp(A.speedPct[1], A.speedPct[0], (f - A.lowFactor[0]) / (A.lowFactor[1] - A.lowFactor[0])),
  };
  const per = { hp: A.hpPerOrb, damage: A.damagePerOrb, speed: A.speedPerOrb };
  const orbs = [];
  let at = 0;
  for (const type of ["hp", "damage", "speed"]) {
    const count = request[type] > 0 ? Math.ceil(request[type] / per[type]) : 0;
    for (let i = 0; i < count; i++) { orbs.push({ at, type, amount: per[type] }); at += A.orbGaps[type]; } // 末球後也等待
  }
  const count = (type) => orbs.filter((o) => o.type === type).length;
  return { ...request, request, orbs, seconds: at, actual: { hp: count("hp") * per.hp, damage: count("damage") * per.damage, speed: count("speed") * per.speed } };
}

/** 加成寫回屬性：最大生命%、AD%＋AP%、攻速%＋移速%（同一份加成，Rage 的 +80% 也加在最大生命%）。 */
export function applyBonus(e) {
  const b = e.ai.bonus, base = e.ai.base;
  e.maxHp = Math.round(base.maxHp * (1 + (b.hp + b.rageHp) / 100));
  e.ad = base.ad * (1 + b.damage / 100);
  e.ap = base.ap * (1 + b.damage / 100);
  e.speed = base.speed * (1 + b.speed / 100);
  e.attackSpeed = base.attackSpeed + b.speed / 100;
}

// ================================================================ 轉換（規格 Se_..._PhaseSwitcher.ChangePhase）

export function startPhaseChange(world, e, next) {
  const P = e.params.phaseSwitch;
  // 先停此狀態既有的協程（換一個序號，舊的排程全部作廢）
  const token = (e.ai.transitionToken ?? 0) + 1;
  e.ai.transitionToken = token;
  const live = () => e.alive && e.ai.transitionToken === token;
  const at = (seconds, fn) => schedule(world, seconds, (w) => { if (live()) fn(w); });
  clearTransient(world, e); // 取消原通道、位移、預警
  e.knock = null;
  e.ai.goldRain = null;
  e.ai.ice = null;
  e.dir = FACE_CAMERA;
  e.invulnUntil = Infinity; // 無限時長無敵容器
  e.ai.locked = true; // Everything block +1（AI 不行動）
  e.armorBroken = true; // 只換外觀，不改護甲
  e.ai.phase = "transition"; // −1
  e.ai.transition = { next, stage: "explode", start: world.tick };
  // 爆震：半徑 7 內的英雄，以首領位置為來源擊退 1.25／0.25 秒、暈眩 1 秒（沒有傷害）
  emit(world, "boss.sealStrike", { x: e.x, y: e.y });
  const h = world.hero;
  if (h?.alive && dist(e.x, e.y, h.x, h.y) <= P.explodeRadius + h.r) {
    const a = angleTo(e.x, e.y, h.x, h.y);
    displace(world, h, h.x + Math.cos(a) * P.knockback, h.y + Math.sin(a) * P.knockback, P.knockbackTime);
    applyStatus(world, h, "stun", { duration: P.stun, source: e });
  }
  if (e.form === "greatsword") throwGreatBlade(world, e); // 規格：仍持巨刃才拋
  setForm(e, "none");
  // 電影運鏡（本作設計，長度＝afterExplodeDelay，不改判定時序）：爆震 → 推近跪地的守衛 → 拉遠看全場
  const A = arenaState(world);
  startCutscene(world, {
    id: `trioath.phase.${next}`, seconds: P.afterExplode,
    shots: [
      { t: 0, focus: { entityId: e.id }, zoom: 1.35, ease: 0.25 },
      { t: 0.6, focus: { entityId: e.id }, zoom: 1.75, ease: 0.9 },
      { t: P.afterExplode - 0.35, focus: { x: A?.x ?? e.x, y: A?.y ?? e.y }, zoom: 0.9, ease: 0.5 },
    ],
    title: { nameKey: `enemy.trioath.form.${next}`, subKey: "enemy.trioath.name" },
  });
  at(P.afterExplode, (w) => {
    e.dir = FACE_CAMERA; // 重新朝鏡頭、進倒地循環
    e.ai.transition.stage = "down";
    const rise = () => standUp(w, e, next, at);
    if (next === "adapt") {
      const n = (w.primusArena?.slices ?? []).filter((s) => !s.broken).length; // 未破數（不先排除 inactive）
      breakSlices(w, e, n > P.keepUnbroken ? n - P.keepUnbroken : 0, at, () => giveOrbs(w, e, at, rise));
    } else breakSlices(w, e, P.rageBreakMax, at, rise);
  });
}

/**
 * 片塊請求：共同片塊列表快照洗牌；腳下那塊受保護；遍歷時跳過失效／已破／受保護，每把墜刃間隔 0.35 秒，
 * 到上限立刻返回（不等最後一次、也不等墜刃 1.5 秒命中）。
 */
function breakSlices(world, e, max, at, then) {
  const P = e.params.phaseSwitch;
  if (max <= 0) return then();
  const list = (world.primusArena?.slices ?? []).slice();
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rollRange(world, 0, i + 1)); [list[i], list[j]] = [list[j], list[i]]; } // 規格 Shuffle
  const guarded = sliceAt(world, e.x, e.y); // Ground RaycastAll：只保護最後找到的那一塊（本作每點只會在一塊上）
  let index = 0, count = 0;
  const step = (w) => {
    while (index < list.length) {
      const s = list[index++];
      if (s.broken || s === guarded) continue;
      dropSword(w, e, sliceCenter(w, s, e), s); // 已寫好的墜刃，綁片塊（轉換中傷害 ×0，破地與救回照片塊契約）
      count++;
      if (e.ai.transition) e.ai.transition.requests = count;
      if (count >= max) return then();
      return at(P.breakGap, step);
    }
    then(); // 可用片塊不足：實際少於請求
  };
  step(world);
}

/** 適應球生成序列（生命→傷害→速度）：每球建立在首領位置，1 秒後才把加值寫進同一份加成；序列等完不代表最後一球已抵達。 */
function giveOrbs(world, e, at, then) {
  if (!e.ai.adaptation) return then();
  const plan = adaptationPlan(e);
  e.ai.adaptationResult = plan;
  const delay = e.params.adaptation.orbDelay;
  const orbs = (world.primusOrbs ??= []);
  let i = 0;
  const next = (w) => {
    if (i >= plan.orbs.length) return then();
    const orb = plan.orbs[i];
    const gap = e.params.adaptation.orbGaps[orb.type]; // 每球後等待（末球也等）
    i++;
    const record = { type: orb.type, amount: orb.amount, x: e.x, y: e.y, entityId: e.id, born: w.tick, arrive: w.tick + Math.round(delay * 60), arrived: false };
    orbs.push(record); // 畫面讀（src/render/zone_packs/zone_special_primus.js）
    schedule(w, delay, () => {
      if (!e.alive || !e.ai.adaptation) return; // 父 actor 不是本適應狀態：不生效
      e.ai.bonus[orb.type] += orb.amount;
      applyBonus(e);
      record.arrived = true;
    });
    at(gap, next);
  };
  next(world);
}

/** 起身 1 秒 → 準備（術式 0.65／雙刃 1.5）→ 寫入新相位 → postDaze 2.5 秒後解鎖。 */
function standUp(world, e, next, at) {
  const P = e.params.phaseSwitch, index = next === "adapt" ? 0 : 1;
  e.ai.transition.stage = "rise";
  at(P.downEnd, (w) => {
    e.ai.transition.stage = "prepare";
    emit(w, "boss.charge", { entityId: e.id, seconds: P.prepare[index] });
    at(P.prepare[index], (w2) => {
      revealPhase(w2, e, next);
      at(P.postDaze, () => {
        e.ai.locked = false; // Everything block −1
        e.invulnUntil = 0; // 銷毀轉換無敵容器
        e.ai.transition = null;
        e.ai.nextThink = 0;
      });
    });
  });
}

/** 寫入新相位（既有 hook：普攻跟著 phase 換）；改斷步充能配置（不補滿）；術式 5 跳治療／雙刃生命 5%＋衰減護盾。行動仍鎖著。 */
function revealPhase(world, e, next) {
  const P = e.params.phaseSwitch;
  e.ai.phase = next;
  e.ai.transition.stage = "post";
  setForm(e, FORMS[next]);
  configureDash(world, e);
  emit(world, "camera.cue", { focus: { entityId: e.id }, zoom: 1.45, seconds: 1.4 });
  banner(world, next === "adapt" ? "trioathAdapt" : "trioathRage");
  if (next === "adapt") {
    // 共用治療：總量＝此時最大生命快照，5 跳、間隔 postDaze/10、第一跳立即；滿血時 heal 不補但照樣走跳數
    const per = e.maxHp / P.healTicks;
    for (let i = 0; i < P.healTicks; i++) {
      const fn = (w) => { if (e.alive) heal(w, e, per, "trioath"); };
      if (i === 0) fn(world); else schedule(world, i * (P.postDaze / 10), fn);
    }
  } else {
    e.hp = Math.max(1, e.maxHp * e.params.rageShield.startHp); // SetHealth(當下 maxHealth×0.05)
    startGuard(world, e);
    emit(world, "enemy.rage", { entityId: e.id, x: e.x, y: e.y });
  }
}

/** 斷步：maxCharges＝2、addedCharges＝2（只改配置，不在這裡補滿；目前有沒有可用的一格照舊）。 */
function configureDash(world, e) {
  const cd = e.moves.dash.cooldown, old = e.charges.dash;
  const count = old ? old.count : ready(world, e, "dash") ? 1 : 0;
  const nextAt = old ? old.next : Math.max(world.enemyClock, e.cooldowns.dash ?? 0);
  e.charges.dash = { max: 2, count: Math.min(2, count), next: count >= 2 ? world.enemyClock : nextAt, cooldown: cd, added: 2 };
}

// ================================================================ 雙刃相的衰減護盾（規格 Se_..._Rage_DecayingShield）

/** 先加最大生命 +80%，再記「加成後當下缺血」init、建立零量護盾；30 次、每 1/30 秒直接寫成 init×(i+1)/30。 */
function startGuard(world, e) {
  const R = e.params.rageShield;
  e.ai.bonus.rageHp = R.bonusHp * 100;
  applyBonus(e);
  const init = e.maxHp - e.hp;
  const shield = { amount: 0, until: Infinity, rage: true };
  e.shields.push(shield);
  e.ai.rageShield = { shield, init };
  for (let i = 0; i < R.rampSteps; i++) {
    const fn = () => { if (e.ai.rageShield?.shield === shield) { shield.amount = (init * (i + 1)) / R.rampSteps; if (!e.shields.includes(shield)) e.shields.push(shield); } };
    if (i === 0) fn(); else schedule(world, (R.ramp * i) / R.rampSteps, fn);
  }
}

/** 每個敵方 tick：沒有無敵且盾量 > 0 才向零扣 init/70×dt（受擊的減少走共用護盾流程）。70 秒不是銷毀計時，+80% 不移除。 */
export function tickGuard(world, e) {
  const r = e.ai.rageShield;
  if (!r || e.invulnUntil > world.tick || r.shield.amount <= 0) return;
  r.shield.amount = guardStep(r.init, r.shield.amount, 1 / 60, e.params.rageShield.duration, false);
}

/** 規格 guardAmount 的單步（測試用）：無敵時不變，否則向零扣 init/duration×dt。 */
export const guardStep = (init, amount, dt, duration, invulnerable) => (invulnerable ? amount : Math.max(0, amount - (init / duration) * dt));
