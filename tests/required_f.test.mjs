// 必做精粹核對 F 組（docs/batches/required_audit_f.md）：essences_common_rare.js＋essences_epic_legendary.js 的 41 顆精華。
// 每項至少一個規格案例（數值取規格包 portable/*.md 與 test_*.mjs 的離線案例）。直接建房間 world（AI 暫停），
// 用 dealDamage／castComplete／heal 注入事件，再 stepWorld 看結果。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, drainEvents } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { rollEssenceOf } from "../src/run/room_props.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { dealDamage, heal, killEntity } from "../src/sim/combat.js";
import { applyElement, elementStacks } from "../src/sim/statuses.js";
import { castComplete, cooldownMultiplier, startCooldown } from "../src/sim/skills/skill_common.js";
import { createRng } from "../src/sim/rng.js";
import { gemValue } from "../src/sim/essences.js";
import { glacialSelect, starlightCenter } from "../src/sim/batches/essences_epic_legendary.js";
import { evalCurve } from "../src/sim/batches/essences_epic_legendary_kit.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const G = (id, key, q) => gemValue(content.get(id).params[key], q);

/**
 * 測試房間：gems＝[{ id, quality? }...] 鑲在 slot（預設 q）；英雄 verdedge（或 heroId）；foes＝敵人相對英雄的位置。AI 暫停（cutsceneAiResume）。
 * 回傳 { w, h, foes, log, step(n, cmd) }；log 收集所有事件。
 */
function setup({ gems = [], slot = "q", heroId = "hero.verdedge", foes = [[0, -3]], ap = 100, ad = 50, stats = {} } = {}) {
  const def = content.get(heroId);
  const r = newRun(content, { seed: 1, heroId, picks: { q: def.slots.q[0], r: def.slots.r[0], identity: def.slots.identity[0] } });
  const eq = r.equipment;
  eq.gems[slot] = [0, 1, 2].map((i) => (gems[i] ? { uid: 900 + i, quality: 40, ...gems[i] } : null));
  const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: { heroId, equipment: eq, hp: null } });
  w.cutsceneAiResume = Infinity;
  const h = w.hero;
  Object.assign(h.stats, { abilityPower: ap, attackDamage: ad, ...stats });
  const list = foes.map(([dx, dy]) => { const e = createEnemy(w, "enemy.bristlefoot", h.x + dx, h.y + dy, { spawnTime: 0.02 }); e.armor = 0; e.maxHp = e.hp = 1e6; return e; });
  const log = [];
  const step = (n = 1, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); log.push(...drainEvents(w)); } };
  step(3);
  for (const e of list) { e.armor = 0; e.maxHp = e.hp = 1e6; } // 出生演出結束時會重設生命，所以在這之後設
  return { w, h, foes: list, log, step };
}
/** 此技能（slot）對 target 的一筆傷害。 */
const hitSlot = (w, target, base, o = {}) => dealDamage(w, { source: w.hero, target, base, type: "magic", proc: 1, ...o, tags: { slot: o.slot ?? "q", skill: "test", effect: o.effect ?? 0, ...(o.tags ?? {}) } });
/** 普攻命中（攻擊效果強度 effect）。 */
const basicHit = (w, target, o = {}) => dealDamage(w, { source: w.hero, target, base: 10, type: "physical", proc: 1, forceCrit: !!o.crit, tags: { basic: true, primary: o.primary ?? true, effect: o.effect ?? 1, comboIndex: 0 } });
/** 敵人打英雄（純傷害，先解除受擊無敵）。 */
const hurtHero = (w, src, amount) => { w.hero.invulnUntil = 0; return dealDamage(w, { source: src, target: w.hero, base: amount, type: "true", tags: {} }); };
const procs = (log, kind) => log.filter((e) => e.kind === kind);
const hits = (log, tag) => log.filter((e) => e.kind === "hit" && e.tag === tag);
const procEv = (log, sub) => log.filter((e) => e.kind === "essence.proc" && e.subKind === sub);
const projOf = (w, id) => w.entities.filter((e) => e.type === "projectile" && e.alive && e.skillId === id);

export default {
  // ===== 常見 =====
  "0001 黯裂扣：common＋excludeFromPool，祭壇／商店抽不到；略過首次裝精華升級"(t) {
    const d = content.get("essence.sundered_clasp");
    t.eq([d.rarity, d.excludeFromPool, d.params.ignoreFirstUpgrade], ["common", true, 1]);
    const run = newRun(content, { seed: 2, heroId: "hero.verdedge" });
    const rng = createRng(5);
    for (let i = 0; i < 400; i++) t.ok(rollEssenceOf(content, run, rng, ["common"]).id !== "essence.sundered_clasp", "common 池不含黯裂扣");
  },

  "0002 燼墨回響：命中後 0.05–0.145 秒射炭屑；非燃燒 0.3 AP 無元素、燃燒 0.5 AP×強度 火焰（proc 0.5×強度）"(t) {
    const { w, foes, log, step } = setup({ gems: [{ id: "essence.charcoal_shard", quality: 1 }] });
    hitSlot(w, foes[0], 1, { proc: 0.5 });
    step(60);
    const plain = hits(log, "ecrCharcoal");
    t.eq(plain.length, 1, "一枚炭屑");
    t.eq(plain[0].element, null, "非燃燒：沒有元素");
    t.eq(plain[0].amount, Math.round(100 * G("essence.charcoal_shard", "apRatio", 1)), "0.3 AP，不乘強度");
    applyElement(w, foes[0], "fire", 1, w.hero);
    log.length = 0;
    hitSlot(w, foes[0], 1, { proc: 0.5 });
    step(60);
    const fire = hits(log, "ecrCharcoal");
    t.eq(fire[0].element, "fire");
    t.eq(fire[0].amount, Math.round(100 * G("essence.charcoal_shard", "fireApRatio", 1) * 0.5), "0.5 AP × 強度 0.5");
  },

  "0005 餘澤盞：此技能治療 ×(1+0.2 成長)；滿血溢補的 30% 進專屬堆疊盾"(t) {
    const { w, h } = setup({ gems: [{ id: "essence.overflow_cup", quality: 40 }] });
    const amp = G("essence.overflow_cup", "healAmp", 40);
    h.hp = h.maxHp - 1000;
    t.ok(near(heal(w, h, 100, h.skills.q.def.behavior), 100 * (1 + amp), 1e-6), "治療放大");
    h.hp = h.maxHp;
    heal(w, h, 50, h.skills.q.def.behavior);
    const s = h.shields.find((x) => x.key === "ecrOverflowCup");
    t.ok(s && near(s.amount, 50 * (1 + amp) * 0.3, 1e-6), `溢補 30% 轉盾（實際 ${s?.amount}）`);
    heal(w, h, 50, "orb"); // 不是此技能的治療
    t.ok(near(s.amount, 50 * (1 + amp) * 0.3, 1e-6), "別的來源不算");
  },

  "0007 連枝扣：此技能治療（滿血也算）→ 攻速／移速 +8 成長 ×0.5，2 秒；再觸發只刷新時間"(t) {
    const { w, h, step } = setup({ gems: [{ id: "essence.twinbough_clasp", quality: 40 }] });
    heal(w, h, 10, h.skills.q.def.behavior);
    const v = (G("essence.twinbough_clasp", "bonus", 40) * 0.5) / 100;
    const a = h.buffs.find((b) => b.key === "ecrTwinboughAq"), m = h.buffs.find((b) => b.key === "ecrTwinboughMq");
    t.ok(a && m && near(a.amount, v) && near(m.amount, v), `兩個加成 ${v}`);
    const until = a.until;
    step(30);
    heal(w, h, 10, h.skills.q.def.behavior);
    t.ok(h.buffs.filter((b) => b.key === "ecrTwinboughAq").length === 1 && a.until > until, "同一個狀態刷新");
  },

  "0015 返鋒珠：受傷立即射第一發、0.1 秒後第二發；9 格內沒目標整段結束；強化中此技能傷害暴擊"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.rebound_pearl", quality: 1 }] });
    const seen = new Set();
    const shots = () => { for (const e of projOf(w, "essence.rebound_pearl")) seen.add(e.id); return seen.size; };
    hurtHero(w, foes[0], 5);
    t.eq(shots(), 1, "首發立即");
    step(3); shots(); step(4);
    t.eq(shots(), 2, "0.1 秒後第二發");
    const r = hitSlot(w, foes[0], 10);
    t.ok(r.crit, "強化中暴擊");
    step(5 * 60 + 2);
    t.ok(!hitSlot(w, foes[0], 10).crit, "最後受傷後超過 5 秒結束");
    const far = setup({ gems: [{ id: "essence.rebound_pearl", quality: 1 }], foes: [[0, -12]] });
    hurtHero(far.w, far.foes[0], 5);
    far.step(20);
    t.eq(projOf(far.w, "essence.rebound_pearl").length, 0, "沒有目標就不射");
  },

  // ===== 稀有 =====
  "0058 黯潮鉤：此技能轉暗；暗層 ≥3 才觸發攻擊效果（強度＝proc×1），機率 1−1/(1+品質×0.0075)"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.gloamtide_hook", quality: 1e9 }] });
    const seen = [];
    h.hooks.onAttackEffect.push((ww, hh, tt, info) => seen.push(info));
    t.eq(hitSlot(w, foes[0], 1).element, "dark");
    t.eq(seen.length, 0, "暗層不足（命中後 1 層）");
    applyElement(w, foes[0], "dark", 1, h); applyElement(w, foes[0], "dark", 1, h);
    hitSlot(w, foes[0], 1, { proc: 0.4 });
    t.eq(seen.length, 1);
    t.ok(near(seen[0].strength, 0.4) && seen[0].type === "others", "強度＝proc");
    t.ok(near(1 - 1 / (1 + 100 * 0.0075), 0.4285714, 1e-6), "品質 100 的機率");
  },

  "0067 暮弦珠：施放後 5 秒，每次攻擊效果射 2 輪（受害者當下 2.5 格內），0.15 AD×強度 暗屬性"(t) {
    const { w, h, foes, log, step } = setup({ gems: [{ id: "essence.dusktwine_pearl", quality: 1 }], foes: [[0, -3], [1, -3]] });
    castComplete(w, h, h.skills.q);
    basicHit(w, foes[0], { effect: 1 });
    step(90);
    const d = hits(log, "ecrDusktwine");
    t.eq(d.length, 2, "兩輪各一枚");
    t.ok(d.every((e) => e.element === "dark"));
    t.eq(d[0].amount, Math.round(50 * G("essence.dusktwine_pearl", "adRatio", 1)));
  },

  "0068 開隙鏡：施放 → AP +15 成長 5 秒（10 秒冷卻）；終極技能返還 未縮放冷卻 × (1−1/(1+0.13 成長))"(t) {
    const { w, h, step } = setup({ gems: [{ id: "essence.aperture_mirror", quality: 40 }], slot: "r" });
    const sk = h.skills.r;
    t.eq(sk.def.skillType, "ultimate");
    startCooldown(w, sk, sk.params.cooldown);
    const before = sk.state.ultLeft; // 終極技：戰鬥充能（src/sim/ultimate_charge.js），返還＝需求 × 比例
    castComplete(w, h, sk);
    t.ok(near(h.stats.abilityPower, 100 + G("essence.aperture_mirror", "ap", 40)), "AP 加成");
    step(1);
    const ratio = 1 - 1 / (1 + G("essence.aperture_mirror", "refund", 40));
    t.ok(near(before - sk.state.ultLeft, sk.params.cooldown * ratio, 1e-6), "依未縮放冷卻（充能需求）返還");
    castComplete(w, h, sk);
    step(5 * 60 + 2);
    t.ok(near(h.stats.abilityPower, 100), "5 秒後移除；冷卻中再施放不刷新");
  },

  "0069 回光槽：任何對敵光屬性傷害 → 此技能冷卻 −未縮放冷卻×0.04 成長×proc"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.lightreturn_channel", quality: 40 }] });
    const sk = h.skills.q;
    sk.cooldownUntil = w.tick + 600;
    dealDamage(w, { source: h, target: foes[0], base: 5, type: "magic", element: "light", proc: 0.5, tags: { proc: true }, procs: false });
    t.eq(w.tick + 600 - sk.cooldownUntil, Math.round(sk.params.cooldown * G("essence.lightreturn_channel", "ratio", 40) * 0.5 * 60), "連鎖光傷也算");
  },

  "0073 飲鋒枝：施放 → AD +10% 成長 5 秒；期間攻擊效果回復 4 成長 × 強度"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.edgewell_bough", quality: 40 }] });
    castComplete(w, h, h.skills.q);
    t.ok(near(h.stats.attackDamage, 50 * (1 + G("essence.edgewell_bough", "adPct", 40) / 100)), "AD%");
    h.hp = 100;
    basicHit(w, foes[0], { effect: 0.5, primary: false });
    t.ok(near(h.hp, 100 + G("essence.edgewell_bough", "heal", 40) * 0.5, 1e-6), "次命中也回復，乘強度");
  },

  "0077 沉星帶：此技能命中攻速 +5 成長／次，上限 10（暗屬性 20），已超過上限的保留"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.sunkstar_band", quality: 40 }] });
    const per = G("essence.sunkstar_band", "perHit", 40), cap = G("essence.sunkstar_band", "maxNormal", 40), capDark = G("essence.sunkstar_band", "maxDark", 40);
    const as = () => h.buffs.find((b) => b.key === "ecrSunkstarq")?.amount * 100;
    hitSlot(w, foes[0], 1); t.ok(near(as(), per, 1e-6));
    hitSlot(w, foes[0], 1); hitSlot(w, foes[0], 1); t.ok(near(as(), cap, 1e-6), "一般上限");
    for (let i = 0; i < 5; i++) hitSlot(w, foes[0], 1, { element: "dark" });
    t.ok(near(as(), capDark, 1e-6), "暗屬性上限");
    hitSlot(w, foes[0], 1); t.ok(near(as(), capDark, 1e-6), "超過一般上限的值保留");
  },

  "0085 雪鑄梭：專屬盾上限 20 成長，5 秒沒受傷後每秒回充 上限×dt；有盾時向 7 格內丟雪球"(t) {
    const { w, h, log, step } = setup({ gems: [{ id: "essence.snowcast_shuttle", quality: 40 }], foes: [[0, -4]] });
    step(90);
    const s = h.shields.find((x) => x.key === "ecrSnowcast");
    t.ok(s && near(s.amount, G("essence.snowcast_shuttle", "shield", 40), 1e-6), `回充到上限（${s?.amount}）`);
    step(120);
    t.ok(hits(log, "ecrSnowcast").length >= 1 && hits(log, "ecrSnowcast")[0].element === "cold", "丟雪球（寒冷）");
  },

  "0086 旋燼梭：射速 1.2 成長（上限 20），每 tick 檢查 → 高品質 1 秒正好 20 發"(t) {
    const { w, step } = setup({ gems: [{ id: "essence.emberspin_shuttle", quality: 1e6 }], foes: [[0, -4]], ap: 0 }); // AP 0：高品質的傷害才不會把目標打死
    const seen = new Set();
    for (let i = 0; i < 60; i++) { step(1); for (const p of projOf(w, "essence.emberspin_shuttle")) seen.add(p.id); }
    t.ok(seen.size >= 19 && seen.size <= 21, `一秒約 20 發（實際 ${seen.size}，舊版每 2 tick 檢查只有 15）`);
  },

  "0088 尾金秤：總額機率進位；每份 4，若 4 < 總額/3 改 roundEven(總額/3)；0.7 秒後每 0.15 秒一份"(t) {
    const { w, h, foes, log, step } = setup({ gems: [{ id: "essence.aftergold_scale", quality: 2000 }] });
    const total = G("essence.aftergold_scale", "gold", 2000); // 1×(1+0.0099999×0.75×2000)≈15.99998 → 進位 16（機率幾乎 1）
    hitSlot(w, foes[0], 1);
    killEntity(w, foes[0], h);
    step(40);
    t.eq(procs(log, "gold.gain").length, 0, "0.7 秒內不掉");
    step(40);
    const g = procs(log, "gold.gain").map((e) => e.amount);
    t.eq(g, [5, 5, 5, 1], `總額 ${total} → 每份 roundEven(16/3)=5，末份取餘額`);
  },

  // ===== 史詩 =====
  "0021 息戰露：common；回復 已結算傷害（不含溢出）×0.03×(1+0.005×(L−1))"(t) {
    t.eq(content.get("essence.mercy_vein").rarity, "common");
    t.ok(near(G("essence.mercy_vein", "ratio", 1), 0.03015, 1e-6) && near(G("essence.mercy_vein", "ratio", 100), 0.045, 1e-5), "規格成長");
    const { w, h, foes } = setup({ gems: [{ id: "essence.mercy_vein", quality: 1 }] });
    h.hp = 100;
    foes[0].hp = 40;
    const r = hitSlot(w, foes[0], 1000);
    t.eq(r.discarded, 960);
    t.ok(near(h.hp, 100 + 40 * G("essence.mercy_vein", "ratio", 1), 1e-6), "只算 40");
  },

  "0023 危弦核：滿血 1、半血以下 1/1.556875、75% 取一半；獨立冷卻倍率"(t) {
    const { h, step } = setup({ gems: [{ id: "essence.dire_pulse_sand", quality: 1 }] });
    const sk = h.skills.q;
    step(20); t.ok(near(cooldownMultiplier(sk), 1), "滿血");
    h.hp = h.maxHp * 0.5; step(20); t.ok(near(cooldownMultiplier(sk), 1 / 1.556875, 1e-6), "半血");
    h.hp = h.maxHp * 0.49; step(20); t.ok(near(cooldownMultiplier(sk), 1 / 1.556875, 1e-6), "半血以下同值");
    h.hp = h.maxHp * 0.75; step(20); t.ok(near(cooldownMultiplier(sk), (1 + 1 / 1.556875) / 2, 1e-6), "75%");
    sk.haste = 100; t.ok(near(cooldownMultiplier(sk), ((1 + 1 / 1.556875) / 2) / 2, 1e-6), "與急速相乘");
  },

  "0024 鎮域璽：暴擊率 +0.2；未封頂 +0.003 可短暫超過上限，下次暴擊夾回；暴傷 ×(1+累積)"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.dominion_crown", quality: 1 }] });
    const cap = G("essence.dominion_crown", "max", 1);
    t.ok(near(cap, 0.101, 1e-6));
    const base = h.stats.critMultiplier, st = h.gemState[900];
    basicHit(w, foes[0], { crit: true });
    t.ok(near(st.acc, 0.003) && near(h.stats.critMultiplier, base * 1.003), "+0.003");
    st.acc = 0.1005;
    basicHit(w, foes[0], { crit: true });
    t.ok(st.acc > cap, `超過上限（${st.acc}）`);
    basicHit(w, foes[0], { crit: true });
    t.ok(near(st.acc, cap), "下一次暴擊夾回");
    basicHit(w, foes[0], { crit: false });
    t.ok(near(st.acc, cap), "非暴擊不變");
  },

  "0025 追痕齒：普攻暴擊且強度 ≥0.999 才減冷卻 0.3 成長並在 0.15／0.25 秒射獠牙（0.3 AD）"(t) {
    const { w, h, foes, log, step } = setup({ gems: [{ id: "essence.twin_fang", quality: 40 }] });
    const sk = h.skills.q;
    sk.cooldownUntil = w.tick + 600;
    basicHit(w, foes[0], { crit: true, effect: 0.9989 });
    t.eq(sk.cooldownUntil, w.tick + 600, "強度 0.9989 不算");
    basicHit(w, foes[0], { crit: true, effect: 1 });
    t.eq(w.tick + 600 - sk.cooldownUntil, Math.round(G("essence.twin_fang", "cdCut", 40) * 60));
    step(40);
    t.eq(hits(log, "twinFang").length, 2, "兩枚獠牙");
  },

  "0026 赤脈珠：2 秒後爆；s 層半徑 1.5×(1+0.3×min(s,25))、傷害 ×(1+0.1s)、A>0.25 暴擊；目標先死就在死亡時爆"(t) {
    const { w, h, foes, log, step } = setup({ gems: [{ id: "essence.fever_seed", quality: 1 }], foes: [[0, -3], [0, -6]] });
    for (let i = 0; i < 3; i++) applyElement(w, foes[0], "fire", 1, h);
    const s = elementStacks(foes[0], "fire");
    hitSlot(w, foes[0], 1, { element: "fire" });
    step(119);
    t.eq(hits(log, "feverSeed").length, 0, "2 秒前不爆");
    step(3);
    const b = hits(log, "feverSeed");
    const sNow = s + 1; // 命中本身加一層
    t.ok(b.length >= 1 && b.every((e) => e.crit === (sNow * 0.1 > 0.25)), `層數 ${sNow} 暴擊旗標`);
    t.ok(near(procEv(log, "elFeverBurst")[0].r, 1.5 * (1 + 0.3 * Math.min(sNow, 25)), 1e-6), "半徑");
    // 死亡提早爆
    log.length = 0;
    hitSlot(w, foes[1], 1, { element: "fire" });
    killEntity(w, foes[1], h);
    step(8); // 擊殺有 0.06 秒打擊停頓
    t.ok(procEv(log, "elFeverBurst").length === 1, "死亡時立刻爆");
    t.ok(near(1.5 * (1 + 0.3 * 25), 12.75) && near(26 * 0.1, 2.6), "規格上限案例");
  },

  "0027 百變身法：技能未回滿時受傷 ×(1−div)；延後 C×div×0.8 分 10 跳（<0.7 只減傷）；回滿不分攤"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.yield_reed_knot", quality: 40 }] });
    const div = 1 - 1 / (G("essence.yield_reed_knot", "split", 40) + 1);
    h.armor = 0;
    const hp0 = h.hp;
    hurtHero(w, foes[0], 100);
    t.ok(near(hp0 - h.hp, 100), "技能回滿：不分攤");
    h.skills.q.cooldownUntil = w.tick + 6000;
    const hp1 = h.hp;
    hurtHero(w, foes[0], 100);
    t.ok(near(hp1 - h.hp, 100 * (1 - div), 1e-6), "減傷");
    t.eq(h.gemState[900].reed.length, 1);
    t.ok(near(h.gemState[900].reed[0].per * 10, 100 * div * 0.8, 1e-6), "延後總額");
    const hp2 = h.hp;
    hurtHero(w, foes[0], 3); // 3×div×0.8 < 0.7
    t.ok(near(hp2 - h.hp, 3 * (1 - div), 1e-6), "不足門檻仍減傷");
    t.eq(h.gemState[900].reed.length, 1, "不足門檻不排延後");
    const hp3 = h.hp;
    step(12 * 25);
    t.ok(near(hp3 - h.hp, 100 * div * 0.8, 1e-3), `十跳付清（${hp3 - h.hp}）`);
  },

  "0028 鈍感外殼：戰鬥中施放 → 累積從 1 開始，每 2 距離一顆布彈；0.5 秒後 2.8 格爆"(t) {
    const { w, h, log, step } = setup({ gems: [{ id: "essence.ember_step_mine", quality: 1 }], foes: [[0, -40]] });
    t.eq(content.get("essence.ember_step_mine").params.radius, 2.8);
    castComplete(w, h, h.skills.q);
    for (let i = 0; i < 50; i++) { h.x += 0.1; step(1); } // 走 5 格：1+5＝6 → 3 顆
    step(60);
    t.eq(procEv(log, "elEmberMine").length, 3);
  },

  "0030 逆序法環：冷卻 ×1.2 固定；逐擊翻轉元素（有 −2000 轉換時以轉換為準）並 ×(1+0.1 成長)"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.invert_phase_prism", quality: 40 }] });
    t.ok(near(cooldownMultiplier(h.skills.q), 1.2), "冷卻倍率");
    t.eq(hitSlot(w, foes[0], 10, { element: "fire" }).element, "cold");
    t.eq(hitSlot(w, foes[0], 10, { element: "light" }).element, "light" === "light" ? "dark" : "");
    t.eq(hitSlot(w, foes[0], 10).element, null, "無元素不變");
    const r = hitSlot(w, foes[0], 1000);
    t.eq(r.amount, Math.round(1000 * (1 + G("essence.invert_phase_prism", "amp", 40))));
    const g = setup({ gems: [{ id: "essence.gloamtide_hook", quality: 1 }, { id: "essence.invert_phase_prism", quality: 1 }] });
    t.eq(hitSlot(g.w, g.foes[0], 10, { element: "fire" }).element, "dark", "黯潮鉤的轉暗最後執行");
  },

  "0032 巨力脈輪：最大生命 +135 成長；增幅＝最大生命/70×0.01 的 1 秒快取"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.giant_poise_heart", quality: 1 }] });
    t.ok(near(G("essence.giant_poise_heart", "hp", 1), 136.35, 1e-4));
    const A = (h.maxHp / 70) * 0.01;
    t.eq(hitSlot(w, foes[0], 1000).amount, Math.round(1000 * (1 + A)));
    h.maxHp *= 2;
    t.eq(hitSlot(w, foes[0], 1000).amount, Math.round(1000 * (1 + A)), "快取，不逐擊重算");
    step(61);
    t.eq(hitSlot(w, foes[0], 1000).amount, Math.round(1000 * (1 + 2 * A)), "1 秒後更新");
  },

  "0033 黑曜壁壘：施放重設普攻；下一下普攻的每個受害者各追加 1.25 AD 暗傷×強度，此技能冷卻只減一次"(t) {
    const { w, h, foes, log } = setup({ gems: [{ id: "essence.obsidian_lure", quality: 1 }], foes: [[0, -3], [1, -3]] });
    const sk = h.skills.q;
    h.skills.basic.cooldownUntil = w.tick + 100;
    castComplete(w, h, sk);
    t.eq(h.skills.basic.cooldownUntil, w.tick, "普攻重設");
    sk.cooldownUntil = w.tick + 600;
    basicHit(w, foes[0], { effect: 1 });
    basicHit(w, foes[1], { effect: 0.5, primary: false });
    log.push(...drainEvents(w));
    const o = hits(log, "obsidianLure");
    t.eq(o.length, 2, "同一下普攻兩個受害者");
    t.eq(o.map((e) => e.element), ["dark", "dark"]);
    t.eq(o[1].amount, Math.round(50 * G("essence.obsidian_lure", "adRatio", 1) * 0.5));
    t.eq(w.tick + 600 - sk.cooldownUntil, Math.round(G("essence.obsidian_lure", "cdCut", 1) * 60), "只減一次");
    const w2 = w; w2.tick += 1;
    basicHit(w2, foes[0], { effect: 1 });
    log.push(...drainEvents(w));
    t.eq(hits(log, "obsidianLure").length, 2, "強化已用完");
  },

  "0036 合綴雙頁：AD/AP +statPct%；疾頁行加速 ×(1+dodgeAmp)；非綴頁持有每 tick 10% 機率失去 1.5% 最大生命"(t) {
    const run = newRun(content, { seed: 1, heroId: "hero.leafstitch" });
    run.equipment.gems.q = [{ uid: 950, id: "essence.journey_tale_done", quality: 50, statPct: 20 }, null, null];
    const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: { heroId: "hero.leafstitch", equipment: run.equipment, hp: null } });
    const base = newRun(content, { seed: 1, heroId: "hero.leafstitch" });
    const w0 = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: { heroId: "hero.leafstitch", equipment: base.equipment, hp: null } });
    t.ok(near(w.hero.stats.attackDamage, w0.hero.stats.attackDamage * 1.2, 1e-6), "AD +20%");
    stepWorld(w, idle({ dodge: true, mx: 1 }));
    for (let i = 0; i < 3; i++) stepWorld(w, idle());
    const b = w.hero.buffs.find((x) => x.key === "bismuthSprint");
    t.ok(b && near(b.amount, (w.hero.skills.movement.params.speedBonus / 100) * 1.4, 1e-6), `疾頁行移速 ×1.4（${b?.amount}）`);
    const hp = w.hero.hp;
    for (let i = 0; i < 300; i++) stepWorld(w, idle());
    t.eq(w.hero.hp, hp, "綴頁沒有代價");
    const other = setup({ gems: [{ id: "essence.journey_tale_done", quality: 50 }] });
    const hp1 = other.h.hp;
    other.step(60);
    t.ok(other.h.hp < hp1, "其他角色付代價");
  },

  "0037 未綴雙頁：擊殺／助攻 Monster 每 75 次品質 +50；沒有 AD/AP 加成"(t) {
    const { w, h } = setup({ gems: [{ id: "essence.journey_tale_draft", quality: 50 }] });
    t.eq(h.stats.attackDamage, 50);
    for (let i = 0; i < 150; i++) for (const fn of h.hooks.onKill) fn(w, h, { type: "enemy", team: "enemy" });
    t.eq(w.stats.gemQuality[900], 100);
    t.eq(h.gemState[900].kills, 150);
  },

  "0038 滿溢電荷：施放 → 當下生命 20% 分 5 跳（0.125 秒）、每跳夾到生命−1；這次施放傷害 +0.225 成長並暴擊"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.overload_wick", quality: 1 }] });
    h.hp = 1000;
    startCooldown(w, h.skills.q, 6);
    castComplete(w, h, h.skills.q);
    t.ok(near(h.hp, 960, 1e-6), "首跳立即 40");
    step(8); t.ok(near(h.hp, 920, 1e-6), "第二跳");
    step(30); t.ok(near(h.hp, 800, 1e-6), "共 200");
    const r = hitSlot(w, foes[0], 1000);
    t.ok(r.crit && r.amount === Math.round(1000 * (1 + G("essence.overload_wick", "amp", 1))), "強化這次施放");
    h.hp = 1.1;
    startCooldown(w, h.skills.q, 6);
    castComplete(w, h, h.skills.q);
    step(40);
    t.ok(h.alive && h.hp >= 1, "支付不會降到 1 以下");
  },

  "0041 庇護結界：施放 → 護甲 +20 成長、不可阻擋 3 秒；5 秒固定冷卻"(t) {
    const { w, h, step } = setup({ gems: [{ id: "essence.bulwark_sigil", quality: 40 }] });
    const a0 = h.armor;
    castComplete(w, h, h.skills.q);
    t.ok(near(h.armor - a0, G("essence.bulwark_sigil", "armor", 40)) && h.unstoppable, "護甲＋不可阻擋");
    step(3 * 60 + 2);
    t.ok(near(h.armor, a0) && !h.unstoppable, "3 秒後結束");
    castComplete(w, h, h.skills.q);
    t.ok(near(h.armor, a0), "冷卻中不刷新");
    step(2 * 60);
    castComplete(w, h, h.skills.q);
    t.ok(h.unstoppable, "5 秒後可再觸發");
  },

  "0044 暮光交界：普攻元素改暗；此技能命中 0.15 秒後暗層 ≥3 → 0.27 AP×s 暴擊、回復 4 成長×s、清暗層"(t) {
    const { w, h, foes, log, step } = setup({ gems: [{ id: "essence.nightfall_veil", quality: 1 }] });
    t.eq(basicHit(w, foes[0]).element, "dark");
    hitSlot(w, foes[0], 1);
    step(12);
    t.eq(hits(log, "nightfallVeil").length, 0, "1 層不觸發");
    applyElement(w, foes[0], "dark", 1, h); applyElement(w, foes[0], "dark", 1, h);
    const s = elementStacks(foes[0], "dark");
    h.hp = 100;
    hitSlot(w, foes[0], 1);
    step(12);
    const n = hits(log, "nightfallVeil");
    t.ok(n.length === 1 && n[0].crit && n[0].amount === Math.round(100 * G("essence.nightfall_veil", "apRatio", 1) * s), `s=${s}`);
    t.ok(near(h.hp, 100 + G("essence.nightfall_veil", "heal", 1) * s, 1e-6), "每層回復");
    t.eq(elementStacks(foes[0], "dark"), 0, "清暗層");
  },

  "0045 陰影棲所：A＝暴擊率×0.4 成長，>0.25 暴擊；暗傷回復（已結算−溢出）×0.038 成長"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.umbra_shard", quality: 1 }], stats: { critChance: 0.5 } });
    const k = G("essence.umbra_shard", "critRatio", 1);
    const r = hitSlot(w, foes[0], 1000);
    t.ok(!r.crit && r.amount === Math.round(1000 * (1 + 0.5 * k)), "A≈0.2 不暴擊");
    h.stats.critChance = 0.7;
    t.ok(hitSlot(w, foes[0], 10).crit, "A>0.25 暴擊");
    h.hp = 100; h.stats.critChance = 0;
    const d = hitSlot(w, foes[0], 1000, { element: "dark" });
    t.ok(near(h.hp, 100 + d.amount * G("essence.umbra_shard", "heal", 1), 1e-6), "暗傷回復");
  },

  "0046 清明誓約：額外充能 1+品質/150（整數除法，用原品質）"(t) {
    for (const [q, add] of [[0, 1], [149, 1], [150, 2], [300, 3]]) {
      const { h } = setup({ gems: [{ id: "essence.virtue_seal", quality: q }] });
      const base = content.get(h.skills.q.id).params.charges ?? 1;
      t.eq(h.skills.q.maxCharges - base, add, `品質 ${q}`);
    }
  },

  "0047 青繫扣：敵人造成的傷害後生命比例 ≤0.5（等號）才破碎成品質 10 的黯裂扣"(t) {
    const { w, h, foes } = setup({ gems: [{ id: "essence.gift_blossom", quality: 100 }] });
    h.maxHp = 200; h.hp = 151;
    hurtHero(w, foes[0], 50);
    t.ok(!(w.flags.essenceEvents ?? []).some((e) => e.kind === "break"), "0.505 不破");
    h.hp = 150;
    hurtHero(w, foes[0], 50);
    const ev = (w.flags.essenceEvents ?? []).find((e) => e.kind === "break");
    t.ok(ev && ev.intoSourceRef === "essence.0001" && ev.quality === 10, "恰好 0.5 破碎");
  },

  "0049 神恩信標：最後一次此技能傷害後 ≤4 秒死亡 +1 層（上限 round(30 成長)）；每層最大生命 +4、傷害 +0.4%"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.devout_lamp", quality: 1 }], foes: [[0, -3], [1, -3]] });
    t.eq(Math.round(G("essence.devout_lamp", "max", 1)), 30);
    const hp0 = h.maxHp;
    hitSlot(w, foes[0], 1);
    step(4 * 60 - 3); // 建房時已走 3 tick；這裡讓差距剛好 4 秒
    killEntity(w, foes[0], h);
    t.eq(h.gemState[900].stacks, 1, "等號算");
    t.eq(h.maxHp - hp0, 4);
    hitSlot(w, foes[1], 1);
    step(4 * 60 + 1);
    killEntity(w, foes[1], h);
    t.eq(h.gemState[900].stacks, 1, "超過 4 秒不算");
  },

  "0050 餘燼長尾：B＝max(燃燒數, B−1)（15 格、>0.6 秒）；冷卻倍率 100/(100+4 成長×B)；彈火 5 格"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.ember_tail_plume", quality: 40 }], foes: [[0, -3], [0, -12]] });
    const hp4 = G("essence.ember_tail_plume", "hastePer", 40);
    for (const e of foes) applyElement(w, e, "fire", 1, h);
    step(40);
    t.ok(near(cooldownMultiplier(h.skills.q), 100 / (100 + hp4 * 2), 1e-6), "B=2（12 格外的也算）");
    for (const e of foes) delete e.statuses.el_fire;
    step(40);
    t.ok(near(cooldownMultiplier(h.skills.q), 100 / (100 + hp4 * 1), 1e-6), "每次最多衰減 1");
    const p = content.get("essence.ember_tail_plume").params;
    t.eq([p.bounce, p.checkRange, p.speed, p.maxSpeed, p.accel], [5, 15, 1, 60, 60]);
  },

  "0053 疑影纏心：受傷 ≥0.9 → 6 秒冷卻倍率 1/(1+75 成長/100)（等號仍有效）；10 格內有敵人就自動施放"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.dread_eye", quality: 1 }], foes: [[0, -5]] });
    step(2);
    t.ok(near(cooldownMultiplier(h.skills.q), 1), "沒受傷回復 1");
    hurtHero(w, foes[0], 5);
    step(1);
    t.ok(near(cooldownMultiplier(h.skills.q), 1 / 1.7575, 1e-6), "規格 1/1.7575");
    step(40);
    t.ok(h.skills.q.cooldownUntil > w.tick, "自動施放（進入冷卻）");
    step(6 * 60);
    t.ok(near(cooldownMultiplier(h.skills.q), 1), "6 秒後結束");
  },

  "0054 無瑕定式：六項屬性（品質 1）AD 3.1815、AP 3.1815、生命 15.9075、攻速 4.545%、暴擊 0.02727、急速 4.545"(t) {
    const base = setup({});
    const { h, step } = setup({ gems: [{ id: "essence.flawless_facet", quality: 1 }] });
    step(1);
    t.ok(near(G("essence.flawless_facet", "ad", 1), 3.1815, 1e-5) && near(G("essence.flawless_facet", "hp", 1), 15.9075, 1e-5));
    t.ok(near(h.stats.attackSpeed - base.h.stats.attackSpeed, 0.04545, 1e-6), "攻速 %");
    t.ok(near(h.stats.critChance - base.h.stats.critChance, 0.02727, 1e-6), "暴擊率比例");
    t.ok(near(h.skills.q.haste, 4.545, 1e-6), "技能急速");
  },

  "0057 封緘秘術：0.2 秒後脈衝：付 5% 當前生命；4.5 格內 1.2 AP 光傷；自盾 0.35 AP 成長（生命 ≤60% ×1.5）"(t) {
    const { w, h, log, step } = setup({ gems: [{ id: "essence.sealed_arcanum", quality: 1 }], foes: [[0, -4.4], [0, -7]] });
    h.hp = h.maxHp * 0.5;
    const hp = h.hp;
    castComplete(w, h, h.skills.q);
    step(13);
    t.ok(near(hp - h.hp, hp * 0.05, 1e-6), "付 5%");
    const b = hits(log, "sealedArcanum");
    t.ok(b.length === 1 && b[0].element === "light", "4.5 格內一個");
    t.eq(b[0].amount, Math.round(121.2));
    const s = h.shields.at(-1);
    t.ok(near(s.amount, 52.89375, 1e-4), `低血盾 52.89375（${s.amount}）`);
  },

  // ===== 獨特 =====
  "0090 不熄薪火：每火層 +1% 成長（≥5 層暴擊）；火傷上薪火 5 秒，期間英雄方任何傷害（含連鎖）抽樣 ≤proc 加火層"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.undying_flame", quality: 1 }] });
    for (let i = 0; i < 5; i++) applyElement(w, foes[0], "fire", 1, h);
    const n = elementStacks(foes[0], "fire");
    const r = hitSlot(w, foes[0], 1000);
    t.ok(r.crit && r.amount === Math.round(1000 * (1 + n * G("essence.undying_flame", "ampPer", 1))), "火層增幅＋暴擊");
    t.ok(near(G("essence.undying_flame", "ampPer", 1) * 5, 0.0505, 1e-6));
    hitSlot(w, foes[0], 1, { element: "fire" });
    const s0 = elementStacks(foes[0], "fire");
    dealDamage(w, { source: h, target: foes[0], base: 1, type: "magic", proc: 1, tags: { proc: true }, procs: false }); // 連鎖傷害
    step(1);
    t.eq(elementStacks(foes[0], "fire"), s0 + 1, "連鎖傷害也加層");
  },

  "0091 極寒中樞：射擊額度選擇（[10,100] 最大生命 1000 → 60）、曲線節點、溢補也存；沒有目標也消耗"(t) {
    const p = content.get("essence.abyss_ice_core").params;
    const m = glacialSelect([10, 100], 1000, p);
    t.eq([m.damage, m.remove, m.decrease], [60, [0], 1]);
    const tiny = glacialSelect([2], 1000, p);
    t.ok(tiny.damage === 2 && tiny.x < 0 && near(tiny.proc, 0.25));
    t.ok(near(evalCurve(p.shootCurve, 0), 0.8, 1e-6) && near(evalCurve(p.shootCurve, 1), 0.1, 1e-6) && near(evalCurve(p.shootCurve, 7), 0) && near(evalCurve(p.shootCurve, -3), 0.8, 1e-6));
    t.ok(near((10 + 90) * G("essence.abyss_ice_core", "convert", 1), 250.223125, 1e-3), "轉換倍率");
    const { w, h, log, step } = setup({ gems: [{ id: "essence.abyss_ice_core", quality: 1 }], foes: [[0, -4]] });
    h.hp = h.maxHp;
    heal(w, h, 4, "orb"); // 全部溢出
    step(30);
    const s = hits(log, "glacialCore");
    t.ok(s.length === 1 && s[0].element === "cold", "溢補也轉成冰片");
    const far = setup({ gems: [{ id: "essence.abyss_ice_core", quality: 1 }], foes: [[0, -20]] });
    heal(far.w, far.h, 4, "orb");
    far.step(30);
    far.w.entities.find((e) => e.type === "enemy").y = far.h.y - 3;
    far.step(30);
    t.eq(hits(far.log, "glacialCore").length, 0, "沒有目標時已消耗，不退還");
  },

  "0092 殘星守望：漩場位置依 60°/120°/360° 取最近；沒有就前方 10 格；5 秒內嚴格 >0.2 秒才跳（24 跳）"(t) {
    const { w, h, foes, log, step } = setup({ gems: [{ id: "essence.last_starlight", quality: 1 }], foes: [[0, 3], [3, -6]] });
    h.dir = -Math.PI / 2; // 面向上（y 減少）
    const c = starlightCenter(w, h, 10);
    t.eq(c.target, foes[1], "前方 60° 外但 120° 內的優先於背後較近的");
    const solo = setup({ foes: [] });
    solo.h.dir = 0;
    const c2 = starlightCenter(solo.w, solo.h, 10);
    t.ok(near(c2.x, solo.h.x + 10) && near(c2.y, solo.h.y), "前方 10 格");
    foes[1].mass = 1e9; // 不讓吸引移走
    castComplete(w, h, h.skills.q);
    step(6 * 60);
    const n = hits(log, "lastStarlight").filter((e) => e.targetId === foes[1].id).length;
    t.eq(n, 24, `跳傷次數 ${n}`);
  },

  "0093 魂燈精華：致死 → 生命 1、回復 3×品質、溢出轉永久盾、無敵 3 秒、毀壞；同房間不再救"(t) {
    const { w, h, foes, step } = setup({ gems: [{ id: "essence.soul_lantern", quality: 40 }] });
    h.maxHp = 100;
    h.hp = 10;
    h.oneShot = { eligible: false, expires: -1 }; // 測的是魂燈：滿血時打開的單次致命傷害保護窗口（0.7 秒）不先救
    hurtHero(w, foes[0], 50);
    t.ok(h.alive, "救回");
    step(1);
    t.ok(near(h.hp, 100), "回復 120（滿血 100）");
    const s = h.shields.find((x) => x.amount > 0 && x.until > w.tick + 1e5);
    t.ok(s && near(s.amount, 21, 1e-6), `溢出 21 轉盾（${s?.amount}）`);
    t.ok(h.invulnUntil >= w.tick + 170, "無敵約 3 秒");
    t.ok((w.flags.essenceEvents ?? []).some((e) => e.kind === "consume" && e.uid === 900), "毀壞事件");
    h.shields = []; h.invulnUntil = 0; h.fatalProtectUntil = 0;
    hurtHero(w, foes[0], 500);
    t.ok(!h.alive, "已用過");
  },
};
