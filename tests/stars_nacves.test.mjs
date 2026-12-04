// 輕語（Nachia，hero.mosswhisper star.0222–0248）與赤鐵（Vesper，hero.emberanvil star.0249–0276）的星座照規格補充包：
// 每顆改過的星裝上後照規格作用，沒裝時同一個技能維持原樣；說明文字沒有舊技能名、開發用字、程式識別字。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage, heal, killEntity } from "../src/sim/combat.js";
import { newRun } from "../src/run/run.js";
import { rebuildHero } from "../src/sim/hero.js";
import { t as tr } from "../src/content/locale.js";
import { notifyBenefit, heroHeal, heroShield, buffSum } from "../src/sim/batches/heroes_more_common.js";
import { summonsOf } from "../src/sim/batches/heroes_more_summons.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const full = (ids) => ids.map((id) => ({ id, level: content.get(id).params.values.length }));
const NAC = "hero.mosswhisper", VES = "hero.emberanvil";

/** 英雄（q／r 指定技能、帶星座）站在三隻敵人前 dist 格（敵人不動、不打人）。enemies：敵人 id。 */
function arena(heroId, { q, r } = {}, stars = [], dist = 3, enemies = ["enemy.buttonback", "enemy.buttonback", "enemy.slatepincer"], level = 1) {
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  if (q) eq.slots.q = { uid: 91, id: q, level: 1 };
  if (r) eq.slots.r = { uid: 92, id: r, level: 1 };
  const heroSetup = { heroId, equipment: eq, hp: null, stars: full(stars), level };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: enemies.map((id) => ({ id })), nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup,
  });
  w.testSetup = heroSetup; // 換配裝（rebuildHero）用
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  pin(w, dist);
  return w;
}
function pin(w, d = 3) {
  const h = w.hero;
  w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - d; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
const foe = (w) => foes(w)[0];
function run(w, n, press = {}, aim = null, keepPinned = true) {
  for (let i = 0; i < n; i++) {
    const a = aim ?? { ax: foe(w)?.x ?? w.hero.x, ay: foe(w)?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...(press[i] ?? {}) }));
    if (keepPinned) for (const e of w.entities) if (e.type === "enemy" && e.alive) { e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); }
  }
}
const fxOf = (w, skillId, phase) => w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === skillId && e.phase === phase);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
/** 假召喚物（只給「算數量」「給增益」類測試用）。 */
const fakeSummon = (w, kind, x = w.hero.x + 1, y = w.hero.y) => {
  const s = { id: 9000 + w.entities.length, type: "summon", kind, team: w.hero.team, ownerId: w.hero.id, alive: true, x, y, r: 0.4, hp: 50, maxHp: 100, statuses: {}, shields: [], buffs: [] };
  w.entities.push(s);
  return s;
};
const sumAmp = (w, t) => w.hero.globalHitMods.reduce((s, fn) => s + (fn(w, w.hero, t, { tags: {} }, null)?.amp ?? 0), 0);

export default {
  "說明文字：沒有舊技能名、開發用字與程式識別字"(t) {
    const OLD = ["月之契約", "自然低語", "蛇之祝福", "林喚", "太陽洗禮", "酷日", "戒律", "艾爾聖域"];
    for (const s of content.all("star").filter((d) => d.heroId === NAC || d.heroId === VES)) {
      const text = tr(s.descKey) + tr(s.nameKey);
      for (const bad of ["規格", "本作", "假設", "尚未", ...OLD]) t.ok(!text.includes(bad), `${s.id} 說明含「${bad}」：${text}`);
      t.ok(!/[a-z][A-Z]|hero\.|[a-z]+_[a-z]+/.test(text.replace(/\{[^}]+\}/g, "")), `${s.id} 說明含程式識別字：${text}`);
    }
  },

  "愛犬心：只對犬類怪物減傷；身邊犬類死亡才加攻速（遠處、非犬類不算）"(t) {
    const w = arena(NAC, {}, ["star.nac_canine"], 3, ["enemy.bristlefoot", "enemy.buttonback", "enemy.bristlefoot"]);
    const [dog, bug, dog2] = foes(w);
    t.ok(dog.contentId === "enemy.bristlefoot" && bug.contentId === "enemy.buttonback", "敵人種類");
    t.ok(near(sumAmp(w, dog) - sumAmp(w, bug), -0.3), `犬類 −30%：${sumAmp(w, dog)} vs ${sumAmp(w, bug)}`);
    const hasteOn = () => w.hero.buffs.some((b) => b.key === "starCanineLover" && b.until > w.tick);
    killEntity(w, bug, w.hero); run(w, 20); // 擊殺的頓幀期間計時器暫停：多跑幾 tick
    t.ok(!hasteOn(), "非犬類死亡不加攻速");
    dog2.x = w.hero.x + 20; killEntity(w, dog2, null); run(w, 20);
    t.ok(!hasteOn(), "遠處的犬類不算");
    killEntity(w, dog, null); run(w, 20);
    t.ok(hasteOn(), "身邊的犬類死亡（不是自己打死的也算）→ 攻速");
    t.ok(near(w.hero.buffs.find((b) => b.key === "starCanineLover").amount, 0.35), "攻速 +35%");
    const ctrl = arena(NAC, {}, [], 3, ["enemy.bristlefoot", "enemy.buttonback", "enemy.bristlefoot"]);
    t.ok(near(sumAmp(ctrl, foes(ctrl)[0]), sumAmp(ctrl, foes(ctrl)[1])), "沒裝星：犬類不減傷");
  },

  "群獵：召喚物的攻擊間隔變短（主人的 summonAttackSpeedBonus）"(t) {
    const gap = (stars) => {
      const w = arena(NAC, { q: "skill.leaf_hound_call" }, stars, 1.5);
      run(w, 30, { 0: { q: true } });
      const hound = summonsOf(w, "leafHound")[0];
      for (let i = 0; i < 240; i++) {
        hound.x = foe(w).x + 0.9; hound.y = foe(w).y;
        run(w, 1);
        if (hound.action?.kind === "attack" && hound.action.t === 0) return hound.attackReadyAt - w.tick;
      }
      return -1;
    };
    const a = gap([]), b = gap(["star.nac_summon_speed"]);
    t.ok(a > 0 && b > 0 && b < a, `攻擊間隔 ${a} → ${b}`);
  },

  "同契：月契躍落地命中時自己也回血（沒裝星不回）"(t) {
    const healed = (stars) => {
      const w = arena(NAC, { q: "skill.moon_pact_leap" }, stars);
      w.hero.hp = w.hero.maxHp * 0.5;
      const before = w.hero.hp;
      run(w, 120, { 0: { q: true } });
      return w.hero.hp - before;
    };
    t.ok(near(healed([]), 0, 1e-9), "沒裝星：不回血");
    t.ok(healed(["star.nac_pact_heal"]) > 0, "裝星：回血");
  },

  "迴斬契：月獸不跳，原地撕裂（範圍 ×1.2），充能 +1"(t) {
    const w = arena(NAC, { q: "skill.moon_pact_leap" }, ["star.nac_pact_slash"]);
    const sk = w.hero.skills.q, f = summonsOf(w, "fenrir")[0];
    t.eq(sk.maxCharges, (content.get("skill.moon_pact_leap").params.charges ?? 1) + 1, "充能 +1");
    f.x = foe(w).x; f.y = foe(w).y + 1; f.action = null;
    const x0 = f.x, y0 = f.y;
    w.eventLog = [];
    run(w, 30, { 0: { q: true } }, { ax: w.hero.x + 8, ay: w.hero.y + 8 });
    t.ok(Math.hypot(f.x - x0, f.y - y0) < 1, "月獸沒有跳到游標");
    const z = fxOf(w, "skill.moon_pact_leap", "strike")[0];
    t.ok(z && near(z.shape.r, sk.params.landRadius * 1.2), `落地範圍 ×1.2：${z?.shape?.r}`);
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "enemy"), "打到敵人");
  },

  "風語：林息令的攻速加成 ×0.8 也加移速（自己與召喚物）"(t) {
    const w = arena(NAC, { q: "skill.leaf_hound_call", r: "skill.grove_command" }, ["star.nac_whisper_speed"]);
    run(w, 30, { 0: { q: true } });
    run(w, 3, { 0: { r: true } });
    const atk = w.hero.buffs.find((b) => b.key === "groveCommand"), mv = w.hero.buffs.find((b) => b.key === "groveCommandSpeed");
    t.ok(atk && mv && near(mv.amount, atk.amount * 0.8), `移速 ${mv?.amount} ＝ 攻速 ${atk?.amount} × 0.8`);
    t.ok(buffSum(w, summonsOf(w, "leafHound")[0], "moveSpeed") > 0, "葉犬也加移速");
    const c = arena(NAC, { r: "skill.grove_command" });
    run(c, 3, { 0: { r: true } });
    t.ok(!c.hero.buffs.some((b) => b.key === "groveCommandSpeed"), "沒裝星：沒有移速");
  },

  "蛇蛻：受祝禱時致命傷 → 留下來、回 50% 最大生命、祝禱移除；獻佑：不祝禱第二個目標"(t) {
    const w = arena(NAC, { r: "skill.serpent_blessing" }, ["star.nac_blessing_save"]);
    run(w, 3, { 0: { r: true } }, { ax: w.hero.x, ay: w.hero.y });
    t.ok(w.hero.statuses.serpent_blessing, "自己被祝禱");
    w.hero.hp = 5;
    run(w, 60); // 單次致命傷害保護只看 0.7 秒內從高血量掉下來：先等過
    dealDamage(w, { source: foe(w), target: w.hero, base: 500, type: "true" });
    t.ok(w.hero.alive, "沒有死");
    t.ok(near(w.hero.hp, 1 + w.hero.maxHp * 0.5, 1), `生命 ${w.hero.hp}（1＋50%）`);
    t.ok(!w.hero.statuses.serpent_blessing, "祝禱移除");
    const c = arena(NAC, { r: "skill.serpent_blessing" });
    run(c, 3, { 0: { r: true } }, { ax: c.hero.x, ay: c.hero.y });
    c.hero.hp = 5;
    run(c, 60);
    dealDamage(c, { source: foe(c), target: c.hero, base: 500, type: "true" });
    t.ok(!c.hero.alive, "沒裝星：死亡");

    const blessed = (stars) => {
      const x = arena(NAC, { q: "skill.leaf_hound_call", r: "skill.serpent_blessing" }, stars);
      run(x, 30, { 0: { q: true } }, { ax: x.hero.x + 2, ay: x.hero.y });
      const pet = summonsOf(x, "leafHound")[0];
      pet.x = x.hero.x + 2; pet.y = x.hero.y; pet.stationary = true;
      run(x, 3, { 0: { r: true } }, { ax: x.hero.x - 5, ay: x.hero.y + 5 });
      return !!pet.statuses.serpent_blessing;
    };
    t.ok(blessed([]), "沒裝星：附近的召喚物是第二目標");
    t.ok(!blessed(["star.nac_blessing_strong"]), "獻佑：不祝禱第二目標");
  },

  "犬群之力：只算自己的葉犬；4 隻以上法力 +15%、每隻葉犬護甲 +40"(t) {
    const w = arena(NAC, { q: "skill.leaf_hound_call" }, ["star.nac_call_pack"]);
    const ap0 = w.hero.stats.abilityPower;
    const dogs = [1, 2, 3].map(() => fakeSummon(w, "leafHound"));
    fakeSummon(w, "fenrir");
    run(w, 40);
    t.ok(near(w.hero.stats.abilityPower, ap0), "3 隻葉犬＋月獸：不算");
    dogs.push(fakeSummon(w, "leafHound"));
    run(w, 40);
    t.ok(near(w.hero.stats.abilityPower, ap0 * 1.15), `4 隻：法力 ${ap0} → ${w.hero.stats.abilityPower}`);
    t.ok(dogs.every((d) => buffSum(w, d, "armor") === 40), "每隻葉犬護甲 +40");
    dogs[0].alive = false;
    run(w, 60);
    t.ok(near(w.hero.stats.abilityPower, ap0) && buffSum(w, dogs[1], "armor") === 0, "掉到 3 隻：全部收回");
  },

  "護群：給自己增益也會不可阻擋"(t) {
    const w = arena(NAC, {}, ["star.nac_ally_unstoppable"]);
    t.ok(!w.hero.unstoppable, "原本不是");
    notifyBenefit(w, w.hero, w.hero);
    t.ok(w.hero.unstoppable, "給自己有益效果 → 不可阻擋");
  },

  "林之癒／群護：放大「給出去」的治療與護盾（給自己 +15%、給友方 +25%、給召喚物再 +45%），收到別人的治療不變"(t) {
    const amounts = (stars) => {
      const w = arena(NAC, {}, stars), h = w.hero;
      h.hp = h.maxHp - 500;
      const self = heroHeal(w, h, h, 100, "test");
      const pet = fakeSummon(w, "leafHound");
      pet.hp = 1; pet.maxHp = 1000;
      const ally = heroHeal(w, h, pet, 100, "test");
      heroShield(w, h, pet, 100, 3);
      h.hp = h.maxHp - 500;
      const got = heal(w, h, 100, "test");
      return { self, ally, shield: pet.shields[0].amount, got };
    };
    const base = amounts([]), a = amounts(["star.nac_heal_amp"]), b = amounts(["star.nac_heal_amp", "star.nac_summon_armor"]);
    t.ok(near(a.self / base.self, 1.15) && near(a.ally / base.ally, 1.25) && near(a.shield / base.shield, 1.25), `林之癒 ${JSON.stringify(a)}`);
    t.ok(near(a.got, base.got), "收到的治療不放大");
    t.ok(near(b.ally / base.ally, 1.25 * 1.45) && near(b.shield / base.shield, 1.25 * 1.45) && near(b.self / base.self, 1.15), `加群護 ${JSON.stringify(b)}`);
  },

  "換配裝（重建英雄）後：蛇蛻的致命保護、日甲的護甲與攻擊力都還在"(t) {
    const w = arena(NAC, { r: "skill.serpent_blessing" }, ["star.nac_blessing_save"]);
    run(w, 3, { 0: { r: true } }, { ax: w.hero.x, ay: w.hero.y });
    rebuildHero(w, w.testSetup);
    w.hero.hp = 5;
    run(w, 60);
    dealDamage(w, { source: foe(w), target: w.hero, base: 500, type: "true" });
    t.ok(w.hero.alive, "重建後蛇蛻仍有效");

    const v = arena(VES, { r: "skill.sun_rite" }, ["star.ves_sun_armor"]);
    const a0 = v.hero.armor, ad0 = v.hero.stats.attackDamage;
    run(v, 20, { 0: { r: true } });
    rebuildHero(v, v.testSetup);
    run(v, 3);
    t.ok(near(v.hero.armor - a0, 30) && near(v.hero.stats.attackDamage / ad0, 1.15), `重建後 護甲 +${v.hero.armor - a0}、攻擊力 ×${v.hero.stats.attackDamage / ad0}`);
    run(v, 6 * 60);
    t.ok(near(v.hero.armor, a0) && near(v.hero.stats.attackDamage, ad0), "到期收回");
  },

  "誅強：首領、小頭目、獵人的光火傷害 +30%，一般敵人不算"(t) {
    const w = arena(VES, {}, ["star.ves_elite_amp"]);
    const amp = (flags, element = "fire") => w.hero.globalHitMods.reduce((s, fn) => s + (fn(w, w.hero, { type: "enemy", hp: 1, maxHp: 1, statuses: {}, ...flags }, { tags: {} }, element)?.amp ?? 0), 0);
    const base = amp({});
    t.ok(near(amp({ boss: true }) - base, 0.3) && near(amp({ miniBoss: true }) - base, 0.3) && near(amp({ hunter: true }) - base, 0.3), "首領／小頭目／獵人");
    t.ok(near(amp({ boss: true }, "cold") - amp({}, "cold"), 0), "寒冷不算");
  },

  "觀火：範圍 10 格"(t) {
    t.eq(content.get("star.ves_burning_power").params.while.cond.radius, 10);
  },

  "化思為力：法力之後變動，攻擊力跟著變"(t) {
    const w = arena(VES, {}, ["star.ves_ap_to_ad"]);
    const ad0 = w.hero.stats.attackDamage;
    w.hero.stats.abilityPower += 100;
    run(w, 20);
    t.ok(near(w.hero.stats.attackDamage - ad0, 40), `攻擊力 +${w.hero.stats.attackDamage - ad0}`);
    const c = arena(VES);
    t.ok(near(ad0 - c.hero.stats.attackDamage, c.hero.stats.abilityPower * 0.4), "建英雄時就加上（不是 0）");
  },

  "日甲：燼泉禮不加攻速，改加攻擊力；爆炸命中數換護甲，到期收回"(t) {
    const w = arena(VES, { r: "skill.sun_rite" }, ["star.ves_sun_armor"]);
    const armor0 = w.hero.armor, ad0 = w.hero.stats.attackDamage;
    run(w, 20, { 0: { r: true } });
    t.ok(!w.hero.buffs.some((b) => b.key?.startsWith("sunRite") && b.stat === "attackSpeed"), "沒有攻速增益");
    t.ok(near(w.hero.armor - armor0, 30), `三隻敵人 → 護甲 +${w.hero.armor - armor0}`);
    t.ok(near(w.hero.stats.attackDamage / ad0, 1.15), `攻擊力 ×${w.hero.stats.attackDamage / ad0}`);
    run(w, 6 * 60);
    t.ok(near(w.hero.armor, armor0) && near(w.hero.stats.attackDamage, ad0), "增益結束後收回");
  },

  "續日：普攻主目標觸發攻擊效果 → 增益與冷卻鎖延長 0.2 秒；沒裝星不變"(t) {
    const ext = (stars) => {
      const w = arena(VES, { r: "skill.sun_rite" }, stars);
      run(w, 20, { 0: { r: true } });
      const sk = w.hero.skills.r, b = sk.state.buffs[0], u0 = b.until, cd0 = sk.cooldownUntil;
      for (const fn of w.hero.hooks.onAttackEffect) fn(w, w.hero, foe(w), { strength: 1, type: "basicMain" });
      for (const fn of w.hero.hooks.onAttackEffect) fn(w, w.hero, foe(w), { strength: 1, type: "others" });
      return { d: b.until - u0, cd: sk.cooldownUntil - cd0, hb: w.hero.buffs.find((x) => x.key === b.key).until - b.until };
    };
    const a = ext(["star.ves_sun_extend"]);
    t.eq(a, { d: 12, cd: 12, hb: 0 });
    t.eq(ext([]).d, 0);
  },

  "落日：只有爆炸 ×1.5、持續 ×0.34，增益結束時再爆炸一次"(t) {
    const w = arena(VES, { r: "skill.sun_rite" }, ["star.ves_sun_end"]);
    const base = content.get("skill.sun_rite").params, p = w.hero.skills.r.params;
    t.ok(near(p.dmg.blast.ap, base.dmg.blast.ap * 1.5) && near(p.dmg.bonus.ad, base.dmg.bonus.ad), "爆炸 ×1.5，追加火焰不變");
    t.ok(near(p.duration, base.duration * 0.34), "持續 ×0.34");
    run(w, 20, { 0: { r: true } });
    t.eq(fxOf(w, "skill.sun_rite", "strike").filter((e) => e.shape?.r === p.radius).length, 1, "開場一次");
    run(w, Math.ceil(p.duration * 60) + 10);
    t.eq(fxOf(w, "skill.sun_rite", "strike").filter((e) => e.shape?.r === p.radius).length, 2, "結束時再一次");
    t.eq(w.hero.skills.r.state.buffs.length, 0, "沒有再給增益");
    const c = arena(VES, { r: "skill.sun_rite" });
    run(c, 20 + 7 * 60, { 0: { r: true } });
    t.eq(fxOf(c, "skill.sun_rite", "strike").filter((e) => e.shape?.r === base.radius).length, 1, "沒裝星：只爆一次");
  },

  "日行：移速 ＝ 攻速加成 × 0.5，跟增益一起結束"(t) {
    const w = arena(VES, { r: "skill.sun_rite" }, ["star.ves_sun_speed"]);
    run(w, 20, { 0: { r: true } });
    const atk = w.hero.buffs.find((b) => b.key?.startsWith("sunRite") && b.stat === "attackSpeed"), mv = w.hero.buffs.find((b) => b.stat === "moveSpeed" && b.key?.startsWith("sunRite"));
    t.ok(atk && mv && near(mv.amount, atk.amount * 0.5) && mv.until === atk.until, `移速 ${mv?.amount}`);
  },

  "寒陽：寒冷、暈眩 +2、蓄力護甲 ×1.5；餘暉：砸下後不可阻擋與護甲再留 2.5 秒"(t) {
    const w = arena(VES, { q: "skill.scorch_slam" }, ["star.ves_cruel_cold"]);
    const p = w.hero.skills.q.params, base = content.get("skill.scorch_slam").params;
    t.ok(p.armorBase === base.armorBase * 1.5 && p.armorPerLevel === base.armorPerLevel * 1.5, "護甲 ×1.5");
    t.ok(Object.values(p.dmg).every((d) => d.element === "cold"), "傷害資料是寒冷");
    const linger = (stars) => {
      const x = arena(VES, { q: "skill.scorch_slam" }, stars);
      const a0 = x.hero.armor;
      run(x, 30, { 0: { q: true } });
      run(x, 30, { 0: { q: true } });
      const r = { armor: x.hero.armor - a0, unstoppable: !!x.hero.unstoppable };
      run(x, 150);
      return { ...r, after: x.hero.armor - a0, unstoppableAfter: !!x.hero.unstoppable };
    };
    t.eq(linger([]), { armor: 0, unstoppable: false, after: 0, unstoppableAfter: false });
    const l = linger(["star.ves_cruel_linger"]);
    t.ok(l.armor === base.armorBase + base.armorPerLevel && l.unstoppable && l.after === 0 && !l.unstoppableAfter, JSON.stringify(l));
  },

  "遠罰：跳得遠踏擊傷害與範圍變大；地罰：落在游標點；近罰：擊飛＋暈眩"(t) {
    const stomp = (stars, d, aim = null) => {
      const w = arena(VES, { q: "skill.vow_leap" }, stars, d);
      w.eventLog = [];
      const target = foes(w)[1];
      run(w, 60, { 0: { q: true } }, aim ?? { ax: target.x, ay: target.y });
      const hit = w.eventLog.find((e) => e.kind === "hit" && e.targetTeam === "enemy" && e.slot === "q");
      return { w, amount: hit?.amount ?? 0, r: fxOf(w, "skill.vow_leap", "strike")[0]?.shape?.r };
    };
    const far = stomp(["star.ves_disc_far"], 9), close = stomp(["star.ves_disc_far"], 2.5);
    t.ok(far.amount / close.amount > 2.2, `遠 ${far.amount} vs 近 ${close.amount}`);
    t.ok(near(far.r, content.get("skill.vow_leap").params.radius * 1.5, 0.01), `範圍 ×1.5：${far.r}`);
    const center = (stars) => { // 游標在敵人旁 1.5 格：沒裝星會對準敵人，地罰＝游標點
      const x = arena(VES, { q: "skill.vow_leap" }, stars, 5);
      const tgt = foes(x)[1], aim = { ax: tgt.x + 1.5, ay: tgt.y };
      x.eventLog = [];
      run(x, 60, { 0: { q: true } }, aim);
      const s = fxOf(x, "skill.vow_leap", "strike")[0].shape;
      return { toAim: Math.hypot(s.x - aim.ax, s.y - aim.ay), toFoe: Math.hypot(s.x - tgt.x, s.y - tgt.y) };
    };
    t.ok(center([]).toAim > 0.2, "沒裝星：對準游標旁的敵人");
    t.ok(center(["star.ves_disc_point"]).toAim < 0.01, "地罰：踏在游標點");
    const m = stomp(["star.ves_disc_melee"], 2);
    t.ok(foes(m.w).some((e) => e.statuses.stun), "暈眩");
    t.ok(m.w.hero.skills.q.params.star.stompKnockup === 1.5, "擊飛 1.5");
  },

  "攻之聖域：不給護盾、護甲、不可阻擋；場內每 3 擊一次強化擊"(t) {
    const w = arena(VES, { r: "skill.anvil_sanctum" }, ["star.ves_sanct_offense"]);
    const a0 = w.hero.armor;
    run(w, 30, { 0: { r: true } }, { ax: w.hero.x, ay: w.hero.y });
    t.ok(!w.hero.shields.some((s) => s.amount > 0), "沒有護盾");
    t.ok(near(w.hero.armor, a0) && !w.hero.unstoppable, "沒有護甲與不可阻擋");
    t.eq(w.hero.everyFourStart, 1);
    const seq = [];
    for (let i = 0; i < 7; i++) { seq.push(w.hero.combo.index); run(w, 90, { 0: { attack: true } }, { ax: w.hero.x, ay: w.hero.y }); }
    t.eq(seq.slice(0, 7), [0, 1, 2, 3, 1, 2, 3], `計數 ${seq}`);
    const c = arena(VES, { r: "skill.anvil_sanctum" });
    const c0 = c.hero.armor;
    run(c, 30, { 0: { r: true } }, { ax: c.hero.x, ay: c.hero.y });
    t.ok(c.hero.armor > c0 && c.hero.unstoppable && c.hero.everyFourStart === 0, "沒裝星：照舊");
  },

  "無垢聖域：站在場內無敵，離開後消退"(t) {
    const w = arena(VES, { r: "skill.anvil_sanctum" }, ["star.ves_sanct_invuln"]);
    run(w, 30, { 0: { r: true } }, { ax: w.hero.x, ay: w.hero.y });
    t.ok(w.hero.invulnUntil > w.tick, "場內無敵");
    run(w, 3 * 60);
    t.ok(w.hero.invulnUntil > w.tick, "還在場內：持續");
    const p = w.hero.skills.r.params;
    run(w, Math.ceil(p.duration * 60));
    t.ok(w.hero.invulnUntil <= w.tick, "場地結束後消退");
    const c = arena(VES, { r: "skill.anvil_sanctum" });
    run(c, 30, { 0: { r: true } }, { ax: c.hero.x, ay: c.hero.y });
    t.ok(!(c.hero.invulnUntil > c.tick), "沒裝星：不會無敵");
  },

  "遠聖域：場地在游標處；開場友方 −12%、命中敵人各 −6%，場地結束時一起扣（終極技鎖住期間扣不到）"(t) {
    const w = arena(VES, { r: "skill.anvil_sanctum" }, ["star.ves_sanct_point"], 3);
    const aim = { ax: foes(w)[1].x, ay: foes(w)[1].y };
    run(w, 30, { 0: { r: true } }, aim);
    const sk = w.hero.skills.r, g = sk.state.ground;
    t.ok(Math.hypot(g.x - aim.ax, g.y - aim.ay) < 0.5, "場地在游標處");
    t.ok(near(sk.state.pendingCdr, 0.12 + 0.06 * 3), `記著的減冷卻 ${sk.state.pendingCdr}`);
    const until = g.until;
    run(w, until - w.tick - 1, {}, aim);
    const before = sk.state.ultLeft;
    run(w, 3, {}, aim);
    t.ok(near(before - sk.state.ultLeft, sk.state.ultReq * 0.3, 1e-3), `場地結束扣 30%：${before} → ${sk.state.ultLeft}（需求 ${sk.state.ultReq}）`);
    const c = arena(VES, { r: "skill.anvil_sanctum" }, [], 3);
    run(c, 30, { 0: { r: true } }, aim);
    t.ok(Math.hypot(c.hero.skills.r.state.ground.x - c.hero.x, c.hero.skills.r.state.ground.y - c.hero.y) < 0.5, "沒裝星：腳下");
  },

  "重擊之盾：只改破陣踏的護盾（×1.75、時間 ×2.5），其他護盾不變"(t) {
    const w = arena(VES, {}, ["star.ves_heavy_shield"]);
    const p = w.hero.skills.movement.params, base = content.get("skill.anvil_charge").params;
    t.ok(near(p.shieldRatio, base.shieldRatio * 1.75) && near(p.shieldTime, base.shieldTime * 2.5), "破陣踏護盾");
    t.ok((w.hero.shieldAmp ?? 1) === 1, "收到的其他護盾不放大");
  },

  "耐火：非燃燒的火焰持續傷害也減 70%，燃燒 −90%"(t) {
    const w = arena(VES, {}, ["star.ves_fire_resist"]);
    const take = (hit) => (w.hero.incomingMods ?? []).reduce((a, fn) => fn(w, w.hero, { source: foe(w), ...hit }, a), 100);
    t.ok(near(take({ element: "fire", tags: { dot: true, skill: "lavaPool" } }), 30), "火焰持續傷害 −70%");
    t.ok(near(take({ element: "fire", tags: { dot: true, skill: "burn" } }), 10), "燃燒 −90%");
    t.ok(near(take({ element: "fire", tags: {} }), 30), "火焰命中 −70%");
  },

  "累甲到 20 級為止（4 段）；漸旺 1 級是 0、每升一級 +25"(t) {
    const armorAt = (lvl, stars) => arena(VES, {}, stars, 3, undefined, lvl).hero.stats.armor;
    t.ok(near(armorAt(30, ["star.ves_scaling_armor"]) - armorAt(30, []), 16), "30 級 +16");
    const hpAt = (lvl, stars) => arena(VES, {}, stars, 3, undefined, lvl).hero.stats.maxHp;
    t.ok(near(hpAt(1, ["star.ves_scaling_hp"]) - hpAt(1, []), 0), "1 級 +0");
    t.ok(near(hpAt(5, ["star.ves_scaling_hp"]) - hpAt(5, []), 100), "5 級 +100");
  },

  "行日（0260）：灼輪壓蓄力時不加護甲，傷害 +25%"(t) {
    const armorGain = (stars) => { const w = arena(VES, { q: "skill.scorch_slam" }, stars); const a0 = w.hero.armor; run(w, 2, { 0: { q: true } }); return w.hero.armor - a0; };
    t.ok(armorGain([]) > 0, "沒裝星：蓄力加護甲");
    t.eq(armorGain(["star.ves_cruel_move"]), 0, "裝星：不加");
    t.eq(arena(VES, { q: "skill.scorch_slam" }, ["star.ves_cruel_move"]).hero.skills.q.params.star.noArmor, true);
  },
};
