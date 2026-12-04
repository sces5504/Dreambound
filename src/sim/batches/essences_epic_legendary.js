// 模擬處理器批次「essences_epic_legendary」：史詩／傳說／獨特精華（資料在 src/content/batches/essences_epic_legendary.js）。
// 每個處理器 (world, hero, skill, p, quality)：建英雄時由 src/sim/essences.js applyEssences 呼叫；skill＝精華所在槽的技能（空槽為 null，只套持有者部分）。
// 行為照規格 behavior/csharp/Gem_*.cs；本作的差異寫在各處理器註解（「本作設計」／「假設」）。共用小工具在 essences_epic_legendary_kit.js。

import { emit, schedule, ticks, enemiesOf, addEntity, moveEntity, nearestEnemyOf } from "../world.js";
import { dist, dist2, angleTo, wrapAngle } from "../geometry.js";
import { nextFloat, int } from "../rng.js";
import { seatTag, matesOf } from "../heroes.js";
import { heal, addShield } from "../combat.js";
import { applyStatus, applyElement, elementStacks } from "../statuses.js";
import { spawnProjectile } from "../projectiles.js";
import { cutCooldown, cutCooldownRatio, skillReady } from "../skills/skill_common.js";
import { grantUnstoppable } from "../skills/skill_kit.js";
import { gemTimer } from "../essences.js"; // 精華冷卻登錄（「減少所有精粹冷卻」的效果用）
import { SKILL_HANDLERS } from "../skills/index.js";
import { gv, clamp01, every, elemOf, inCombat, isBossLike, setArmorBonus, setStatBonus, castEmpower, gemDamage, enemiesNear, selfDamage, essenceEvent, activeSkills, setCdMult, selfDot, immune, evalCurve } from "./essences_epic_legendary_kit.js";
import { skillHealFilter } from "./essences_common_rare_kit.js";
import { showGemStacks } from "../gem_stacks.js"; // 精華層數給 HUD 看（使用者 2026-12-04）

const bonusHp = (h) => Math.max(0, h.maxHp - h.baseMaxHp);
const isEnemy = (h, t) => t && t.team !== h.team;
/** 規格的技能急速 H → 冷卻倍率 1/(1+H/100)；把「冷卻倍率」換回等效急速（本作的 skill.haste 是加總的急速）。 */
const hasteForMult = (mult) => 100 * (1 / Math.max(0.05, mult) - 1);
/** 技能急速加成（可正可負）：用 key 記住目前加了多少，重設時先扣回。 */
function setSkillHaste(skill, key, value) {
  const st = (skill.elHaste ??= {}); // 存在技能實例本身（不是 state）：rebuildHero 會沿用舊 state，但 haste 是重新算的
  skill.haste += value - (st[key] ?? 0);
  st[key] = value;
}

/** 合綴／未綴雙頁的持有代價（規格 SELECTED_ESSENCES_03）：持有者不是綴頁時，每次邏輯更新抽樣 <0.1 → 最大生命 1.5% 的 Pure 持續傷害（護盾可吸收、免疫中無效）。
 *  假設：「每次邏輯更新」＝每個模擬 tick（60Hz）；規格明寫不乘 dt。 */
function storyCost(world, hero, p) {
  if (hero.contentId === p.freeHero) return;
  every(world, hero, 1 / 60, (w) => { if (nextFloat(w.rng) < p.costChance) selfDot(w, hero, hero.maxHp * p.costHp, { pure: true }); });
}

const essences = {
  // ===== 史詩 =====
  /** 霜震核（Gem_E_Aftershock）：施放完成 0.85 秒後在身邊放寒冷衝擊波；每命中一個敵人護甲 +N（最多 5 個，首領直接滿），持續到下次施放。 */
  elAftershock(world, hero, skill, p, q, gem) {
    if (!skill) return;
    const apR = gv(p.apRatio, q), hpR = gv(p.hpRatio, q), perHit = gv(p.armorPerHit, q);
    showGemStacks(hero, gem, 0);
    skill.onCast.push((w, h) => {
      setArmorBonus(w, h, `aftershock${skill.slot}`, 0); // 規格：施放時先移除上一層護甲
      showGemStacks(h, gem, 0);
      schedule(w, p.delay, (w2) => {
        if (!h.alive) return;
        emit(w2, "essence.proc", { kind: "elFrostQuake", x: h.x, y: h.y });
        let hits = 0;
        for (const t of enemiesNear(w2, h, h.x, h.y, p.radius)) {
          const r = gemDamage(w2, h, t, apR * h.stats.abilityPower + hpR * bonusHp(h), { element: "cold", knockup: p.knockup, origin: { x: h.x, y: h.y }, tag: "aftershock" });
          if (!r) continue;
          applyStatus(w2, t, "stun", { duration: p.stun, source: h });
          hits += t.boss ? p.maxHits : 1;
        }
        setArmorBonus(w2, h, `aftershock${skill.slot}`, Math.min(p.maxHits, hits) * perHit);
        showGemStacks(h, gem, Math.min(p.maxHits, hits)); // 護甲層數（到下次施放）
      });
    });
  },

  /** 寒漠鱗（Gem_E_Apathy）：持有者全部傷害 −25%；此技能造成寒冷傷害時護甲 +N 5 秒（重設計時）。 */
  elApathy(world, hero, skill, p, q) {
    hero.globalHitMods.push(() => ({ amp: -p.reduce }));
    if (!skill) return;
    const armor = gv(p.armor, q);
    skill.onSkillHit.push((w, h, t, hit) => {
      if (elemOf(skill, hit) !== "cold") return;
      if (!h.elArmor?.apathy) emit(w, "essence.proc", { kind: "elApathyArmor", x: h.x, y: h.y });
      setArmorBonus(w, h, "apathy", armor, p.duration);
    });
  },

  /** 綻芽接（Gem_E_Blossom）：此技能傷害 −70%；造成傷害時把傷害量的一部分轉為治療，治療 20 格內隨機一位友方（自己與多人的隊友；
   *  權重＝clamp(1−生命比例, 0.001, 1)，越缺血越容易被選到）。只有自己一個候選時不抽亂數（單人＝自己，結果不變）。 */
  elBlossom(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gv(p.ratio, q);
    skill.hitMods.push(() => ({ amp: -p.reduce }));
    skill.onSkillHit.push((w, h, t, hit, r) => {
      if (!r?.amount) return;
      const pool = [h, ...matesOf(w, h, h, 20)];
      let who = h;
      if (pool.length > 1) {
        const weights = pool.map((e) => Math.min(1, Math.max(0.001, 1 - e.hp / Math.max(1, e.maxHp))));
        let roll = nextFloat(w.rng) * weights.reduce((a, b) => a + b, 0);
        who = pool[pool.length - 1];
        for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll < 0) { who = pool[i]; break; } }
      }
      if (heal(w, who, r.amount * ratio, "essence") > 0) emit(w, "essence.proc", { kind: "elBloomHeal", x: who.x, y: who.y });
    });
  },

  /** 息戰露（Gem_E_Clemency，規格 SELECTED_ESSENCES_01）：此技能對敵人的每筆傷害 → 回復 已結算傷害量（不加回打死時溢出的部分）× ratio。 */
  elClemency(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gv(p.ratio, q);
    skill.onSkillHit.push((w, h, t, hit, r) => {
      if (!r?.amount || t.team === h.team) return;
      if (heal(w, h, (r.amount - (r.discarded ?? 0)) * ratio, "elClemency") > 0 && w.tick % 6 === 0) emit(w, "essence.proc", { kind: "elMercyHeal", x: h.x, y: h.y });
    });
  },

  /** 緋綻核（Gem_E_Crimson）：每第 4 次普攻命中主目標 → 緋紅爆炸（暗屬性物理、半徑 ×(1+暴擊率)），每命中一個回復，首領加倍。 */
  elCrimson(world, hero, skill, p, q) {
    const adR = gv(p.adRatio, q), healR = gv(p.healAd, q);
    hero.hooks.onHit.push((w, h, t, hit) => {
      if (!hit.tags?.basic || hit.tags.primary === false || hit.tags.comboIndex !== 3) return;
      const x = t.x, y = t.y, r = p.radius * (1 + h.stats.critChance);
      schedule(w, p.delay, (w2) => {
        if (!h.alive) return;
        emit(w2, "essence.proc", { kind: "elCrimsonBurst", x, y });
        for (const e of enemiesNear(w2, h, x, y, r)) {
          if (!gemDamage(w2, h, e, adR * h.stats.attackDamage, { type: "physical", element: "dark", origin: { x, y }, tag: "crimsonBloom" })) continue;
          heal(w2, h, healR * h.stats.attackDamage * (isBossLike(e) ? 1 + p.bossHeal : 1), "essence");
        }
      });
    });
  },

  /** 危弦核（Gem_E_Direness）：每 ≥0.25 秒依生命比例 h 寫入此技能的獨立冷卻倍率 1 − r×q（r＝1−1/(1+H/100)、q＝1−clamp01((h−0.5)/0.5)），與其他冷卻加成相乘。 */
  elDireness(world, hero, skill, p, q) {
    if (!skill) return;
    const maxReduced = 1 - 1 / (1 + gv(p.haste, q) / 100);
    const update = () => {
      const k = 1 - clamp01((hero.hp / hero.maxHp - p.threshold) / (1 - p.threshold));
      setCdMult(skill, "direness", 1 - maxReduced * k);
    };
    schedule(world, 0, () => { if (hero.alive) update(); }); // 規格：裝備流程不立即更新；第一次權威更新（上次時間 0）就會更新
    every(world, hero, p.interval, update);
  },

  /** 鎮域璽（Gem_E_Domination）：暴擊率 +20%；暴擊傷害加成＝min(保存的累積量, 上限)（×(1+加成)，同 DAMAGE_SYSTEM 的連續倍率）。
   *  普攻暴擊命中：累積量已達上限 → 夾回上限；否則 +0.003 且「這一下不夾上限」（可短暫超過，下次暴擊或重裝才夾回）。累積量存 gem.state.acc（整局跟著精華走）。 */
  elDomination(world, hero, skill, p, q, gem = { state: {} }) {
    hero.stats.critChance += p.critChance;
    const max = gv(p.max, q), st = gem.state;
    if (st.acc === undefined && st.crits !== undefined) st.acc = st.crits * p.perCrit; // 舊存檔（存暴擊次數）
    delete st.crits;
    st.acc = Math.min(st.acc ?? 0, max);
    let applied = st.acc;
    hero.stats.critMultiplier *= 1 + applied;
    showGemStacks(hero, gem, st.acc / p.perCrit);
    hero.hooks.onCrit.push((w, h, t, hit) => {
      if (!hit.tags?.basic) return;
      if (st.acc >= max) { st.acc = max; emit(w, "essence.proc", { kind: "elDominionCrit", x: t.x, y: t.y }); }
      else st.acc += p.perCrit;
      h.stats.critMultiplier *= (1 + st.acc) / (1 + applied);
      applied = st.acc;
      showGemStacks(h, gem, st.acc / p.perCrit);
    });
  },

  /** 雙獠牙（Gem_E_Fangs）：每第 4 次普攻必暴；普攻暴擊命中主目標 → 此技能冷卻縮短，0.15 與 0.25 秒後各射一枚獠牙（最近的敵人）。 */
  elFangs(world, hero, skill, p, q) {
    if (!hero.basicCritEvery) hero.basicCritEvery = p.every;
    const cut = gv(p.cdCut, q), adR = gv(p.adRatio, q);
    hero.hooks.onCrit.push((w, h, t, hit) => {
      if (!hit.tags?.basic || (hit.tags.effect ?? 1) < 0.999) return; // 規格：普攻暴擊且攻擊效果強度 ≥0.999（次目標強度不足）；不限於必暴造成的暴擊
      if (skill) cutCooldown(w, skill, cut);
      for (const delay of [0.15, 0.25]) {
        schedule(w, delay, (w2) => {
          if (!h.alive) return;
          const target = nearestEnemyOf(w2, h.team, h.x, h.y, p.range);
          if (!target) return;
          spawnProjectile(w2, {
            source: h, team: h.team, x: h.x, y: h.y, dir: angleTo(h.x, h.y, target.x, target.y), speed: p.speed, r: 0.25, maxDist: p.range + 4,
            passWalls: true, homingId: target.id, turnRate: 12, damage: 0, style: "blade", tags: { proc: true, skill: "twinFang" },
            onHitRaw: (w3, e) => { gemDamage(w3, h, e, adR * h.stats.attackDamage, { type: "physical", tag: "twinFang" }); emit(w3, "essence.proc", { kind: "elFangHit", x: e.x, y: e.y, dir: angleTo(h.x, h.y, e.x, e.y) }); return true; },
          });
        });
      }
    });
  },

  /** 赤脈珠（Gem_E_Fever＋Se_Gem_E_Fever_LivingBomb）：此技能火焰傷害 → 目標沒有本角色的熱疫才上（不刷新）；2 秒後或狀態提早銷毀（目標死亡）時，
   *  在目標位置爆炸：讀當下火焰層數 s，半徑 1.5×(1+min(s,25)×0.3)、傷害 0.65 AP ×(1+0.1s)（不封頂），A＝0.1s>0.25 時暴擊旗標；proc 0.5、火焰。施放者死亡取消。 */
  elFever(world, hero, skill, p, q) {
    if (!skill) return;
    const apR = gv(p.apRatio, q);
    skill.onSkillHit.push((w, h, t, hit, res) => {
      if (elemOf(skill, hit, res) !== "fire" || t.team === h.team || t.elFever) return;
      t.elFever = true;
      const end = w.tick + ticks(p.delay);
      every(w, h, 1 / 60, (w2) => {
        if (t.alive && w2.tick < end) return;
        t.elFever = false;
        const stacks = elementStacks(t, "fire"), A = stacks * p.ampPerStack;
        const x = t.x, y = t.y, r = p.radius * (1 + Math.min(stacks, 25) * p.radiusPerStack);
        emit(w2, "essence.proc", { kind: "elFeverBurst", x, y, r });
        const base = apR * h.stats.abilityPower * (1 + A);
        for (const e of enemiesNear(w2, h, x, y, r)) gemDamage(w2, h, e, base, { element: "fire", proc: p.proc, critFlag: A > 0.25, origin: { x, y }, tag: "feverSeed" });
        return false;
      });
    });
  },

  /** 百變身法（Gem_E_Flexibility）：此技能沒有回滿（單充能＝冷卻中；多充能＝目前充能未滿）時，受到的傷害 ×(1−div)，div＝1−1/(D+1)；
   *  延後總額 C×div×0.8 ≥0.7 才分 10 跳（最後一筆還有 10 跳就併入，否則新增一筆），< 0.7 仍保留減傷但不延後。
   *  每次距上次檢查嚴格超過 0.4 秒結算一跳（逆序：0 跳的先刪，其餘扣一跳累加），以 Default（過護甲、護盾先吸收）傷害自己。
   *  待付清單存 gem.state.reed（換配裝重建英雄不是卸下，繼續扣；跨房也保留）。未做：真正卸下時一次付清（Pure）。 */
  elFlexibility(world, hero, skill, p, q, gem = { state: {} }) {
    if (!skill) return;
    const div = 1 - 1 / (gv(p.split, q) + 1);
    const pending = (gem.state.reed ??= []);
    const full = (w) => (skill.maxCharges > 1 ? skill.charges >= skill.maxCharges : w.tick >= skill.cooldownUntil);
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.push((w, h, hit, amount) => {
      if (amount <= 0 || full(w)) return amount;
      const later = amount * div * p.keep;
      if (later >= 0.7) {
        const last = pending[pending.length - 1], per = later / p.ticks;
        if (last && last.left === p.ticks) last.per += per;
        else pending.push({ per, left: p.ticks });
      }
      return amount * (1 - div);
    });
    let lastCheck = -1e9;
    every(world, hero, 1 / 60, (w) => {
      if (!pending.length || w.tick - lastCheck <= ticks(p.interval)) return;
      lastCheck = w.tick;
      let sum = 0;
      for (let i = pending.length - 1; i >= 0; i--) {
        if (pending[i].left <= 0) { pending.splice(i, 1); continue; }
        pending[i].left--;
        sum += pending[i].per;
      }
      if (sum > 0) { selfDot(w, hero, sum); if (w.tick % 2 === 0) emit(w, "essence.proc", { kind: "elReedSplit", x: hero.x, y: hero.y }); }
    });
  },

  /** 鈍感外殼（Gem_E_Insensitivity）：戰鬥中施放完成 → 4 秒行走布彈（已有就帶入 max(原累積,1)，沒有從 1 開始；非戰鬥不刷新）。
   *  每累積滿 2 距離（等號算）沿這一步的線段插值出候選點；每個候選等 0–0.15 秒，再另抽單位球面偏移（取水平分量）放彈；彈 0.5 秒後爆：2.8 格、0.7 AP 火焰魔法、proc 1。 */
  elInsensitivity(world, hero, skill, p, q) {
    if (!skill) return;
    const apR = gv(p.apRatio, q);
    const st = { acc: 0, until: 0, lx: 0, ly: 0, running: false, active: false };
    const bomb = (w, h, cx, cy) => {
      schedule(w, nextFloat(w.rng) * 0.15, (w2) => {
        const z = nextFloat(w2.rng) * 2 - 1, a = nextFloat(w2.rng) * Math.PI * 2, rr = Math.sqrt(1 - z * z); // Random.onUnitSphere 的水平分量
        const bx = cx + Math.cos(a) * rr, by = cy + Math.sin(a) * rr;
        // 畫面（2026-11-30 使用者指示）：炸彈從英雄身上丟出去，飛 delay 秒剛好落在放彈點＝爆炸（傷害）那一刻。
        //   只是看得見的投射物：damage 0、不碰撞（onHitRaw 回 false）；外觀＝投射物 style "skill" 用這個精華的顏色。
        const d = dist(h.x, h.y, bx, by);
        if (d > 0.2) {
          const shot = spawnProjectile(w2, { source: h, team: h.team, x: h.x, y: h.y, dir: angleTo(h.x, h.y, bx, by), speed: d / p.delay, r: 0.25, maxDist: d, passWalls: true, damage: 0, style: "skill", onHitRaw: () => false, tags: { slot: skill.slot } });
          shot.skillId = "essence.ember_step_mine";
        }
        schedule(w2, p.delay, (w3) => {
          if (!h.alive) return;
          emit(w3, "essence.proc", { kind: "elEmberMine", x: bx, y: by, r: p.radius });
          for (const e of enemiesNear(w3, h, bx, by, p.radius)) gemDamage(w3, h, e, apR * h.stats.abilityPower, { element: "fire", origin: { x: bx, y: by }, tag: "emberStep" });
        });
      });
    };
    skill.onCast.push((w, h) => {
      if (!inCombat(w)) return;
      st.acc = st.active ? Math.max(st.acc, 1) : 1;
      st.active = true;
      st.until = w.tick + ticks(p.duration);
      st.lx = h.x; st.ly = h.y;
      if (st.running) return;
      st.running = true;
      every(w, h, 1 / 60, (w2) => {
        if (w2.tick > st.until) { st.running = false; st.active = false; st.acc = 0; return false; }
        const x0 = st.lx, y0 = st.ly, d = dist(x0, y0, h.x, h.y);
        st.lx = h.x; st.ly = h.y;
        if (d > 1000) return;
        let along = p.perDist - st.acc; // 這一步裡第一個門檻的位置
        st.acc += d;
        while (st.acc >= p.perDist) {
          const f = d > 0 ? clamp01(along / d) : 1;
          bomb(w2, h, x0 + (h.x - x0) * f, y0 + (h.y - y0) * f);
          st.acc -= p.perDist;
          along += p.perDist;
        }
      });
    });
  },

  /** 洞明眼（Gem_E_Insight）：此技能造成傷害（每 3 秒一次）→ 目標周圍 5 格最近的 N 個敵人依序受光屬性傷害，所有技能急速 +N 5 秒。 */
  elInsight(world, hero, skill, p, q) {
    if (!skill) return;
    const apR = gv(p.apRatio, q), haste = gv(p.haste, q), n = Math.round(gv(p.count, q));
    const st = { readyAt: 0 };
    gemTimer(hero, () => st);
    skill.onSkillHit.push((w, h, t) => {
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      enemiesNear(w, h, t.x, t.y, p.radius).slice(0, n).forEach((e, i) => {
        schedule(w, p.startDelay + p.interval * i, (w2) => {
          if (!h.alive || !e.alive) return;
          emit(w2, "essence.proc", { kind: "elInsightLight", x: e.x, y: e.y });
          // 2026-11-30 使用者指示：傷害在光擊落下那一刻（impactDelay 秒後）；鎖定同一個目標（還活著才打）
          schedule(w2, p.impactDelay, (w3) => { if (h.alive && e.alive) gemDamage(w3, h, e, apR * h.stats.abilityPower, { element: "light", proc: p.proc, origin: { x: h.x, y: h.y }, tag: "insightEye" }); });
        });
      });
      const token = (h.elInsightToken ?? 0) + 1;
      h.elInsightToken = token;
      for (const s of activeSkills(h)) setSkillHaste(s, "insight", haste);
      schedule(w, p.duration, () => { if (h.elInsightToken === token) for (const s of activeSkills(h)) setSkillHaste(s, "insight", 0); });
    });
  },

  /** 逆序法環（Gem_E_Inversion）：此技能冷卻 ×1.2（固定，不隨品質）；對敵人的每筆傷害逐擊翻轉元素（火↔寒、暗↔光，無元素不變）並 ×(1+amp)。
   *  優先值 −1000：比黯潮鉤／燼脈砂的 −2000 轉換早，所以技能已有元素轉換（convertElement）時以轉換為準。同一封包只放大一次（每次 dealDamage 一個封包）。 */
  elInversion(world, hero, skill, p, q) {
    if (!skill) return;
    setCdMult(skill, "inversion", 1 + p.cdAmp);
    const amp = gv(p.amp, q);
    const INV = { fire: "cold", cold: "fire", light: "dark", dark: "light" };
    skill.hitMods.push((w, h, t, hit, element) => {
      if (t.team === h.team) return null;
      return skill.convertElement || !INV[element] ? { amp } : { amp, element: INV[element] };
    });
  },

  /** 鐵償片（Gem_E_Metal）：擊殺敵人（任何方式）→ 此技能冷卻 −N 秒。 */
  elMetal(world, hero, skill, p, q) {
    if (!skill) return;
    const cut = gv(p.cdCut, q);
    hero.hooks.onKill.push((w, h) => {
      if (skillReady(w, skill)) return;
      cutCooldown(w, skill, cut);
      emit(w, "essence.proc", { kind: "elIronToll", x: h.x, y: h.y });
    });
  },

  /** 巨力脈輪（Gem_E_Might）：最大生命 +N（持有者）；此技能對敵人的傷害 ×(1+A)，A＝最大生命/70×0.01 的快取（每 ≥1 秒更新，第一次在建英雄後的第一個 tick）。 */
  elMight(world, hero, skill, p, q) {
    hero.stats.maxHp += gv(p.hp, q);
    if (!skill) return;
    const st = { A: 0 };
    const update = () => { st.A = (hero.maxHp / p.unit) * p.ampPerUnit; };
    schedule(world, 0, () => { if (hero.alive) update(); });
    every(world, hero, p.interval ?? 1, update);
    skill.hitMods.push((w, h, t) => (t.team !== h.team && st.A > 0 ? { amp: st.A } : null));
  },

  /** 黑曜壁壘（Gem_E_Obsidian＋Se_Gem_E_Obsidian_EmpowerAttack）：施放完成 → 普攻冷卻以比例 1 重設；重建 5 秒強化（一次普攻強化）。
   *  下一次攻擊效果消耗強化；若是普攻，同一下普攻（同 tick）的其他受害者也各吃一次（規格：預留的普攻實例對每個受害者執行回呼）。
   *  每個回呼：追加 1.25 AD 暗屬性（物理）× 強度、proc × 強度；此技能冷卻 −N 秒只在第一次回呼做一次（_didReduce）。 */
  elObsidian(world, hero, skill, p, q) {
    if (!skill) return;
    const adR = gv(p.adRatio, q), cut = gv(p.cdCut, q);
    const st = { until: 0, open: false, swingTick: -1, didReduce: false };
    skill.onCast.push((w, h) => {
      cutCooldownRatio(w, h.skills.basic, 1);
      Object.assign(st, { until: w.tick + ticks(p.window), open: true, swingTick: -1, didReduce: false });
    });
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      const sameSwing = st.swingTick === w.tick && info.hit?.tags?.basic;
      if (!sameSwing) {
        if (!st.open || w.tick > st.until) return;
        st.open = false;
        st.swingTick = info.hit?.tags?.basic ? w.tick : -1;
      }
      if (!st.didReduce) { st.didReduce = true; cutCooldown(w, skill, cut); }
      emit(w, "essence.proc", { kind: "elObsidianHit", x: t.x, y: t.y });
      gemDamage(w, h, t, adR * h.stats.attackDamage * info.strength, { type: "physical", element: "dark", proc: info.strength, tag: "obsidianLure" });
    });
  },

  /** 終焉刻（Gem_E_Omega）：技能可施放時每秒 +1 層（滿 20），施放時這次施放的傷害 +層數×(最大值/20) 並暴擊。 */
  elOmega(world, hero, skill, p, q, gem) {
    if (!skill) return;
    const max = gv(p.max, q), rate = max / p.stacks;
    const S = () => (skill.state.elOmega ??= { amp: 0 }); // 跨重建保留（rebuildHero 沿用 state）
    showGemStacks(hero, gem, S().amp / rate);
    every(world, hero, p.interval, (w) => { const st = S(); if (skillReady(w, skill) && st.amp < max) { st.amp = Math.min(max, st.amp + rate); showGemStacks(hero, gem, st.amp / rate); } });
    const emp = castEmpower(skill, "elOmegaCast", {
      ready: () => S().amp > 0,
      consume: (w) => { const st = S(); const amp = st.amp; st.amp = 0; showGemStacks(hero, gem, 0); emit(w, "essence.proc", { kind: "elFinalCast", x: hero.x, y: hero.y }); return { amp }; },
    });
    skill.onCast.push((w) => emp.tryConsume(w));
    skill.hitMods.push((w) => { const d = emp.tryConsume(w); return d ? { amp: d.amp, critFlag: true } : null; });
  },

  /** 乘隙羽（Gem_E_Opportunity）：施放完成 → 迴避冷卻（補充中的那一格）−N 秒；8 秒一次。 */
  elOpportunity(world, hero, skill, p, q) {
    if (!skill) return;
    const cut = gv(p.cut, q);
    const st = { readyAt: 0 };
    gemTimer(hero, () => st);
    skill.onCast.push((w, h) => {
      const mv = h.skills.movement;
      if (w.tick < st.readyAt || !mv || mv.charges >= mv.maxCharges) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      cutCooldown(w, mv, cut);
      emit(w, "essence.proc", { kind: "elGapFeather", x: h.x, y: h.y });
    });
  },

  /** 合綴雙頁（Gem_E_OurStory_Completed）：AD、AP +保存的 statPct%（綴頁星座「我們的故事」三階 10／20／30，由未綴雙頁轉入）；
   *  疾頁行（綴頁的迴避 bismuthSprint）產生的移速／攻速狀態 ×(1+dodgeAmp)（不延長時間）。持有代價見 storyCost。
   *  dodgeAmp：物品資料沒有時依星座三階表推回（statPct 10／20／30 → 0.3／0.4／0.5，假設），再沒有用資料預設。 */
  elOurStoryDone(world, hero, skill, p, q, gem = {}) {
    const v = gem.entry?.statPct !== undefined ? gem.entry.statPct / 100 : gv(p.stat, q); // 沒有星座資料時：本作假設的成長值
    hero.stats.attackDamage *= 1 + v;
    hero.stats.abilityPower *= 1 + v;
    const e = gem.entry ?? {};
    const dodgeAmp = e.dodgeAmp ?? (e.statPct !== undefined ? 0.2 + e.statPct / 100 : p.dodgeAmp);
    hero.hooks.onDodge.push((w, h) => {
      if (h.skills.movement?.def.behavior !== "bismuthSprint") return;
      schedule(w, 0, () => {
        for (const b of h.buffs) if ((b.key === "bismuthSprint" || b.key === "bismuthSprintHaste") && !b.ourStory) { b.amount *= 1 + dodgeAmp; b.ourStory = true; }
      });
    });
    storyCost(world, hero, p);
  },

  /** 未綴雙頁（Gem_E_OurStory_Unfinished）：擊殺／助攻 Monster 計數（gem.state.kills，整局保留），每滿 75 品質 +50；品質達 500 時由 run 層換成合綴雙頁（清房時，src/run/gem_effects.js applyClearGains）。
   *  未完成時沒有 AD/AP 或移動加成；持有代價同合綴雙頁。 */
  elOurStoryDraft(world, hero, skill, p, q, gem = { state: {} }) {
    hero.hooks.onKill.push((w, h, t) => {
      if (!gem.uid || t.type !== "enemy" || t.team === h.team) return;
      gem.state.kills = (gem.state.kills ?? 0) + 1;
      if (gem.state.kills % p.killCount !== 0) return;
      const gq = (w.stats.gemQuality ??= {});
      gq[gem.uid] = (gq[gem.uid] ?? 0) + p.addedQuality;
    });
    storyCost(world, hero, p);
  },

  /** 滿溢電荷（Gem_E_Overload）：施放完成 → 取當下生命 20% 為總支付，分 5 跳（首跳立即、之後每 0.125 秒；每跳夾到 0…生命−1，Pure、忽略護盾與免疫）；
   *  這次施放的傷害（對敵人）×(1+amp) 並暴擊、此技能的治療 ×(1+amp)（治療暴擊本作沒有）。「這次施放」用 kit 的 castEmpower。 */
  elOverload(world, hero, skill, p, q) {
    if (!skill) return;
    const amp = gv(p.amp, q);
    const pay = (w, total) => {
      const per = total / p.payTicks;
      for (let i = 0; i < p.payTicks; i++) {
        const tick = (w2) => { if (hero.alive) selfDamage(w2, hero, Math.min(per, hero.hp - 1)); };
        if (i === 0) tick(w); else schedule(w, i * p.payInterval, tick);
      }
    };
    const emp = castEmpower(skill, "elOverloadCast", {
      ready: () => true,
      consume: (w) => { pay(w, hero.hp * p.hpCost); emit(w, "essence.proc", { kind: "elOverloadCost", x: hero.x, y: hero.y }); return { amp }; },
    });
    skill.onCast.push((w) => emp.tryConsume(w));
    skill.hitMods.push((w, h, t) => (t.team !== h.team && emp.tryConsume(w) ? { amp, critFlag: true } : null));
    const mine = skillHealFilter(skill);
    (hero.healMods ??= []).push((w, h, amount, reason, opts) => (emp.active(w) && mine(w, h, reason, opts) ? amount * (1 + amp) : amount));
  },

  /** 痛漣石（Gem_E_Pain）：此技能每次傷害 → 目標周圍其他敵人受該次傷害 ×N（同元素，觸發係數 ×0.35）。 */
  elPain(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gv(p.ratio, q);
    skill.onSkillHit.push((w, h, t, hit, r) => {
      if (!r?.amount) return;
      const others = enemiesNear(w, h, t.x, t.y, p.radius).filter((e) => e !== t);
      if (!others.length) return;
      if (w.tick % 4 === 0) emit(w, "essence.proc", { kind: "elPainRipple", x: t.x, y: t.y });
      for (const e of others) gemDamage(w, h, e, r.amount * ratio, { type: "true", element: elemOf(skill, hit), proc: (hit.proc ?? 1) * p.procMult, origin: { x: t.x, y: t.y }, tag: "painRipple" });
    });
  },

  /** 獵首牙（Gem_E_Predation）：此技能對首領／小頭目／獵人 +N；擊敗獵人／首領掉力量寶珠，撿到隨機 +1 AD／+1 AP／+5 最大生命。
   *  本作目前：寶珠的屬性只在該房間有效（跨房間保留需要 run 層，見交接文件）。 */
  elPredation(world, hero, skill, p, q) {
    if (skill) { const amp = gv(p.amp, q); skill.hitMods.push((w, h, t) => (isBossLike(t) ? { amp } : null)); }
    hero.hooks.onKill.push((w, h, t) => {
      const n = t.boss ? p.bossOrbs : t.hunter ? p.hunterOrbs : 0;
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n)) * Math.PI * 2;
        const orb = addEntity(w, { type: "pickup", kind: "elPowerOrb", team: "neutral", x: t.x + Math.cos(a) * 0.8, y: t.y + Math.sin(a) * 0.8, r: 0.3 });
        emit(w, "orb.drop", { x: orb.x, y: orb.y });
        every(w, h, 0.1, (w2) => {
          if (!orb.alive) return false;
          if (dist2(orb.x, orb.y, h.x, h.y) > (1 + h.r) ** 2) return;
          orb.alive = false;
          const roll = int(w2.rng, 3);
          if (roll === 0) h.stats.attackDamage += p.ad;
          else if (roll === 1) h.stats.abilityPower += p.ap;
          else { h.stats.maxHp += p.hp; h.maxHp = Math.round(h.stats.maxHp); h.hp += p.hp; }
          emit(w2, "essence.proc", { kind: "elPreyOrb", x: h.x, y: h.y });
          essenceEvent(w2, { id: "essence.prey_hunter_fang", kind: "statGain", stat: ["attackDamage", "abilityPower", "maxHp"][roll], amount: [p.ad, p.ap, p.hp][roll], ...seatTag(w2, h) });
          return false;
        });
      }
    });
  },

  /** 守壁符（Gem_E_Protection）：施放完成 → 護甲 +N 並不可阻擋 3 秒；5 秒一次。 */
  elProtection(world, hero, skill, p, q) {
    if (!skill) return;
    const armor = gv(p.armor, q);
    const st = { readyAt: 0 };
    gemTimer(hero, () => st);
    skill.onCast.push((w, h) => {
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      setArmorBonus(w, h, "bulwark", armor, p.duration);
      grantUnstoppable(w, h, p.duration);
      emit(w, "essence.proc", { kind: "elBulwark", x: h.x, y: h.y });
    });
  },

  /** 反霜鱗（Gem_E_Reflex）：受傷（0.4 秒一次）→ 護甲 +N 1.5 秒，朝 10 格內最近的敵人放寒流（寒冷魔法＋擊退）。 */
  elReflex(world, hero, skill, p, q) {
    const apR = gv(p.apRatio, q), hpR = gv(p.hpRatio, q), armor = gv(p.armor, q);
    const st = { last: -1e9 };
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.push((w, h, hit, amount) => {
      if (w.tick - st.last <= ticks(p.icd)) return amount;
      st.last = w.tick;
      setArmorBonus(w, h, "reflex", armor, p.armorTime);
      const target = nearestEnemyOf(w, h.team, h.x, h.y, p.range);
      if (target) {
        const dir = angleTo(h.x, h.y, target.x, target.y);
        schedule(w, 0.05, (w2) => {
          if (!h.alive) return;
          emit(w2, "essence.proc", { kind: "elReflexFrost", x: h.x, y: h.y, dir });
          for (const e of enemiesOf(w2, h.team)) {
            const along = (e.x - h.x) * Math.cos(dir) + (e.y - h.y) * Math.sin(dir);
            const side = Math.abs(-(e.x - h.x) * Math.sin(dir) + (e.y - h.y) * Math.cos(dir));
            if (along < -e.r || along > p.length + e.r || side > p.width / 2 + e.r) continue;
            gemDamage(w2, h, e, apR * h.stats.abilityPower + hpR * bonusHp(h), { element: "cold", proc: 0.5, knockback: { dist: p.knockback, dir }, dir, tag: "reflexFrost" });
          }
        });
      }
      return amount;
    });
  },

  /** 召雷鈴（Gem_E_Thunder）：其他技能施放或迴避 +1 層（最多 round(N)）；施放此技能 → 0.65 秒後每層對 16 格內隨機敵人落雷（間隔 0.175）。 */
  elThunder(world, hero, skill, p, q, gem) {
    if (!skill) return;
    const max = Math.round(gv(p.max, q)), apR = gv(p.apRatio, q);
    const S = () => (skill.state.elThunder ??= { charge: 0 });
    showGemStacks(hero, gem, S().charge);
    const gain = () => { const st = S(); if (st.charge < max) st.charge++; showGemStacks(hero, gem, st.charge); };
    hero.hooks.onCast.push((w, h, s) => { if (s !== skill) gain(); });
    hero.hooks.onDodge.push(gain);
    skill.onCast.push((w, h) => {
      const st = S();
      const count = st.charge;
      if (!count) return;
      st.charge = 0;
      showGemStacks(h, gem, 0);
      for (let i = 0; i < count; i++) {
        schedule(w, p.delay + i * p.interval, (w2) => {
          if (!h.alive) return;
          const pool = enemiesNear(w2, h, h.x, h.y, p.range);
          if (!pool.length) return;
          const t = pool[int(w2.rng, pool.length)];
          const x = t.x + (nextFloat(w2.rng) - 0.5) * 2 * p.offset, y = t.y + (nextFloat(w2.rng) - 0.5) * 2 * p.offset;
          emit(w2, "essence.proc", { kind: "elThunderStrike", x, y });
          // 2026-11-30 使用者指示：傷害在雷落地那一刻（strikeDelay 秒後），打落點（x, y）當下範圍內的敵人
          schedule(w2, p.strikeDelay, (w3) => {
            if (!h.alive) return;
            for (const e of enemiesNear(w3, h, x, y, p.radius)) gemDamage(w3, h, e, apR * h.stats.abilityPower, { element: "light", origin: { x, y }, tag: "thunderBell" });
          });
        });
      }
    });
  },

  /** 暮光交界（Gem_E_Twilight）：普攻傷害的元素一律改成暗（優先值 −2000，最後執行；hitMods 的 element 改寫）。
   *  此技能命中敵人 0.15 秒後讀目標當下暗層 s：s≥3 才消耗全部暗層，造成 0.27 AP×s 魔法傷害（暴擊旗標、不帶元素）並回復 4×s 生命。 */
  elTwilight(world, hero, skill, p, q) {
    hero.globalHitMods.push((w, h, t, hit) => (hit.tags?.basic ? { element: "dark" } : null));
    if (!skill) return;
    const apR = gv(p.apRatio, q), healPer = gv(p.heal, q);
    skill.onSkillHit.push((w, h, t) => {
      if (t.team === h.team) return;
      schedule(w, p.delay, (w2) => {
        if (!h.alive || !t.alive) return;
        const stacks = elementStacks(t, "dark");
        if (stacks < p.minStack) return;
        emit(w2, "essence.proc", { kind: "elNightfall", x: t.x, y: t.y });
        gemDamage(w2, h, t, apR * h.stats.abilityPower * stacks, { critFlag: true, tag: "nightfallVeil" });
        heal(w2, h, healPer * stacks, "elTwilight");
        delete t.statuses.el_dark;
        emit(w2, "status", { targetId: t.id, status: "el_dark", on: false });
      });
    });
  },

  /** 陰影棲所（Gem_E_Umbra）：此技能對敵人的傷害 ×(1+A)，A＝暴擊率×k（A>0.25 暴擊旗標）；此技能結算為暗屬性的傷害 → 回復（已結算傷害量−溢出）×ratio。 */
  elUmbra(world, hero, skill, p, q) {
    if (!skill) return;
    const k = gv(p.critRatio, q), ratio = gv(p.heal, q);
    skill.hitMods.push((w, h, t) => { if (t.team === h.team) return null; const amp = h.stats.critChance * k; return amp > 0 ? { amp, critFlag: amp > p.critAt } : null; });
    skill.onSkillHit.push((w, h, t, hit, r) => {
      if (elemOf(skill, hit, r) !== "dark" || !r?.amount || t.team === h.team) return;
      if (heal(w, h, (r.amount - (r.discarded ?? 0)) * ratio, "elUmbra") > 0 && w.tick % 6 === 0) emit(w, "essence.proc", { kind: "elUmbraHeal", x: h.x, y: h.y });
    });
  },

  /** 德印（Gem_E_Virtuousness）：此技能充能 + floor(1 + 品質/150)。 */
  elVirtue(world, hero, skill, p, q) {
    if (!skill) return;
    const add = Math.floor(1 + q / p.perQuality);
    skill.maxCharges += add;
    skill.charges += add;
  },

  // ===== 傳說 =====
  /** 贈禮花（Gem_L_CamillasGift）：被敵人打到生命 < 50% 時破碎（發 run 層事件 kind "break"，由 run 層換成品質 10 的破損版「黯裂扣」）。
   *  賣出價格在 run 層（精華資料 sellGold，每進一區 +sellPerWorld；src/run/gem_effects.js）。 */
  elGift(world, hero, skill, p, q, gem = {}) {
    let broken = false;
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.push((w, h, hit, amount) => {
      if (broken || !hit.source || hit.source.team === h.team) return amount;
      if ((h.hp - amount) / h.maxHp <= p.threshold) { // 規格：受傷事件時生命比例 ≤0.5（等號會破）
        broken = true;
        emit(w, "essence.proc", { kind: "elGiftBreak", x: h.x, y: h.y });
        essenceEvent(w, { id: "essence.gift_blossom", uid: gem.uid, kind: "break", intoSourceRef: "essence.0001", quality: 10, quiet: true }); // 規格 Gem_C_CamillasGiftRuined（品質 10）；quiet：不在戰鬥中重建英雄
      }
      return amount;
    });
  },

  /** 紛爭果（Gem_L_ChaosApple）：每個房間把這個槽暫時換成另一個隨機記憶（同房間內重建時沿用同一個），沒有冷卻、可施放 round(N) 次，用完換回。
   *  本作設計：鑲在紛爭果之前（插槽較前）的精華掛在原本的記憶上，之後的掛在變形後的記憶上。 */
  elChaosApple(world, hero, skill, p, q) {
    if (!skill) return;
    const casts = Math.max(1, Math.round(gv(p.casts, q)));
    const store = (world.elChaos ??= {});
    const key = `${skill.slot}:${skill.uid}:${skill.id}`;
    let st = store[key];
    if (!st) {
      const pool = world.content.all("skill").filter((d) => d.slot === "any" && d.id !== skill.id && !activeSkills(hero).some((s) => s.id === d.id));
      if (!pool.length) return;
      st = store[key] = { id: pool[int(world.rng, pool.length)].id, left: casts };
    }
    if (st.left <= 0) return;
    const def = world.content.get(st.id);
    const prm = structuredClone(def.params);
    const temp = {
      ...skill, uid: `${skill.uid}:chaos:${st.id}`, id: st.id, def, params: prm, state: {}, cooldownUntil: 0, // 自己的 uid：rebuildHero 依 uid 沿用 state，不能和原記憶混在一起 cooldownTotal: 1,
      maxCharges: prm.charges ?? 1, charges: prm.charges ?? 1, rechargeAt: 0, refillAll: def.behavior === "frostFan", haste: 0, hitMods: [], onCast: [], onSkillHit: [],
      ultimate: def.skillType === "ultimate", // 不沿用原記憶的類型（src/sim/ultimate_charge.js）
    };
    temp.onCast.push((w, h) => {
      st.left--;
      emit(w, "essence.proc", { kind: "elDiscordShift", x: h.x, y: h.y });
      schedule(w, 0.05, () => {
        if (st.left > 0) { temp.cooldownUntil = 0; temp.rechargeAt = 0; temp.charges = temp.maxCharges; return; }
        const restore = () => { SKILL_HANDLERS[skill.def.behavior].init?.(w, h, skill, skill.slot); h.skills[skill.slot] = skill; }; // 原記憶建英雄時不在槽上，換回前補做 init
        if (h.skills[skill.slot] === temp && !h.action) restore();
        else schedule(w, 0.5, function back() { if (h.skills[skill.slot] !== temp) return; if (h.action) { schedule(w, 0.2, back); return; } restore(); });
      });
    });
    hero.skills[skill.slot] = temp;
  },

  /** 廚藝香（Gem_L_Culinary）：被此技能傷害的敵人 3 秒內死亡 → 機率 1−1/(1+N) 掉料理食材。
   *  本作設計：食材直接收進背包（world.stats.ingredients，清房時加到 run.ingredients），不用走過去撿；
   *  有食材時商人旁會出現料理鍋（兩道菜選一道，src/run/gem_effects.js）。 */
  elCulinary(world, hero, skill, p, q) {
    if (!skill) return;
    const g = Math.max(0, gv(p.chance, q)), chance = 1 - 1 / (1 + g); // 規格 DropChance
    const hitAt = new Map();
    skill.onSkillHit.push((w, h, t) => hitAt.set(t.id, w.tick));
    hero.hooks.onKill.push((w, h, t) => {
      if (t.team === h.team || t.type !== "enemy" || w.tick - (hitAt.get(t.id) ?? -1e9) > ticks(p.grace)) return;
      if (nextFloat(w.rng) >= chance) return;
      w.stats.ingredients = (w.stats.ingredients ?? 0) + 1;
      emit(w, "essence.proc", { kind: "elCulinary", x: t.x, y: t.y });
    });
  },

  /** 神恩信標（Gem_L_DivineFaith）：被此技能傷害過的 Monster 在最後一次傷害後 ≤4 秒內死亡 → +1 層（上限 round(N)；不必最後一擊）。
   *  每層：持有者最大生命 +4、此技能對敵人的傷害 +0.4%、此技能的治療 +0.4%。層數存 gem.state.stacks（整局跟著精華走）。 */
  elDivineFaith(world, hero, skill, p, q, gem = { state: {} }) {
    const st = gem.state, max = Math.round(gv(p.max, q));
    st.stacks = Math.min(max, st.stacks ?? 0);
    showGemStacks(hero, gem, st.stacks);
    hero.stats.maxHp += st.stacks * p.hp; // 持有者效果：空槽也保留生命（規格 StatBonus 掛在英雄上）
    if (!skill) return;
    const hitAt = new Map();
    skill.onSkillHit.push((w, h, t) => { if (t.alive) hitAt.set(t.id, w.tick); });
    skill.hitMods.push((w, h, t) => (st.stacks > 0 && t.team !== h.team ? { amp: st.stacks * p.amp } : null));
    const mine = skillHealFilter(skill);
    (hero.healMods ??= []).push((w, h, amount, reason, opts) => (st.stacks > 0 && mine(w, h, reason, opts) ? amount * (1 + st.stacks * p.amp) : amount));
    hero.hooks.onKill.push((w, h, t) => {
      if (t.type !== "enemy" || st.stacks >= max || w.tick - (hitAt.get(t.id) ?? -1e9) > ticks(p.grace)) return;
      st.stacks++;
      showGemStacks(h, gem, st.stacks);
      h.stats.maxHp += p.hp; h.maxHp = Math.round(h.stats.maxHp); h.hp = Math.min(h.maxHp, h.hp + p.hp);
      emit(w, "essence.proc", { kind: "elFaithStack", x: t.x, y: t.y });
    });
  },

  /** 餘燼長尾（Gem_L_Embertail）：持有者火焰持續傷害 +100%（statBonus _fireEffectAmpFlat 1）。
   *  攻擊效果 → 在受害者 5 格內選彈火目標（只選敵人；候選 >2 且抽到原受害者時最多重抽 3 次），從受害者發投射物（起速 1、目標速 60、加速 60）：0.5 AP×強度 火焰魔法、proc 0.5×強度。
   *  每次距上次檢查嚴格超過 0.6 秒：數 15 格內燃燒中的敵人 n，B＝max(n, B−1)；此技能冷卻倍率 100/(100+4B)（獨立倍率）、對敵傷害與此技能治療 ×(1+0.04B)，B≥4 暴擊。 */
  elEmbertail(world, hero, skill, p, q, gem) {
    hero.fireAmp = (hero.fireAmp ?? 0) + p.fireAmp;
    const apR = gv(p.apRatio, q);
    hero.hooks.onAttackEffect.push((w, h, t, info) => {
      emit(w, "essence.proc", { kind: "elEmberBounce", x: t.x, y: t.y });
      const pool = enemiesNear(w, h, t.x, t.y, p.bounce);
      if (!pool.length) return;
      let target = pool[int(w.rng, pool.length)];
      for (let i = 0; i < 3 && target === t && pool.length > 2; i++) target = pool[int(w.rng, pool.length)];
      const strength = info.strength;
      spawnProjectile(w, {
        source: h, team: h.team, x: t.x, y: t.y, dir: angleTo(t.x, t.y, target.x, target.y), speed: p.speed, maxSpeed: p.maxSpeed, accel: p.accel, r: 0.25, maxDist: p.bounce + 8,
        passWalls: true, homingId: target.id, turnRate: 14, damage: 0, style: "bullet", tags: { proc: true, skill: "emberTail" },
        onHitRaw: (w2, e) => { if (e !== target) return false; gemDamage(w2, h, e, apR * h.stats.abilityPower * strength, { element: "fire", proc: p.proc * strength, tag: "emberTail" }); emit(w2, "essence.proc", { kind: "elEmberBounce", x: e.x, y: e.y }); return true; },
      });
    });
    if (!skill) return;
    const ampPer = gv(p.ampPer, q), hastePer = gv(p.hastePer, q);
    const st = { burning: 0, last: -1e9 };
    every(world, hero, 1 / 60, (w) => {
      if (w.tick - st.last <= ticks(p.interval)) return;
      st.last = w.tick;
      const n = enemiesNear(w, hero, hero.x, hero.y, p.checkRange).filter((e) => elementStacks(e, "fire") > 0).length;
      st.burning = Math.max(n, st.burning - 1);
      showGemStacks(hero, gem, st.burning);
      setCdMult(skill, "embertail", 100 / (100 + hastePer * st.burning));
    });
    skill.hitMods.push((w, h, t) => (st.burning > 0 && t.team !== h.team ? { amp: ampPer * st.burning, critFlag: st.burning >= p.critAt } : null));
    const mine = skillHealFilter(skill);
    (hero.healMods ??= []).push((w, h, amount, reason, opts) => (st.burning > 0 && mine(w, h, reason, opts) ? amount * (1 + ampPer * st.burning) : amount));
  },

  /** 金心砂（Gem_L_HeartOfGold）：施放強化：每 100 金幣傷害 +N 並暴擊，並花掉 3% 金幣（至少 1）。
   *  金幣＝進房時的 run 金幣（world.loot.gold）＋本房間賺的；花費從 world.stats.goldGained 扣（清房時 run.gold += goldGained）。 */
  elHeartOfGold(world, hero, skill, p, q) {
    if (!skill) return;
    const per = gv(p.ampPer100, q);
    const gold = (w) => Math.max(0, (w.loot?.gold ?? 0) + (w.stats.goldGained ?? 0));
    const emp = castEmpower(skill, "elGoldCast", {
      ready: (w) => gold(w) > 0,
      consume: (w) => {
        const g = gold(w), amp = (g / 100) * per;
        const spend = Math.max(1, Math.round(g * p.spend));
        w.stats.goldGained = (w.stats.goldGained ?? 0) - Math.min(spend, g);
        emit(w, "essence.proc", { kind: "elGoldCast", x: hero.x, y: hero.y });
        return { amp };
      },
    });
    skill.onCast.push((w) => emp.tryConsume(w));
    skill.hitMods.push((w) => { const d = emp.tryConsume(w); return d ? { amp: d.amp, critFlag: true } : null; });
  },

  /** 解縛翼（Gem_L_Liberty）：施放完成 → AD／AP／最大生命 +N 2.5 秒；終極技能 ×3 且不可阻擋。 */
  elLiberty(world, hero, skill, p, q) {
    if (!skill) return;
    const ult = !!skill.ultimate, k = ult ? 1 + p.ultMult : 1;
    const ad = gv(p.ad, q) * k, ap = gv(p.ap, q) * k, hp = gv(p.hp, q) * k, seconds = p.duration * k;
    skill.onCast.push((w, h) => {
      setStatBonus(w, h, "liberty", { attackDamage: ad, abilityPower: ap, maxHp: hp }, seconds);
      emit(w, "essence.proc", { kind: "elUnbound", x: h.x, y: h.y });
      if (!ult) return;
      grantUnstoppable(w, h, seconds);
    });
  },

  /** 異彩晶（Gem_L_MetalCrystal）：純外觀，沒有效果。 */
  elMetalCrystal() {},

  /** 疑影纏心（Gem_L_Paranoia）：受到 ≥0.9 的傷害（不限來源）→ 6 秒內（到期等號仍有效，再受傷延後）此技能獨立冷卻倍率 1/(1+H/100)。
   *  有效期間每嚴格超過 0.5 秒更新「10 格內有沒有 Enemy（不含中立）」快取；快取有敵人、角色可行動、技能可施放時自動正常施放（有冷卻、有充能限制），
   *  朝技能射程內最近的敵人（射程資料沒有時用 10 格；假設：本作技能沒有施法類型欄位，一律以最近敵人為目標點）。 */
  elParanoia(world, hero, skill, p, q) {
    if (!skill) return;
    const mult = 1 / (1 + gv(p.haste, q) / 100);
    const st = { hurtAt: -1e9, lastScan: -1e9, enemy: false };
    setCdMult(skill, "paranoia", mult); // 規格：裝上時先寫入，沒受傷就由下一次更新回復
    hero.incomingMods = hero.incomingMods ?? [];
    hero.incomingMods.push((w, h, hit, amount) => { if (amount >= 0.9) { st.hurtAt = w.tick; emit(w, "essence.proc", { kind: "elDreadCast", x: h.x, y: h.y }); } return amount; });
    every(world, hero, 1 / 60, (w) => {
      const active = w.tick - st.hurtAt <= ticks(p.duration);
      setCdMult(skill, "paranoia", active ? mult : 1);
      if (!active) { st.enemy = false; return; }
      if (w.tick - st.lastScan > ticks(p.interval)) {
        st.lastScan = w.tick;
        st.enemy = enemiesNear(w, hero, hero.x, hero.y, p.range).some((e) => e.type === "enemy" && e.team === "enemy");
      }
      const busy = hero.action && !(hero.action.kind === "swing" && hero.action.hit); // 普攻判定後可以接技能（同 hero.js）
      if (!st.enemy || busy || hero.statuses.stun || hero.skills[skill.slot] !== skill || w.cutscene) return;
      const handler = SKILL_HANDLERS[skill.def.behavior];
      if (!handler?.canUse(w, hero, skill)) return;
      const reach = skill.params.range ?? p.range;
      const target = nearestEnemyOf(w, hero.team, hero.x, hero.y, reach) ?? nearestEnemyOf(w, hero.team, hero.x, hero.y, p.range);
      if (!target) return;
      const keep = { ax: hero.input.ax, ay: hero.input.ay };
      hero.input = { ...hero.input, ax: target.x, ay: target.y };
      hero.dir = angleTo(hero.x, hero.y, target.x, target.y);
      emit(w, "essence.proc", { kind: "elDreadCast", x: hero.x, y: hero.y });
      hero.action = null;
      handler.use(w, hero, skill, skill.slot);
      hero.input = { ...hero.input, ...keep };
    });
  },

  /** 完晶面（Gem_L_Perfect）：AD、AP、最大生命、攻速、暴擊率、所有技能急速（技能急速只加在 Q/W/E/R）。 */
  elPerfect(world, hero, skill, p, q) {
    hero.stats.attackDamage += gv(p.ad, q);
    hero.stats.abilityPower += gv(p.ap, q);
    hero.stats.maxHp += gv(p.hp, q);
    hero.stats.attackSpeed += gv(p.as, q) / 100;
    hero.stats.critChance += gv(p.crit, q);
    const haste = gv(p.haste, q);
    schedule(world, 0, () => { if (hero.alive) for (const s of activeSkills(hero)) setSkillHaste(s, "perfect", haste); }); // 等所有槽都建好
  },

  /** 純白羽（Gem_L_PureWhite）：每 10 秒強化一次施放：每個首次被打到的敵人 0.2 秒後被 3＋光層數 發光彈射擊，每發 首次傷害×N 的光屬性傷害。 */
  elPureWhite(world, hero, skill, p, q) {
    if (!skill) return;
    const ratio = gv(p.ratio, q);
    const S = () => (skill.state.elPure ??= { readyAt: 0 });
    gemTimer(hero, () => skill.state.elPure);
    let affected = new Set();
    const emp = castEmpower(skill, "elPureCast", {
      ready: (w) => w.tick >= S().readyAt,
      consume: (w) => { S().readyAt = w.tick + ticks(p.cooldown); affected = new Set(); return true; },
    });
    skill.onCast.push((w) => emp.tryConsume(w));
    skill.hitMods.push((w) => { emp.tryConsume(w); return null; });
    skill.onSkillHit.push((w, h, t, hit, r) => {
      if (!emp.active(w) || !r?.amount || affected.has(t.id)) return;
      affected.add(t.id);
      const amount = r.amount;
      schedule(w, p.delay, (w2) => {
        if (!h.alive || !t.alive) return;
        const count = p.minShots + elementStacks(t, "light");
        const gap = Math.min(p.interval, p.maxTime / count);
        for (let i = 0; i < count; i++) {
          schedule(w2, gap * i, (w3) => {
            if (!h.alive || !t.alive) return;
            spawnProjectile(w3, {
              source: h, team: h.team, x: h.x, y: h.y, dir: angleTo(h.x, h.y, t.x, t.y) + (nextFloat(w3.rng) - 0.5) * 1.2, speed: p.speed, r: 0.25, maxDist: 30,
              passWalls: true, homingId: t.id, turnRate: 10, damage: 0, style: "bullet", tags: { proc: true, skill: "pureWhite" },
              onHitRaw: (w4, e) => { if (e !== t) return false; gemDamage(w4, h, e, amount * ratio, { type: "true", element: "light", proc: p.proc, tag: "pureWhite" }); emit(w4, "essence.proc", { kind: "elPureShot", x: e.x, y: e.y }); return true; },
            });
          });
        }
      });
    });
  },

  /** 熾日瞳（Gem_L_SolarEye）：每 20 秒強化一次施放：1.2 秒後對周圍燃燒中的敵人降下日光，10 次各 N AP 火焰傷害（間隔 0.15），火焰層數平均分配；沒有目標就不消耗冷卻。火焰持續傷害 +100%。 */
  elSolarEye(world, hero, skill, p, q) {
    hero.fireAmp = (hero.fireAmp ?? 0) + p.fireAmp;
    if (!skill) return;
    const apR = gv(p.apRatio, q), total = Math.ceil(gv(p.stacks, q));
    gemTimer(hero, () => skill.state.elSolar);
    skill.onCast.push((w, h) => {
      const st = (skill.state.elSolar ??= { readyAt: 0 });
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      schedule(w, p.delay, (w2) => {
        if (!h.alive) return;
        const targets = enemiesNear(w2, h, h.x, h.y, p.range).filter((e) => elementStacks(e, "fire") > 0);
        if (!targets.length) { st.readyAt = 0; return; }
        for (const t of targets) {
          emit(w2, "essence.proc", { kind: "elSolarRain", x: t.x, y: t.y });
          const per = Math.floor(total / p.ticks);
          let extra = total % p.ticks;
          for (let i = 0; i < p.ticks; i++) {
            const add = per + (extra-- > 0 ? 1 : 0);
            schedule(w2, i * p.interval, (w3) => {
              if (!h.alive || !t.alive) return;
              gemDamage(w3, h, t, apR * h.stats.abilityPower, { element: "fire", proc: 0, tag: "solarEye" }); // proc 0：這一跳本身不擲火焰層
              for (let k = 0; k < add; k++) applyElement(w3, t, "fire", 1, h); // 規格 SetOverrideElementalStacks：這一跳剛好加 add 層（共 {g.stacks}）
            });
          }
        }
      });
    });
  },

  /** 盾心（Gem_L_Supersymmetry，portable/ESSENCE_SHIELD_CORE.md）：最大生命改為 1，改給「原最大生命×N」的永久護盾；4 秒沒受傷立刻補滿；施放 Q/W/E/R 時護盾受最大生命×N 傷害（只扣盾）。
   *  本作：建好英雄的下一 tick 才套用（等其他精華加完最大生命）；卸下時依保存的比例回填生命（session.js）。 */
  elSupersymmetry(world, hero, skill, p, q, gem) {
    const ratio = gv(p.ratio, q), cost = gv(p.castCost, q);
    hero.oneShotOff = (hero.oneShotOff ?? 0) + 1; // 規格：裝著盾心時關掉單次致命傷害保護（src/sim/one_shot_protection.js）
    const origMax = () => Math.max(1, Math.round(hero.stats.maxHp)); // 覆寫前的最大生命（升級、暫時加成都反映在 stats.maxHp）
    const shield = () => {
      let s = hero.shields.find((x) => x.key === "shieldHeart");
      if (!s) { s = { key: "shieldHeart", amount: 0, until: Infinity }; hero.shields.push(s); }
      return s;
    };
    const cap = () => origMax() * ratio * (hero.shieldAmp ?? 1);
    let on = false;
    schedule(world, 0, (w) => {
      if (!hero.alive) return;
      on = true;
      const fresh = !hero.shields.some((x) => x.key === "shieldHeart");
      // 規格：裝備時保存生命比例（只在還沒存過時），卸下時生命＝max(1, 比例×最大生命)（session.js 卸下回填）
      if (gem?.state && gem.state.savedRatio === undefined) gem.state.savedRatio = Math.max(0, Math.min(1, hero.hp / Math.max(1, hero.maxHp)));
      hero.maxHp = 1; hero.hp = Math.min(hero.hp, 1);
      if (fresh) shield().amount = cap();
      every(w, hero, 0.1, (w2) => {
        if (hero.maxHp !== 1) { hero.maxHp = 1; hero.hp = Math.min(hero.hp, 1); } // 升級或其他加成改了上限
        const s = shield(), full = cap();
        if (s.amount > full) s.amount = full;
        if (w2.tick - hero.hurtTick > ticks(p.delay) && s.amount < full - 0.5) {
          s.amount = full;
          emit(w2, "essence.proc", { kind: "elShieldHeart", x: hero.x, y: hero.y });
          emit(w2, "shield", { targetId: hero.id, amount: Math.round(full) });
        }
      });
    });
    hero.hooks.onCast.push((w, h, s) => {
      if (!on || !["q", "w", "e", "r"].includes(s.slot)) return;
      const sh = h.shields.find((x) => x.key === "shieldHeart");
      if (sh && sh.amount > 0) sh.amount = Math.max(0, sh.amount - origMax() * cost);
    });
  },

  /** 封緘秘術（Gem_L_SuppressedArcanum）：此技能給的護盾在持有者生命 ≤60% 時 +50%（shieldMods；歸屬用 opts.skill 或施放視窗，本作近似）。
   *  施放完成 0.2 秒後（仍在衝刺就每 tick 再等，最多 1 秒）在角色「當下」位置脈衝：先付當前生命 5%（上限生命−1，Pure、忽略護盾；傷害免疫中不付），
   *  4.5 格內敵人 1.2 AP 光屬性魔法；最後一定給自己 0.35 AP 護盾 2.5 秒（低血判定讀付完之後的生命）。 */
  elSuppressedArcanum(world, hero, skill, p, q) {
    if (!skill) return;
    const apR = gv(p.apRatio, q), shieldR = gv(p.shieldAp, q);
    const mine = skillHealFilter(skill);
    (hero.shieldMods ??= []).push((w, h, amount, opts) => (h.hp / h.maxHp <= p.lowHp && mine(w, h, undefined, opts) ? amount * (1 + p.lowAmp) : amount));
    skill.onCast.push((w, h) => {
      const start = w.tick;
      const fire = (w2) => {
        if (!h.alive) return;
        if (h.action?.kind === "dash" && w2.tick - start < ticks(p.delay + p.dashWait)) { schedule(w2, 1 / 60, fire); return; }
        const cost = Math.min(h.hp * p.hpCost, h.hp - 1);
        if (cost > 0 && !immune(w2, h)) selfDamage(w2, h, cost);
        emit(w2, "essence.proc", { kind: "elArcanumBlast", x: h.x, y: h.y, r: p.radius });
        for (const e of enemiesNear(w2, h, h.x, h.y, p.radius)) gemDamage(w2, h, e, apR * h.stats.abilityPower, { element: "light", origin: { x: h.x, y: h.y }, tag: "sealedArcanum" });
        addShield(w2, h, shieldR * h.stats.abilityPower, p.shieldTime, { skill });
      };
      schedule(w, p.delay, fire);
    });
  },

  // ===== 獨特 =====
  /** 不熄薪火（Gem_U_EternalFlame＋Se_U_EternalFlame_Curse）：此技能對有火焰層的敵人 ×(1+層數×N)（≥5 層暴擊旗標，不消耗層、不必是火焰傷害）。
   *  此技能結算為火焰的傷害 → 目標上本精華實例的薪火（5 秒，有就刷新）；薪火期間目標受到英雄方（施放者或其衍生：投射物、精華、連鎖傷害）的任何傷害，
   *  抽樣 ≤ 該次 proc 就加 1 層火焰（等號成功；下一 tick 加，避免在傷害結算中再引發傷害）。不同精華實例各自一份（key＝槽＋插槽位置）。 */
  elEternalFlame(world, hero, skill, p, q, gem = {}) {
    if (!skill) return;
    const per = gv(p.ampPer, q), key = `${gem.slot ?? skill.slot}${gem.index ?? 0}`;
    skill.hitMods.push((w, h, t) => { if (t.team === h.team) return null; const n = elementStacks(t, "fire"); return n > 0 ? { amp: n * per, critFlag: n >= p.critAt } : null; });
    skill.onSkillHit.push((w, h, t, hit, r) => {
      if (elemOf(skill, hit, r) !== "fire" || !t.alive || t.team === h.team) return;
      const curses = (t.elCurses ??= {});
      if (!(curses[key] > w.tick)) emit(w, "essence.proc", { kind: "elEternalCurse", x: t.x, y: t.y });
      curses[key] = w.tick + ticks(p.duration);
      if ((t.elCurseHooked ??= {})[key]) return;
      t.elCurseHooked[key] = true;
      (t.incomingMods ??= []).push((w2, tt, hit2, dealt) => {
        if (!(tt.elCurses?.[key] > w2.tick) || hit2.source?.team !== "hero") return dealt;
        if (nextFloat(w2.rng) <= (hit2.proc ?? 1)) schedule(w2, 0, (w3) => { if (tt.alive && w3.hero?.alive) applyElement(w3, tt, "fire", 1, w3.hero); });
        return dealt;
      });
    });
  },

  /** 極寒中樞（Gem_U_GlacialCore）。
   *  回復（每 5 秒一次）：此技能傷害 0.175 秒後檢查就緒、目標是敵人、角色存活 → 回復最大生命×N（傷害結算為寒冷時 ×2）並開始冷卻；失敗不開始冷卻（多筆同時傷害依序爭取）。
   *  存量：持有者受到任何治療（實際＋溢出，heal 的 onHealResult）× 轉換倍率，每次治療一組（最多 101 組，超過 100 組加到最後一組）；換房／重建英雄清空。
   *  射擊（每 tick）：T＝總量，max＝最大生命×6%，Q＝max(max, T/15.5)；依序整組取到 D≥Q，遇到某組 >Q 就扣該組 Q 並令 D＝Q。x＝(D−5)/(max−5)，
   *  間隔＝曲線(x)（三節點 Hermite），距上次發射嚴格超過間隔才扣存量並找 9 格內敵人；沒有目標也已消耗。冰片：Default 寒冷傷害 D、proc＝lerp(0.25,0.6,clamp01(x))。 */
  elGlacialCore(world, hero, skill, p, q) {
    const healR = gv(p.heal, q), convert = gv(p.convert, q);
    const st = { readyAt: 0, lastShot: -1e9 };
    gemTimer(hero, () => st);
    const groups = [];
    if (skill) skill.onSkillHit.push((w, h, t, hit, r) => {
      if (t.team === h.team) return;
      const cold = elemOf(skill, hit, r) === "cold";
      schedule(w, p.delay, (w2) => {
        if (!h.alive || w2.tick < st.readyAt) return;
        heal(w2, h, healR * h.maxHp * (cold ? 1 + p.coldAmp : 1), "elGlacialCore");
        emit(w2, "essence.proc", { kind: "elGlacialHeal", x: h.x, y: h.y });
        st.readyAt = w2.tick + ticks(p.cooldown);
      });
    });
    (hero.onHealResult ??= []).push((w, h, r) => {
      const v = r.amount * convert;
      if (!(v > 0)) return;
      if (groups.length > 100) groups[groups.length - 1].v += v;
      else groups.push({ v });
    });
    every(world, hero, 1 / 60, (w) => {
      if (!groups.length) return;
      const sel = glacialSelect(groups.map((g) => g.v), hero.maxHp, p);
      const interval = evalCurve(p.shootCurve, sel.x);
      if ((w.tick - st.lastShot) / 60 <= interval) return;
      if (sel.decrease != null) groups[sel.decrease].v -= sel.quota;
      for (let i = sel.remove.length - 1; i >= 0; i--) groups.splice(sel.remove[i], 1);
      st.lastShot = w.tick;
      const pool = enemiesNear(w, hero, hero.x, hero.y, p.radius);
      if (!pool.length) return;
      const t = pool[int(w.rng, pool.length)], D = sel.damage, proc = sel.proc;
      spawnProjectile(w, {
        source: hero, team: hero.team, x: hero.x, y: hero.y, dir: angleTo(hero.x, hero.y, t.x, t.y), speed: p.speed, r: 0.25, maxDist: p.radius + 8,
        passWalls: true, homingId: t.id, turnRate: 10, damage: 0, style: "iceShard", tags: { proc: true, skill: "glacialCore" },
        onHitRaw: (w2, e) => { if (e !== t) return false; gemDamage(w2, hero, e, D, { type: "default", element: "cold", proc, origin: { x: hero.x, y: hero.y }, tag: "glacialCore" }); return true; },
      });
    });
  },

  /** 引路針（Gem_U_GuidingCompass_NotCharged／Charged）。
   *  未充能：第一次裝上時發 run 層事件 compassCurse（加上詛咒「惶惶」：最大生命 −25%，直到身上沒有引路針）；
   *          擊殺小頭目 +50、首領 +100 品質（記在 world.stats.gemQuality，清房時套用；滿 500 變成「引路針・滿」）。
   *  充能：沒有房內效果；任務在 run 層（進房時，src/run/gem_effects.js）。 */
  elCompass(world, hero, skill, p, q, gem = { state: {} }) {
    if (p.glow) return;
    if (gem.uid && !gem.state.cursed) {
      gem.state.cursed = 1;
      essenceEvent(world, { id: gem.id, uid: gem.uid, kind: "compassCurse" });
    }
    hero.hooks.onKill.push((w, h, t) => {
      if (!gem.uid || !(t.boss || t.miniBoss) || t.team === h.team) return;
      const gq = (w.stats.gemQuality ??= {});
      gq[gem.uid] = (gq[gem.uid] ?? 0) + (t.boss ? p.perBoss : p.perMiniBoss);
      emit(w, "essence.proc", { kind: "elCompassCharge", x: t.x, y: t.y });
    });
  },

  /** 殘星守望（Gem_U_LastStarlight）：此技能施放（本作在施放完成時，假設：沒有「開始施放」掛點）且就緒 → 開始 15 秒冷卻、建立漩場。
   *  位置：10 格內的怪物依距離排序，依序在面向的 60°、120°、360° 內取第一個；都沒有就在面向前方 10 格（假設：本作技能沒有 Target／Point 類型欄位，一律用搜尋）。
   *  0.75 秒後啟動 5 秒：每 tick 把 8 格內可移動、沒有被擊退、沒有控制免疫的怪物往中心移 5×dt；距上次跳傷嚴格超過 0.2 秒才跳一次：3 格內怪物 0.16 AP 光屬性魔法持續傷害、proc 0.25。 */
  elLastStarlight(world, hero, skill, p, q) {
    if (!skill) return;
    const apR = gv(p.apRatio, q);
    gemTimer(hero, () => skill.state.elStar);
    skill.onCast.push((w, h) => {
      const st = (skill.state.elStar ??= { readyAt: 0 });
      if (w.tick < st.readyAt) return;
      st.readyAt = w.tick + ticks(p.cooldown);
      const c = starlightCenter(w, h, p.maxRange);
      const x = c.x, y = c.y;
      emit(w, "essence.proc", { kind: "elStarHole", x, y });
      const start = w.tick + ticks(p.delay), end = start + ticks(p.duration);
      let lastTick = -1e9;
      every(w, h, 1 / 60, (w2) => {
        if (w2.tick < start) return;
        if (w2.tick > end) return false;
        for (const e of enemiesNear(w2, h, x, y, p.pull)) {
          if (e.type !== "enemy" || e.unstoppable || e.knock || (e.mass ?? 1) >= 50) continue;
          const d = dist(e.x, e.y, x, y);
          if (d > 0.05) { const step = Math.min(d, p.pullSpeed / 60), a = angleTo(e.x, e.y, x, y); moveEntity(w2, e, Math.cos(a) * step, Math.sin(a) * step); }
        }
        if (w2.tick - lastTick <= ticks(p.interval)) return;
        lastTick = w2.tick;
        for (const e of enemiesNear(w2, h, x, y, p.radius)) if (e.type === "enemy") gemDamage(w2, h, e, apR * h.stats.abilityPower, { element: "light", proc: p.proc, origin: { x, y }, dot: true, tag: "lastStarlight" });
      });
    });
  },

  /** 魂燈精華（Gem_U_SoulPrison，portable/ESSENCE_SOUL_PRISON.md）：致死攔截 → 生命設為 1；已在保命無敵中就到此為止（不消耗）。
   *  否則（下一 tick，因為 combat.js 在攔截後才把生命設成 1）回復「品質×3」（走治療修正），溢出 >0.01 轉永久一次性護盾（走護盾修正）；保命無敵 3 秒；
   *  然後毀壞（run 層事件 kind "consume"）。已觸發記在 gem.state.used，同一房間重建英雄也不會再救一次。串在既有的 hero.onFatal（星座）前面。 */
  elSoulPrison(world, hero, skill, p, q, gem = { state: {} }) {
    const prev = hero.onFatal;
    hero.onFatal = (w, h) => {
      if (gem.state.used) return prev ? prev(w, h) : false;
      if (h.fatalProtectUntil > w.tick) return true; // 已有保命無敵：只鎖一滴血
      gem.state.used = 1;
      h.fatalProtectUntil = w.tick + ticks(p.invuln);
      h.invulnUntil = Math.max(h.invulnUntil, h.fatalProtectUntil);
      h.dodgeInvuln = false;
      emit(w, "essence.proc", { kind: "elSoulLantern", x: h.x, y: h.y });
      essenceEvent(w, { id: "essence.soul_lantern", uid: gem.uid, kind: "consume" });
      schedule(w, 0, (w2) => {
        if (!h.alive) return;
        h.invulnUntil = Math.max(h.invulnUntil, h.fatalProtectUntil); // 保險：確定保命無敵還在
        let over = 0;
        const grab = (w3, t, r) => { over = r.overflow; };
        (h.onHealResult ??= []).push(grab);
        heal(w2, h, p.healPerQuality * q, "elSoulPrison");
        h.onHealResult.splice(h.onHealResult.indexOf(grab), 1);
        if (over > 0.01) addShield(w2, h, over, 1e6);
      });
      return true;
    };
  },
};

/** 極寒中樞的一次射擊選擇（規格 selectStoredHealShot）：amounts＝各組存量（依序）。回傳 { damage, quota, remove: 要刪的組索引, decrease: 要扣 Q 的組索引, x, proc }。 */
export function glacialSelect(amounts, maxHp, p) {
  const total = amounts.reduce((a, b) => a + b, 0);
  const mn = p.minShot, mx = maxHp * p.maxShotHp, quota = Math.max(mx, total / p.maxShots);
  let damage = 0, decrease = null;
  const remove = [];
  for (let i = 0; i < amounts.length; i++) {
    if (amounts[i] > quota) { decrease = i; damage = quota; break; }
    remove.push(i);
    damage += amounts[i];
    if (damage >= quota) break;
  }
  const x = (damage - mn) / Math.max(1e-6, mx - mn);
  return { damage, quota, remove, decrease, x, proc: p.procMin + (p.procMax - p.procMin) * clamp01(x) };
}

/** 殘星守望的漩場中心：10 格內怪物依距離排序，依序在面向 60°／120°／360° 內取第一個；沒有就面向前方 range 格。 */
export function starlightCenter(world, hero, range) {
  const face = hero.dir;
  const list = enemiesNear(world, hero, hero.x, hero.y, range).filter((e) => e.type === "enemy" && dist(hero.x, hero.y, e.x, e.y) <= range);
  for (const cone of [60, 120, 360]) {
    const half = (cone / 2) * (Math.PI / 180);
    const hit = list.find((e) => Math.abs(wrapAngle(angleTo(hero.x, hero.y, e.x, e.y) - face)) <= half + 1e-9);
    if (hit) return { x: hit.x, y: hit.y, target: hit };
  }
  return { x: hero.x + Math.cos(face) * range, y: hero.y + Math.sin(face) * range, target: null };
}

export default { skills: {}, essences, roomMods: { mod_guiding_rift: {} } }; // mod_guiding_rift：引路針任務目的地的標記，房內沒有效果
