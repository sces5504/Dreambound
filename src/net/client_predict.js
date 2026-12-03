// 客端對「自己的英雄」的預測（使用者決定 R6 的三層），讓操作不用等一趟網路來回：
//   1. 移動、面向：從房主回報的位置出發，把還沒被確認的輸入在本機重走一遍（用模擬的 moveEntity 與同一份房間碰撞）。
//   2. 攻擊起手：按下攻擊就先擺出揮刀／舉槍的姿勢、播揮擊的特效與音效（只有標準近戰／遠程普攻）。
//   3. 閃避：按下閃避就先在本機衝刺（標準的「快步」用公式；其他位移技能走第 4 點）。
//   4. 技能（Q/W/E/R 與各角色特殊的位移技能）：按下的那一刻用「房主最新狀態的複本」試跑真正的技能處理器（src/net/predict_sandbox.js），
//      得到起手的動作姿勢、起手特效事件、接下來每個 tick 的位移、冷卻——先在本機播；房主確認後以房主為準，房主沒施放就在期限到時收掉。
//      同時間只預演一個技能；手上拿著物品（技能鍵＝放進槽）、暈眩、被擊退時不預演；跑不動就等房主。
// 傷害、命中、冷卻、充能都由房主決定：預測只影響自己畫面上的英雄。房主的結果到了就以房主為準——差一點滑過去，差很多（擊退、傳送、
// 房主其實沒讓你閃）直接對齊。本機先播過的事件（揮擊、閃避）等房主的同一個事件到了就丟掉，不會播兩次。
// 呼叫者：src/net/client.js。

import { moveEntity } from "../sim/world.js";
import { angleTo } from "../sim/geometry.js";
import { predictCast } from "./predict_sandbox.js";
import { INPUT_KEEP } from "./protocol.js";

const SNAP_BIG = 1.5; // 預測位置跟畫面上差超過這麼多格就直接對齊
const EASE = { smoothstep: (t) => t * t * (3 - 2 * t), linear: (t) => t, sine: (t) => Math.sin((t * Math.PI) / 2) };
const ticks = (seconds) => Math.max(1, Math.round(seconds * 60));
const LOCAL_EVENT_MS = 1500; // 本機先播的事件，等房主的同一個事件多久（過了就不等了）
const CAST_GRACE_MS = 700; // 預演的技能：動作演完之後再等房主這麼久（還沒確認就當作房主沒施放）
const SKILL_KEYS = ["q", "w", "e", "r"];

export function createPredictor() {
  let shown = null; // 畫面上自己英雄的位置（平滑用）
  let dashes = []; // 本機先開始的閃避：[{ seq, dir, distance, duration, ease }]（房主確認到那個輸入之後就換成房主的）
  let swing = null; // 本機先擺的攻擊姿勢：{ action, startedAt, untilMs }
  let nextAttackMs = 0;
  let cast = null; // 本機先開始的技能：{ seq, slot, skillId, path, poses, allowMove, skill, base, startedAt, until }（predict_sandbox.js 的結果）
  let localEvents = [], expecting = []; // 本機先播的事件；等著被丟掉的房主事件 [{ kind, skillId, phase, until }]
  let delayed = []; // 還沒到時間的本機事件 [{ at（毫秒）, ev }]（普攻中按技能：等起手的那一刻才播）

  /** 跑一步閃避的位移。回傳是否結束。 */
  function stepDash(view, ghost, d) {
    const ease = EASE[d.ease] ?? EASE.smoothstep;
    const t0 = d.t / d.duration;
    d.t++;
    const step = d.distance * (ease(Math.min(1, d.t / d.duration)) - ease(t0));
    moveEntity(view, ghost, Math.cos(d.dir) * step, Math.sin(d.dir) * step);
    return d.t >= d.duration;
  }

  return {
    reset() { shown = null; dashes = []; swing = null; cast = null; localEvents = []; expecting = []; delayed = []; },

    /**
     * 送出一筆輸入時呼叫：決定要不要「先在本機開始」閃避或攻擊。
     * ctx＝{ view, auth（房主最新回報的自己，純資料）, hero（畫面上的自己）, tick（房主最新的 tick）, seq, cmd, unacked, now }
     */
    onInput(ctx) {
      const { auth, cmd, seq, unacked, now, hero } = ctx;
      if (unacked.length >= INPUT_KEEP - 1) return; // 房主太久沒確認輸入（停擺、斷線）：不再開始新的預演，等它回來
      if (auth?.statuses?.stun || auth?.knock) { dashes = []; cast = null; swing = null; delayed = []; return; } // 被暈、被擊退：位置由房主決定，清掉舊的預演
      if (!auth?.net?.free && auth?.action?.kind !== "dash") return;
      // 技能的定義與參數從 hero（畫面用、已還原內容參照的那份）讀；auth 是純資料，定義只是一個 id 參照
      const mv = hero.skills?.movement, p = mv?.params;
      // 閃避（標準快步）：有充能、目前沒有正在預測的閃避
      const pendingDash = dashes.some((d) => d.seq + d.duration >= seq);
      if (cmd.dodge && mv?.def?.behavior === "dodgeDash" && p && !pendingDash && !auth.statuses?.stun) {
        const charges = (mv.charges ?? 0) - dashes.filter((d) => d.seq > ctx.ack).length;
        if (charges > 0) {
          const moving = Math.hypot(cmd.mx, cmd.my) > 0.1;
          const recent = unacked.slice(-24).reverse().find((u) => Math.hypot(u.cmd.mx, u.cmd.my) > 0.1); // 0.4 秒內有移動＝往那個方向
          const dir = moving ? Math.atan2(cmd.my, cmd.mx) : recent ? Math.atan2(recent.cmd.my, recent.cmd.mx) : angleTo(hero.x, hero.y, cmd.ax, cmd.ay);
          const toCursor = Math.hypot(cmd.ax - hero.x, cmd.ay - hero.y);
          const distance = moving || recent ? p.distance : Math.max(p.minDistance ?? 0, Math.min(p.distance, toCursor));
          const duration = Math.max(2, Math.round(ticks(distance / p.speed)));
          dashes.push({ seq, dir, distance, duration, ease: p.ease });
          swing = null; // 閃避會取消普攻
          localEvents.push({ kind: "dodge", heroId: hero.id, x: hero.x, y: hero.y, dir, distance, skillId: mv.id, predicted: true });
          expecting.push({ kind: "dodge", until: now + LOCAL_EVENT_MS });
          return;
        }
      }
      // 技能（Q/W/E/R、非標準的位移技能）：用房主狀態的複本試跑真正的處理器（predict_sandbox.js）。同時間只預演一個
      const standardDodge = mv?.def?.behavior === "dodgeDash";
      const wantsSkill = SKILL_KEYS.some((k) => cmd[k]) || (cmd.dodge && !standardDodge);
      if (wantsSkill && !cast && !pendingDash && ctx.state && !ctx.held && (!auth.action || auth.action.slot === "basic")) {
        const r = predictCast({ state: ctx.state, refs: ctx.refs, view: ctx.view, seat: ctx.seat, cmd: { ...cmd, attack: false, dodge: standardDodge ? false : cmd.dodge }, at: { x: hero.x, y: hero.y } });
        if (r && r.slot !== "basic") {
          const a = auth.skills?.[r.slot];
          // r.delay：普攻進行中按的 → 要等揮擊判定／射完才起手（模擬的按鍵緩衝）；位移、姿勢、特效都從那個 tick 才開始
          const startMs = now + (r.delay / 60) * 1000;
          cast = { ...r, seq: seq + r.delay, startedAt: startMs, until: startMs + (r.ticks / 60) * 1000 + CAST_GRACE_MS, base: a ? `${a.cooldownUntil}|${a.charges}` : "" };
          if (!r.delay) swing = null;
          for (const ev of r.events) delayed.push({ at: startMs, ev });
          return;
        }
      }
      // 攻擊起手（標準近戰／遠程普攻）：沒有其他動作、普攻不在冷卻、沒有正在預測的那一下
      const basic = hero.skills?.basic, kind = basic?.def?.behavior === "meleeBasic" ? "swing" : basic?.def?.behavior === "rangedBasic" ? "shoot" : null;
      if (cmd.attack && kind && !swing && !cast && !auth.action && now >= nextAttackMs && (basic.cooldownUntil ?? 0) <= ctx.tick + unacked.length) {
        const speed = Math.max(0.2, auth.stats?.attackSpeed ?? 1), bp = basic.params ?? {};
        const dir = angleTo(hero.x, hero.y, cmd.ax, cmd.ay);
        const windup = Math.max(1, Math.round(ticks(bp.channel ?? 0.2) / speed));
        swing = { action: { kind, slot: "basic", index: auth.combo?.index ?? 0, dir, t: 0, crit: false, windup, hit: false, fired: false, allowMove: true, predicted: true }, startedAt: now, untilMs: now + (windup / 60) * 1000 + 400 };
        nextAttackMs = now + Math.max(120, ((bp.cooldown ?? 0.4) / speed) * 1000);
        if (kind === "swing") {
          localEvents.push({ kind: "swing", heroId: hero.id, index: swing.action.index, dir, heavy: false, range: bp.range, arcDeg: bp.arcDeg, x: hero.x, y: hero.y, predicted: true });
          expecting.push({ kind: "swing", until: now + LOCAL_EVENT_MS });
        }
      }
    },

    /** 每幀：算出自己英雄在畫面上的位置、面向、動作姿勢（直接寫到 hero 上）。 */
    apply({ view, auth, hero, unacked, ack, now }) {
      const easeName = hero.skills?.movement?.params?.ease;
      const ghost = { x: auth.x, y: auth.y, r: auth.r ?? 0.4, lateEntry: auth.lateEntry }; // lateEntry：晚到的人可以穿過關著的門（房主也是這樣算，src/sim/room_grid.js openFor）
      dashes = dashes.filter((d) => d.seq > ack); // 被確認的閃避：之後以房主的動作為準
      // 預演的技能什麼時候收掉：整段位移都被房主確認了；或期限到了（房主沒施放）；或房主已經處理到那筆輸入卻沒有對應的動作／冷卻（拒絕了）
      if (cast) {
        const a = auth.skills?.[cast.slot], confirmed = auth.action?.slot === cast.slot || (a && `${a.cooldownUntil}|${a.charges}` !== cast.base);
        if (now > cast.until || ack >= cast.seq + cast.path.length + 2 || (!confirmed && ack >= cast.seq + 6)) { cast = null; delayed = []; }
      }
      const castPath = cast && cast.path.some((p) => p.dx || p.dy) ? cast : null; // 這個技能有位移（衝刺、瞬移…）
      let dash = !castPath && auth.action?.kind === "dash" ? { dir: auth.action.dir, t: auth.action.t, duration: auth.action.duration, distance: auth.action.distance, ease: easeName } : null;
      let canMove = !!auth.net?.free || !!castPath;
      const step = (auth.net?.speed ?? 0) / 60;
      for (const u of unacked) {
        if (castPath) { // 技能造成的位移：照試跑記下的每 tick 位移重走（從按下的那筆輸入算起）；不能邊走邊放的技能這段時間不走路
          const k = u.seq - castPath.seq;
          if (k >= 0 && k < castPath.path.length) {
            const p = castPath.path[k];
            if (p.dx || p.dy) moveEntity(view, ghost, p.dx, p.dy);
            if (!castPath.allowMove) continue;
          }
        }
        if (dash) { if (stepDash(view, ghost, dash)) { dash = null; canMove = true; } continue; }
        const begin = dashes.find((d) => d.seq === u.seq);
        if (begin) { dash = { ...begin, t: 0 }; continue; } // 按下的那個 tick 還不動（跟模擬一樣）
        if (!canMove) continue;
        let mx = u.cmd.mx, my = u.cmd.my;
        const len = Math.hypot(mx, my);
        if (len <= 0.01) continue;
        if (len > 1) { mx /= len; my /= len; }
        moveEntity(view, ghost, mx * step, my * step);
      }
      // 跟目前畫面上的位置差很小就滑過去（避免抖動）；差很多直接對齊
      if (!shown || Math.hypot(ghost.x - shown.x, ghost.y - shown.y) > SNAP_BIG) shown = { x: ghost.x, y: ghost.y };
      else { const k = dash ? 0.8 : 0.5; shown.x += (ghost.x - shown.x) * k; shown.y += (ghost.y - shown.y) * k; }
      hero.x = shown.x; hero.y = shown.y;
      const last = unacked.length ? unacked[unacked.length - 1].cmd : null;
      // 預演的技能：冷卻先顯示在自己的技能列上（房主的數字還沒變之前；變了就用房主的）
      if (cast) {
        const a = auth.skills?.[cast.slot], sk = hero.skills?.[cast.slot];
        if (a && sk && now >= cast.startedAt && `${a.cooldownUntil}|${a.charges}` === cast.base) Object.assign(sk, cast.skill);
      }
      // 動作姿勢：房主已經有動作 → 用房主的；還沒有 → 用本機先擺的
      if (auth.action || (swing && now > swing.untilMs)) swing = null;
      if (cast && now >= cast.startedAt && (!auth.action || auth.action.slot === "basic")) {
        const pose = cast.poses[Math.min(cast.poses.length - 1, Math.max(0, Math.round(((now - cast.startedAt) / 1000) * 60)))];
        if (pose) { hero.action = { ...pose, predicted: true }; if (typeof pose.dir === "number") hero.dir = pose.dir; return; }
      }
      if (dash && !auth.action) { hero.action = { kind: "dash", slot: "movement", dir: dash.dir, t: dash.t, duration: dash.duration, distance: dash.distance, predicted: true }; hero.dir = dash.dir; return; }
      if (swing && !auth.action) {
        swing.action.t = Math.round(((now - swing.startedAt) / 1000) * 60);
        if (swing.action.t >= swing.action.windup) { swing.action.hit = true; swing.action.fired = true; }
        hero.action = swing.action;
        hero.dir = swing.action.dir;
        return;
      }
      if (canMove && !auth.action && last) hero.dir = angleTo(hero.x, hero.y, last.ax, last.ay); // 面向跟著自己的滑鼠，不等房主
      else hero.dir = auth.dir ?? hero.dir;
    },

    /** 本機先播的事件（交給畫面與音效）。 */
    takeLocalEvents(now = Infinity) {
      // 到時間的延後事件（普攻中按的技能起手了）：現在才播，同時開始等房主的同一個事件
      const due = delayed.filter((d) => d.at <= now);
      if (due.length) {
        delayed = delayed.filter((d) => d.at > now);
        for (const d of due) { localEvents.push(d.ev); expecting.push({ kind: d.ev.kind, skillId: d.ev.skillId, phase: d.ev.phase, until: now + LOCAL_EVENT_MS }); }
      }
      const out = localEvents; localEvents = []; return out;
    },

    /** 房主送來的事件：自己已經先播過的那幾個丟掉。heroId＝自己的英雄。 */
    filterAuthoritative(events, heroId, now) {
      expecting = expecting.filter((e) => e.until > now);
      if (!expecting.length) return events;
      return events.filter((ev) => {
        if (ev.heroId !== heroId) return true;
        // 同一種事件、同一個技能、同一個階段才算同一個（密集施放時不會吃到別的事件）
        const i = expecting.findIndex((e) => e.kind === ev.kind && (e.skillId === undefined || e.skillId === ev.skillId) && (e.phase === undefined || e.phase === ev.phase));
        if (i < 0) return true;
        expecting.splice(i, 1);
        return false;
      });
    },
  };
}
