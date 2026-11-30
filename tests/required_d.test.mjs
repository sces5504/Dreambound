// 必做記憶逐項核對（第 D 組：src/content/batches/memories_common_rare_a.js 與 memories_rare_b.js 的 30 項掉落記憶）。
// 每項至少一個測試：規格案例（portable/test_common_*.mjs、test_selected_content_10～19.mjs）移植成純函式檢查，
// 或用真的模擬（英雄站在敵人前、敵人不動不打人、護甲 0）驗證核心數值與行為。
// 規格：game_spec_pack/portable/COMMON_*.md、SELECTED_MEMORIES_10～19.md。核對結果與證據：docs/batches/required_audit_d.md。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { killEntity } from "../src/sim/combat.js";
import { growth } from "../src/sim/skills/skill_common.js";
import { ultimateCharging } from "../src/sim/ultimate_charge.js";
import { newRun } from "../src/run/run.js";
import { polyArea, circleHitsPolygon } from "../src/sim/batches/memories_rare_b_kit.js";
import { staticPush } from "../src/sim/batches/memories_rare_b_rare.js";
import { roundHalfEven, oldestFieldsToRemove, lightRepeat, moltenCompanionHp } from "../src/sim/batches/memories_rare_b_legendary.js";
import { beamVisit, smoothDamp, countsForMaw, mawWeight, attractStrength, clawCadence, threatAmp } from "../src/sim/batches/memories_rare_b_unique.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const P = (id) => content.get(id).params;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

/** 英雄（Q 槽裝 skillId、等級 level；AD／AP 固定 100）站在三隻敵人前 d 格（敵人不動、不打人、護甲 0）。 */
function arena(skillId, { level = 1, d = 3 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  eq.slots.q = { uid: 91, id: skillId, level };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null, stars: [] },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  w.hero.stats.attackDamage = 100;
  w.hero.stats.abilityPower = 100;
  w.pinAt = (i) => ({ x: w.hero.x + (i - 1) * 1.2, y: w.hero.y - d });
  pin(w);
  return w;
}
const foes = (w) => w.entities.filter((e) => e.type === "enemy" && e.alive);
const foe = (w) => foes(w)[0];
function pin(w) {
  foes(w).forEach((e, i) => {
    const p = w.pinAt(i);
    if (p) { e.x = p.x; e.y = p.y; }
    e.spawning = false; e.action = null; e.armor = 0; e.hp = Math.max(e.hp, e.maxHp * 0.5);
  });
}
/** 跑 n tick；press＝{ tick: { q: true, ... } }；aim 預設第一隻敵人。 */
function run(w, n, press = {}, aim = null, { hold = true } = {}) {
  for (let i = 0; i < n; i++) {
    const a = aim ?? { ax: foe(w)?.x ?? w.hero.x, ay: foe(w)?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...(press[i] ?? {}) }));
    if (hold) pin(w);
  }
}
const keepOne = (w) => { for (const e of foes(w).slice(1)) killEntity(w, e, null); w.hitstop = 0; w.eventLog.length = 0; };
const fxOf = (w, skillId, phase) => w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === skillId && (!phase || e.phase === phase));
const hitsOf = (w, tag) => w.eventLog.filter((e) => e.kind === "hit" && e.tag === tag && e.targetTeam === "enemy");
const healsOf = (w, reason) => w.eventLog.filter((e) => e.kind === "heal" && e.reason === reason);
const attackEffect = (w, t, type = "basicMain", strength = 1) => {
  for (const fn of w.hero.hooks.onAttackEffect) fn(w, w.hero, t, { strength, type, hit: { tags: { basic: type !== "others" } } });
};
const q = (w) => w.hero.skills.q;

export default {
  // ================================================================ 常見（COMMON_*）
  "skill.0002 曙線：12 拍（roundEven(12×成長 0.2)）、每拍 0.76 AP 光＋0.11 AP 治療；引導結束後才開始冷卻 10 秒"(t) {
    const w = arena("skill.beam_of_light");
    keepOne(w);
    w.hero.hp = 1;
    run(w, 3, { 0: { q: true } });
    t.ok(q(w).cooldownUntil > w.tick + ticks(10), "引導中冷卻鎖住（效果時間＋冷卻）");
    run(w, 150);
    const hits = hitsOf(w, "beamOfLight");
    t.eq(hits.length, 12, "L1 判定 12 次");
    t.eq(hits[0].amount, 76, "每拍 0.76 AP");
    t.eq(hits[0].element, "light", "光元素");
    t.eq(healsOf(w, "beamOfLight")[0].amount, 11, "每拍治療 0.11 AP");
    t.ok(near(q(w).cooldownUntil - w.tick, q(w).cooldownTotal, 160), "結束後冷卻開始");
  },
  "skill.0009 冰殼：護盾 1.3 AP（成長 0.75）3 秒；剩餘 0.001 不破、0.0009 才破（規格 shouldBreakIceShield）；破裂時 3.5 格 1.6 AP 寒冷並依命中數治療"(t) {
    const w = arena("skill.ice_block");
    run(w, 2, { 0: { q: true } });
    const st = q(w).state;
    t.ok(near(st.shield.amount, 130, 1e-6), "護盾 1.3 AP");
    st.shield.amount = 0.001;
    run(w, 1);
    t.ok(st.shield, "0.001 不破");
    st.shield.amount = 0.0009;
    w.hero.hp = 1;
    run(w, 1);
    t.ok(!st.shield, "0.0009 破");
    const hits = hitsOf(w, "iceBlockShield");
    t.eq(hits.length, 3, "3.5 格內三隻都中");
    t.eq(hits[0].amount, 160, "1.6 AP");
    t.eq(healsOf(w, "iceBlockShield")[0].amount, 180, "治療 0.6 AP × 命中數 3");
  },
  "skill.0012 連環壁：2.5 AP（成長 0.65）的衰減護盾 1.5 秒；施放後 0.2 秒不能普攻／施放"(t) {
    const w = arena("skill.mass_protection", { level: 3 });
    run(w, 1, { 0: { q: true } });
    const total = 100 * 2.5 * (1 + 0.25 * 0.65 * 2);
    const s = w.hero.shields.at(-1);
    t.ok(near(s.amount, total, 1e-6), `L3 護盾 ${s.amount} ≈ ${total}`);
    t.ok(w.hero.action?.kind === "cast", "0.2 秒阻擋");
    run(w, 45);
    t.ok(s.amount < total * 0.55 && s.amount > total * 0.4, "0.75 秒時約剩一半（線性衰減）");
  },
  "skill.0015 回焰井：0.65 秒後 3.1 格 2.8 AP 魔法並擊飛；每命中一次治療 0.45 AP（首領 ×3）"(t) {
    const w = arena("skill.purgatory");
    w.hero.hp = 1;
    run(w, 40, { 0: { q: true } });
    t.eq(hitsOf(w, "purgatoryStrike").length, 0, "0.65 秒前沒有傷害");
    run(w, 90);
    const hits = hitsOf(w, "purgatoryStrike");
    t.ok(hits.length >= 1 && hits[0].amount === 280, "2.8 AP");
    t.eq(healsOf(w, "purgatoryStrike").length, hits.length, "每命中一個治療一次");
    t.eq(healsOf(w, "purgatoryStrike")[0].amount, 45, "0.45 AP");
  },
  "skill.0018 墜星雨：roundEven(3.15＋0.4×等級)（L1＝4、L5＝5、不套成長）；每顆 0.7 AP 光（成長 0.45）；8 格內沒有敵人不能施放"(t) {
    const w = arena("skill.starfall");
    run(w, 80, { 0: { q: true } });
    t.eq(hitsOf(w, "starfallRain").length, 4, "L1 四顆");
    t.eq(hitsOf(w, "starfallRain")[0].amount, 70, "0.7 AP");
    const w5 = arena("skill.starfall", { level: 5 });
    run(w5, 80, { 0: { q: true } });
    t.eq(hitsOf(w5, "starfallRain").length, 5, "L5 五顆（5.15）");
    t.eq(hitsOf(w5, "starfallRain")[0].amount, Math.round(70 * (1 + 0.25 * 0.45 * 4)), "成長 0.45");
    const far = arena("skill.starfall", { d: 12 });
    run(far, 5, { 0: { q: true } });
    t.eq(fxOf(far, "skill.starfall").length, 0, "8 格內沒有敵人不能施放");
  },
  "skill.0120 潛影穿行：衝 4.5 格；無敵只有消失的 0.25 秒；以角色當下位置半徑 11 找目標射 3 片 0.65 AD 暗＋攻擊效果 0.5"(t) {
    const w = arena("skill.shadow_walk", { d: 9 });
    keepOne(w);
    const x0 = w.hero.x, aim = { ax: x0 + 20, ay: w.hero.y };
    run(w, 1, { 0: { q: true } }, aim);
    t.ok(w.hero.invulnUntil - w.tick <= ticks(0.25), "無敵 0.25 秒（不是衝刺的 0.3 秒）");
    run(w, 90, {}, aim);
    t.ok(Math.abs(w.hero.x - x0 - 4.5) < 0.3, `衝刺 4.5 格（${(w.hero.x - x0).toFixed(2)}）`);
    const hits = hitsOf(w, "shadowWalkDash");
    t.eq(hits.length, 3, "約 10 格外的敵人（舊的 7 格找不到）也被 3 片打中");
    t.eq(hits[0].amount, 65, "0.65 AD");
    t.eq(hits[0].element, "dark", "暗元素");
  },

  // ================================================================ 稀有（memories_common_rare_a）
  "skill.0093 碎骨撼擊：護盾 (0.16+0.04L) 最大生命；觸敵圓 r1.75 前移 0.65、每敵只受一次 1.35 AP；再按不會停，撞牆才 3.5 格 4.2 AP＋0.22 額外生命爆擊並暈眩"(t) {
    const w = arena("skill.bone_crusher", { d: 2 });
    run(w, 1, { 0: { q: true } });
    t.ok(near(w.hero.shields.at(-1).amount, w.hero.maxHp * 0.2, 1e-6), "L1 護盾 20% 最大生命");
    run(w, 20, { 10: { q: true } });
    t.eq(w.hero.action?.kind, "boneCharge", "再按不會提早引爆（規格不能臆造按鍵）");
    const contact = hitsOf(w, "boneCrusher");
    t.eq(new Set(contact.map((h) => h.targetId)).size, contact.length, "每個敵人只有第一次接觸受傷");
    t.ok(contact.length >= 1 && contact[0].amount === 135, "接觸 1.35 AP");
    for (let i = 0; i < 600 && w.hero.action?.kind === "boneCharge"; i++) run(w, 1, {}, null, { hold: false });
    t.ok(!w.hero.action, "撞牆後結束");
    t.ok(fxOf(w, "skill.bone_crusher", "strike").some((e) => e.shape.kind === "circle" && e.shape.r === 3.5), "結束爆擊半徑 3.5");
  },
  "skill.0096 裂顎撕咬：速度 20 追到目標 1 格內咬 3.7 AP；治療 0.75 AP 的成長只有 0.75（L5＝×1.75）"(t) {
    const w = arena("skill.chomp", { level: 5, d: 4 });
    keepOne(w);
    const fixed = { x: foe(w).x, y: foe(w).y };
    w.pinAt = () => fixed;
    w.hero.hp = 1;
    run(w, 30, { 0: { q: true } });
    t.eq(hitsOf(w, "chompBite")[0].amount, Math.round(370 * 2), "3.7 AP × 成長 1+0.25×4");
    t.eq(healsOf(w, "chompBite")[0].amount, Math.round(75 * 1.75), "治療 0.75 AP × (1+0.1875×4)");
  },
  "skill.0097 飛刃圍舞：實際半徑 4、8 輪每 0.5 秒、標記持續傷害；AP 嚴格較大才魔法（相等選物理）"(t) {
    const w = arena("skill.blade_storm", { d: 5 });
    keepOne(w);
    const e = foe(w);
    w.hero.stats.attackDamage = 100; w.hero.stats.abilityPower = 100;
    const pt = { ax: e.x + 3.6, ay: e.y }; // 場心離敵人 3.6 格（舊的半徑 3 打不到）
    run(w, 1, { 0: { q: true } }, pt);
    w.pinAt = () => ({ x: e.x, y: e.y });
    run(w, 260, {}, pt);
    const hits = hitsOf(w, "bladeStorm");
    t.eq(hits.length, 8, "8 輪");
    t.ok(hits.every((h) => h.dot), "持續傷害標記");
    t.eq(hits[0].dmgType, "physical", "AP＝AD 時選物理");
  },
  "skill.0100 火舌長鞭：實際碰撞是八點多邊形（外緣 ±67.5°、半徑 5），不是 120° 扇形；其他技能型別使用時重設冷卻"(t) {
    const pts = P("skill.flaming_whip").poly;
    const a = polyArea(0, 0, 0, pts);
    const at = (deg, r) => circleHitsPolygon(a.pts, Math.cos((deg * Math.PI) / 180) * r, -Math.sin((deg * Math.PI) / 180) * r, 0);
    t.ok(at(65, 3), "65° 3 格在多邊形內（120° 扇形外）");
    t.ok(!at(75, 3), "75° 在外");
    t.ok(at(0, 4.99) && !at(0, 5.05), "正前方最遠 5");
    t.ok(!at(30, 4.95), "兩個外緣點之間是直線（30° 4.95 在弦外）");
    const w = arena("skill.flaming_whip");
    run(w, 30, { 0: { q: true } });
    t.ok(hitsOf(w, "flamingWhip").length > 0 && hitsOf(w, "flamingWhip")[0].amount === 200, "2 AP 火");
    const sk = q(w);
    t.ok(sk.cooldownUntil > w.tick, "冷卻中");
    for (const fn of w.hero.hooks.onCast) fn(w, w.hero, { id: sk.id, slot: "w" }); // 同型的另一份不算
    t.ok(sk.cooldownUntil > w.tick, "同型技能不重設");
    for (const fn of w.hero.hooks.onCast) fn(w, w.hero, { id: "skill.other", slot: "w" });
    t.eq(sk.cooldownUntil, w.tick, "其他技能型別重設");
  },
  "skill.0101 霜噬印記：第一段 0.5 AP×強度（副攻擊不給盾）＋1.1 AP×強度護盾（成長 0.75）；第二段 1.8 AP 暴擊；耗盡才開始冷卻"(t) {
    const w = arena("skill.frostbite");
    run(w, 1, { 0: { q: true } });
    t.ok(q(w).cooldownUntil > w.tick + ticks(6.5), "效果中冷卻鎖住");
    const e = foe(w);
    const shields = w.hero.shields.length;
    attackEffect(w, e, "basicSub", 0.5);
    t.eq(w.hero.shields.length, shields, "副攻擊不給盾");
    const first = w.eventLog.filter((x) => x.kind === "hit" && x.tag === "frostbiteEmpower").at(-1);
    t.eq(first.amount, 25, "0.5 AP × 強度 0.5");
    w.tick++;
    attackEffect(w, e, "basicMain", 1);
    const second = w.eventLog.filter((x) => x.kind === "hit" && x.tag === "frostbiteEmpower").at(-1);
    t.eq(second.amount, 180, "第二段 1.8 AP");
    t.ok(second.crit, "第二段標記暴擊");
  },
  "skill.0102 冰川巨槌：六點多邊形主範圍（最前 7.26）＋中心圓 r2.2 前移 4.11（+75% 暴擊）；施放者死了照樣落槌"(t) {
    const w = arena("skill.glacial_hammer", { d: 4.11 });
    const [a, b] = foes(w);
    killEntity(w, foes(w)[2], null);
    w.pinAt = (i) => (i === 0 ? { x: w.hero.x, y: w.hero.y - 4.11 } : { x: w.hero.x + 0.4, y: w.hero.y - 6.9 });
    pin(w);
    run(w, 1, { 0: { q: true } }, { ax: w.hero.x, ay: w.hero.y - 5 });
    run(w, 40, {}, { ax: w.hero.x, ay: w.hero.y - 5 });
    const hits = hitsOf(w, "glacialHammer");
    const ha = hits.find((h) => h.targetId === a.id), hb = hits.find((h) => h.targetId === b.id);
    t.ok(ha && ha.crit && ha.amount === Math.round(200 * 1.75 + 0), `中心 +75% 暴擊（${ha?.amount}）`);
    t.ok(hb && !hb.crit, "6.9 格（舊扇形半徑 7 內、多邊形內）不暴擊");
  },
  "skill.0104 引燃烈性：目標已燃燒時以目標為爆心半徑 3.5 爆炸 +50% 暴擊；否則只打目標"(t) {
    const w = arena("skill.ignite");
    w.pinAt = (i) => [{ x: w.hero.x, y: w.hero.y - 3 }, { x: w.hero.x + 3.2, y: w.hero.y - 3 }, { x: w.hero.x - 6, y: w.hero.y }][i];
    pin(w);
    run(w, 2, { 0: { q: true } });
    t.eq(hitsOf(w, "igniteTarget").length, 1, "未燃燒：單體");
    t.eq(hitsOf(w, "igniteTarget")[0].amount, 115, "1.15 AP");
    run(w, 10, { 0: { q: true } });
    const burst = hitsOf(w, "igniteTarget").slice(1);
    t.eq(burst.length, 2, "燃燒：3.5 格內兩隻（3.2 格外的鄰居也中）");
    t.ok(burst.every((h) => h.crit && Math.abs(h.amount - 115 * 1.5) <= 1), "+50% 並暴擊");
  },

  // ================================================================ 稀有（memories_rare_b）
  "skill.0107 電光步舞：每個攻擊效果減免自身未縮放冷卻 13 秒 × 5% × 強度（強度 0.5＝0.325 秒）；彈 4 次各 1.2 AP 光"(t) {
    const w = arena("skill.lightning_dance");
    keepOne(w);
    run(w, 90, { 0: { q: true } });
    t.eq(hitsOf(w, "lightningDance").length, 4, "孤立的同一敵人可以挨 4 次");
    t.eq(hitsOf(w, "lightningDance")[0].amount, 120, "1.2 AP");
    const before = q(w).cooldownUntil;
    attackEffect(w, foe(w), "basicMain", 0.5);
    t.eq(before - q(w).cooldownUntil, Math.round(13 * 0.05 * 0.5 * 60), "減 0.325 秒");
  },
  "skill.0112 炎柱升騰：0.2 秒後首擊 2.5 AP（proc 1、浮空），之後 11 輪各 2.75/11 AP（proc 0.225、持續傷害）"(t) {
    const w = arena("skill.pillar_of_flame");
    keepOne(w);
    run(w, 200, { 0: { q: true } });
    const hits = hitsOf(w, "pillarOfFlame");
    t.eq(hits.length, 12, "共 12 輪");
    t.eq(hits[0].amount, 250, "首擊 2.5 AP");
    t.ok(!hits[0].dot && hits.slice(1).every((h) => h.dot && h.amount === 25), "其餘 11 輪 25（2.75/11 AP）持續傷害");
  },
  "skill.0115 震退屏障：冷卻鎖到屏障結束；0.5 秒後再按收盾；反擊查詢是七點多邊形（左右最寬 ±5.629）"(t) {
    const w = arena("skill.repulsive_shield");
    run(w, 1, { 0: { q: true } });
    t.ok(w.hero.guard, "舉盾");
    t.ok(q(w).cooldownUntil > w.tick + ticks(9), "冷卻鎖到結束");
    run(w, 10, { 5: { q: true } });
    t.ok(w.hero.guard, "0.5 秒內不可取消");
    run(w, 40, { 30: { q: true } });
    t.ok(!w.hero.guard, "之後再按收盾");
    t.ok(near((q(w).cooldownUntil - w.tick) / 60, q(w).cooldownTotal / 60, 0.2), "收盾後才開始 9 秒冷卻");
    const a = polyArea(0, 0, 0, P("skill.repulsive_shield").poly);
    t.ok(circleHitsPolygon(a.pts, 0.05, -0.9, 0), "身側近端 (右 0.9、前 0.05) 在多邊形內（120° 扇形外）");
    t.ok(!circleHitsPolygon(a.pts, 6.45 * Math.cos(0.26), -6.45 * Math.sin(0.26), 0), "15° 6.45 格在外緣弦外（扇形內）");
    t.ok(!circleHitsPolygon(a.pts, -0.5, 0, 0), "身後不在內");
  },
  "skill.0119 影能狂飆：0.7 秒加速（不能攻擊施放），結束才開始冷卻；之後 3 秒攻速並對保存的目標陣列射 5 枚 0.5 AD 暗物理"(t) {
    const w = arena("skill.shadow_overdrive");
    run(w, 1, { 0: { q: true } });
    t.ok(w.hero.action?.kind === "cast", "初始 0.7 秒阻擋");
    run(w, 41);
    t.ok(near(q(w).cooldownUntil - w.tick, q(w).cooldownTotal, 2), "0.7 秒狀態結束時才開始冷卻");
    run(w, 120);
    const hits = hitsOf(w, "shadowOverdrive");
    t.eq(hits.length, 5, "5 枚");
    t.ok(hits.every((h) => h.dmgType === "physical" && h.element === "dark") && hits[0].amount === 50, "0.5 AD 暗物理（之後依暗層數放大）");
  },
  "skill.0121 天罰落槌：0.5 秒後 2.5 格 4 AP 光並暈眩 1 秒；每個受害者獨立 50% 另附火（不改光傷）"(t) {
    const w = arena("skill.smite");
    run(w, 25, { 0: { q: true } });
    t.eq(hitsOf(w, "smite").length, 0, "0.5 秒前沒有傷害");
    run(w, 15);
    const hits = hitsOf(w, "smite");
    t.ok(hits.length >= 1 && hits.every((h) => h.element === "light" && h.amount === 400), "4 AP 光");
    t.ok(foes(w).filter((e) => hits.some((h) => h.targetId === e.id)).every((e) => e.statuses.stun), "暈眩");
  },
  "skill.0123 靜電逸散：擊退 Lerp(3,0.15,距離/5.5)×(0.35+0.65q)（規格案例 3／0.15／1.05）；範圍 5×(0.5+0.5q)；傷害 Lerp(1.5,7.8,q) AP 不暴擊"(t) {
    const p = P("skill.static_discharge");
    t.ok(near(staticPush(0, 1, p), 3) && near(staticPush(5.5, 1, p), 0.15) && near(staticPush(0, 0, p), 1.05), "規格擊退案例");
    const w = arena("skill.static_discharge", { d: 2 });
    run(w, 70, { 0: { q: true }, 61: { q: true } }); // 蓄滿 1 秒後放電
    const hits = hitsOf(w, "staticDischarge");
    t.ok(hits.length >= 1 && hits.every((h) => h.amount === 780 && !h.crit), "蓄滿 7.8 AP、不標暴擊");
    const e = foes(w).find((x) => hits.some((h) => h.targetId === x.id));
    t.ok(e.knock && Math.abs(e.knock.dir - Math.atan2(e.y - w.hero.y, e.x - w.hero.x)) < 0.6, "從爆心往外擊退");
  },

  // ================================================================ 傳說
  "skill.0057 暴雪降臨：波數 RoundToInt(3.1+0.5L)（L1／3／5＝4／5／6）；同角色場地 >=10 就移除最舊；每波 1.8 AP 寒冷不擊退、然後給衰減護盾"(t) {
    t.eq([1, 3, 5].map((L) => roundHalfEven(3.1 + 0.5 * L)), [4, 5, 6], "波數");
    t.eq(roundHalfEven(2.5), 2, "中點取偶");
    const fields = [6, 3, 1, 5, 4, 2, 7, 8, 9, 10].map((born) => ({ born }));
    t.eq(oldestFieldsToRemove(fields, 10).map((f) => f.born), [1], "10 個 → 移除最舊的 1 個（含等號）");
    t.eq(oldestFieldsToRemove(fields.slice(0, 9), 10), [], "9 個不移除");
    const w = arena("skill.blizzard", { d: 2 });
    run(w, 30, { 0: { q: true } }, { ax: w.hero.x, ay: w.hero.y - 1 });
    const hits = hitsOf(w, "blizzard");
    t.ok(hits.length >= 1 && hits[0].amount === 180 && hits[0].element === "cold", "1.8 AP 寒冷");
    t.ok(foes(w).every((e) => !e.knock), "不擊退（doKnockback 0）");
    const s = w.hero.shields.at(-1);
    const full = 60;
    t.ok(s && s.amount < full && s.amount > full * 0.8, `護盾 0.6 AP 開始衰減（${s?.amount.toFixed(1)}）`);
  },
  "skill.0058 屠場重斬：掉落物存在 30 秒、建立 0.65 秒後且距離嚴格 < 2 才拾取；拾取治療 0.25 AP 並讓增幅 +0.01（加法）"(t) {
    const w = arena("skill.butchers_strike");
    const st = q(w).state;
    const h = w.hero;
    st.meats.push({ x: h.x + 2, y: h.y, until: w.tick + ticks(30), readyAt: w.tick + ticks(0.65) });
    run(w, 60);
    t.eq(st.meats.length, 1, "距離 2 不拾取");
    st.meats[0].x = h.x + 1.9;
    st.meats[0].readyAt = w.tick + ticks(0.65);
    run(w, 30);
    t.eq(st.meats.length, 1, "0.65 秒前不拾取");
    h.hp = 1;
    run(w, 15);
    t.eq(st.meats.length, 0, "之後拾取");
    t.ok(near(st.amp, 0.01), "增幅 +0.01");
    t.eq(healsOf(w, "butchersStrike")[0].amount, 25, "治療 0.25 AP");
    for (let i = 0; i < 9; i++) { st.meats.push({ x: h.x, y: h.y, until: w.tick + 999, readyAt: 0 }); run(w, 1); }
    t.ok(near(st.amp, 0.1), "十次是 +0.10（不是連乘）");
    t.eq(P("skill.butchers_strike").meatLife, 30, "存在 30 秒");
  },
  "skill.0060 耀光迸發：預警 1.5 秒後半徑 4.5 光爆 4 AP（不擊退）＋暈眩 1 秒；輪尾有記錄且有人失活才重爆（沒有輪數上限）"(t) {
    t.eq(lightRepeat([]), false, "沒命中不重爆");
    t.eq(lightRepeat([{ alive: true }, { alive: true }]), false, "全活著不重爆");
    t.eq(lightRepeat([{ alive: true }, { alive: false }]), true, "有人失活重爆");
    t.eq(P("skill.light_explosion").maxRepeats, undefined, "沒有輪數上限");
    const w = arena("skill.light_explosion");
    w.pinAt = (i) => [{ x: w.hero.x, y: w.hero.y - 3 }, { x: w.hero.x + 4.3, y: w.hero.y - 3 }, { x: w.hero.x - 9, y: w.hero.y }][i];
    pin(w);
    run(w, 110, { 0: { q: true } });
    const hits = hitsOf(w, "lightExplosion");
    t.eq(hits.length, 2, "4.3 格外的鄰居也在 4.5 半徑內");
    t.ok(hits.every((h) => h.amount === 400), "4 AP");
    t.ok(foes(w).every((e) => !e.knock), "不擊退");
  },
  "skill.0062 萬矢齊發：冷卻鎖到 6 秒狀態結束；每次攻擊效果 3 箭（0.35 AP×強度、proc×強度），只有第一箭帶攻擊效果；子目標範圍 2.5"(t) {
    t.eq(P("skill.multishot").subRange, 2.5, "子目標範圍 2.5");
    const w = arena("skill.multishot");
    keepOne(w);
    run(w, 1, { 0: { q: true } });
    t.ok(q(w).cooldownUntil > w.tick + ticks(11), "狀態中冷卻鎖住");
    attackEffect(w, foe(w), "basicMain", 1);
    run(w, 60);
    const arrows = hitsOf(w, "multishot");
    t.eq(arrows.length, 3, "3 箭");
    t.ok(arrows.every((h) => h.amount === 35), "0.35 AP");
    run(w, 298); // 施放後 359 tick：還在狀態中
    t.ok(q(w).cooldownUntil - w.tick > q(w).cooldownTotal, "6 秒內冷卻還沒開始");
    run(w, 3);
    t.ok(near(q(w).cooldownUntil - w.tick, q(w).cooldownTotal, 3), "6 秒後才開始冷卻");
  },
  "skill.0143 熔核微爆：熔燈獸生命＝250 × f((L−1)/3 × 難度係數)（L1＝229.29，規格 companionHealth）；強化截止取 max(舊, now+4)"(t) {
    t.ok(near(moltenCompanionHp(250, 1), 229.29001840336625, 1e-6), "L1 229.29");
    const f = (x) => 0.000109450559046085 * x ** 3 + 0.505623339094561 * x ** 2 + 0.249726671939049 * x + 0.917160073613465;
    t.ok(near(moltenCompanionHp(250, 4), 250 * f(0.75), 1e-6), "L4：x＝1×0.75（普通難度）");
    const w = arena("skill.small_molten_core", { level: 4 });
    run(w, 3);
    const d = w.entities.find((e) => e.type === "summon" && e.kind === "moltenDragon" && e.alive);
    t.ok(d && near(d.maxHp, 250 * f(0.75), 0.6), `幼龍生命依等級（${d?.maxHp}）`);
    q(w).state.empowerUntil = w.tick + ticks(10);
    run(w, 1, { 0: { q: true } });
    t.ok(q(w).state.empowerUntil >= w.tick + ticks(9), "不縮短既有的強化");
  },
  // ================================================================ 獨特
  "skill.0127 均衡裁光：beamVisit 逐實體 0.25 秒節拍（首次立即、離開超過 0.25 重入再立即、now 必須 < 截止）；冷卻鎖到 6 秒結束"(t) {
    t.eq(beamVisit(null, 1, 0.25, 6), { hit: true, record: { lastSeen: 1, next: 1.25 } }, "首次立即");
    t.eq(beamVisit({ lastSeen: 1.2, next: 1.25 }, 1.22, 0.25, 6).hit, false, "未到 next");
    t.eq(beamVisit({ lastSeen: 1.2, next: 1.25 }, 1.25, 0.25, 6), { hit: true, record: { lastSeen: 1.25, next: 1.5 } }, "到 next 命中");
    t.eq(beamVisit({ lastSeen: 1, next: 1.25 }, 1.3, 0.25, 6).record.next, 1.55, "離開超過 0.25 後重入＝首次");
    t.eq(beamVisit(null, 6, 0.25, 6).hit, false, "等於截止不命中");
    const v = { x: 0, y: 0 };
    let pos = { x: 0, y: 0 };
    for (let i = 0; i < 60; i++) pos = smoothDamp(pos.x, pos.y, 100, 0, v, 0.5, 15, 1 / 60);
    t.ok(pos.x > 5 && pos.x <= 15.01, `SmoothDamp 最高 15 格／秒（1 秒走 ${pos.x.toFixed(2)}）`);
    const w = arena("skill.beam_of_balance");
    keepOne(w);
    run(w, 1, { 0: { q: true } });
    t.ok(ultimateCharging(w, q(w)), "放完進入終極充能（不隨時間回復）");
    run(w, 420);
    const hits = hitsOf(w, "beamOfBalance");
    t.ok(hits.length >= 20 && hits.length <= 25, `每 0.25 秒一擊（6 秒 ${hits.length} 擊）`);
    t.eq(hits[0].amount, Math.round(460 * 0.25), "每擊 4.6 AP × 0.25");
  },
  "skill.0129 彼方領域：吸力曲線近 6.5、遠 12（不限距離）；冷卻鎖到結束；終爆 0.05 秒後半徑 4.5 的 12 AP 光、暈眩 2.5 秒、不擊退"(t) {
    const c = P("skill.her_world").pullCurve;
    t.ok(near(attractStrength(c, 0), 6.5) && near(attractStrength(c, 1), 12), "曲線端點");
    t.ok(attractStrength(c, 0.5) > 6.5 && attractStrength(c, 0.5) < 12, "中間單調");
    const w = arena("skill.her_world", { d: 4.2 });
    run(w, 1, { 0: { q: true } });
    t.ok(ultimateCharging(w, q(w)) && q(w).state.ultLockUntil > w.tick + ticks(5), "效果期間鎖住（終極充能不累積）");
    w.pinAt = () => null;
    const e = foe(w);
    const d0 = Math.hypot(e.x - w.hero.x, e.y - w.hero.y);
    run(w, 60);
    t.ok(Math.hypot(e.x - w.hero.x, e.y - w.hero.y) < d0 - 1, "被拉近");
    w.pinAt = (i) => [{ x: w.hero.x, y: w.hero.y - 4.3 }, { x: w.hero.x + 30, y: w.hero.y }, { x: w.hero.x - 30, y: w.hero.y }][i];
    run(w, 430);
    const blast = hitsOf(w, "herWorld").filter((h) => h.amount >= 1200); // 12 AP（光層數會再放大）
    t.eq(blast.length, 1, "4.3 格的敵人吃終爆（半徑 4.5）");
    t.ok(ultimateCharging(w, q(w)) && w.tick >= q(w).state.ultLockUntil, "結束後才開始充能");
  },
  "skill.0130 狂亂失序：出爪間隔 0.55/max(攻速,1)（攻速 2＝0.275）；第一爪也要等；六點多邊形 1 AD 魔法暗；狂暴中仍能用移動槽、Q 與普攻鎖住"(t) {
    t.ok(near(clawCadence(0.55, 2), 0.275) && near(clawCadence(0.55, 0.5), 0.55), "規格案例");
    const w = arena("skill.hysteria", { d: 2.5 });
    run(w, 31, { 0: { q: true } });
    t.eq(w.hero.action?.kind, "hysteria", "狂暴中");
    run(w, 30);
    t.eq(hitsOf(w, "hysteria").length, 0, "第一爪要等 0.55 秒");
    run(w, 10);
    const hits = hitsOf(w, "hysteria");
    t.ok(hits.length >= 1 && hits.every((h) => h.dmgType === "magic" && h.element === "dark" && h.amount === 100), "1 AD 魔法暗");
    run(w, 2, { 0: { dodge: true } });
    t.eq(w.hero.action?.slot, "movement", "可以用移動槽");
    run(w, 40);
    t.eq(w.hero.action?.kind, "hysteria", "迴避完回到狂暴");
    const basic = w.eventLog.filter((e) => e.kind === "hit" && e.tag === "basic").length;
    run(w, 30, { 0: { attack: true } });
    t.eq(w.eventLog.filter((e) => e.kind === "hit" && e.tag === "basic").length, basic, "普攻鎖住");
  },
  "skill.0131 湮滅戰吼：威脅增幅 0.25×Clamp(等級,0,5)（9 級＝1.25、−1＝0）；九點多邊形；13 AD 魔法暗、暈眩 3 秒、自己後退 4 格"(t) {
    t.eq(threatAmp(9, 0.25), 1.25, "上限 5 級");
    t.eq(threatAmp(-1, 0.25), 0, "下限 0");
    const a = polyArea(0, 0, -Math.PI / 2, P("skill.shout_of_oblivion").poly);
    t.ok(circleHitsPolygon(a.pts, 0, -19.9, 0) && !circleHitsPolygon(a.pts, 0, -20.2, 0), "最前 20");
    const w = arena("skill.shout_of_oblivion");
    w.huntLevel = 9;
    const y0 = w.hero.y;
    run(w, 100, { 0: { q: true } });
    const hits = hitsOf(w, "shoutOfOblivion");
    t.ok(hits.length >= 1 && hits.every((h) => h.dmgType === "magic" && h.element === "dark" && h.crit && h.amount === Math.round(1300 * 2.25)), "13 AD × (1+1.25) 暴擊");
    t.ok(w.hero.y - y0 > 3, "向後退");
  },
  "skill.0132 裂界巨震：沒有固定時長（8 秒後還在放）；每個目標各自至少隔 0.2 秒受 1.15 AP 光；傷害長度＝到牆距離＋2；結束才開始冷卻"(t) {
    const w = arena("skill.world_cracker");
    keepOne(w);
    run(w, 1, { 0: { q: true } });
    run(w, 600);
    t.ok(w.hero.action?.beam, "8 秒後光束還在");
    const hits = hitsOf(w, "worldCracker");
    t.ok(hits.length >= 45 && hits.length <= 50, `每 0.2 秒一擊（約 9.4 秒 ${hits.length} 擊）`);
    t.eq(hits[0].amount, 115, "1.15 AP");
    run(w, 3, { 0: { q: true } });
    t.ok(!w.hero.action, "再按停止");
    t.ok(near(q(w).cooldownUntil - w.tick, q(w).cooldownTotal, 3), "結束時才開始冷卻");
    const len = fxOf(w, "skill.world_cracker", "strike").at(-1).length;
    t.ok(len < 100 && len > 2, `房間有牆：長度＝牆距＋2（${len?.toFixed?.(1)}）`);
  },
  "skill.0154 巨顎吞噬：收益權重 w＝一般＋首領×3.5（2 一般＋1 首領＝5.5：治療 137.5、護盾 165、冷卻 −5.5 秒）；派傷前計數、免疫者不算；友方召喚物受 20%"(t) {
    t.eq(mawWeight(2, 1, 2.5), 5.5, "權重");
    const w0 = { tick: 10 };
    t.ok(countsForMaw({ alive: true, hittable: true }, w0) && !countsForMaw({ alive: true, invulnUntil: 20 }, w0) && !countsForMaw({ alive: false }, w0), "countsForMaw");
    const w = arena("skill.big_chomp", { d: 2 });
    w.hero.hp = 1;
    run(w, 40, { 0: { q: true } });
    const hits = hitsOf(w, "bigChomp");
    t.eq(hits.length, 3, "三隻");
    t.ok(hits.every((h) => h.amount === 370 && h.dmgType === "physical"), "3.7 AD 物理");
    t.eq(healsOf(w, "bigChomp")[0].amount, 75, "治療 0.25 AD × 3");
    t.ok(near(w.hero.shields.at(-1).amount, 90, 1e-6), "護盾 0.3 AD × 3");
    t.ok(near(q(w).cooldownUntil - w.tick, q(w).cooldownTotal - 3 * 60, 40), "冷卻 −3 秒");
  },
};
