// 星座（局外成長，規格 catalogs/stars.json）：資料可載入、效果套到英雄、每位角色的格數上限、專屬星與彈性星的限制、run 層效果、
// 每位角色帶滿全部星座打一場不出 NaN、說明文字都填得出數值。
import { createContent } from "../src/content/index.js";
import { REMOVED_CONTENT } from "../src/content/removed.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun, enterNode, roomSetup, dismantle, heroMaxHp, itemValue } from "../src/run/run.js";
import { STAR_SLOTS, HERO_STAR_SLOTS, fitStars, starFitsHero, starSlotsFor } from "../src/content/stars.js";
import { STAR_HANDLERS } from "../src/sim/stars.js";
import { dealDamage } from "../src/sim/combat.js";
import { describe } from "../src/ui/describe.js";
import { starsForRun } from "../src/ui/star_board.js";
import { createSaveStore, createMemoryStorage } from "../src/run/save.js";

const content = createContent();
const max = (id) => content.get(id).params.values.length;
const full = (ids) => ids.map((id) => ({ id, level: max(id) }));
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const worldWith = (stars, heroId = "hero.verdedge", picks = {}) => {
  const run = newRun(content, { seed: 3, heroId, picks, stars });
  return { run, w: createWorld(enterNode(content, run, run.map.nodes[run.currentNode].edges[0])) };
};
/** 練習場：英雄＋三隻敵人，直接帶星座（不經過格數檢查）。 */
function arena(heroId, picks, stars) {
  const eq = newRun(content, { seed: 1, heroId, picks }).equipment;
  return createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 3, damage: 0.5 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null, stars },
  });
}
const heroStars = (heroId) => content.all("star").filter((s) => !s.unavailable && starFitsHero(content, s, heroId)).map((s) => s.id);

export default {
  "星座資料：四類都有、規格 305 顆全部收錄、每個處理器都存在"(t) {
    const all = content.all("star");
    for (const c of ["D", "L", "I", "F"]) t.ok(all.some((s) => s.category === c), `類別 ${c}`);
    const removedStars = [...REMOVED_CONTENT].filter((id) => id.startsWith("star.")).length; // 使用者刪掉的星（src/content/removed.js）
    t.ok(all.length + removedStars >= 305, `共 ${all.length} 顆（另刪除 ${removedStars} 顆）`);
    for (const s of all) t.ok(typeof STAR_HANDLERS[s.behavior] === "function", `${s.id} 的處理器 ${s.behavior} 不存在`);
    const refs = new Set(all.map((s) => s.sourceRef));
    t.eq(refs.size, all.length, "每顆星對到不同的規格類別");
  },
  "說明文字：每顆星每個等級都填得出數值（沒有殘留的 {}、NaN、undefined）"(t) {
    for (const s of content.all("star")) {
      for (let l = 1; l <= max(s.id); l++) {
        const d = describe(content, s, { starLevel: l });
        t.ok(!/[{}]|NaN|undefined/.test(d), `${s.id} 等級 ${l}：${d}`);
      }
    }
  },
  "角色專屬星：屬於某個角色、彈性星指定一個存在於該角色的技能"(t) {
    const heroes = content.all("hero");
    for (const s of content.all("star").filter((x) => x.heroRef)) {
      const owner = heroes.find((h) => h.sourceRef === s.heroRef);
      if (!owner) continue; // 角色還沒加入遊戲
      t.ok(starFitsHero(content, s, owner.id), `${s.id} 應屬於 ${owner.id}`);
      if (s.category === "F" && !s.unavailable) {
        const own = [...owner.slots.q, ...owner.slots.r, ...owner.slots.identity].map((id) => content.get(id).sourceRef);
        t.ok(own.includes(s.skillRef), `${s.id} 的技能 ${s.skillRef} 不在 ${owner.id} 的技能裡`);
      }
    }
  },
  "屬性星套到英雄：攻擊力 +8、護甲 +11、最大生命 +120（最高等級）"(t) {
    const base = worldWith([]).w.hero;
    const { w } = worldWith([{ id: "star.attack_damage", level: 4 }, { id: "star.armor", level: 5 }, { id: "star.max_health", level: 4 }]);
    t.eq(w.hero.stats.attackDamage - base.stats.attackDamage, 8);
    t.eq(w.hero.armor - base.armor, 11);
    t.eq(w.hero.maxHp - base.maxHp, 120);
  },
  "格數：每位角色照規格上限；放不下自己類別的星佔彈性格；不存在的星忽略"(t) {
    t.eq(starSlotsFor(content, "hero.verdedge"), STAR_SLOTS);
    t.eq(starSlotsFor(content, "hero.rivetshade"), HERO_STAR_SLOTS["hero.0004"]);
    const caps = STAR_SLOTS;
    const imag = content.all("star").filter((s) => s.category === "I" && !s.heroRef && !s.unavailable).map((s) => s.id);
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: [...full(imag), { id: "star.ghost", level: 1 }] });
    t.eq(run.stars.length, caps.I + caps.F, "想像格滿了之後用彈性格");
    const fit = fitStars(content, "hero.verdedge", imag);
    t.eq(fit.used.I, caps.I);
    t.eq(fit.used.F, caps.F);
  },
  "專屬星：別的角色帶不進來；女武神的星女武神可以帶"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.flinttrail", stars: [{ id: "star.mist_attack_damage", level: 4 }, { id: "star.lac_attack_damage", level: 3 }] });
    t.eq(run.stars.map((s) => s.id), ["star.lac_attack_damage"]);
    const mine = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: [{ id: "star.mist_attack_damage", level: 4 }] });
    t.eq(mine.stars.length, 1);
    const ids = starsForRun(content, { history: [{}], starsByHero: { "hero.flinttrail": ["star.lac_attack_damage", "star.mist_attack_damage"] } }, "hero.flinttrail").map((s) => s.id);
    t.eq(ids, ["star.lac_attack_damage"], "星座盤帶進新局時也過濾");
  },
  "彈性星：只在裝著指定技能時生效（綻夢：閃刺充能 −2、冷卻 −6 秒）"(t) {
    const star = [{ id: "star.mist_fleche_quick", level: 1 }];
    const withLunge = worldWith(star, "hero.verdedge", { q: "skill.lunge" }).w.hero;
    t.eq(withLunge.skills.q.id, "skill.lunge");
    t.eq(withLunge.skills.q.params.cooldown, content.get("skill.lunge").params.cooldown, "突刺不受影響");
    const withFleche = worldWith(star, "hero.verdedge", { q: "skill.fleche" }).w.hero;
    t.eq(withFleche.skills.q.maxCharges, 1);
    t.eq(withFleche.skills.q.params.cooldown, content.get("skill.fleche").params.cooldown - 6);
  },
  "最大生命：run 層計算與英雄身上一致（含百分比、每級、彈性星）"(t) {
    const cases = [
      ["hero.rivetshade", ["star.husk_dark_blade", "star.husk_fatal", "star.max_health", "star.scaling_health"], {}],
      ["hero.rimeforge", ["star.cet_hp_penalty", "star.cet_scaling_hp", "star.health_up_heal_down"], {}],
      ["hero.verdedge", ["star.mist_dodge_extra", "star.max_health"], {}],
    ];
    const ves = content.all("hero").find((h) => h.sourceRef === "hero.0008");
    if (ves) cases.push([ves.id, ["star.ves_slow_sturdy", "star.ves_speed_risk", "star.ves_disc_far", "star.ves_health"], {}]);
    for (const [heroId, ids, picks] of cases) {
      // 比較「星座造成的差」：角色被動（例如加最大生命的被動）不在這個檢查範圍
      const base = worldWith([], heroId, picks);
      const { run, w } = worldWith(full(ids), heroId, picks);
      t.ok(run.stars.length > 0, `${heroId} 帶得進星`);
      t.eq(heroMaxHp(content, run) - heroMaxHp(content, base.run), w.hero.maxHp - base.w.hero.maxHp, `${heroId}：星座讓最大生命變化一致`);
    }
  },
  "每位角色帶滿自己能用的全部星座打 15 秒：不出 NaN、英雄還在"(t) {
    for (const hero of content.all("hero")) {
      for (const k of [0, 1]) {
        const picks = { q: hero.slots.q[k] ?? hero.slots.q[0], r: hero.slots.r[k] ?? hero.slots.r[0], identity: hero.slots.identity[k] ?? hero.slots.identity[0] };
        const w = arena(hero.id, picks, full(heroStars(hero.id)));
        for (let i = 0; i < 900; i++) {
          const h = w.hero, e = w.entities.find((x) => x.type === "enemy" && x.alive);
          stepWorld(w, idle({ mx: i < 40 ? 0 : Math.sin(i / 30), my: i < 40 ? -1 : Math.cos(i / 40), ax: e?.x ?? h.x, ay: e?.y ?? h.y - 3, attack: i > 50, q: i % 50 === 7, r: i % 90 === 11, dodge: i % 120 === 60 }));
        }
        const h = w.hero;
        const nums = [h.hp, h.maxHp, h.armor, ...Object.values(h.stats), ...Object.values(h.skills).flatMap((s) => [s.cooldownUntil, s.charges, s.maxCharges, s.haste, s.params.cooldown ?? 0, s.params.rechargeTime ?? 0])];
        t.ok(nums.every((n) => typeof n === "number" && Number.isFinite(n)), `${hero.id}／${picks.q}：${JSON.stringify(h.stats)}`);
        t.ok(w.entities.includes(h), `${hero.id} 英雄還在`);
      }
    }
  },
  "起始技能等級與拆解加成（run 層）"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: [{ id: "star.start_skill", level: 4 }, { id: "star.dismantle_bonus", level: 5 }] });
    t.eq(run.equipment.slots.q.level, 1, "起始技能照舊 1 級（規格：宿慧之星是另外給一個記憶）");
    const extra = ["w", "e"].map((k) => run.equipment.slots[k]).filter(Boolean);
    t.eq(extra.length, 1, "多一個隨機記憶放進空槽");
    t.eq(extra[0].level, 4, "等級 4");
    t.eq(content.get(extra[0].id).slot, "any", "從一般記憶池抽");
    run.phase = "room";
    run.items[run.currentNode] = [{ uid: 500, kind: "essence", id: "essence.cycle_mark", quality: 100, x: 1, y: 1 }];
    t.eq(dismantle(content, run, 500).gained, Math.round(Math.round((30 + 7) * 0.75) * 1.15));
  },
  "金幣類（run 層）：起始金幣、拆解換金幣、商店折扣與加價；沒帶星座時價格＝物品價值"(t) {
    const plain = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    const rich = newRun(content, { seed: 3, heroId: "hero.verdedge", stars: full(["star.start_gold", "star.mist_start_gold", "star.reverse_thinking"]) });
    t.eq(rich.gold - plain.gold, 110 + 240);
    rich.phase = "room";
    rich.items[rich.currentNode] = [{ uid: 501, kind: "essence", id: "essence.cycle_mark", quality: 100, x: 1, y: 1 }];
    const before = rich.gold;
    const gained = dismantle(content, rich, 501).gained;
    t.eq(rich.gold - before, Math.round(gained * 0.3));
    // 商人：找一個商人節點直接進貨比較價格
    const shopAt = (run) => {
      const node = run.map.nodes.find((n) => n.type === "merchant");
      if (!node) return null;
      run.phase = "map"; run.currentNode = node.edges[0]; run.visited.push(node.edges[0]);
      enterNode(content, run, node.index);
      return run.shops[node.index];
    };
    const a = shopAt(newRun(content, { seed: 3, heroId: "hero.verdedge" }));
    const b = shopAt(newRun(content, { seed: 3, heroId: "hero.verdedge", stars: full(["star.haggler", "star.mist_start_gold"]) }));
    if (a && b) {
      for (const g of a) t.eq(g.price, itemValue(content, g), "沒有星座：價格不變");
      for (let i = 0; i < a.length; i++) t.eq(b[i].price, Math.round(itemValue(content, b[i]) * (1 - 0.18) * (1 + 0.1)), "折扣 18%、加價 10%（規格逐顆相乘）");
    }
  },
  "不屈之星：致命傷保留 25% 生命、無敵、周圍敵人暈眩（每局一次）；霧鏡之星：受傷後 1 秒免疫"(t) {
    const { w } = worldWith([{ id: "star.fatal_protection", level: 4 }, { id: "star.post_hit_immune", level: 3 }]);
    const h = w.hero;
    const src = { team: "enemy", stats: { critChance: 0 }, x: h.x, y: h.y - 1 };
    dealDamage(w, { source: src, target: h, base: 50, type: "true" });
    t.ok(h.hp < h.maxHp, "觸發的那一下照樣吃到（規格 OnTakeDamage 之後才給免疫）");
    const hp = h.hp;
    dealDamage(w, { source: src, target: h, base: 50, type: "true" });
    t.eq(h.hp, hp, "接下來 1 秒免疫傷害");
    for (let i = 0; i < 70; i++) stepWorld(w, idle());
    h.invulnUntil = 0;
    const foe = w.entities.find((e) => e.alive && e.team === "enemy" && e.type === "enemy");
    if (foe) { foe.x = h.x + 2; foe.y = h.y; }
    dealDamage(w, { source: src, target: h, base: 99999, type: "true" });
    t.eq(h.hp, Math.round(h.maxHp * 0.25), "致命傷保留 25% 生命");
    t.ok(h.invulnUntil > w.tick, "並進入無敵");
    if (foe) t.ok(foe.statuses.stun, "周圍敵人暈眩");
    t.ok(h.starState["star.fatal_protection"].used, "用過了（存在 starState，跨房保留）");
    h.invulnUntil = 0;
    for (let i = 0; i < 70; i++) stepWorld(w, idle());
    dealDamage(w, { source: src, target: h, base: 99999, type: "true" });
    t.ok(h.hp <= 0 || !h.alive, "第二次不再保護");
  },
  "條件與事件星：低血時護甲＋；受傷減免＋；迴避後移速＋"(t) {
    const ves = content.all("hero").find((h) => h.sourceRef === "hero.0001");
    const { w } = worldWith(full(["star.mist_dodge_extra"]), "hero.verdedge");
    const h = w.hero;
    const src = { team: "enemy", stats: { critChance: 0 }, x: h.x, y: h.y - 1 };
    const before = h.hp;
    dealDamage(w, { source: src, target: h, base: 100, type: "true" });
    t.eq(before - h.hp, Math.round(100 * 1.05), "輕身：受到傷害 +5%");
    t.eq(h.skills.movement.maxCharges, content.get("skill.quickstep").params.charges + 1, "迴避多 1 次充能");
    if (ves) {
      const a = worldWith(full(["star.aur_low_hp_armor"]), ves.id).w;
      const armor = a.hero.armor;
      a.hero.hp = a.hero.maxHp * 0.2;
      for (let i = 0; i < 30; i++) stepWorld(a, idle());
      t.eq(a.hero.armor - armor, 40, "生命低於 40%：護甲 +40");
      a.hero.hp = a.hero.maxHp;
      for (let i = 0; i < 30; i++) stepWorld(a, idle());
      t.eq(a.hero.armor, armor, "回血後加成消失");
    }
  },
  "事件星的暫時加成會正確消失；疊層星停在上限（疾影之鋒、共鳴）"(t) {
    const { w } = worldWith(full(["star.mist_dash_edge"]));
    const h = w.hero, base = h.stats.attackDamage;
    for (let k = 0; k < 3; k++) { for (const fn of h.hooks.onDisplace) fn(w, h, {}); for (let i = 0; i < 20; i++) stepWorld(w, idle()); }
    t.eq(h.stats.attackDamage, base + 11, "刷新不疊加");
    for (let i = 0; i < 200; i++) stepWorld(w, idle());
    t.eq(h.stats.attackDamage, base, "持續時間過後回到原值");
    const bis = content.all("hero").find((x) => x.sourceRef === "hero.0002");
    if (bis) {
      const b = worldWith(full(["star.bis_attune"]), bis.id).w, bh = b.hero, ad = bh.stats.attackDamage;
      for (let k = 0; k < 20; k++) for (const fn of bh.hooks.onBasicHit) fn(b, bh, null, {}); // 規格 OnAttackHit：普攻命中才疊
      t.eq(bh.stats.attackDamage, ad + 8 * 1.5, "共鳴最多 8 層");
      dealDamage(b, { source: { team: "enemy", stats: { critChance: 0 }, x: bh.x, y: bh.y - 1 }, target: bh, base: 5, type: "true" });
      t.eq(bh.stats.attackDamage, ad, "受傷後全部失去");
    }
  },
  "迴避只剩 1 次充能時仍會回復（一閃）"(t) {
    const { w } = worldWith(full(["star.mist_dodge_quick"]));
    const mv = w.hero.skills.movement;
    t.eq(mv.maxCharges, 1);
    t.eq(mv.params.rechargeTime, content.get("skill.quickstep").params.rechargeTime - 2);
    stepWorld(w, idle({ dodge: true }));
    t.eq(mv.charges, 0, "用掉");
    for (let i = 0; i < 60 * (mv.params.rechargeTime + 0.5); i++) stepWorld(w, idle());
    t.eq(mv.charges, 1, "冷卻後回復");
  },
  "累積層數的星：指引增生的層數記在 run.stars，存檔讀檔後最大生命一致"(t) {
    const { run } = worldWith(full(["star.guidance_growth"]));
    const before = heroMaxHp(content, run);
    run.stars[0].stacks = 2;
    t.eq(heroMaxHp(content, run) - before, 70, "兩次 × 35");
    const store = createSaveStore(createMemoryStorage());
    store.save(run);
    const loaded = store.load(content);
    t.ok(loaded.ok, loaded.error);
    t.eq(loaded.run.stars[0].stacks, 2, "層數有存");
    const w = createWorld(roomSetup(content, loaded.run));
    t.eq(w.hero.maxHp, heroMaxHp(content, loaded.run), "英雄與 run 層一致");
  },
  "存檔：最大生命跟著星座（run 層計算一致）"(t) {
    const { run, w } = worldWith([{ id: "star.max_health", level: 4 }]);
    t.eq(heroMaxHp(content, run), w.hero.maxHp, "run 與英雄的最大生命一致");
    t.eq(run.stars, [{ id: "star.max_health", level: 4 }]);
  },
};
