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
import { content, refs, idle, match, wire, TICK } from "./net_harness.mjs";

const COSMETIC = ["skill.fx", "cast", "swing", "dodge"];
const label = (ev) => `${ev.kind}:${ev.phase ?? ""}`;

/** 房間裡會被技能改到的東西（障礙物、關著的格子、區段狀態）：預演前後要一模一樣（沙盒借用同一份房間幾何）。 */
const roomPrint = (room) => JSON.stringify([room.obstacles?.length ?? 0, (room.obstacles ?? []).map((o) => [o.x, o.y, o.r ?? o.w ?? 0]), room.grid?.closed ? Array.from(room.grid.closed).reduce((a, v, i) => (v ? a + i : a), 0) : 0, (room.sections ?? []).map((x) => x.state)]);

/** 一個技能：房主真的施放 vs 用施放前那一刻的狀態複本預演。heroId＝施放的人（第二位玩家）。回傳比較結果。 */
function compareSkill(def, heroId = "hero.flinttrail") {
  const session = createSession({ content, storage: createMemoryStorage(), coop: true });
  session.newCoopRun({ seed: 21, players: [{ id: "a", heroId: "hero.verdedge" }, { id: "b", heroId }] });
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
  const roomBefore = roomPrint(w.room);
  const pred = predictCast({ state, refs, view: { content, room: w.room }, seat: 1, cmd, at: start });
  const roomSame = roomPrint(w.room) === roomBefore;
  const cdBefore = hero().skills[slot].cooldownUntil;
  session.step([idle, cmd]);
  const events = w.events.filter((ev) => ev.heroId === hero().id && COSMETIC.includes(ev.kind) && ev.tick === w.tick).map(label);
  const real = { cast: !!hero().action || events.length > 0 || hero().skills[slot].cooldownUntil !== cdBefore, kind: hero().action?.kind ?? null, events };
  for (let i = 0; i < (pred?.ticks ?? 0); i++) session.step([idle, aim]);
  const moved = { x: hero().x - start.x, y: hero().y - start.y };
  const guess = (pred?.path ?? []).reduce((a, p) => ({ x: a.x + p.dx, y: a.y + p.dy }), { x: 0, y: 0 });
  return { id: `${def.id}${heroId === "hero.flinttrail" ? "" : `＠${heroId}`}`, roomSame, real, pred, kindOk: (pred?.pose?.kind ?? null) === real.kind, eventsOk: (pred?.events ?? []).map(label).join() === events.join(), predEvents: (pred?.events ?? []).map(label), realEvents: events, error: Math.hypot(moved.x - guess.x, moved.y - guess.y), moved: Math.hypot(moved.x, moved.y) };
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
    const rows = skills.map((d) => compareSkill(d));
    // 每位可玩的角色（各自的普攻與被動都在沙盒裡跑）：用他自己的起始 Q／R 候選與位移技能再量一次
    const heroes = content.all("hero").filter((h) => !h.unavailable);
    for (const h of heroes) {
      const own = [...(h.slots.q ?? []), ...(h.slots.r ?? []), h.refs?.movement].filter(Boolean).map((id) => content.get(id)).filter((d) => SKILL_HANDLERS[d.behavior]?.use);
      for (const d of own) rows.push(compareSkill(d.slot === "movement" ? d : { ...d, slot: "q" }, h.id));
    }
    const cast = rows.filter((r) => r.real.cast);
    t.ok(cast.length >= 130 && heroes.length >= 8, `量得到的技能夠多（${cast.length}／${rows.length} 個在這個情境下能施放；${heroes.length} 位角色）`);
    t.eq(rows.filter((r) => !r.roomSame).map((r) => r.id), [], "預演沒有改到房間（障礙物、關著的格子、區段狀態）");
    const missed = cast.filter((r) => !r.pred).map((r) => r.id);
    const wrongKind = cast.filter((r) => r.pred && !r.kindOk).map((r) => r.id);
    // 起手特效：預演的要照順序都出現在房主的事件裡。房主可以多出被動／精華掛在施放上的觸發（快照不含函式，沙盒裡沒有；那些等房主送來再播）
    const inOrder = (part, whole) => { let i = 0; for (const x of whole) if (i < part.length && x === part[i]) i++; return i === part.length; };
    const wrongFx = cast.filter((r) => r.pred && !inOrder(r.predEvents, r.realEvents)).map((r) => `${r.id} 房主[${r.realEvents}] 預演[${r.predEvents}]`);
    const noFx = cast.filter((r) => r.pred && r.realEvents.length && !r.predEvents.length).map((r) => r.id);
    const wrongMove = cast.filter((r) => r.pred && r.error >= 0.3).map((r) => `${r.id}（差 ${r.error.toFixed(2)} 格）`);
    const falsePositive = rows.filter((r) => !r.real.cast && r.pred).map((r) => r.id);
    t.eq(falsePositive, [], "房主沒施放的，預演也說不會施放");
    t.eq(missed, [], "房主施放了的都預演得出來");
    t.eq(wrongKind, [], "動作種類一樣");
    t.eq(wrongFx, [], "預演的起手特效都對得上房主的（種類、階段、順序）");
    t.eq(noFx, [], "房主有起手特效的，預演至少也有一個（不會整個沒畫面）");
    t.ok(cast.filter((r) => r.pred && r.eventsOk).length >= cast.length * 0.9, `九成以上完全一樣（${cast.filter((r) => r.pred && r.eventsOk).length}／${cast.length}；其餘是房主多了被動的觸發特效）`);
    t.eq(wrongMove, [], "位移一樣（誤差 < 0.3 格）");
    t.ok(cast.filter((r) => r.moved > 1).length >= 15, "其中有位移的技能（衝刺、瞬移…）也在內");
  },

  "普攻進行中按技能：預演算出的「幾個 tick 後才起手」跟房主一樣（近戰要等揮擊判定、遠程要等射完；緩衝過期就都不施放）"(t) {
    for (const heroId of ["hero.verdedge", "hero.flinttrail"]) for (const skillId of ["skill.backstep", "skill.frost_fan"]) {
      const seen = new Set();
      for (let offset = 0; offset <= 24; offset += 1) {
        const session = createSession({ content, storage: createMemoryStorage(), coop: true });
        session.newCoopRun({ seed: 21, players: [{ id: "a", heroId: "hero.verdedge" }, { id: "b", heroId }] });
        playerRuns(baseRun(session.run))[1].equipment.slots.q = { uid: 9001, id: skillId, level: 1 };
        session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
        const w = session.world, hero = () => w.heroes[1];
        for (let i = 0; i < 60; i++) session.step([idle, idle]);
        const hold = { ...idle, attack: true, ax: hero().x + 4, ay: hero().y };
        for (let i = 0; i < 30 + offset; i++) session.step([idle, hold]);
        const busy = hero().action?.kind ?? "free";
        const pred = predictCast({ state: wire(captureState(w, refs)), refs, view: { content, room: w.room }, seat: 1, cmd: { ...hold, attack: false, q: true }, at: { x: hero().x, y: hero().y } });
        let real = null;
        for (let k = 0; k < 20 && real === null; k++) {
          session.step([idle, k === 0 ? { ...hold, q: true } : hold]);
          if (hero().action?.slot === "q" || hero().skills.q.cooldownUntil > w.tick) real = k;
        }
        seen.add(busy);
        t.eq(pred ? pred.delay : null, real, `${heroId} ${skillId}：普攻開始後第 ${offset} tick 按（當時 ${busy}）`);
      }
      t.ok(seen.has("free") && (seen.has("swing") || seen.has("shoot")), "自由與普攻中兩種情況都量到了");
    }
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

  "按住普攻時按位移技能（延遲 100ms；近戰與遠程各一位）：等普攻那一下結束才起手，起手特效只播一次，最後位置跟房主對得上"(t) {
    for (const heroId of ["hero.verdedge", "hero.flinttrail"]) {
      const m = match({ net: { latency: 100 }, players: [{ id: "host", heroId: "hero.verdedge" }, { id: "guest", heroId }] }).run(60, { hostCmd: idle, clientCmd: idle });
      giveGuestQ(m, "skill.backstep");
      m.run(60, { hostCmd: idle, clientCmd: idle });
      const view = m.frame.world, real = () => m.session.world.heroes[1];
      const hold = { ...idle, attack: true, ax: real().x + 5, ay: real().y };
      let fx = 0, peak = 0, hostCastAt = null, pressedAt = null;
      const watch = (x) => {
        for (const ev of x.frame.events) if (ev.heroId === view.hero.id && ev.kind === "skill.fx" && ev.skillId === "skill.backstep" && ev.phase === "dash") fx++;
        if (hostCastAt === null && real().action?.slot === "q") hostCastAt = m.session.world.tick;
        if (pressedAt !== null) peak = Math.max(peak, Math.hypot(view.hero.x - real().x, view.hero.y - real().y));
      };
      m.run(40, { hostCmd: idle, clientCmd: hold, until: (x) => { watch(x); return !!real().action && real().action.slot === "basic" && real().action.t === 2; } }); // 房主那邊普攻剛開始
      t.eq(real().action?.slot, "basic", `${heroId}：正在普攻`);
      const x0 = real().x;
      pressedAt = m.session.world.tick;
      m.run(1, { hostCmd: idle, clientCmd: { ...hold, q: true }, until: watch });
      m.run(150, { hostCmd: idle, clientCmd: idle, until: (x) => { watch(x); } });
      t.ok(hostCastAt !== null && Math.abs(real().x - x0) > 3, `${heroId}：房主有施放（按下後第 ${hostCastAt - pressedAt} tick 起手，含網路延遲）`);
      t.eq(fx, 1, `${heroId}：起手特效只播一次`);
      t.ok(Math.hypot(view.hero.x - real().x, view.hero.y - real().y) < 0.25, `${heroId}：最後位置跟房主對得上`);
      t.ok(peak < 7, `${heroId}：過程中預測位置與房主「當下」位置的最大差 ${peak.toFixed(2)} 格（位移 5.5 格的技能先走了一趟網路來回的份）`);
    }
  },

  "位移進行中剛好網路卡住（客端的輸入晚 8 個 tick 才到）：後躍與閃避的畫面都不會往回彈，最後位置跟房主一致"(t) {
    for (const key of ["q", "dodge"]) for (const stallAt of [0, 2, 5, 9]) {
      const m = match({ net: { latency: 60 } }).run(60, { hostCmd: idle, clientCmd: idle });
      giveGuestQ(m, "skill.backstep");
      m.run(60, { hostCmd: idle, clientCmd: idle });
      const view = m.frame.world, real = () => m.session.world.heroes[1];
      const aim = { ...idle, ax: real().x - 5, ay: real().y };
      m.run(10, { hostCmd: idle, clientCmd: aim });
      let prevX = view.hero.x, dir = 0, back = 0, peak = 0;
      const watch = () => { const dx = view.hero.x - prevX; if (!dir && Math.abs(dx) > 0.05) dir = Math.sign(dx); if (dir && dx * dir < -0.02) back++; peak = Math.max(peak, Math.abs(dx)); prevX = view.hero.x; };
      const x0 = real().x;
      m.run(1, { hostCmd: idle, clientCmd: { ...aim, [key]: true }, until: watch });
      for (let i = 0; i < 40; i++) {
        if (i === stallAt) m.hub.options.extraFrom = { guest: 8 * TICK };
        if (i === stallAt + 8) m.hub.options.extraFrom = null;
        m.run(1, { hostCmd: idle, clientCmd: aim, until: watch });
      }
      m.run(60, { hostCmd: idle, clientCmd: aim, until: watch });
      const label = `${key === "q" ? "後躍" : "閃避"}、位移開始後第 ${stallAt} tick 卡住`;
      t.ok(Math.abs(real().x - x0) > 2, `${label}：房主有位移`);
      t.eq(back, 0, `${label}：畫面沒有往回彈`);
      t.ok(peak < 0.8, `${label}：單幀最大位移 ${peak.toFixed(2)} 格（沒有瞬間跳一大段）`);
      t.ok(Math.hypot(view.hero.x - real().x, view.hero.y - real().y) < 0.1, `${label}：最後位置跟房主一致`);
    }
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
