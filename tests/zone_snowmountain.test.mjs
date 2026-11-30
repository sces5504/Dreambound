// 霜燧峰（區域包，docs/zones/snowmountain.md）：區域資料與抽區、每種敵人在房間裡打 20 秒會出招、規格關鍵數值、
// 首領凜冬獵王兩個招式池、登場吼叫、空襲後現身、北境鐵誓正面減傷、霜徑獵手慢行、捕捉、繪製器與主題物件不出錯。
import { createContent } from "../src/content/index.js";
import { newRun, planZones } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { capture, MOVES, snowSkoll } from "../src/sim/batches/zone_snowmountain_boss.js";
import pack from "../src/render/zone_packs/zone_snowmountain.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const ENEMY_IDS = ["enemy.rimedancer", "enemy.driftshard", "enemy.notchaxe", "enemy.rimestalker", "enemy.northoath"];

/** 英雄站在霜燧峰房間裡，對上指定敵人。 */
function arena(enemyId, { boss = enemyId === "enemy.winterking", hard = false, miniBoss = false } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = boss
    ? { kind: "boss", boss: enemyId, scale: { hp: 1, damage: 0.5, hardBoss: hard }, initialDelay: 0.1 }
    : { kind: "waves", scale: { hp: 1, damage: 0.3 }, initialDelay: 0.1, waves: [{ enemies: [{ id: enemyId, miniBoss }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] };
  const w = createWorld({ content, roomId: boss ? "room.snow_crown" : "room.snow_ridge", roomSeed: 7, nodeType: boss ? "boss" : "combat", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}

/** 跑 seconds 秒（英雄與敵人都不會死）；hook(i, w) 每 tick 呼叫。 */
function run(w, seconds, { move = false, keepEnemyHp = true, hook } = {}) {
  for (let i = 0; i < 60 * seconds; i++) {
    stepWorld(w, i < 40 ? idle({ my: -1 }) : move ? idle({ mx: Math.sin(i / 70), my: Math.cos(i / 90) * 0.6 }) : idle());
    w.hero.hp = w.hero.maxHp;
    if (keepEnemyHp) for (const e of w.entities) if (e.type === "enemy" && !e.boss) e.hp = e.maxHp;
    hook?.(i, w);
  }
}
const actionsOf = (w) => new Set(w.eventLog.filter((e) => e.kind === "enemy.action").map((e) => e.action));
const heroHits = (w) => w.eventLog.filter((e) => e.kind === "hit" && e.targetTeam === "hero");

const tests = {
  "區域資料：tier 1（規格資源順序 2）、22 節點 2 商人、房間池齊全、刷怪表照 spawn_SnowMountain_Default"(t) {
    const z = content.get("zone.frostflint");
    t.eq([z.params.tier, z.params.specOrder, z.params.specName, z.sourceRef], [1, 2, "Zone_SnowMountain", "zone.0004"]);
    t.eq([z.params.world.numOfNodes, z.params.world.numOfMerchants], [{ x: 22, y: 22 }, { x: 2, y: 2 }]);
    const pools = z.params.roomPools;
    t.ok(pools.start.length >= 1 && pools.combat.length >= 4 && pools.merchant.length >= 1 && pools.boss.length >= 1, "起點／戰鬥 ≥4／商人／首領房");
    for (const id of Object.values(pools).flat()) t.eq(content.get(id).params.theme, "snowmountain", `${id} 用雪山主題`);
    const pool = z.params.encounters.combat.pool.map((p) => [p.enemy, p.chance, p.count, p.minCleared]);
    t.eq(pool, [["enemy.driftshard", 0.5, [2, 4], 0], ["enemy.rimestalker", 0.75, [1, 2], 0], ["enemy.notchaxe", 0.75, [1, 2], 2], ["enemy.rimedancer", 0.5, [1, 2], 3], ["enemy.northoath", 0.25, [1, 1], 4]]);
    t.eq(z.params.encounters.boss.bosses, ["enemy.winterking"]);
  },
  "planZones：霜燧峰會被抽在 tier 1（第二區）"(t) {
    let seen = -1;
    for (let seed = 1; seed <= 300 && seen < 0; seed++) { const plan = planZones(content, seed); if (plan.includes("zone.frostflint")) seen = plan.indexOf("zone.frostflint"); }
    t.eq(seen, 1, "出現在路線的第二區（tier 1）");
  },
  "規格數值：生命、AD/AP、人口、招式係數"(t) {
    const p = (id) => content.get(id).params;
    t.eq([p("enemy.rimedancer").hp, p("enemy.rimedancer").ad, p("enemy.rimedancer").cost], [435, 28, 1.25]);
    t.eq([p("enemy.driftshard").hp, p("enemy.driftshard").ap, p("enemy.driftshard").cost, content.get("enemy.driftshard").monsterType], [80, 20, 0.35, "lesser"]);
    t.eq([p("enemy.notchaxe").hp, p("enemy.notchaxe").ad, p("enemy.rimestalker").hp, p("enemy.rimestalker").ad], [250, 22, 209, 21]);
    t.eq([p("enemy.northoath").hp, p("enemy.northoath").ad, p("enemy.northoath").ap, p("enemy.northoath").unstoppable], [530, 30, 58, true]);
    const m = (id) => p(id).moves;
    t.eq([m("enemy.rimedancer").attack.coef, m("enemy.rimedancer").iceBreaker.subCoef, m("enemy.rimedancer").doubleSwipe.intervals], [1.1, 0.7, [0.6, 0.45]]);
    t.eq([m("enemy.rimestalker").pounce.coef, m("enemy.rimestalker").attack.coef, m("enemy.northoath").attack.coef, m("enemy.northoath").guard.reduction], [1.5, 0.8, 0.95, 0.6]);
    const k = content.get("enemy.winterking");
    t.ok(k.boss && k.params.unstoppable, "首領、永久不可阻擋");
    t.eq([k.params.hp, k.params.ad, k.params.ap, k.params.cost], [9200, 45, 45, 3]);
    const s = k.params.moves;
    t.eq([s.attack.coef, s.swipe.coef, s.auraBlade.coef, s.summonSword.coef, s.deathFromAbove.landCoef, s.whirlwind.coef], [1.3, 1.56, 2.5, 1.65, 1.65, 0.75]);
    t.eq([s.auraSlice.coef, s.summonArrow.coef, s.summonArrow.tickCoef, s.auraExplosion.coef, s.auraExplosion.sideCoef, s.auraBladeRain.coef], [3, 4, 0.7, 4, 2.7, 2]);
    t.eq(s.auraBladeRain.counts.reduce((a, b) => a + b, 0), 92, "八相冰刃雨理想 92 刃");
    t.eq((s.deathFromAbove.patternWaves + s.deathFromAbove.heroWaves) * s.deathFromAbove.perWave, 20, "空襲單人 20 把劍");
  },
  "首領：登場演出中吼叫（encounter 的 onBossSpawn 掛點，規格 2.55 秒），之後才行動"(t) {
    const w = arena("enemy.winterking");
    run(w, 9);
    const b = w.entities.find((e) => e.boss);
    const acts = w.eventLog.filter((e) => e.kind === "enemy.action" && e.entityId === b.id).map((e) => e.action);
    t.eq(acts[0], "roar");
    t.ok(w.eventLog.some((e) => e.kind === "boss.intro") && w.eventLog.some((e) => e.kind === "cutscene.start"), "登場演出");
    const roarTick = w.eventLog.find((e) => e.kind === "boss.roar").tick, endTick = w.eventLog.find((e) => e.kind === "cutscene.end").tick;
    t.ok(roarTick < endTick, "吼叫在過場中（主線已接上 onBossSpawn 掛點）");
    t.ok(w.eventLog.some((e) => e.kind === "camera.cue" && e.tick === roarTick), "吼叫推鏡");
  },
  "首領 onBossSpawn 掛點：生成後 2.55 秒、仍在過場中就吼叫，並把過場延長到吼完"(t) {
    const w = arena("enemy.winterking");
    let b = null;
    for (let i = 0; i < 600 && !b; i++) { stepWorld(w, idle({ my: i < 40 ? -1 : 0 })); b = w.entities.find((e) => e.boss); }
    snowSkoll.onBossSpawn(w, b);
    run(w, 6);
    const roarTick = w.eventLog.find((e) => e.kind === "boss.roar").tick, endTick = w.eventLog.find((e) => e.kind === "cutscene.end").tick;
    t.ok(roarTick < endTick, "吼叫發生在過場中");
    t.ok(Math.abs(roarTick - b.bornTick - 153) <= 2, `生成後約 2.55 秒（${roarTick - b.bornTick} tick）`);
  },
  "首領：每招直接施放都會出手、打到站著的英雄，結束後正常現身"(t) {
    const tagsOf = {
      attack: ["skollAtk"], swipe: ["skollSwipe"], auraBlade: ["skollAuraBlade"], summonSword: ["skollSword"], deathFromAbove: ["skollSword", "skollLand"], whirlwind: ["skollWhirlwind"],
      auraSlice: ["skollAuraSlice"], summonArrow: ["skollArrow", "skollArrowZone"], auraExplosion: ["skollAuraExplosion", "skollAuraExplosionSide"], auraBladeRain: ["skollBladeRain", "skollLand"],
    };
    for (const [name, tags] of Object.entries(tagsOf)) {
      const w = arena("enemy.winterking");
      run(w, 7);
      const b = w.entities.find((e) => e.boss);
      b.action = null; b.x = w.hero.x; b.y = w.hero.y - 4; b.ai.nextThink = Infinity; // 不讓 AI 接別的招
      const from = w.eventLog.length;
      MOVES[name](w, b);
      for (let i = 0; i < 60 * 25 && b.action; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; b.hp = b.maxHp; }
      for (let i = 0; i < 60 * 3; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; } // 等落地／冰圈的延遲判定
      const log = w.eventLog.slice(from);
      t.ok(log.some((e) => e.kind === "enemy.action" && e.action === name), `${name} 出手`);
      const hit = log.filter((e) => e.kind === "hit" && e.targetTeam === "hero").map((e) => e.tag);
      t.ok(tags.some((tag) => hit.includes(tag)), `${name} 打到英雄（${[...new Set(hit)].join("、") || "沒有"}）`);
      t.ok(b.alive && !b.hidden && b.hittable && b.invulnUntil < w.tick + 1e6, `${name} 之後首領正常現身`);
    }
  },
  "首領招式池：生命門檻與難度決定能用哪些招（空襲 < 2/3、旋風 < 1/3、側向連爆 < 0.4444、冰刃雨 < 0.66667）"(t) {
    const POOL0 = ["auraBlade", "summonSword", "deathFromAbove", "whirlwind"], POOL1 = ["auraSlice", "summonArrow", "auraExplosion", "auraBladeRain"];
    const fight = ({ hard, frac, seconds, block = [] }) => {
      const w = arena("enemy.winterking", { hard });
      let b = null;
      run(w, seconds, { move: true, hook: (i, ww) => {
        b = b ?? ww.entities.find((e) => e.boss);
        if (!b) return;
        b.hp = Math.min(b.hp, b.maxHp * frac);
        if (b.hp < b.maxHp * frac * 0.99) b.hp = b.maxHp * frac;
        for (const name of block) { b.cooldowns[name] = Infinity; if (name === "auraSlice") (b.ai.charges ??= {}).auraSlice = { n: 0, next: null, minUntil: Infinity }; }
      } });
      return new Set(w.eventLog.filter((e) => e.kind === "enemy.action" && e.entityId === b.id).map((e) => e.action));
    };
    let used = fight({ hard: false, frac: 0.9, seconds: 45 });
    t.ok(used.has("attack") && !used.has("deathFromAbove") && !used.has("whirlwind") && !POOL1.some((n) => used.has(n)), `普通、滿血：只有普攻與冰刃陣／召劍（${[...used].join("、")}）`);
    used = fight({ hard: false, frac: 0.3, seconds: 40, block: ["auraBlade", "summonSword"] });
    t.ok(used.has("deathFromAbove") && used.has("whirlwind"), `普通、30%：空襲與旋風（${[...used].join("、")}）`);
    used = fight({ hard: true, frac: 0.9, seconds: 45 });
    t.ok(used.has("attack") && !used.has("auraExplosion") && !used.has("auraBladeRain") && !POOL0.some((n) => used.has(n)), `困難、滿血：沒有門檻招、不用普通池（${[...used].join("、")}）`);
    used = fight({ hard: true, frac: 0.4, seconds: 50, block: ["auraSlice", "summonArrow"] });
    t.ok(used.has("auraExplosion") && used.has("auraBladeRain"), `困難、40%：側向連爆與冰刃雨（${[...used].join("、")}）`);
  },
  "首領：斜向冰斬 2 格充能、兩次至少隔 3.5 秒"(t) {
    const w = arena("enemy.winterking", { hard: true });
    run(w, 7);
    const b = w.entities.find((e) => e.boss);
    b.action = null; b.ai.nextThink = Infinity;
    MOVES.auraSlice(w, b);
    t.eq(b.ai.charges.auraSlice.n, 1, "用掉一格");
    t.ok(b.ai.charges.auraSlice.minUntil > w.enemyClock + 3 * 60, "最短間隔 3.5 秒");
  },
  "首領：普攻後允許揮擊（0.8 秒內必定接 Swipe，不擲骰）"(t) {
    const w = arena("enemy.winterking");
    run(w, 6);
    const b = w.entities.find((e) => e.boss);
    b.action = null; b.ai.nextThink = 0; b.ai.allowSwipeAt = w.enemyClock;
    b.x = w.hero.x; b.y = w.hero.y - 4;
    stepWorld(w, idle());
    t.eq(b.action?.name, "swipe", "許可期間立刻揮擊");
    t.eq(b.ai.allowSwipeAt, -Infinity, "用掉許可");
  },
  "北境鐵誓：正面受到英雄傷害減 60%，背面不減，引導中不減"(t) {
    const w = arena("enemy.northoath");
    run(w, 3);
    const v = w.entities.find((e) => e.contentId === "enemy.northoath");
    const h = w.hero;
    const hitFrom = (x, y) => { v.hp = v.maxHp; v.invulnUntil = 0; const src = { ...h, x, y, team: "hero", alive: true, stats: { critChance: 0 } }; const before = v.hp; dealDamage(w, { source: src, target: v, base: 100, type: "true" }); return before - v.hp; };
    v.action = null; v.dir = 0; // 面向 +x
    t.eq(hitFrom(v.x + 3, v.y), 40, "正面");
    h.x = v.x - 3; h.y = v.y;
    t.eq(hitFrom(v.x - 3, v.y), 100, "背面");
    h.x = v.x + 3;
    v.action = { name: "attack", phaseName: "windup", phases: [], data: {} };
    t.eq(hitFrom(v.x + 3, v.y), 100, "引導中");
  },
  "霜徑獵手：距離 6–9 時慢行逼近，結束時撲擊"(t) {
    const w = arena("enemy.rimestalker");
    run(w, 1.5);
    const wolf = w.entities.find((e) => e.contentId === "enemy.rimestalker");
    wolf.x = w.hero.x; wolf.y = w.hero.y - 7.5; wolf.action = null; wolf.cooldowns = {}; wolf.ai.nextThink = 0;
    run(w, 6);
    t.ok(w.eventLog.some((e) => e.kind === "enemy.stalk"), "開始慢行");
    t.ok(actionsOf(w).has("pounce"), "慢行結束撲擊");
  },
  "捕捉（不在招式池，外部呼叫）：命中後把英雄拖到首領身前"(t) {
    const w = arena("enemy.winterking");
    run(w, 6);
    const b = w.entities.find((e) => e.boss);
    b.x = w.hero.x; b.y = w.hero.y - 4; b.action = null;
    capture(w, b);
    const bx = b.x, by = b.y; // 施放當下的首領位置（之後首領可能接普攻移動）
    const before = Math.hypot(w.hero.x - bx, w.hero.y - by);
    for (let i = 0; i < 70; i++) stepWorld(w, idle());
    const after = Math.hypot(w.hero.x - bx, w.hero.y - by);
    t.ok(heroHits(w).some((h) => h.tag === "skollCapture"), "打到英雄");
    t.ok(after < before - 1.5, `被拖近（${before.toFixed(1)} → ${after.toFixed(1)}）`);
  },
  "小頭目：冰棱舞者普攻帶子爆炸串、裂牙斧客跳躍更頻繁"(t) {
    const w = arena("enemy.rimedancer", { miniBoss: true });
    run(w, 20);
    t.ok(heroHits(w).some((h) => h.tag === "snowIceBreakerSub"), "子爆炸打到英雄");
    const s = arena("enemy.notchaxe", { miniBoss: true });
    run(s, 20, { move: true });
    t.ok([...s.eventLog.filter((e) => e.kind === "enemy.action" && e.action === "jump")].length >= 4, "跳躍冷卻 0.65");
  },
  "繪製器與主題：每個姿勢、每個場景物件都畫得出來"(t) {
    let n = 0;
    for (const [name, fn] of Object.entries(pack.painters)) for (const action of ["idle", "windup", "charge", "dash"]) for (let frame = 0; frame < 4; frame++) for (const facingLeft of [false, true]) {
      const r = fn({ action, moving: frame % 2 === 0, hover: false, frame, facingLeft });
      t.ok(r.buf && Number.isFinite(r.ax) && Number.isFinite(r.ay), `${name} ${action}`);
      n++;
    }
    const th = pack.themes.snowmountain;
    for (const size of [20, 32, 40, 56]) t.ok(th.paintCanopy(size, size * 7).buf, "樹冠");
    for (const [kind, fn] of Object.entries(th.props)) t.ok(fn({ kind, x: 2, y: 2, r: 0.8, w: 2, h: 1.6, variant: 5 }).buf, kind);
    t.eq(n, 6 * 4 * 4 * 2);
  },
};

// 每種一般敵人：放進房間跟站著的英雄打 20 秒，要出招、要打到英雄、不出錯
for (const id of ENEMY_IDS) {
  tests[`${id}：會出招並打到英雄`] = (t) => {
    const w = arena(id);
    run(w, 20);
    const actions = actionsOf(w);
    t.ok(actions.size > 0, `${id} 有出招：${[...actions].join("、")}`);
    t.ok(heroHits(w).length > 0, `${id} 打到英雄`);
  };
}

export default tests;
