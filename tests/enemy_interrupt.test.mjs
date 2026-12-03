// 敵人的招式被打斷或被轉相丟掉時的善後（2026-12-03 全遊戲稽核抓到的）：
// 小怪在瞬移／衝刺途中被暈眩不能卡成隱形或可穿透；靛痕庭首領在瞬移途中被打到轉相門檻不能隱形著打下一階段；
// 轉相動作不會被暈眩打斷（不然狂暴前的「不會死」永遠解不開）。用圖鑑的預覽世界跑真的 AI。
import { createContent } from "../src/content/index.js";
import { makeEnemyPreviewWorld, stepEnemyPreviewWorld, PREVIEW_SCENARIOS } from "../src/run/codex_preview.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyStatus } from "../src/sim/statuses.js";

const content = createContent();
const scenario = PREVIEW_SCENARIOS.find((s) => s.id === "normal");
const preview = (id) => makeEnemyPreviewWorld(content, content.get(id), scenario);
const unit = (p, id) => p.world.entities.find((e) => e.alive && e.contentId === id);

/** 跑到 test(敵人) 第一次成立為止（最多 limit tick）；回傳那隻敵人，沒等到回傳 null。 */
function runUntil(p, id, test, limit = 60 * 70) {
  for (let i = 0; i < limit; i++) {
    stepEnemyPreviewWorld(p);
    const e = unit(p, id);
    if (e && test(e)) return e;
  }
  return null;
}

const tests = {
  "小怪在隱身／穿透的階段被暈眩：馬上現形、恢復碰撞"(t) {
    for (const [id, flag] of [["enemy.rentsleeve", "hidden"], ["enemy.bristlefoot", "phasing"]]) {
      const p = preview(id);
      const e = runUntil(p, id, (x) => x.action && x[flag]);
      t.ok(e, `${id} 有進到 ${flag} 的階段`);
      applyStatus(p.world, e, "stun", { duration: 1, source: p.world.hero });
      t.eq([e.action, !!e.hidden, !!e.phasing], [null, false, false], `${id}：招式取消、不隱身、不穿透`);
    }
  },
  "靛痕庭首領在瞬移途中被打到轉相門檻：不會隱形著進下一階段，還沒落下的預警一起取消"(t) {
    const id = "enemy.foldedge", p = preview(id);
    const b = runUntil(p, id, (x) => x.action && x.hidden);
    t.ok(b, "有進到隱身的位移階段");
    dealDamage(p.world, { source: p.world.hero, target: b, base: b.maxHp * 0.4, type: "true" });
    p.scenario = { ...scenario, hpFrac: 0.6 }; // 預覽世界每 tick 會把血補回去：改成維持在 60%
    stepEnemyPreviewWorld(p);
    t.eq([b.action?.name, !!b.hidden, !!b.phasing, b.ai.phase], ["phase", false, false, 1], "進入轉相：現形、不穿透");
    t.eq(p.world.entities.filter((x) => x.alive && x.type === "area" && x.sourceId === b.id && !x.visualOnly).length, 0, "被丟掉的招式沒有留下還會打人的預警");
  },
  "轉相動作不可阻擋：暈眩無效，所以狂暴一定會開、首領打得死"(t) {
    const id = "enemy.flintseal", p = preview(id);
    const b = runUntil(p, id, (x) => !x.spawning && !x.action, 600);
    t.ok(b, "首領出場完");
    b.unstoppable = false; // 清醒夢「無害低語」會拿掉首領的不可阻擋
    p.scenario = { ...scenario, hpFrac: 0.3 };
    const inPhase = runUntil(p, id, (x) => x.action?.name === "phase" && x.ai.phase === 2, 60 * 30);
    t.ok(inPhase, "進入狂暴轉相");
    applyStatus(p.world, b, "stun", { duration: 2, source: p.world.hero });
    t.eq([b.action?.name, !!b.statuses.stun], ["phase", false], "暈眩被擋掉，轉相繼續");
    runUntil(p, id, (x) => x.action?.name !== "phase", 60 * 10);
    t.ok(b.ai.deathOpen && b.raging, "轉相跑完：狂暴、可以被打死");
  },
  "「無害低語」下的首領殘留：赤燼泰坦跳到空中被暈 → 無敵解除、落回地面可以打；暮顎散射被暈 → 冷卻馬上開始算"(t) {
    const stunDuring = (id, test) => {
      const p = preview(id);
      const b = runUntil(p, id, (x) => !x.spawning && !x.action, 600);
      b.unstoppable = false; // 清醒夢「無害低語」會拿掉首領的不可阻擋
      const hit = runUntil(p, id, test, 60 * 60);
      t.ok(hit, `${id} 有進到要測的階段`);
      applyStatus(p.world, b, "stun", { duration: 1, source: p.world.hero });
      return { p, b };
    };
    const titan = stunDuring("enemy.cinder_titan", (x) => x.action?.name === "titanJump" && x.action.phases[x.action.index]?.name === "air");
    t.eq([titan.b.action, titan.b.invulnUntil > titan.p.world.tick, titan.b.hittable, !!titan.b.hidden, titan.b.jumpHeight], [null, false, true, false, 0], "泰坦：招式取消、不無敵、打得到、看得到、在地面");
    const maw = stunDuring("enemy.maw_devourer", (x) => x.action?.name === "scatterShot");
    t.ok(Number.isFinite(maw.b.cooldowns.scatterShot), "暮顎：散射的冷卻不是鎖住（無窮大）");
  },
};

export default tests;
