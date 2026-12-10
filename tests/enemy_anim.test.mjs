// 敵人的動作狀態（src/render/enemy_anim.js，只給畫面用）：招式階段 → 蓄勢／出手／收回的姿勢，以及多人客端看到的敵人也算得出同樣的姿勢。
// 外觀翻新（docs/VISUAL_STYLE.md）V4 驗收用：這裡只讀模擬與連線的資料，不改任何東西。
import { enemyAnim, summonAnim } from "../src/render/enemy_anim.js";
import { PAINTERS, STYLED } from "../src/render/sprite_registry.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { match } from "./net_harness.mjs";

/** 假的敵人：正在放一招，走到第 index 個階段、這個階段已經過了 t 秒、還剩 left 秒（敵人時鐘 0）。 */
const acting = (name, phases, index, t, left, extra = {}) => ({ id: 3, moving: false, ...extra, action: { name, phases: phases.map((n) => ({ name: n })), index, phaseName: phases[index], t, until: left * 60 } });
const world = { enemyClock: 0 };

const tests = {
  "待機與走路：循環格數照畫面時間走（待機 16 格、走路 4 格）"(t) {
    const idle = enemyAnim({ id: 0, moving: false }, world, 1.0), walk = enemyAnim({ id: 0, moving: true }, world, 1.0);
    t.eq([idle.state, idle.cycle, walk.state, walk.cycle], ["idle", 8, "walk", 0]);
    t.eq(enemyAnim({ id: 0, moving: true }, world, 1.125).cycle, 1, "每秒 8 格");
  },
  "蓄勢：進度 0 → 1（切成 6 格）；連續兩段蓄勢的第二段維持收到底"(t) {
    const a = enemyAnim(acting("slam", ["windup", "recover"], 0, 0.25, 0.25), world, 0, { slam: "slam" });
    t.eq([a.state, a.t, a.move], ["windup", 0.5, "slam"]);
    const b = enemyAnim(acting("mark", ["mark", "charge", "dash"], 1, 0.1, 0.9), world, 0);
    t.eq([b.state, b.t], ["windup", 1]);
  },
  "出手中（hold）整段維持打出去；蓄勢完直接命中的招式先停一下再收回"(t) {
    const e = acting("dash", ["windup", "dash", "recover"], 1, 0.3, 0.2);
    t.eq([enemyAnim(e, world, 2).state, enemyAnim(e, world, 2).t, enemyAnim(e, world, 2).cycle], ["attack", 1, 0]);
    const bite = acting("bite", ["windup", "recover"], 1, 0.03, 0.3);
    t.eq(enemyAnim(bite, world, 5).state, "attack", "命中後出手姿勢停留");
    bite.action.t = 0.3;
    const r = enemyAnim(bite, world, 5.2);
    t.eq([r.state, r.move], ["recover", ""], "之後收回");
    bite.action = null;
    t.eq(enemyAnim(bite, world, 6).state, "idle", "收完回到待機");
  },
  "這隻自己的階段分類：hold 蓋過共用集合；loop 維持出手但循環格照走"(t) {
    const roar = acting("roarAtk", ["windup", "roar"], 1, 0.2, 0.5);
    t.eq(enemyAnim(roar, world, 0).state, "windup", "roar 在共用集合裡是蓄勢");
    t.eq(enemyAnim(roar, world, 0, null, { roar: "hold" }).state, "attack", "繪製器可以改成出手中");
    const roll = acting("roll", ["windup", "dash"], 1, 0.2, 1);
    const a = enemyAnim(roll, world, 1.0, { roll: "roll" }, { dash: "loop" }), b = enemyAnim(roll, world, 1.125, { roll: "roll" }, { dash: "loop" });
    t.eq([a.state, a.t, a.move], ["attack", 1, "roll"]);
    t.ok(a.cycle !== b.cycle, "循環格會前進（翻滾的甲團才會轉）");
  },
  "只改某一招的某個階段（招式.階段）；strike＝沒有蓄勢的瞬發招式一開始就是出手姿勢"(t) {
    const over = { "smite.recover": "strike" };
    const smite = acting("smite", ["recover"], 0, 0.03, 1), other = acting("daze", ["recover"], 0, 0.03, 1, { id: 4 });
    t.eq(enemyAnim(smite, world, 9, { smite: "slam" }, over).state, "attack", "瞬發招式一開始是出手");
    t.eq(enemyAnim(other, world, 9, null, over).state, "idle", "別招的 recover 不受影響");
    smite.action.t = 0.3;
    t.eq(enemyAnim(smite, world, 9.2, { smite: "slam" }, over).state, "recover", "之後收回");
  },
  "多人：客端看到的敵人算得出姿勢，畫得出來（招式名稱、階段、外觀旗標都有同步）"(t) {
    const m = match({ seed: 21 });
    const painterOf = (id) => ASSETS_DEFAULT.bindings.find((b) => b.contentId === id && b.event === "sprite")?.asset?.painter;
    const seen = { windup: 0, attack: 0, recover: 0, walk: 0, idle: 0 };
    let painted = 0, hostActing = 0;
    for (let round = 0; round < 40 && seen.windup + seen.attack < 20; round++) {
      m.run(30);
      const view = m.frame?.world;
      if (!view) continue;
      hostActing += m.session.world?.entities.filter((e) => e.type === "enemy" && e.action).length ?? 0;
      for (const e of view.entities) {
        if (e.type !== "enemy" || !e.alive) continue;
        const name = painterOf(e.contentId), st = STYLED[name];
        if (!st) continue;
        const pose = { action: "idle", moving: !!e.moving, frame: 0, facingLeft: Math.cos(e.dir) < 0, armorBroken: !!e.armorBroken, flags: e.drawFlags ?? null, ...enemyAnim(e, view, m.hub.now / 1000, st.moves, st.phases) };
        t.ok(pose.state in seen && Number.isFinite(pose.t) && pose.t >= 0 && pose.t <= 1 && Number.isInteger(pose.cycle), `姿勢 ${JSON.stringify(pose)}`);
        seen[pose.state]++;
        if (e.action) t.ok(typeof e.action.name === "string" && typeof e.action.phaseName === "string", "客端有招式名稱與階段名稱");
        const s = PAINTERS[name](pose);
        t.ok(s.buf && !s.clipped, `${name} 畫得出來`);
        painted++;
      }
    }
    t.ok(painted > 20, `畫了 ${painted} 次`);
    t.ok(hostActing > 0 && seen.windup > 0 && seen.attack > 0, `客端看得到敵人蓄勢與出手：${JSON.stringify(seen)}（房主出招中的敵人次數 ${hostActing}）`);
  },
  "召喚物（葉犬、月契狼）：咬＝蓄勢 → 出手停一下 → 收回；被暈眩打斷不算出手；月契狼的跳躍用 leap"(t) {
    const hound = { id: 1, moving: false, action: { kind: "attack", t: 10, windup: 20 } };
    const w = summonAnim(hound, 1.0);
    t.eq([w.state, w.t, w.move], ["windup", 0.5, "bite"]);
    hound.action = null; // 蓄勢完當下判定，模擬直接把 action 清掉
    const hit = summonAnim(hound, 1.02);
    t.eq([hit.state, hit.move], ["attack", "bite"], "剛咬下去：出手姿勢");
    t.eq(summonAnim(hound, 1.3).state, "recover", "之後收回");
    t.eq(summonAnim(hound, 3).state, "idle", "收完回待機");
    const stunned = { id: 2, moving: false, action: { kind: "attack", t: 5, windup: 20 } };
    summonAnim(stunned, 1.0);
    stunned.action = null; stunned.statuses = { stun: { until: 99 } };
    t.ok(summonAnim(stunned, 1.02).state !== "attack", "蓄勢被暈眩打斷：不播出手");
    const wolf = { id: 3, moving: false, action: { kind: "leap", phaseName: "windup", t: 6 } };
    t.eq([summonAnim(wolf, 1).state, summonAnim(wolf, 1).move], ["windup", "leap"]);
    wolf.action = { kind: "leap", phaseName: "dash", t: 3 };
    t.eq([summonAnim(wolf, 1.1).state, summonAnim(wolf, 1.1).move], ["attack", "leap"]);
    for (const name of ["leafHound", "moonWolf"]) {
      t.ok(STYLED[name]?.moves?.bite && STYLED[name]?.moves?.leap, `${name} 登記了 bite／leap 兩種動作樣式`);
      for (const pose of [w, hit, { state: "walk", cycle: 2 }, { state: "attack", t: 1, cycle: 0, move: "leap" }]) t.ok(PAINTERS[name]({ ...pose, facingLeft: false }), `${name} 的 ${pose.state} 畫得出來`);
    }
  },
};

export default tests;
