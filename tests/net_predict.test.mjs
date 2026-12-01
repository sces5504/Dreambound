// 客端的技能預演（多人 M7：Q/W/E/R 與各角色的特殊位移；src/net/predict_sandbox.js、src/net/client_predict.js）。
//   1. 逐技能量測：每個能主動施放的技能，拿「房主狀態的複本」試跑的結果要跟房主真的施放一樣（有沒有施放、動作種類、起手特效、位移）。
//      新增技能時這裡會自動涵蓋；預演不準的技能會被點名。
//   2. 連線流程（假網路、延遲 100ms）：按下技能鍵的那一幀本機就先擺姿勢、播起手特效、開始位移；房主的同一個特效到了不重播；最後位置對得上；
//      手上拿著物品（技能鍵＝放進槽）、冷卻中不預演。
// 用假網路（src/net/transport_memory.js）；共用工具 tests/net_harness.mjs。

import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { baseRun, playerRuns } from "../src/run/players.js";
import { chooseNextNode } from "../src/bot/route.js";
import { captureState } from "../src/net/snapshot.js";
import { predictCast } from "../src/net/predict_sandbox.js";
import { SKILL_HANDLERS } from "../src/sim/skills/index.js";
import { content, refs, idle, match, wire } from "./net_harness.mjs";

const COSMETIC = ["skill.fx", "cast", "swing", "dodge"];
const label = (ev) => `${ev.kind}:${ev.phase ?? ""}`;

/** 一個技能：房主真的施放 vs 用施放前那一刻的狀態複本預演。回傳比較結果。 */
function compareSkill(def) {
  const session = createSession({ content, storage: createMemoryStorage(), coop: true });
  session.newCoopRun({ seed: 21, players: [{ id: "a", heroId: "hero.verdedge" }, { id: "b", heroId: "hero.flinttrail" }] });
  const guest = playerRuns(baseRun(session.run))[1];
  const key = def.slot === "movement" ? "dodge" : "q", slot = def.slot === "movement" ? "movement" : "q";
  if (slot === "movement") guest.equipment.movement = def.id; else guest.equipment.slots.q = { uid: 9001, id: def.id, level: 1 };
  session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
  const w = session.world, hero = () => w.heroes[1];
  for (let i = 0; i < 90; i++) session.step([idle, idle]);
  const enemy = w.entities.find((e) => e.type === "enemy" && e.alive);
  if (enemy) { hero().x = enemy.x - 2.5; hero().y = enemy.y; }
  const aim = { ...idle, ax: enemy?.x ?? hero().x + 3, ay: enemy?.y ?? hero().y };
  for (let i = 0; i < 3; i++) session.step([idle, aim]);
  const cmd = { ...aim, [key]: true };
  const state = wire(captureState(w, refs)); // 跟客端拿到的一樣：純資料
  const start = { x: hero().x, y: hero().y };
  const pred = predictCast({ state, refs, view: { content, room: w.room }, seat: 1, cmd, at: start });
  const cdBefore = hero().skills[slot].cooldownUntil;
  session.step([idle, cmd]);
  const events = w.events.filter((ev) => ev.heroId === hero().id && COSMETIC.includes(ev.kind) && ev.tick === w.tick).map(label);
  const real = { cast: !!hero().action || events.length > 0 || hero().skills[slot].cooldownUntil !== cdBefore, kind: hero().action?.kind ?? null, events };
  for (let i = 0; i < (pred?.ticks ?? 0); i++) session.step([idle, aim]);
  const moved = { x: hero().x - start.x, y: hero().y - start.y };
  const guess = (pred?.path ?? []).reduce((a, p) => ({ x: a.x + p.dx, y: a.y + p.dy }), { x: 0, y: 0 });
  return { id: def.id, real, pred, kindOk: (pred?.pose?.kind ?? null) === real.kind, eventsOk: (pred?.events ?? []).map(label).join() === events.join(), error: Math.hypot(moved.x - guess.x, moved.y - guess.y), moved: Math.hypot(moved.x, moved.y) };
}

/** 給第二位玩家（客端）換上指定的 Q 技能，並讓房主照新的配裝重建他的英雄。 */
function giveGuestQ(m, skillId) {
  const guest = playerRuns(baseRun(m.session.run))[1];
  guest.equipment.slots.q = { uid: 9001, id: skillId, level: 1 };
  m.session.forPlayer(1, () => m.session.dev({ type: "heal" })); // 任何一次提交都會發現配裝變了、重建英雄
  m.session.forPlayer(1, () => m.session.edit({ type: "swapSkills", a: "w", b: "e" }));
  return m.session.world.heroes[1].skills.q;
}

export default {
  "逐技能：每個能施放的技能，預演（房主狀態的複本試跑）跟房主真的施放一樣——有沒有施放、動作種類、起手特效、位移；沒施放的不會誤判"(t) {
    const skills = content.all("skill").filter((d) => ["q", "r", "any", "movement"].includes(d.slot) && SKILL_HANDLERS[d.behavior]?.use && !d.unavailable);
    const rows = skills.map(compareSkill);
    const cast = rows.filter((r) => r.real.cast);
    t.ok(cast.length >= 100, `量得到的技能夠多（${cast.length}／${rows.length} 個在這個情境下能施放）`);
    const missed = cast.filter((r) => !r.pred).map((r) => r.id);
    const wrongKind = cast.filter((r) => r.pred && !r.kindOk).map((r) => r.id);
    const wrongFx = cast.filter((r) => r.pred && !r.eventsOk).map((r) => r.id);
    const wrongMove = cast.filter((r) => r.pred && r.error >= 0.3).map((r) => `${r.id}（差 ${r.error.toFixed(2)} 格）`);
    const falsePositive = rows.filter((r) => !r.real.cast && r.pred).map((r) => r.id);
    t.eq(falsePositive, [], "房主沒施放的，預演也說不會施放");
    t.eq(missed, [], "房主施放了的都預演得出來");
    t.eq(wrongKind, [], "動作種類一樣");
    t.eq(wrongFx, [], "起手的特效事件一樣（種類、階段、順序）");
    t.eq(wrongMove, [], "位移一樣（誤差 < 0.3 格）");
    t.ok(cast.filter((r) => r.moved > 1).length >= 15, "其中有位移的技能（衝刺、瞬移…）也在內");
  },

  "預演不會改到客端的資料：試跑用的是複本，鏡像與觀看世界都不變"(t) {
    const m = match({ net: { latency: 40 } }).run(60, { hostCmd: idle, clientCmd: idle });
    const before = JSON.stringify(m.client.mirror), view = m.frame.world, pos = [view.hero.x, view.hero.y], count = view.entities.length;
    const r = predictCast({ state: m.client.mirror, refs, view, seat: 1, cmd: { ...idle, q: true, ax: view.hero.x + 3, ay: view.hero.y }, at: { x: view.hero.x, y: view.hero.y } });
    t.ok(r && r.slot === "q", "預演得出結果");
    t.eq(JSON.stringify(m.client.mirror), before, "鏡像沒被改到");
    t.eq([view.hero.x, view.hero.y, view.entities.length], [...pos, count], "觀看世界沒被改到");
  },

  "位移技能（後躍）：按下的那一幀本機就先播起手特效、開始位移（房主還沒收到）；房主的同一個特效到了不重播；最後位置對得上"(t) {
    const m = match({ net: { latency: 100 } }).run(60, { hostCmd: idle, clientCmd: idle });
    giveGuestQ(m, "skill.backstep");
    m.run(60, { hostCmd: idle, clientCmd: idle });
    const view = m.frame.world, real = () => m.session.world.heroes[1];
    const aim = { ...idle, ax: real().x + 5, ay: real().y };
    const seen = { cast: 0, fx: 0 };
    const watch = (x) => { for (const ev of x.frame.events) { if (ev.heroId !== view.hero.id) continue; if (ev.kind === "cast") seen.cast++; if (ev.kind === "skill.fx" && ev.skillId === "skill.backstep" && ev.phase === "dash") seen.fx++; } };
    const x0 = view.hero.x;
    m.run(1, { hostCmd: idle, clientCmd: { ...aim, q: true }, until: watch });
    t.eq([seen.cast, seen.fx], [1, 1], "按下的那一幀就有起手事件（本機先播）");
    m.run(5, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.ok(Math.abs(view.hero.x - x0) > 0.8, `本機已經位移了（${(view.hero.x - x0).toFixed(2)} 格）`);
    t.ok(Math.abs(real().x - x0) < 0.05, "房主那邊還沒動（延遲 100ms）");
    t.eq(view.hero.action?.kind, "dash", "姿勢是位移");
    t.ok(view.hero.skills.q.cooldownUntil > view.tick, "技能列先顯示冷卻");
    m.run(120, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.eq([seen.cast, seen.fx], [1, 1], "房主的事件到了：沒有播第二次");
    t.ok(Math.abs(real().x - x0) > 3, "房主真的施放了");
    t.ok(Math.hypot(view.hero.x - real().x, view.hero.y - real().y) < 0.25, "最後位置跟房主對得上");
    t.ok(view.hero.skills.q.cooldownUntil > view.tick, "冷卻以房主的為準，還在冷卻中");
  },

  "邊走邊放的技能（霜扇）：按下就先擺施放姿勢、播起手特效；不影響走路的預測；房主確認後換成房主的動作"(t) {
    const m = match({ net: { latency: 100 } }).run(60, { hostCmd: idle, clientCmd: idle });
    giveGuestQ(m, "skill.frost_fan");
    m.run(60, { hostCmd: idle, clientCmd: idle });
    const view = m.frame.world, real = () => m.session.world.heroes[1];
    const walk = { ...idle, mx: 1, my: 0, ax: real().x + 5, ay: real().y };
    let fx = 0;
    const watch = (x) => { for (const ev of x.frame.events) if (ev.heroId === view.hero.id && ev.kind === "skill.fx" && ev.skillId === "skill.frost_fan" && ev.phase === "cast") fx++; };
    const x0 = view.hero.x;
    m.run(1, { hostCmd: idle, clientCmd: { ...walk, q: true }, until: watch });
    t.eq(fx, 1, "起手特效本機先播");
    t.ok(view.hero.action?.predicted && view.hero.action.kind === "cast", "姿勢是施放（本機先擺的）");
    m.run(4, { hostCmd: idle, clientCmd: walk, until: (x) => { watch(x); } });
    t.ok(view.hero.x > x0 + 0.2, "施放中照樣往前走（走路的預測沒被擋住）");
    m.run(120, { hostCmd: idle, clientCmd: walk, until: (x) => { watch(x); } });
    t.eq(fx, 1, "房主的起手特效到了：不重播");
    t.ok(Math.hypot(view.hero.x - real().x, view.hero.y - real().y) < 0.8, "位置跟房主一致");
  },

  "不該預演的時候不預演：冷卻中、手上拿著物品（技能鍵＝放進槽）；房主沒有施放時預演的姿勢會收掉"(t) {
    const m = match({ net: { latency: 100 } }).run(60, { hostCmd: idle, clientCmd: idle });
    giveGuestQ(m, "skill.backstep");
    m.run(60, { hostCmd: idle, clientCmd: idle });
    const view = m.frame.world, real = () => m.session.world.heroes[1];
    const aim = { ...idle, ax: real().x + 5, ay: real().y };
    let fx = 0;
    const watch = (x) => { for (const ev of x.frame.events) if (ev.heroId === view.hero.id && ev.kind === "skill.fx" && ev.skillId === "skill.backstep" && ev.phase === "dash") fx++; }; // 起手那一下（之後的階段只有房主會發）
    // 手上拿著物品：Q＝放進 Q 槽，不是施放
    m.session.forPlayer(1, () => { m.session.run.held = { uid: 9100, kind: "skill", id: "skill.frost_fan", level: 1 }; m.session.edit({ type: "swapSkills", a: "w", b: "e" }); });
    m.run(30, { hostCmd: idle, clientCmd: aim });
    t.ok(view.loot.held, "客端知道自己手上有東西");
    const xHeld = view.hero.x;
    m.run(1, { hostCmd: idle, clientCmd: { ...aim, q: true }, until: watch });
    m.run(10, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.ok(fx === 0 && Math.abs(view.hero.x - xHeld) < 0.05, "手上有物品：沒有預演施放");
    m.run(90, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.eq(m.session.world.heroes[1].skills.q.id, "skill.frost_fan", "房主把手上的記憶放進了 Q 槽（沒有施放）");
    // 換回後躍，施放一次進冷卻；冷卻中再按：不預演
    giveGuestQ(m, "skill.backstep");
    m.run(60, { hostCmd: idle, clientCmd: aim });
    fx = 0;
    m.run(1, { hostCmd: idle, clientCmd: { ...aim, q: true }, until: watch });
    m.run(150, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.eq(fx, 1, "第一次：播一次");
    const xCd = view.hero.x;
    t.ok(view.hero.skills.q.cooldownUntil > view.tick, "現在在冷卻中");
    m.run(1, { hostCmd: idle, clientCmd: { ...aim, q: true }, until: watch });
    m.run(60, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.ok(fx === 1 && Math.abs(view.hero.x - xCd) < 0.05 && !view.hero.action, "冷卻中再按：沒有預演、沒有位移");
  },
};
