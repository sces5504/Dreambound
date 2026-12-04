// 多人：記憶／精華裡「給隊友」的效果（規格 COOP_CONTENT_RULES.md「已確認的多人敏感例子」）。
// 護爐境（skill.0116）：場內的隊友各得一份護盾與一般份量的護甲／攻速，施放者是兩倍並且只有他不可阻擋；
//   增益的鍵＝場地＋受益者（兩塊場地不合併、離場後照自己的計時消退）。
// 魂燈（essence.0093）：致死攔截與消耗屬於持有者（兩人各有一顆時各自消耗）。
// 其餘「給友方」的治療／護盾／增益（使用者 2026-12-03 要求逐項照規格補給隊友）：施放者坐第二位、受益者坐第一位
//   （抓「偷讀 world.hero／heroes[0]」的錯）；圈外的隊友與倒地的隊友拿不到；倍率照規格（召喚物 ×2、施放者自己的倍率不給隊友）。
// 單人不變由 tests/sp_baseline.test.mjs 負責。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { baseRun, playerRuns } from "../src/run/players.js";
import { chooseNextNode } from "../src/bot/route.js";
import { SKILL_HANDLERS } from "../src/sim/skills/index.js";
import { withHero } from "../src/sim/heroes.js";
import { dealDamage, heal } from "../src/sim/combat.js";
import { targetHero } from "../src/sim/heroes.js";

const content = createContent();
const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
const shieldOf = (h) => Math.round(h.shields.reduce((sum, s) => sum + s.amount, 0) * 100) / 100;
/** 身上還在計時的攻速增益總和（hero.buffs）。 */
const hasteOf = (w, h) => Math.round(h.buffs.reduce((sum, b) => sum + (b.stat === "attackSpeed" && b.until > w.tick ? b.amount : 0), 0) * 1000) / 1000;

/** 建一個多人房間；equip(第 i 位的 run, i) 可以在進房前改配裝。回傳 { session, world }（開嚴格模式、不會受傷以外的一切照常）。 */
function coopRoom(heroIds, equip) {
  const session = createSession({ content, storage: createMemoryStorage(), coop: true, onWorldCreated: (w) => { w.strictHero = true; } });
  session.newCoopRun({ seed: 21, players: heroIds.map((heroId, i) => ({ id: `p${i}`, heroId })) });
  playerRuns(baseRun(session.run)).forEach((p, i) => equip?.(p, i));
  session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
  return { session, world: session.world };
}

/** 讓第 seat 位（施放者）用某個槽的技能。 */
function useSkill(w, seat, slot) {
  const h = w.heroes[seat], sk = h.skills[slot];
  withHero(w, h, () => SKILL_HANDLERS[sk.def.behavior].use(w, h, sk, slot));
  return sk;
}
/** 四人房：[0] 受益的隊友、[1] 施放者、[2] 站很遠的隊友、[3] 倒地的隊友（站在施放者旁邊）。place() 把大家擺回定位。 */
function fourRoom(casterHero, equip) {
  const { session, world: w } = coopRoom(["hero.verdedge", casterHero, "hero.verdedge", "hero.verdedge"], (p, i) => { if (i === 1) equip?.(p); });
  const at = { x: w.heroes[1].x, y: w.heroes[1].y };
  const place = () => { const [mate, caster, far, down] = w.heroes; caster.x = at.x; caster.y = at.y; mate.x = at.x + 1.2; mate.y = at.y; down.x = at.x - 1; down.y = at.y; far.x = at.x + 9.5; far.y = at.y; };
  place();
  w.heroes[3].knockedOut = true;
  for (const h of w.heroes) { h.invulnUntil = 1e9; h.hp = Math.round(h.maxHp * 0.5); h.input = { ...(h.input ?? {}), ax: at.x + 3, ay: at.y }; h.dir = 0; }
  const run = (n) => { for (let i = 0; i < n; i++) { session.step(w.heroes.map(() => idle)); place(); } };
  return { session, w, at, place, run };
}
const give = (id, slot = "q") => (p) => { p.equipment.slots[slot] = { uid: 9300, id, level: 1 }; };

export default {
  "伊芮・暖裂：扇形裡的隊友得到治療（照施放者的 AP）；圈外、倒地的隊友沒有；施放者自己不被這招治療"(t) {
    const { w, run } = fourRoom("hero.iren", give("skill.warm_rift"));
    const hp = w.heroes.map((h) => h.hp);
    const sk = useSkill(w, 1, "q");
    t.eq(sk.def.id, "skill.warm_rift");
    run(30);
    const [mate, caster, far, down] = w.heroes;
    t.ok(mate.hp > hp[0], "扇形裡的隊友回血");
    t.eq([far.hp, down.hp], [hp[2], hp[3]], "圈外與倒地的沒有");
    t.ok(caster.hp < hp[1], "施放者付了生命、沒有被自己的暖裂治療");
  },

  "伊芮・銅芒：飛芒穿過隊友時治療他（0.18 AP），不擋飛芒、每發一次"(t) {
    const { w, run } = fourRoom("hero.iren", give("skill.copper_glint"));
    const hp = w.heroes.map((h) => h.hp), ap = w.heroes[1].stats.abilityPower;
    useSkill(w, 1, "q");
    run(40);
    const gained = w.heroes[0].hp - hp[0];
    t.ok(gained > 0 && Math.abs(gained - 3 * 0.18 * ap) <= 3, `三發各治療一次（${gained}／${3 * 0.18 * ap}）`);
    t.eq(w.heroes[3].hp, hp[3], "倒地的沒有");
  },

  "輕語・葉旋步：落點 4 格內的隊友得到護盾（他自己最大生命的 8%，一倍）與攻速；圈外、倒地的沒有；再放一次是取代不是疊加"(t) {
    const { w, run } = fourRoom("hero.mosswhisper");
    const caster = w.heroes[1], sk = caster.skills.movement, p = sk.params;
    t.eq(sk.def.behavior, "nachiaLeafWaltz");
    withHero(w, caster, () => SKILL_HANDLERS.nachiaLeafWaltz.use(w, caster, sk, "movement"));
    run(45);
    const [mate, , far, down] = w.heroes;
    t.eq(shieldOf(mate), Math.round(p.shieldRatio * mate.maxHp * 100) / 100, "隊友：自己最大生命的 8%（不是召喚物的兩倍）");
    t.eq(hasteOf(w, mate), p.haste / 100, "隊友攻速一倍");
    t.eq([shieldOf(far), shieldOf(down), hasteOf(w, far), hasteOf(w, down)], [0, 0, 0, 0], "圈外與倒地的沒有");
    sk.cooldownUntil = 0; if (sk.charges !== undefined) sk.charges = 2;
    withHero(w, caster, () => SKILL_HANDLERS.nachiaLeafWaltz.use(w, caster, sk, "movement"));
    run(45);
    t.eq(shieldOf(w.heroes[0]), Math.round(p.shieldRatio * mate.maxHp * 100) / 100, "第二次：取代舊的（不疊加）");
  },

  "輕語・蛇紋祝禱：對自己施放時，10 格內最近的隊友是第二目標（護甲、攻速、狀態）；到期後護甲收回"(t) {
    const { w, run } = fourRoom("hero.mosswhisper", give("skill.serpent_blessing", "r"));
    const caster = w.heroes[1];
    caster.input.ax = caster.x; caster.input.ay = caster.y; // 游標在自己身上
    const base = w.heroes.map((h) => h.armor);
    const sk = useSkill(w, 1, "r"), p = sk.params;
    run(5);
    const armor = p.armorBase + p.armorPerLevel;
    t.eq(w.heroes.map((h, i) => h.armor - base[i]), [armor, armor, 0, 0], "自己與最近的隊友得到護甲；遠的、倒地的沒有");
    t.ok(w.heroes[0].statuses.serpent_blessing?.ownerId === caster.id, "隊友身上的祝禱記得是誰給的");
    t.eq(hasteOf(w, w.heroes[0]), (p.hasteBase + p.hastePerLevel) / 100, "隊友的攻速");
    run(Math.round(p.duration * 60) + 20);
    t.eq(w.heroes.map((h, i) => h.armor - base[i]), [0, 0, 0, 0], "到期後護甲收回");
  },

  "淨域：圈內的隊友清掉負面狀態、回血、不可阻擋；圈外的隊友不受影響"(t) {
    const { w, run } = fourRoom("hero.verdedge", give("skill.mass_cleanse"));
    const [mate, caster, far] = w.heroes;
    caster.input.ax = caster.x + 1; caster.input.ay = caster.y; // 目標點：施放者前面 1 格（隊友在圈內）
    for (const h of [mate, far]) h.statuses.el_fire = { until: w.tick + 600, stacks: 1 };
    const hp = mate.hp;
    const sk = useSkill(w, 1, "q");
    t.ok(!mate.statuses.el_fire && mate.hp > hp, "圈內的隊友：火被清掉並回血");
    t.ok(mate.unstoppable, "圈內的隊友不可阻擋");
    t.ok(far.statuses.el_fire && !far.unstoppable, "圈外的隊友不受影響");
    run(Math.round(sk.params.unstoppable * 60) + 5);
    t.ok(!w.heroes[0].unstoppable, "時間到解除");
  },

  "勵嘯：範圍內的隊友得到一般份量的攻速（施放者是自己的倍率）；隊友的攻擊效果追加一筆算在怒吼者身上的傷害"(t) {
    const { w, run } = fourRoom("hero.verdedge", give("skill.inspire"));
    const sk = useSkill(w, 1, "q"), p = sk.params;
    run(2);
    const [mate, caster, far, down] = w.heroes, one = (p.hasteBase + p.hastePerLevel) / 100;
    t.eq([hasteOf(w, mate), hasteOf(w, caster)], [Math.round(one * 1000) / 1000, Math.round(one * p.selfMultiplier * 1000) / 1000], "隊友一倍、施放者自己的倍率");
    t.eq([hasteOf(w, far), hasteOf(w, down)], [0, 0], "圈外與倒地的沒有");
    t.eq(mate.statuses.inspire_roar?.ownerId, caster.id, "隊友身上記著是誰的怒吼");
    // 隊友的攻擊效果 → 追加傷害（來源＝怒吼者）
    const dummy = w.entities.find((e) => e.team === "enemy" && e.alive && e.hp > 0) ?? null;
    if (dummy) {
      dummy.invulnUntil = 0; dummy.hp = dummy.maxHp = 99999;
      const before = dummy.hp, seen = w.events.length;
      withHero(w, mate, () => { for (const fn of mate.hooks.onAttackEffect) fn(w, mate, dummy, { strength: 1, type: "basicMain" }); });
      t.ok(dummy.hp < before, "隊友的攻擊效果追加了傷害");
      t.ok(w.events.slice(seen).some((e) => e.kind === "hit" && e.heroId === caster.id), "這筆傷害算在怒吼者身上");
    }
  },

  "淨泡：水彈碰到隊友＝治療他並清掉他身上的火"(t) {
    const { w, run } = fourRoom("hero.verdedge", give("skill.sparkling_water_gun"));
    const mate = w.heroes[0], hp = mate.hp;
    mate.statuses.el_fire = { until: w.tick + 600, stacks: 1 };
    useSkill(w, 1, "q");
    run(50);
    t.ok(w.heroes[0].hp > hp && !w.heroes[0].statuses.el_fire, "被水彈碰到的隊友回血、火被清掉");
    t.eq(w.heroes[2].statuses.el_fire, undefined);
  },

  "綻芽接：治療給 20 格內缺血的友方（權重看缺多少血）——滿血的施放者幾乎不會選到自己"(t) {
    const { w } = fourRoom("hero.verdedge", (p) => { p.equipment.gems.q[0] = { uid: 9400, id: "essence.bloom_graft", quality: 100 }; });
    const [mate, caster, far, down] = w.heroes;
    caster.hp = caster.maxHp; mate.hp = Math.round(mate.maxHp * 0.1);
    const hp = w.heroes.map((h) => h.hp), sk = caster.skills.q;
    const foe = { id: 99999, team: "enemy", alive: true, x: caster.x, y: caster.y, r: 0.5 };
    withHero(w, caster, () => { for (let i = 0; i < 6; i++) for (const fn of sk.onSkillHit) fn(w, caster, foe, {}, { amount: 100 }); });
    t.ok(mate.hp > hp[0], "缺血的隊友被治療");
    t.eq(down.hp, hp[3], "倒地的沒有");
    void far;
  },

  "分光（星座）：伊芮自己回血時，7 格內生命比例最低的隊友分到一份；兩位都有這顆星也不會互相來回分"(t) {
    const STAR = { id: "star.aur_share_heal", level: 1 };
    const session = createSession({ content, storage: createMemoryStorage(), coop: true, onWorldCreated: (w) => { w.strictHero = true; } });
    session.newCoopRun({ seed: 21, players: [{ id: "p0", heroId: "hero.iren", stars: [STAR] }, { id: "p1", heroId: "hero.iren", stars: [STAR] }] });
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const w = session.world, [a, b] = w.heroes;
    t.ok(b.onHealResult?.length, "第二位帶著分光"); // 分光改掛 onHealResult（溢補也算，2026-12-04）
    b.x = a.x + 1; b.y = a.y;
    a.hp = Math.round(a.maxHp * 0.3); b.hp = Math.round(b.maxHp * 0.5);
    const before = a.hp;
    withHero(w, b, () => heal(w, b, 100, "test"));
    t.eq(a.hp - before, 20, "第一位分到 100 的 20%（沒有再分回去）");
  },

  "燼泉禮的嘲諷：被嘲諷的敵人在期間內改打施放者（就算別人比較近），期滿照原本的選法"(t) {
    const { w } = fourRoom("hero.verdedge");
    const [mate, caster] = w.heroes;
    const foe = { id: 88888, team: "enemy", alive: true, x: mate.x + 0.5, y: mate.y, r: 0.5, action: null };
    t.eq(targetHero(w, foe).id, mate.id, "平常：打最近的");
    foe.tauntUntil = w.tick + 120; foe.tauntHeroId = caster.id;
    t.eq(targetHero(w, foe).id, caster.id, "嘲諷中：打施放者");
    foe.tauntUntil = w.tick - 1; foe.retargetAt = 0;
    t.eq(targetHero(w, foe).id, mate.id, "期滿：回到最近的");
  },


  "護爐境：場內的隊友各一份護盾、一般份量的護甲與攻速；施放者兩倍＋不可阻擋；不在場內、倒地的人沒有"(t) {
    const SANCTUM = "skill.anvil_sanctum";
    const { session, world: w } = coopRoom(["hero.emberanvil", "hero.verdedge", "hero.verdedge", "hero.verdedge"], (p, i) => { if (i === 0) p.equipment.slots.r = { uid: 9001, id: SANCTUM, level: 1 }; });
    const [caster, inside, outside, down] = w.heroes;
    const at = { x: caster.x, y: caster.y };
    const place = () => { inside.x = at.x + 1; inside.y = at.y; down.x = at.x - 1; down.y = at.y; outside.x = at.x + 9; outside.y = at.y; caster.x = at.x; caster.y = at.y; };
    place();
    down.knockedOut = true;
    const skill = caster.skills.r, p = skill.params, base = w.heroes.map((h) => h.armor);
    t.eq(skill.def.id, SANCTUM, "施放者帶著護爐境");
    withHero(w, caster, () => SKILL_HANDLERS[skill.def.behavior].use(w, caster, skill, "r"));
    const one = p.shieldAp * caster.stats.abilityPower;
    const r2 = (v) => Math.round(v * 100) / 100;
    t.eq([shieldOf(caster), shieldOf(inside)], [r2(one * 2), r2(one)], "施放者兩份護盾、場內的隊友一份");
    t.eq([shieldOf(outside), shieldOf(down)], [0, 0], "場外與倒地的人沒有");
    for (let i = 0; i < 12; i++) { session.step(w.heroes.map(() => idle)); place(); }
    const armor = p.armorBase + p.armorPerLevel, haste = (p.hasteBase + p.hastePerLevel) / 100;
    t.eq(w.heroes.map((h, i) => h.armor - base[i]), [armor * 2, armor, 0, 0], "護甲：施放者兩倍、隊友一倍");
    t.eq(hasteOf(w, inside), haste, "隊友的攻速是一般份量");
    t.eq([!!caster.unstoppable, !!inside.unstoppable], [true, false], "只有施放者不可阻擋");
    // 離場：0.4 秒後自己消退
    const leave = () => { place(); inside.x = at.x + 9; };
    for (let i = 0; i < 40; i++) { leave(); session.step(w.heroes.map(() => idle)); leave(); }
    t.eq([inside.armor - base[1], hasteOf(w, inside)], [0, 0], "離場後增益消退");
    t.eq(caster.armor - base[0], armor * 2, "施放者還在場內，增益還在");
  },

  "護爐境：兩位各開一塊場地 → 站在兩塊裡的隊友兩份都有（不同場地不合併），也不會互相蓋掉"(t) {
    const SANCTUM = "skill.anvil_sanctum";
    const { session, world: w } = coopRoom(["hero.emberanvil", "hero.emberanvil", "hero.verdedge"], (p, i) => { if (i < 2) p.equipment.slots.r = { uid: 9001 + i, id: SANCTUM, level: 1 }; });
    const [a, b, mate] = w.heroes, at = { x: a.x, y: a.y };
    const place = () => { a.x = at.x; a.y = at.y; b.x = at.x + 1; b.y = at.y; mate.x = at.x + 0.5; mate.y = at.y + 0.5; };
    place();
    const base = w.heroes.map((h) => h.armor), p = a.skills.r.params;
    for (const h of [a, b]) withHero(w, h, () => SKILL_HANDLERS.anvilSanctum.use(w, h, h.skills.r, "r"));
    for (let i = 0; i < 12; i++) { session.step(w.heroes.map(() => idle)); place(); }
    const armor = p.armorBase + p.armorPerLevel;
    t.eq(mate.armor - base[2], armor * 2, "隊友：兩塊場地各一份");
    t.eq([a.armor - base[0], b.armor - base[1]], [armor * 3, armor * 3], "兩位施放者：自己的兩倍＋對方場地的一倍");
    for (let i = 0; i < 60 * 11; i++) { session.step(w.heroes.map(() => idle)); place(); }
    t.eq(w.heroes.map((h, i) => h.armor - base[i]), [0, 0, 0], "場地結束後全部歸零");
    t.eq([!!a.unstoppable, !!b.unstoppable, !!mate.unstoppable], [false, false, false], "不可阻擋也解除");
  },

  "魂燈：兩人各有一顆 → 誰受到致命傷害就消耗誰的那一顆，另一位的還在；被救的人不會倒地"(t) {
    const LANTERN = "essence.soul_lantern";
    const { session, world: w } = coopRoom(["hero.verdedge", "hero.verdedge"], (p, i) => { p.equipment.gems.q[0] = { uid: 9100 + i, id: LANTERN, quality: 100 }; });
    const [a, b] = w.heroes, runs = playerRuns(baseRun(session.run));
    b.invulnUntil = 0;
    b.oneShot = { eligible: false, expires: -1 }; // 測的是魂燈：不讓單次致命傷害保護（滿血 0.7 秒內）先救（src/sim/one_shot_protection.js）
    dealDamage(w, { source: null, target: b, base: 99999, type: "true" });
    t.eq([b.alive, !!b.knockedOut, b.hp >= 1], [true, false, true], "第二位被救起來（沒有倒地）");
    for (let i = 0; i < 5; i++) session.step(w.heroes.map(() => idle));
    t.eq(runs[1].equipment.gems.q[0], null, "第二位的魂燈用掉了");
    t.eq(runs[0].equipment.gems.q[0]?.id, LANTERN, "第一位的魂燈還在");
    t.eq([a.alive, !!a.knockedOut], [true, false], "第一位沒事");
    // 第二位已經用掉 → 再來一次致命傷害就會倒地；第一位的魂燈不會替他擋
    const again = w.heroes[1]; // 魂燈消失 → 配裝變了 → 英雄重建成新的物件
    again.invulnUntil = 0;
    again.oneShot = { eligible: false, expires: -1 };
    dealDamage(w, { source: null, target: again, base: 99999, type: "true" });
    t.ok(again.knockedOut, "第二位這次倒地");
    t.eq(runs[0].equipment.gems.q[0]?.id, LANTERN, "第一位的魂燈沒有被隊友用掉");
  },
};
