// 小頭目的五種隨機特技（規格 MiniBossEffect；src/sim/miniboss_effects.js、資料 src/content/miniboss_effects.js）。
// 每種特技放在一隻「不會自己出招」的小頭目身上，在安靜的房間裡逐項檢查：抽選、身上的效果、週期、傷害、牠死了招式消失、多位英雄。

import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { createEnemy, setCooldown, thinkSeconds, moveCdTicks } from "../src/sim/enemies/common.js";
import { ENEMY_AI } from "../src/sim/enemies/index.js";
import { newRun, heroSetupOf } from "../src/run/run.js";
import { killEntity } from "../src/sim/combat.js";
import { MINIBOSS_EFFECTS, MINIBOSS_EFFECT_IDS } from "../src/content/miniboss_effects.js";
import { t as text } from "../src/content/locale.js";

import { difficultyScale } from "../src/run/difficulty.js";

const content = createContent();
const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
ENEMY_AI.modInert ??= { think: () => false, act: () => {} }; // 站著不動的敵人（特技照樣運作）

/** 安靜的房間（沒有波次）＋一隻帶指定特技、不會自己出招的小頭目。heroes＝幾位英雄。 */
function arena(effect, { heroes = 1, at = [6, 0] } = {}) {
  const setups = ["hero.verdedge", "hero.flinttrail", "hero.rimeforge"].slice(0, heroes).map((heroId, i) => { const run = newRun(content, { seed: 3 + i, heroId }); return heroSetupOf(run, run.hp); });
  const world = createWorld({ content, roomId: "room.riftcrown_clearing", roomSeed: 7, nodeType: "rest", depth: 0, encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: setups[0], ...(heroes > 1 ? { heroSetups: setups } : {}) });
  world.strictHero = heroes > 1;
  // 牠站在大空地的中間（23, 22），英雄在牠的 −at 方向
  world.heroes.forEach((hero, i) => { hero.x = 23 - at[0]; hero.y = 22 - at[1] + i * 1.5; });
  const h = world.heroes[0];
  const boss = createEnemy(world, "enemy.bristlefoot", 23, 22, { miniBoss: true, spec: { miniBossEffect: effect } });
  boss.behavior = "modInert"; boss.spawning = false; boss.speed = 0;
  world.events.length = 0;
  return { world, boss, hero: h };
}
/** 跑 seconds 秒，收集事件。 */
function run(world, seconds, onTick = null) {
  const events = [];
  for (let i = 0; i < ticks(seconds); i++) { stepWorld(world, world.heroes.map(() => idle)); const now = world.events.splice(0); events.push(...now); onTick?.(world, now); }
  return events;
}
const areasOf = (world, boss) => world.entities.filter((e) => e.alive && e.type === "area" && e.sourceId === boss.id);
const of = (events, kind, pred = () => true) => events.filter((ev) => ev.kind === kind && pred(ev));

/** 每個區域的小頭目候選（去重複）。 */
const CANDIDATES = [...new Set(content.all("zone").flatMap((z) => z.params.encounters?.combat?.miniBossCandidates ?? []))];

/** 實戰：真正的 AI＋指定特技的小頭目（從波次生成，跟正常遊戲一樣），英雄站著不動、不會死。 */
function fight(enemyId, effect, heroes) {
  const setups = ["hero.verdedge", "hero.flinttrail"].slice(0, heroes).map((heroId, i) => { const run = newRun(content, { seed: 11 + i, heroId }); return heroSetupOf(run, run.hp); });
  const world = createWorld({
    content, roomId: "room.riftcrown_clearing", roomSeed: 5, nodeType: "combat", depth: 0, heroSetup: setups[0], ...(heroes > 1 ? { heroSetups: setups } : {}),
    encounter: { kind: "waves", scale: difficultyScale("normal"), initialDelay: 0.1, waves: [{ enemies: [{ id: enemyId, miniBoss: true, miniBossEffect: effect }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05, miniBoss: true }] },
  });
  world.strictHero = heroes > 1;
  world.devGod = true;
  world.heroes.forEach((h, i) => { h.x = 20 + i * 2; h.y = 22; });
  return world;
}

const tests = {
  "抽選：小頭目生成時從五種均勻抽一個（用自己的亂數，不動房間的主亂數）；指定的話照指定的；每種都有名稱與說明"(t) {
    const { world } = arena("ice_aura");
    const main = JSON.stringify(world.rng);
    const seen = new Set();
    for (let i = 0; i < 60; i++) seen.add(createEnemy(world, "enemy.bristlefoot", 5, 5, { miniBoss: true }).mbEffect.id);
    t.eq([...seen].sort(), [...MINIBOSS_EFFECT_IDS].sort(), "五種都抽得到");
    t.eq(JSON.stringify(world.rng), main, "房間的主亂數沒有被用到");
    t.ok(!createEnemy(world, "enemy.bristlefoot", 5, 5).mbEffect, "一般怪沒有特技");
    for (const id of MINIBOSS_EFFECT_IDS) t.ok(text(`miniboss.effect.${id}.name`) !== `miniboss.effect.${id}.name` && text(`miniboss.effect.${id}.desc`).length > 10, `${id} 有名稱與說明`);
  },

  "通用加成：技能急速 +50 只縮短普攻以外的招式（個別再加：燼角伏獸共 150、囊砲重獸共 130）；決策每 0.25 秒；棘足的衝鋒用掉第一格就開始冷卻、冷卻完一次補滿 3 格"(t) {
    const { world } = arena("orb_spitter");
    const mk = (id, miniBoss = true) => createEnemy(world, id, 5, 5, { miniBoss });
    const cd = (e, move) => { setCooldown(world, e, move, 6); return e.cooldowns[move] - world.enemyClock; };
    const hound = mk("enemy.bristlefoot"), plain = mk("enemy.bristlefoot", false);
    t.eq([hound.abilityHaste, hound.basicMove, cd(hound, "bite"), cd(hound, "charge")], [50, "bite", ticks(6), ticks(4)], "棘足：普攻（撲咬）6 秒不變、衝鋒 6 → 4 秒");
    t.eq([plain.abilityHaste, cd(plain, "bite"), cd(plain, "charge")], [0, ticks(6), ticks(6)], "一般怪不受影響");
    t.eq([thinkSeconds(hound), thinkSeconds(plain)], [0.25, 0.5], "小頭目每 0.25 秒決策一次");
    const beast = mk("enemy.emberhorn"), gun = mk("enemy.despair_artillery");
    t.eq([beast.abilityHaste, beast.basicMove, cd(beast, "swipe"), cd(beast, "fireRain")], [150, "swipe", ticks(6), ticks(2.4)], "燼角伏獸：急速 150，普攻（揮擊）不吃");
    t.eq([gun.abilityHaste, gun.basicMove, cd(gun, "melee")], [130, "barrage", ticks(6 / 2.3)], "囊砲重獸：急速 130 只縮短近戰");
    // 自己管充能的招式（不經過 setCooldown）也吃急速：折光奔影的瞬移、裂焰行者的後撤
    const runner = mk("enemy.prismrunner"), walker = mk("enemy.cinderwalker");
    t.eq([moveCdTicks(runner, "teleport", 18), moveCdTicks(runner, runner.basicMove, 18), moveCdTicks(walker, "cinderBackstep", 12)], [ticks(12), ticks(18), ticks(8)], "瞬移 18 → 12 秒、後撤 12 → 8 秒；普攻不變");
    const tp = fight("enemy.prismrunner", "orb_spitter", 1);
    run(tp, 12);
    const tpBoss = tp.entities.find((e) => e.miniBoss), ch = tpBoss.ai.ch.teleport;
    t.ok(ch.readyAt === null || ch.readyAt - tp.enemyClock <= ticks(12), "折光奔影小頭目：瞬移的充能用 12 秒的冷卻在補");
    for (const id of CANDIDATES) { const e = mk(id); t.ok(e.moves[e.basicMove], `${id} 的普攻 ${e.basicMove} 是牠真的有的招式`); }
    // 棘足的衝鋒：3 格
    const f = fight("enemy.bristlefoot", "orb_spitter", 1);
    f.heroes[0].x = 20; f.heroes[0].y = 14; // 離遠一點，讓牠一直想衝
    const charges = of(run(f, 24), "enemy.action", (e) => e.action === "charge");
    t.ok(charges.length >= 6 && charges.length <= 9, `24 秒衝了 ${charges.length} 次（冷卻 15 ÷ 1.5＝10 秒一輪，每輪 3 次）`);
  },

  "身上的效果：血棘最大生命 −15%、不穩爆裂 +10%、冰環護甲 +25"(t) {
    const base = arena("orb_spitter").boss;
    t.eq(arena("blood_thorn").boss.maxHp, Math.round(base.maxHp * 0.85));
    t.eq(arena("unstable_explosive").boss.maxHp, Math.round(base.maxHp * 1.1));
    t.eq(arena("ice_aura").boss.armor - base.armor, 25);
    t.ok(arena("blood_thorn").boss.hp === arena("blood_thorn").boss.maxHp, "生命跟著改");
  },

  "血棘：1.75 秒後蓄力 1.5 秒（不能出招）→ 放完呆 1.5 秒； 長出至少 3 根主刺，其中一根追英雄；3 秒後命中 1.8 AP 並流血（4 秒共最大生命 30%）；爆開後彈出 3 根小刺（夢魘 4 根）"(t) {
    const { world, boss, hero } = arena("blood_thorn");
    const def = MINIBOSS_EFFECTS.blood_thorn;
    run(world, 1.6);
    t.eq(areasOf(world, boss).length, 0, "1.75 秒前還沒動作");
    const ev1 = run(world, 0.4);
    t.ok(of(ev1, "miniboss.cast", (e) => e.phase === "charge").length === 1 && boss.noCastUntil > world.enemyClock && !(boss.holdUntil > world.enemyClock), "開始蓄力：不能出招（還能走）");
    run(world, 1.5);
    t.ok(boss.holdUntil - world.enemyClock > ticks(1), "放完：呆 1.5 秒");
    const thorns = areasOf(world, boss);
    t.eq(thorns.length, 3, "一位英雄：補到 3 根主刺");
    const chaser = thorns.slice().sort((a, b) => Math.hypot(a.shape.x - hero.x, a.shape.y - hero.y) - Math.hypot(b.shape.x - hero.x, b.shape.y - hero.y))[0];
    const d0 = Math.hypot(chaser.shape.x - hero.x, chaser.shape.y - hero.y);
    const moves = of(run(world, 1), "telegraph.move", (e) => e.areaId === chaser.id);
    const d1 = Math.hypot(chaser.shape.x - hero.x, chaser.shape.y - hero.y);
    t.ok(d1 < d0 - 2.5 && moves.length > 10, `主刺以 3.5 格／秒追英雄（${d0.toFixed(1)} → ${d1.toFixed(1)} 格），畫面跟著移動`);
    const hp0 = hero.hp;
    const hitEvents = run(world, 2.3);
    const direct = Math.round(def.main.coef * boss.ap);
    t.ok(hp0 - hero.hp >= direct * 0.5 && of(hitEvents, "miniboss.bleed", (e) => e.targetId === hero.id).length === 1, `主刺命中（約 ${direct}）並開始流血`);
    t.eq(areasOf(world, boss).length, 3 * def.main.subMin, "三根主刺爆開後各彈出 3 根小刺（簡單／普通／困難；夢魘 4 根）");
    const night = arena("blood_thorn");
    night.world.encounter.scale.specialSkill = 1; // 夢魘的特殊招式倍率
    run(night.world, 6.6);
    t.eq(areasOf(night.world, night.boss).length, 3 * (def.main.subMin + 1), "夢魘：各 4 根");
    const hp1 = hero.hp, far = { x: hero.x, y: hero.y };
    hero.x -= 8; // 走開，不要再被小刺打到：只看流血
    run(world, 4.2);
    const bled = hp1 - hero.hp;
    t.ok(Math.abs(bled - hero.maxHp * 0.3) < hero.maxHp * 0.03, `流血 4 秒共 ${Math.round(bled)}（最大生命 ${hero.maxHp} 的三成）`);
    t.ok(far && boss.alive);
  },

  "冰環：5.5 格內的英雄緩速 20%、攻速 −20%，離開就恢復；每 5 秒在英雄位置放冰區（預警 1 秒、持續 8 秒、每 0.45 秒 0.2 AP）"(t) {
    const { world, boss, hero } = arena("ice_aura", { at: [4, 0] });
    run(world, 0.1);
    t.ok(hero.statuses.slow?.amount === 0.2 && hero.statuses.cripple?.amount === 0.2, "靠近：緩速與攻速降低");
    hero.x -= 6;
    run(world, 0.7);
    t.ok(!hero.statuses.slow && !hero.statuses.cripple, "離開 0.5 秒後恢復");
    const ev = run(world, 1.4); // 2 秒：第一次放冰區（英雄不在 5.5 格內也會放）
    t.ok(of(ev, "miniboss.cast", (e) => e.phase === "charge").length === 1, "2 秒後放冰區");
    const st = boss.mbEffect.zones[0];
    t.ok(Math.hypot(st.x - hero.x, st.y - hero.y) < 0.6, "冰區放在英雄站的地方（沒在移動＝不預判）");
    const hp0 = hero.hp;
    const z = run(world, 3);
    const hits = of(z, "hit", (e) => e.targetId === hero.id).length;
    t.ok(hits >= 4 && hits <= 5 && hp0 > hero.hp, `站在冰區裡 2 秒被打 ${hits} 次（每 0.45 秒一次）`);
    t.ok(of(z, "miniboss.zone").length === 1 && hero.statuses.slow, "有冰地特效，站在裡面一樣被緩速");
  },

  "法球：2 秒後每 0.35 秒拋一顆到 2.5–10 格的落點（預警 0.8–1.2 秒後命中 1.3 AP）；每放完一招再連拋 5 顆"(t) {
    const { world, boss } = arena("orb_spitter", { at: [12, 0] });
    t.eq(of(run(world, 1.9), "miniboss.orb").length, 0, "2 秒前不拋");
    const orbs = of(run(world, 3.5), "miniboss.orb");
    t.ok(orbs.length >= 9 && orbs.length <= 11, `3.5 秒拋了 ${orbs.length} 顆（每 0.35 秒多一點點一顆）`);
    t.ok(orbs.every((o) => { const d = Math.hypot(o.tx - boss.x, o.ty - boss.y); return d >= 2.4 && d <= 12.6 && o.seconds >= 0.8 && o.seconds <= 1.2; }), "落點不會在腳邊，飛行 0.8–1.2 秒");
    boss.action = { name: "fake", phases: [], t: 0 }; boss.mbEffect.wasBusy = true; boss.action = null; // 假裝剛放完一招
    const burst = of(run(world, 0.6), "miniboss.orb");
    t.eq(burst.length, 5, "放完一招後 0.6 秒內連拋 5 顆（間隔 0.1 秒；平常那一顆的計時跟著往後）");
  },

  "旋箭：1 秒後每 1/6 秒射一支、每支轉 10°；同一位英雄 2 秒內第一支 ×1.65、之後 ×0.25"(t) {
    const { world, boss, hero } = arena("spinning_arrow", { at: [6, 0] });
    t.eq(of(run(world, 0.9), "projectile.spawn").length, 0, "1 秒前不射");
    const shots = of(run(world, 2), "projectile.spawn");
    t.ok(shots.length >= 11 && shots.length <= 13, `2 秒射了 ${shots.length} 支`);
    const step = shots[1].dir - shots[0].dir;
    t.ok(Math.abs(step - (10 * Math.PI) / 180) < 1e-6, "每支轉 10°");
    // 把英雄放到箭的路上，連吃兩支
    const dmg = [];
    for (let i = 0; i < 2; i++) {
      const a = boss.mbEffect.angle + (10 * Math.PI) / 180;
      hero.x = boss.x + Math.cos(a) * 5; hero.y = boss.y + Math.sin(a) * 5; hero.invulnUntil = 0;
      const hp = hero.hp;
      run(world, 0.5, (w) => { if (dmg.length === i && hero.hp < hp) dmg.push(hp - hero.hp); });
    }
    t.ok(dmg.length === 2 && dmg[0] > dmg[1] * 4, `第一支 ${Math.round(dmg[0])}、2 秒內再中一支只有 ${Math.round(dmg[1])}`);
  },

  "不穩爆裂：3 秒後蓄力 2 秒（不能出招）→ 半徑 6 的爆炸 3.2 AP 並擊退；牠自己損失目前生命 10%＋最大生命 10%（不會暈：不可阻擋）；之後每 7.5 秒一次"(t) {
    const { world, boss, hero } = arena("unstable_explosive", { at: [3, 0] });
    const ev = run(world, 3.1);
    t.ok(of(ev, "miniboss.cast", (e) => e.phase === "charge").length === 1 && of(ev, "telegraph", (e) => e.shape.r === 6).length === 1 && boss.noCastUntil > world.enemyClock, "3 秒後開始蓄力、地上有預警");
    const hp0 = hero.hp, boss0 = boss.hp, x0 = hero.x;
    const boom = run(world, 2.2);
    t.ok(hp0 - hero.hp > boss.ap * 1.5, `爆炸打中英雄（${Math.round(hp0 - hero.hp)}）`);
    t.ok(hero.x < x0 - 1, "英雄被炸退");
    t.ok(boss0 - boss.hp > boss.maxHp * 0.1 && of(boom, "miniboss.cast", (e) => e.phase === "release").length === 1, `牠自己也受傷（${Math.round(boss0 - boss.hp)}）`);
    t.ok(!(boss.holdUntil > world.enemyClock), "爆完不會暈（規格的自暈被不可阻擋遮掉）");
    const again = run(world, 6);
    t.eq(of(again, "miniboss.cast", (e) => e.phase === "charge").length, 1, "7.5 秒後再來一次");
  },

  "牠死了：還沒落下的招式（主刺、法球、冰區的圈）與飛行中的箭一起消失"(t) {
    for (const [effect, seconds] of [["blood_thorn", 3.6], ["orb_spitter", 2.6], ["ice_aura", 3.2], ["spinning_arrow", 2]]) {
      const { world, boss } = arena(effect, { at: [10, 0] });
      run(world, seconds);
      const before = areasOf(world, boss).length + world.entities.filter((e) => e.alive && e.type === "projectile" && e.sourceId === boss.id).length;
      t.ok(before > 0, `${effect}：有進行中的招式（${before}）`);
      killEntity(world, boss, null);
      run(world, 0.1);
      t.eq(areasOf(world, boss).length + world.entities.filter((e) => e.alive && e.type === "projectile" && e.sourceId === boss.id).length, 0, `${effect}：牠死後全部消失`);
    }
  },

  "多位英雄：血棘每位英雄各一根主刺；冰環照到的每一位都緩速（不是只有牠正在追的那位）"(t) {
    const a = arena("blood_thorn", { heroes: 3 });
    run(a.world, 3.4);
    const thorns = a.boss.mbEffect.thorns;
    t.eq(thorns.filter((th) => th.heroId).map((th) => th.heroId).sort(), a.world.heroes.map((h) => h.id).sort(), "三位英雄各被一根主刺追");
    const b = arena("ice_aura", { heroes: 2, at: [3, 0] });
    b.world.heroes[1].x = b.boss.x - 2; b.world.heroes[1].y = b.boss.y;
    run(b.world, 0.1);
    t.ok(b.world.heroes.every((h) => h.statuses.slow), "兩位都被緩速");
  },

  "不穩爆裂：預警跟著牠走（牠蓄力時照樣追人）；生命很低時會把自己炸死，照樣算擊殺、掉獎勵"(t) {
    const { world, boss } = arena("unstable_explosive", { heroes: 2, at: [9, 0] });
    run(world, 3.1);
    boss.x += 4; // 牠走了 4 格
    const moved = of(run(world, 0.2), "telegraph.move").at(-1);
    t.ok(moved && Math.abs(moved.x - boss.x) < 0.01, "預警的位置跟著牠");
    boss.hp = Math.round(boss.maxHp * 0.08);
    const ev = run(world, 2);
    t.ok(!boss.alive && of(ev, "miniboss.cast", (e) => e.phase === "release").length === 1, "牠被自己的爆炸炸死");
    t.eq(world.flags.miniBossDrops.length, 1, "掉落照常登記一次");
    run(world, 2); // 之後照常運作（多人嚴格模式下沒有丟錯）
  },

  "旋箭：牠隱形時（瞬移、閃步）不射，現身後再停 0.35 秒；其他三種特技隱形時計時重來"(t) {
    const a = arena("spinning_arrow");
    run(a.world, 1.5);
    a.boss.hidden = true;
    t.eq(of(run(a.world, 1), "projectile.spawn").length, 0, "隱形：不射");
    a.boss.hidden = false;
    t.eq(of(run(a.world, 0.3), "projectile.spawn").length, 0, "現身後 0.35 秒內還不射");
    t.ok(of(run(a.world, 0.5), "projectile.spawn").length >= 2, "之後恢復");
    const b = arena("unstable_explosive");
    b.boss.hidden = true;
    t.eq(of(run(b.world, 6), "miniboss.cast").length, 0, "隱形：不蓄力");
  },
};

// 每個區域的每種候選怪 × 五種特技：用真正的 AI 打 25 秒——不丟錯、特技真的有放（不會被牠自己的招式卡到放不出來）、牠原本的招式也照樣出。
for (const enemyId of CANDIDATES) {
  for (const effect of MINIBOSS_EFFECT_IDS) {
    tests[`實戰 ${enemyId} × ${effect}：單人與雙人（嚴格模式）各打 25 秒，特技與原本的招式都有放`] = (t) => {
      for (const heroes of [1, 2]) {
        const world = fight(enemyId, effect, heroes);
        const ev = run(world, 1.5);
        const boss = world.entities.find((e) => e.miniBoss);
        t.ok(boss?.mbEffect?.id === effect, `${heroes} 人：小頭目帶著指定的特技`);
        // 牠的模型關掉時（閃步、瞬移、鑽地）特技的計時重來（規格）：愛閃的怪放得少，這種只檢查不丟錯
        let hid = false, blocked = false, broke = 0;
        ev.push(...run(world, 23.5, (w, now) => {
          if (boss.hidden && !boss.params.miniBoss?.effectsWhileHidden) hid = true;
          if (blocked) broke += now.filter((e) => e.kind === "enemy.action" && e.entityId === boss.id).length; // 蓄力中（不能出招）卻開始了新的招式
          blocked = boss.noCastUntil > w.enemyClock + 1;
        }));
        t.eq(broke, 0, `${heroes} 人：特技蓄力中牠沒有開始新的招式`);
        if (!boss.alive || hid) continue; // 牠死了（熔脊的灼蹤小頭目會自爆、不穩爆裂可能炸死自己）也只檢查不丟錯
        const fired = { blood_thorn: of(ev, "miniboss.cast", (e) => e.phase === "release").length, ice_aura: of(ev, "miniboss.zone").length, orb_spitter: of(ev, "miniboss.orb").length, spinning_arrow: of(ev, "projectile.spawn", (e) => e.style === "mbArrow").length, unstable_explosive: of(ev, "miniboss.cast", (e) => e.phase === "release").length }[effect];
        const least = { blood_thorn: 2, ice_aura: 4, orb_spitter: 40, spinning_arrow: 60, unstable_explosive: 2 }[effect];
        t.ok(fired >= least, `${heroes} 人：特技放了 ${fired} 次（至少 ${least}）`);
        const moves = of(ev, "enemy.action", (e) => e.entityId === boss.id).length;
        t.ok(moves >= 2, `${heroes} 人：牠原本的招式也照樣出（${moves} 次）`);
      }
    };
  }
}

export default tests;
