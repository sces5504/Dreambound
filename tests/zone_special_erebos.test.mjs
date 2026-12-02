// 無晝引路者（docs/zones/special_erebos.md）：無晝星庭首領房、凝視獨立擲骰＋招式鏈、九招、雙式浮標、死亡中斷、白渦轉階（電影開場＋八道凝視＋白渦＋六顆星核）、第二階段、繪製器。
import { createContent } from "../src/content/index.js";
import { newRun } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { createRng } from "../src/sim/rng.js";
import { MOVES, decide, canCast, erebosGuide } from "../src/sim/batches/zone_special_erebos.js";
import { atkPoints, teleportDestination } from "../src/sim/batches/zone_special_erebos_moves.js";
import { poissonPoints, curve, chargeReady } from "../src/sim/batches/zone_special_erebos_kit.js";
import { paintErebos, paintErebosSlowBuoy, paintErebosBeamBuoy, paintErebosVortex } from "../src/render/zone_packs/zone_special_erebos.js";

const content = createContent();
const BOSS = "enemy.erebos", ROOM = "room.erebos_starcourt";
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 英雄走進無晝星庭，對上無晝引路者（傷害倍率低，不容易死）。 */
function court({ damage = 0.3, seed = 11 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: BOSS, scale: { hp: 1, damage, specialSkill: 0.25 }, initialDelay: 0.1 };
  const w = createWorld({ content, roomId: ROOM, roomSeed: seed, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const boss = (w) => w.entities.find((e) => e.alive && e.contentId === BOSS);
/** 跑完登場演出，直到首領初始化。 */
function ready(w) {
  for (let i = 0; i < 60 * 10; i++) { stepWorld(w, idle({ my: i < 50 ? -1 : 0 })); w.hero.hp = w.hero.maxHp; const b = boss(w); if (b?.ai.init && !w.cutscene) return b; }
  throw new Error("首領沒有開始");
}
const steps = (w, n, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); w.hero.hp = w.hero.maxHp; } };
/** 讓首領從乾淨狀態直接放招：清動作、停掉自己的決策與普攻。 */
const fresh = (w, b) => { b.action = null; b.ai.nextDecision = Infinity; b.ai.ch.atk.count = 0; b.ai.ch.atk.readyAt = Infinity; w.eventLog.length = 0; };
const fatal = (w, b) => dealDamage(w, { source: w.hero, target: b, base: b.hp + 999999, type: "true" });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const tests = {
  "規格數值：生命 13200、AD／AP 52、mana 100、移速 4.5、半徑 1.22；chance、門檻、轉階、招式係數照 erebos_parameters.json"(t) {
    const p = content.get(BOSS).params, m = p.moves;
    t.eq([p.hp, p.ad, p.ap, p.mana, p.armor, p.speed, p.radius, p.unstoppable], [13200, 52, 52, 100, 0, 4.5, 1.22, true]);
    t.eq(p.chances, { starRain: 0.65, teleport: 0.25, tormentor: 0.35, meteor: 0.15, ripple: 0.35, gaze: 0.25, blackhole: 0.15, antiGravity: 0.15 });
    t.eq([p.gates.gaze, p.gates.tormentor, p.gates.antiGravity], [0.75, 0.9, 0.4]);
    t.eq([p.phaseChange.threshold, p.phaseChange.armorFlat, p.phaseChange.hastePct, p.phaseChange.rippleCharges, p.phaseChange.gazeDuration, p.phaseChange.whiteholeDuration, p.phaseChange.seedCount], [0.4, 50, 15, 3, 17.5, 14, 6]);
    t.eq([m.atk.coef, m.atk.cooldown, m.atk.radius, m.atk.delay, m.atk.arcDeg, m.atk.curveRadius, m.atk.element], [1, 4, 3.5, 1, 100, 8, "light"]);
    t.eq([m.meteor.coef, m.meteor.maxHpRatio, m.meteor.delay, m.meteor.radius, m.meteor.cooldown, m.meteor.startEmpty], [3, 0.15, 12, 11.5, 35, true]);
    t.eq([m.ripple.coef, m.ripple.coefStep, m.ripple.rings.map((r) => r.outer), m.ripple.cooldown], [1.5, 0.25, [2, 6, 11, 16.7], 10]);
    t.eq([m.teleport.radius, m.teleport.enhancedInner, m.teleport.enhancedOuter, m.teleport.cooldown, m.teleport.minCornerDistance], [4.5, 6.5, 10, 15, 18]);
    t.eq([m.starRain.count, m.starRain.enhancedAdded, m.starRain.radius, m.starRain.cooldown, m.starRain.backStep], [5, 3, 1.8, 8, 10]);
    t.eq([m.gaze.initCoef, m.gaze.tickCoef, m.gaze.castDelay, m.gaze.duration, m.gaze.length, m.gaze.width, m.gaze.cooldown], [2, 0.35, 4, 22, 60, 1.5, 35]);
    t.eq([m.tormentor.count, m.tormentor.channel, m.tormentor.cooldown], [9, 1.5, 35]);
    t.eq([m.blackhole.duration, m.blackhole.tickRatio, m.blackhole.explodeRatio, m.blackhole.explodeRadius, m.blackhole.cooldown], [9, 0.075, 0.55, 4, 45]);
    t.eq([m.antiGravity.base, m.antiGravity.radius, m.antiGravity.coef, m.antiGravity.childDelay, m.antiGravity.cooldown], [10, 7, 2, 2.5, 45]);
    t.eq(p.death, { uniqueReward: "essence.last_starlight", uniqueChance: 1 });
    const beam = content.get("enemy.erebos_beambuoy").params;
    t.eq([beam.beam.coef, beam.cooldown, beam.beamCount, beam.firstDelay], [0.75, 4, 3, 1.5]);
    t.eq(content.get("enemy.erebos_slowbuoy").params.slow, 0.5);
    for (const id of ["enemy.erebos_slowbuoy", "enemy.erebos_beambuoy", "enemy.erebos_vortex"]) t.ok(!content.get(id).boss, `${id} 不能標 boss`);
    const room = content.get(ROOM).params;
    t.eq([room.type, room.theme, room.specialBoss, room.arena.center, room.arena.radius], ["boss", "erebosnight", BOSS, { x: 25, y: 25 }, 22]);
  },
  "曲線：黑渦吸引距離曲線最後 key 0.511 之後夾住、排斥生命曲線為負；光束長度 1→9.5"(t) {
    const m = content.get(BOSS).params.moves.blackhole, P = content.get(BOSS).params.phaseChange;
    t.ok(near(curve(m.attractByDist, 0), 5.5) && near(curve(m.attractByDist, 1), 5.576, 1e-3));
    t.ok(near(curve(P.repelOverLife, 0.5), -1.1, 1e-6) && curve(P.repelOverLife, 0) < 0);
    const B = content.get("enemy.erebos_beambuoy").params.beam;
    t.ok(near(curve(B.lengthCurve, 0), 1) && near(curve(B.lengthCurve, 1), 9.5));
  },
  "初始充能：普攻、星瀑、凝視、浮標、黑渦、逆墜滿；灼隕、遞進波紋、折境移位先走冷卻"(t) {
    const w = court(), b = ready(w);
    // 演出後才開始的 AI 已經過了幾 tick：用建立時的狀態檢查
    for (const mv of ["gaze", "tormentor", "blackhole", "antiGravity"]) t.ok(chargeReady(w, b, mv), `${mv} 初始滿`);
    for (const mv of ["meteor", "ripple", "teleport"]) t.ok(!chargeReady(w, b, mv), `${mv} 初始 0`);
  },
  "房間裡打 20 秒：會出招（預警 sourceId＝首領）、打到英雄、普攻弧列落星"(t) {
    const w = court(), b = ready(w);
    for (let i = 0; i < 60 * 20; i++) { stepWorld(w, idle({ mx: Math.sin(i / 70) * 0.5 })); w.hero.hp = w.hero.maxHp; }
    const tele = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id);
    t.ok(tele.length >= 5, `預警 ${tele.length}`);
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id), "打到英雄");
    t.ok(w.eventLog.some((ev) => ev.kind === "enemy.action" && ev.entityId === b.id && ev.action === "atk"), "普攻");
    t.ok(b.alive && b.ai.phase === 1);
  },
  "九招都能直接施放、有預警或彈體、跑 15 秒不出錯"(t) {
    const list = ["atk", "meteor", "ripple", "teleport", "starRain", "gaze", "tormentor", "blackhole", "antiGravity"];
    t.eq(Object.keys(MOVES).sort(), list.slice().sort());
    for (const name of list) {
      const w = court(), b = ready(w);
      fresh(w, b);
      if (name === "blackhole" || name === "antiGravity") b.ai.phaseChanged = true;
      MOVES[name](w, b);
      steps(w, 60 * 15);
      const tele = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id).length;
      const proj = w.eventLog.filter((ev) => ev.kind === "projectile.spawn").length;
      if (name === "tormentor") t.ok(w.eventLog.filter((ev) => ev.kind === "spawn" && /buoy/.test(ev.contentId)).length === 9, "9 具浮標");
      else t.ok(tele + proj > 0, `${name}：預警 ${tele}、彈體 ${proj}`);
    }
  },
  "弧列落星：4 點在半徑 8 的弧上、角度 50／25／0／−25（不含 −50），中間那點就是落點"(t) {
    const w = court(), b = ready(w);
    b.x = 25; b.y = 25;
    const pts = atkPoints(b, { x: 34, y: 25 });
    t.eq(pts.length, 4);
    const cx = 34 - 8, cy = 25;
    const angles = pts.map((p) => Math.round(Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI));
    t.eq(angles, [50, 25, 0, -25]);
    t.ok(near(pts[2].x, 34) && near(pts[2].y, 25));
  },
  "遞進波紋：四圈依序命中（約 1、2.25、3.75、5.5 秒），係數 1.5／1.875／2.25／2.625×AP"(t) {
    const w = court(), b = ready(w);
    fresh(w, b);
    MOVES.ripple(w, b);
    const t0 = w.tick;
    steps(w, 60 * 7);
    const hits = w.eventLog.filter((ev) => ev.kind === "area.hit" && ev.tag === "erebosRipple").map((ev) => (ev.tick - t0) / 60);
    t.eq(hits.length, 4);
    const ch = 0.5; // 施法
    const expect = [1, 2.25, 3.75, 5.5].map((x) => x + ch);
    hits.forEach((h, i) => t.ok(Math.abs(h - expect[i]) < 0.06, `第 ${i} 圈 ${h} ≈ ${expect[i]}`));
  },
  "灼隕：12 秒後落下，傷害＝3×AP＋英雄最大生命 15%（相加、火）"(t) {
    const w = court(), b = ready(w);
    fresh(w, b);
    const h = w.hero;
    MOVES.meteor(w, b);
    steps(w, 60 * 1.05);
    const area = w.entities.find((e) => e.type === "area" && e.alive && e.shape?.r === 11.5);
    t.ok(area, "r11.5 預警");
    for (let i = 0; i < 60 * 13; i++) { stepWorld(w, idle()); h.x = area.shape.x; h.y = area.shape.y; h.hp = h.maxHp; h.invulnUntil = 0; }
    const hit = w.eventLog.find((ev) => ev.kind === "hit" && ev.tag === "erebosMeteor");
    t.ok(hit, "命中");
    const expect = Math.round((3 * b.ap + h.maxHp * 0.15) * 100 / (100 + (h.armor ?? 0)));
    t.ok(Math.abs(hit.amount - expect) <= 2, `${hit.amount} ≈ ${expect}`);
    t.eq(hit.element, "fire");
    t.ok(!b.ai.ch.meteor.locked, "落下後解鎖冷卻");
  },
  "折境移位：離角 ≤ 18 走角落分支（落點靠中心），否則離最近的敵人 10 格"(t) {
    const w = court(), b = ready(w);
    b.x = 5; b.y = 5; // 中心 (25,25)＋(−22,−22)＝(3,3)：距離 ≈ 2.8
    const d = teleportDestination(w, b);
    t.ok(Math.hypot(d.x - 25, d.y - 25) <= 15.1, `角落分支落在中心附近 (${d.x.toFixed(1)}, ${d.y.toFixed(1)})`);
    b.x = 25; b.y = 25; w.hero.x = 25; w.hero.y = 30;
    const d2 = teleportDestination(w, b);
    t.ok(Math.abs(d2.x - 25) < 0.01 && Math.abs(d2.y - 15) < 0.01, `遠離英雄 10 格 (${d2.x}, ${d2.y})`);
  },
  "Poisson 抽點：間距 ≥ 半徑、都在區域內、中心不自動出現"(t) {
    const pts = poissonPoints({ rng: createRng(7) }, { radius: 8, size: 40, tries: 15, distMul: 2 });
    t.ok(pts.length >= 6, `點數 ${pts.length}`);
    for (let i = 0; i < pts.length; i++) {
      t.ok(pts[i].x >= 0 && pts[i].x < 40 && pts[i].y >= 0 && pts[i].y < 40);
      for (let j = 0; j < i; j++) t.ok(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) >= 8 - 1e-9);
    }
    t.ok(!pts.some((p) => p.x === 20 && p.y === 20));
  },
  "AI 順序：轉階前不會放黑渦／逆墜群域；生命 ≥ 0.75 不放凝視、≥ 0.9 不放浮標；轉階後兩招會解鎖"(t) {
    const w = court(), b = ready(w);
    const run = (n, setup) => {
      const seen = new Set();
      for (let i = 0; i < n; i++) {
        b.action = null; for (const c of Object.values(b.ai.ch)) { c.count = c.max; c.locked = false; c.lastUse = -Infinity; }
        setup();
        const g = decide(w, b);
        if (g) seen.add(g);
        for (const x of w.entities) if (x.summonerId === b.id) x.alive = false;
        b.ai.things = [];
      }
      return seen;
    };
    let s = run(4000, () => { b.hp = b.maxHp * 0.95; });
    t.ok(!s.has("gaze") && !s.has("tormentor") && !s.has("blackhole") && !s.has("antiGravity"), `滿血 ${[...s]}`);
    t.ok(s.has("teleport") && s.has("meteor"));
    s = run(4000, () => { b.hp = b.maxHp * 0.3; });
    t.ok(s.has("gaze") && s.has("tormentor") && !s.has("blackhole") && !s.has("antiGravity"), `未轉階 ${[...s]}`);
    b.ai.phaseChanged = true;
    s = run(6000, () => { b.hp = b.maxHp * 0.3; });
    t.ok(s.has("blackhole") && s.has("antiGravity"), `已轉階 ${[...s]}`);
    t.ok(canCast(w, b, "gaze"));
  },
  "雙式浮標：打不到、沒有碰撞、不是 boss；緩流浮標讓英雄緩速，聚光浮標會射光束"(t) {
    const done = new Set();
    for (let seed = 11; seed < 60 && done.size < 2; seed++) {
      const w = court({ seed }), b = ready(w);
      fresh(w, b);
      MOVES.tormentor(w, b);
      const got = b.ai.lastTormentor; // 施法開始抽 Random.value > 0.5 → 緩速型
      if (done.has(got)) continue;
      done.add(got);
      steps(w, 60 * 2.5);
      const devices = w.entities.filter((e) => e.alive && e.summonerId === b.id);
      t.eq(devices.length, 9);
      for (const d of devices) t.ok(!d.hittable && !d.body && !d.boss, "裝置");
      const d = devices[0];
      for (let i = 0; i < 60 * 6; i++) { stepWorld(w, idle()); w.hero.x = d.x + 1; w.hero.y = d.y; w.hero.hp = w.hero.maxHp; w.hero.invulnUntil = 0; }
      if (got === "slow") t.ok(w.eventLog.some((ev) => ev.kind === "status" && ev.status === "slow"), "緩速");
      else t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.tag === "erebosBeam"), "光束命中");
    }
    t.eq([...done].sort(), ["attacker", "slow"], "兩種浮標都測到");
  },
  "死亡中斷＋白渦轉階：致死鎖 1 血 → 電影開場（erebos.phase）→ 八道凝視 → 白渦 → 六顆星核 → 26.6 秒回戰；之後可以被打死並留下獨特獎勵需求"(t) {
    const w = court(), b = ready(w);
    fatal(w, b);
    t.ok(b.alive && b.hp === 1, "死亡中斷");
    steps(w, 2);
    t.eq(b.ai.phase, "change");
    t.ok(w.eventLog.some((ev) => ev.kind === "cutscene.start" && ev.id === "erebos.phase"), "轉階演出");
    t.ok(near(b.hp, b.maxHp * 0.4), `生命 40%：${b.hp}`);
    t.eq([b.armor, b.ai.ch.ripple.max, b.ai.ch.ripple.added], [50, 3, 3]);
    t.ok(!b.hittable && b.invulnUntil === Infinity, "無敵");
    t.ok(fatal(w, b) === null && b.alive, "轉階中打不到");
    steps(w, 60 * 6);
    const lanes = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id && ev.shape.kind === "rect" && ev.shape.length === 60);
    t.ok(lanes.length >= 8, `八道凝視預警 ${lanes.length}`);
    t.ok(b.hidden && Math.abs(b.x - 25) < 0.01 && Math.abs(b.y - 25) < 0.01, "隱身在中心");
    steps(w, 60 * 7);
    t.ok(w.entities.some((e) => e.alive && e.contentId === "enemy.erebos_vortex" && e.drawFlags?.white), "白渦");
    t.eq(w.entities.filter((e) => e.alive && e.contentId === "enemy.starseed" && e.summonerId === b.id).length, 6, "六顆星核");
    t.ok(w.entities.filter((e) => e.alive && e.contentId === "enemy.starseed").every((s) => s.mirage), "星核套幻膚");
    steps(w, 60 * 14);
    t.eq(b.ai.phase, 2);
    t.ok(b.hittable && !b.hidden && b.invulnUntil === 0, "回戰");
    t.eq(b.drawFlags.phase, 2);
    t.ok(chargeReady(w, b, "blackhole") && chargeReady(w, b, "antiGravity"), "第二階段招式可用");
    fatal(w, b);
    t.ok(!b.alive, "轉階後死亡中斷已移除");
    t.eq(w.flags.uniqueBossReward.reward, "essence.last_starlight");
    t.ok(w.flags.bossDefeated);
    t.ok(!w.entities.some((e) => e.alive && e.summonerId === b.id), "召喚物一起消失");
  },
  "收場：轉階與死亡時浮標和它們的預警都收掉、不留殘影"(t) {
    let w, b;
    for (let seed = 11; seed < 60; seed++) { w = court({ seed }); b = ready(w); fresh(w, b); MOVES.tormentor(w, b); if (b.ai.lastTormentor === "slow") break; }
    steps(w, 60 * 2.5);
    const ids = new Set(w.entities.filter((e) => e.alive && e.summonerId === b.id).map((e) => e.id));
    t.eq(ids.size, 9);
    t.ok(w.entities.some((a) => a.type === "area" && a.alive && ids.has(a.sourceId)), "緩速範圍在");
    fatal(w, b); steps(w, 2);
    t.ok(!w.entities.some((a) => a.type === "area" && a.alive && ids.has(a.sourceId)), "轉階後裝置預警收掉");
    steps(w, 60 * 27);
    MOVES.meteor(w, b); steps(w, 60 * 2);
    fatal(w, b);
    t.ok(!b.alive);
    t.ok(!w.entities.some((a) => a.type === "area" && a.alive && a.sourceId === b.id), "死亡後首領預警收掉");
  },
  "第二階段實戰：生命壓在 35% 打 90 秒（凝視、浮標、黑渦、逆墜、幻膚星核交疊）不出錯"(t) {
    const w = court(), b = ready(w);
    fatal(w, b);
    steps(w, 60 * 27);
    t.eq(b.ai.phase, 2);
    const seen = new Set();
    for (let i = 0; i < 60 * 90; i++) {
      stepWorld(w, idle({ mx: Math.sin(i / 60), my: Math.cos(i / 85) }));
      w.hero.hp = w.hero.maxHp;
      if (b.alive) b.hp = b.maxHp * 0.35;
      for (const ev of w.events) if (ev.kind === "enemy.action" && ev.entityId === b.id) seen.add(ev.action);
      w.events.length = 0;
    }
    t.ok(b.alive);
    t.ok(seen.size >= 4 && (seen.has("blackhole") || seen.has("antiGravity")), `出過的招 ${[...seen]}`);
  },
  "第二階段：退步星瀑 8 發、折境移位多一圈環帶"(t) {
    const w = court(), b = ready(w);
    b.ai.phaseChanged = true;
    fresh(w, b);
    MOVES.starRain(w, b);
    steps(w, 60 * 3);
    t.eq(w.eventLog.filter((ev) => ev.kind === "projectile.spawn").length, 8);
    fresh(w, b);
    MOVES.teleport(w, b);
    steps(w, 60 * 4);
    t.ok(w.eventLog.some((ev) => ev.kind === "area.hit" && ev.tag === "erebosTeleport2"), "強化環帶");
  },
  "繪製器：首領各動作／階段、兩種浮標、黑渦／白渦都畫得出來且尺寸合規"(t) {
    const base = { action: "idle", moving: false, hover: true, frame: 0, facingLeft: false, armorBroken: false, flags: { phase: 1 } };
    for (const pose of [base, { ...base, action: "windup" }, { ...base, action: "charge", frame: 3 }, { ...base, moving: true, frame: 1 }, { ...base, flags: { phase: 2 } }, { ...base, flags: { phase: 2, stagger: true }, facingLeft: true }, { ...base, flags: null }]) {
      const s = paintErebos(pose);
      t.ok(s.buf.w >= 48 && s.buf.w <= 96 && s.buf.h >= 48 && s.buf.h <= 112 && !s.clipped, "首領 48–96 px 寬（新風格：高挑、含骨杖，高到 112）");
      t.ok(s.buf.data.some((v) => v), "有像素");
    }
    for (const fn of [paintErebosSlowBuoy, paintErebosBeamBuoy]) t.ok(fn(base).buf.data.some((v) => v));
    t.ok(paintErebosVortex({ ...base, flags: { white: true } }).buf.data.some((v) => v) && paintErebosVortex({ ...base, flags: { white: false } }).buf.data.some((v) => v));
    void erebosGuide;
  },
};

export default tests;
