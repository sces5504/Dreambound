// 多人連線的核心（多人 M3）：房主（src/net/host.js）＋客端（src/net/client.js）透過假網路（src/net/transport_memory.js）對打。
// 假網路可以設延遲、抖動、掉包，時間由測試推進 → 結果可重現。客端的機器人只看「觀看世界」出招，等於真的玩家只看畫面。
// 驗證：狀態一致、輸入不掉（按一下的鍵也不掉）、掉包會自己要完整一份並收斂、換房間、自己的移動預測誤差有限。

import { baseRun, playerRun } from "../src/run/players.js";
import { chooseNextNode } from "../src/bot/route.js";
import { captureState } from "../src/net/snapshot.js";
import { releasePresses, mergeCommands } from "../src/net/protocol.js";
import { match, settle, deepEq, wire, idle, refs, content, TICK } from "./net_harness.mjs";
import { createClient } from "../src/net/client.js";
import { splitMessage, createAssembler, CHUNK_CHARS } from "../src/net/chunks.js";
import { isActiveHero } from "../src/sim/heroes.js";
import { fishScalesOf } from "../src/sim/lucid_dreams.js";
import { knockOut } from "../src/sim/knockout.js";
import { coopFactor } from "../src/sim/coop_scaling.js";

import { createHub } from "../src/net/transport_memory.js";

import { createSession } from "../src/run/session.js";

import { createMemoryStorage } from "../src/run/save.js";

import { createHost } from "../src/net/host.js";

export default {
  "沒有延遲：客端入座、拿到完整狀態、之後每份差異都接得上；鏡像＝房主的狀態"(t) {
    const m = match().run(600);
    t.eq(m.client.seat, 1, "客端坐第 2 位");
    t.ok(m.client.ready && m.client.stats.keyframes === 1 && m.client.stats.gaps === 0, "一份完整狀態，沒有跳號");
    t.ok(m.client.stats.snaps > 250, "差異有持續收到");
    settle(m);
    t.ok(deepEq(m.client.mirror, wire(captureState(m.session.world, refs))), "鏡像跟房主一樣");
    const view = m.frame.world, w = m.session.world;
    t.eq(view.entities.map((e) => e.id), w.entities.map((e) => e.id), "實體與順序一樣");
    t.ok(view.hero.id === w.heroes[1].id && view.heroes.length === 2, "world.hero＝自己的英雄");
    t.ok(view.isView && view.room.grid && deepEq(Array.from(view.room.grid.walk), Array.from(w.room.grid.walk)), "房間幾何由客端自己建，跟房主一樣");
    t.ok(m.eventsSeen > 0, "事件有送到客端");
  },

  "延遲 80ms＋抖動 30ms：兩人照樣清掉房間；輸入全部被用掉；自己的移動預測誤差有限"(t) {
    const m = match({ net: { latency: 80, jitter: 30 } }).run(60 * 90, { until: (x) => x.session.world?.flags.cleared });
    t.ok(m.session.world.flags.cleared, "清房了");
    t.eq(m.client.stats.gaps, 0, "可靠有序的通道不會跳號");
    t.ok(m.client.pending < 30, `沒被確認的輸入堆積：${m.client.pending}`);
    t.ok(m.sumError / m.frames < 1, `預測位置平均跟房主差太多：${(m.sumError / m.frames).toFixed(2)} 格`); // 最大值會有瞬間的尖峰（衝刺、進區段被拉進去），看平均
  },

  "按一下的鍵不會掉：延遲下只按一個 tick 的 Q，房主的英雄確實施放了"(t) {
    const m = match({ net: { latency: 60, jitter: 20 } }).run(120, { hostCmd: idle, clientCmd: idle });
    const hero = () => m.session.world.heroes[1];
    const before = hero().skills.q.cooldownUntil ?? 0;
    const aim = { ...idle, ax: hero().x + 3, ay: hero().y };
    m.run(1, { hostCmd: idle, clientCmd: { ...aim, q: true } });
    m.run(60, { hostCmd: idle, clientCmd: aim });
    t.ok((hero().skills.q.cooldownUntil ?? 0) > before || hero().skills.q.charges < hero().skills.q.maxCharges, "Q 有放出來");
  },

  "命令的小工具：放開「按一下」的鍵；把幾筆併成一筆時移動與瞄準用最新的、按過的鍵不掉"(t) {
    t.eq(releasePresses({ ...idle, mx: 1, attack: true, q: true, dismantle: true }), { ...idle, mx: 1, attack: true });
    t.eq(mergeCommands([{ ...idle, mx: 1, dodge: true }, { ...idle, mx: -1, ax: 5 }]), { ...idle, mx: -1, ax: 5, dodge: true });
  },

  "輸入排隊：沒收到新輸入的 tick 英雄站著等（不多走）；輸入一次湧到時補走、一步都不丟；湧到的那批裡按過的鍵照樣生效"(t) {
    const m = match({ net: { latency: 20 } }).run(90, { hostCmd: idle, clientCmd: idle });
    const real = () => m.session.world.heroes[1];
    const walk = { ...idle, mx: -1, my: 0, ax: real().x - 5, ay: real().y }; // 往左有 8 格空地（往右 4 格就撞牆）
    m.run(10, { hostCmd: idle, clientCmd: walk });
    const step = (m.client.mirror.entities[m.client.mirror.heroes[1]].net.speed) / 60;
    // 斷 12 個 tick（客端照樣每 tick 產生輸入，只是送不到）→ 房主那邊英雄停住
    m.hub.options.latency = 20 + 12 * TICK; // 這段時間送出的訊息全部晚 12 個 tick 到
    const sent0 = m.host.inputStats(1).used;
    m.run(3, { hostCmd: idle, clientCmd: walk });
    const xStall = real().x;
    m.run(8, { hostCmd: idle, clientCmd: walk });
    t.ok(Math.abs(real().x - xStall) < step * 1.5, "等不到輸入：英雄停在原地（沒有沿用上一筆繼續走）");
    t.ok(m.host.inputStats(1).starved >= 6, "房主有記到等不到輸入的 tick");
    // 網路恢復：積著的輸入一起到 → 補走；最後走的步數＝送出的輸入數
    m.hub.options.latency = 20;
    const x0 = real().x, usedAtStall = m.host.inputStats(1).used + m.host.inputStats(1).caughtUp;
    m.run(40, { hostCmd: idle, clientCmd: walk });
    const st = m.host.inputStats(1);
    t.ok(st.caughtUp >= 6 && st.skipped === 0, `輸入湧到：補走了 ${st.caughtUp} 筆，沒有放棄任何一筆`);
    const usedNow = st.used + st.caughtUp;
    t.ok(Math.abs((x0 - real().x) - (usedNow - usedAtStall) * step) < step * 0.5, `每一筆輸入都剛好走一步（走了 ${(x0 - real().x).toFixed(3)} 格＝${usedNow - usedAtStall} 筆 × ${step.toFixed(4)}）`);
    t.ok(sent0 > 0 && st.queued <= 4, "排隊消化掉了，沒有越積越多");
    m.run(10, { hostCmd: idle, clientCmd: walk });
    t.ok(Math.hypot(m.frame.world.hero.x - real().x, m.frame.world.hero.y - real().y) < 1.2, "客端的預測位置跟房主對得上");
    // 卡住的那段時間裡按了一下閃避：那筆輸入之後跟別的一起湧到、被「補走」掉——按鍵不能跟著不見
    const still = { ...idle, ax: real().x + 5, ay: real().y };
    m.run(30, { hostCmd: idle, clientCmd: still });
    const charges = real().skills.movement.charges;
    m.hub.options.latency = 20 + 10 * TICK;
    m.run(2, { hostCmd: idle, clientCmd: still });
    m.run(1, { hostCmd: idle, clientCmd: { ...still, dodge: true } });
    m.run(6, { hostCmd: idle, clientCmd: still });
    m.hub.options.latency = 20;
    let dodged = false;
    m.run(60, { hostCmd: idle, clientCmd: still, until: () => { dodged ||= real().action?.kind === "dash" || real().skills.movement.charges < charges; } });
    t.ok(dodged, "湧到的那批輸入裡的閃避照樣放出來了");
  },

  "網路偶爾卡一下（2% 的訊息多卡 150 毫秒）：自己走路的畫面不倒退、不忽快忽慢；別人的移動不會一頓一頓"(t) {
    const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    // 自己：沒有戰鬥干擾，繞小圈走 20 秒，量畫面上每幀的位移
    const m = match({ net: { latency: 40, jitter: 20, spike: { chance: 0.02, ms: 150 }, seed: 7 } }).run(90, { hostCmd: idle, clientCmd: idle });
    let prev = null, back = 0, rough = 0, frames = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const d = DIRS[Math.floor(i / 30) % 4], h = m.frame.world.hero;
      m.run(1, { hostCmd: idle, clientCmd: { ...idle, mx: d[0], my: d[1], ax: h.x + d[0] * 3, ay: h.y + d[1] * 3 } });
      const me = m.frame.world.hero, step = m.client.mirror.entities[m.client.mirror.heroes[1]].net.speed / 60;
      if (prev && i % 30 > 4) {
        frames++;
        const along = (me.x - prev.x) * d[0] + (me.y - prev.y) * d[1];
        if (along < -0.005) back++;
        if (Math.abs(along - step) > step * 0.6) rough++;
      }
      prev = { x: me.x, y: me.y };
    }
    t.ok(m.host.inputStats(1).starved > 20, "這個網路真的讓房主常常等不到輸入");
    t.eq([back, rough], [0, 0], `自己走路：${frames} 幀裡沒有倒退、沒有忽快忽慢`);
    // 別人：房主的機器人打怪（敵人會追著跑），量客端畫面上敵人「上一幀還在動、這一幀突然完全停住」的次數
    const f = match({ net: { latency: 40, jitter: 20, spike: { chance: 0.02, ms: 150 }, seed: 7 } }).run(90, { hostCmd: idle, clientCmd: idle });
    const last = new Map();
    let freeze = 0, moving = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const d = DIRS[Math.floor(i / 40) % 4], h = f.frame.world.hero;
      f.run(1, { clientCmd: { ...idle, mx: d[0], my: d[1], ax: h.x + d[0] * 3, ay: h.y + d[1] * 3 } });
      for (const e of f.frame.world.entities) {
        if (e.type !== "enemy" || !e.alive) continue;
        const p = last.get(e.id), sp = p ? Math.hypot(e.x - p.x, e.y - p.y) : 0;
        if (p && p.sp > 0.03) { moving++; if (sp < 0.004) freeze++; }
        last.set(e.id, { x: e.x, y: e.y, sp });
      }
    }
    t.ok(moving > 500, `量到夠多敵人在動的畫面（${moving} 幀）`);
    t.ok(freeze / moving < 0.03, `敵人急停 ${freeze} 次／${moving} 幀（改之前同樣的網路是一成以上）`);
    t.ok(f.client.net.buffer >= 3 && f.client.net.buffer <= 12 && f.client.net.extrapolated > 0, `畫面緩衝 ${f.client.net.buffer} tick；狀態來不及時有往前推（${f.client.net.extrapolated} 幀）`);
  },

  "掉包 10%、不保序：客端發現跳號 → 要完整一份 → 之後又接得上，最後鏡像＝房主"(t) {
    const m = match({ net: { latency: 40, jitter: 40, loss: 0.1, ordered: false } }).run(900);
    t.ok(m.client.stats.gaps > 0 && m.client.stats.keyframes > 1, `有偵測到掉包並重新要完整狀態（gaps ${m.client.stats.gaps}、完整 ${m.client.stats.keyframes}）`);
    m.hub.options.loss = 0; // 網路恢復
    m.run(120);
    settle(m);
    t.ok(deepEq(m.client.mirror, wire(captureState(m.session.world, refs))), "收斂到房主的狀態");
  },

  "換房間：機器人在出口選好目的地 → 全隊直接進下一間（不經地圖）；世代＋1，客端換一個新的觀看世界；舊房間的訊息不會混進來"(t) {
    const m = match({ net: { latency: 50 } });
    const firstWorld = m.session.world, firstNode = baseRun(m.session.run).currentNode;
    m.run(60 * 150, { until: (x) => x.session.world !== firstWorld });
    t.ok(m.session.view === "room" && m.session.world !== firstWorld && baseRun(m.session.run).currentNode !== firstNode, "第一間打完，提案通過後直接進了下一間");
    const firstEpoch = m.client.epoch, firstView = m.frame.world;
    m.run(120);
    t.ok(m.client.epoch === m.host.epoch && m.host.epoch >= 2 && m.client.epoch >= firstEpoch, "世代跟上房主");
    t.ok(m.frame.world.roomId === m.session.world.roomId && (m.frame.world !== firstView || m.client.epoch === firstEpoch), "新的觀看世界＝新房間");
    t.ok(baseRun(m.session.run).cleared.length >= 1);
    t.ok(m.client.run?.currentNode === baseRun(m.session.run).currentNode, "客端拿到的一局資料是新房間的");
  },

  "過房提案（客端）：客端在出口按 F → 只有他被請去開地圖（mapReq 變大）；他選的節點送到房主變成提案；不合法的節點被拒絕"(t) {
    const m = match({ net: { latency: 40 } });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const w = m.session.world, run = baseRun(m.session.run);
    m.session.forPlayer(0, () => m.session.dev({ type: "clear" }));
    m.run(240, { hostCmd: idle, clientCmd: idle, until: () => w.flags.exitOpen && w.flags.cleared });
    for (const h of w.heroes) { h.x = w.room.exitAt.x; h.y = w.room.exitAt.y + 0.5; }
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const req0 = m.frame.world.loot.ui.mapReq;
    m.run(1, { hostCmd: idle, clientCmd: { ...idle, interact: true } });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    t.eq(m.frame.world.loot.ui.mapReq, req0 + 1, "客端被請去開地圖一次");
    t.ok(!m.session.forPlayer(0, () => m.session.requestMap) && !m.session.travelInfo(), "房主沒有被請去選，也還沒有提案");
    m.client.act("travel", { node: run.currentNode });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    t.ok(m.client.lastResult && !m.client.lastResult.ok && !m.session.travelInfo(), "選現在這間：房主拒絕");
    const dest = run.map.nodes[run.currentNode].edges[0];
    m.client.act("travel", { node: dest });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    t.eq([m.session.travelInfo()?.by, m.session.travelInfo()?.dest], [1, dest], "客端選的節點變成全隊的提案");
    t.eq(m.frame.world.loot.ui.travel?.dest, dest, "客端的橫幅資料帶著目的地");
    m.run(60 * 7, { hostCmd: idle, clientCmd: idle, until: (x) => x.session.world !== w });
    t.ok(m.session.world !== w && run.currentNode === dest, "倒數結束：全隊進了客端選的房間");
  },

  "房主的電腦跑不滿 60 次／秒（每 8 輪少跑 1 次）：客端的畫面時鐘跟著房主實際的速度走，不會一直超前；自己走路照樣不倒退，房主那邊補走跟得上"(t) {
    const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
    const m = match({ net: { latency: 40, jitter: 15, seed: 3 } }).run(90, { hostCmd: idle, clientCmd: idle });
    let k = 0, prev = null, back = 0, rough = 0;
    const slow = () => k++ % 8 === 7;
    for (let i = 0; i < 60 * 15; i++) {
      const d = DIRS[Math.floor(i / 30) % 4], h = m.frame.world.hero;
      m.run(1, { hostCmd: idle, clientCmd: { ...idle, mx: d[0], my: d[1], ax: h.x + d[0] * 3, ay: h.y + d[1] * 3 }, hostSkip: slow });
      const me = m.frame.world.hero, step = m.client.mirror.entities[m.client.mirror.heroes[1]].net.speed / 60;
      if (prev && i % 30 > 4 && i > 120) {
        const along = (me.x - prev.x) * d[0] + (me.y - prev.y) * d[1];
        if (along < -0.005) back++;
        if (Math.abs(along - step) > step * 0.6) rough++;
      }
      prev = { x: me.x, y: me.y };
    }
    const net = m.client.net, st = m.host.inputStats(1);
    t.ok(net.hostRate > 50 && net.hostRate < 55, `估到房主實際的速度（${net.hostRate}／秒；真正的是 52.5）`);
    t.ok(net.underruns === 0 && net.extrapolated < 60, `畫面時鐘沒有一直超前（停住等 ${net.underruns} 幀、往前推 ${net.extrapolated} 幀／900）`);
    t.eq([back, rough], [0, 0], "自己走路沒有倒退、沒有忽快忽慢");
    t.ok(st.caughtUp > 60 && st.skipped === 0 && st.queued <= 6, `房主每少跑一次就補走一筆（補了 ${st.caughtUp} 筆），輸入沒有越積越多（排隊 ${st.queued} 筆）`);
    const real = m.session.world.heroes[1];
    t.ok(Math.hypot(m.frame.world.hero.x - real.x, m.frame.world.hero.y - real.y) < 1.2, "客端的位置跟房主對得上");
  },

  "打擊停頓不吃客端的輸入：停頓的那幾個 tick 房主把輸入留著、結束後補走；客端的畫面照常前進，不會被拉回"(t) {
    const m = match({ net: { latency: 40 } }).run(90, { hostCmd: idle, clientCmd: idle });
    const real = () => m.session.world.heroes[1], view = m.frame.world;
    const walk = { ...idle, mx: -1, my: 0, ax: real().x - 5, ay: real().y };
    m.run(20, { hostCmd: idle, clientCmd: walk });
    const step = m.client.mirror.entities[m.client.mirror.heroes[1]].net.speed / 60;
    let prev = view.hero.x, back = 0, rough = 0, usedBefore = m.host.inputStats(1).used + m.host.inputStats(1).caughtUp;
    const x0 = real().x;
    for (let i = 0; i < 50; i++) {
      if (i === 5 || i === 25) m.session.world.hitstop = 6; // 兩次打擊停頓（各 6 個 tick）
      m.run(1, { hostCmd: idle, clientCmd: walk });
      const dx = prev - view.hero.x; // 往左走：正的＝前進
      if (dx < -0.005) back++;
      if (Math.abs(dx - step) > step * 0.6) rough++;
      prev = view.hero.x;
    }
    t.eq([back, rough], [0, 0], "客端的畫面：兩次停頓期間都沒有倒退、沒有忽快忽慢");
    m.run(20, { hostCmd: idle, clientCmd: walk });
    const st = m.host.inputStats(1), used = st.used + st.caughtUp - usedBefore;
    t.ok(st.caughtUp >= 10 && st.starved === 0, `停頓的 12 個 tick 沒吃輸入，結束後補走（補了 ${st.caughtUp} 筆）`);
    t.ok(Math.abs((x0 - real().x) - used * step) < step * 0.5, "房主那邊每一筆輸入還是剛好走一步");
    t.ok(m.frame.world.heroes[1] && m.client.mirror.entities[m.client.mirror.heroes[1]].net.free, "打擊停頓不算「不能動」");
  },

  "戰敗：全員倒地 4 秒後房主進結算的那個 tick 就通知客端（之後房主不再推進房間）；客端的畫面換成結算、拿得到結果"(t) {
    const m = match({ net: { latency: 40 } }).run(60, { hostCmd: idle, clientCmd: idle });
    const w = m.session.world;
    for (const h of w.heroes) knockOut(w, h, null);
    m.run(60 * 6, { hostCmd: idle, clientCmd: idle }); // 這個迴圈跟主程式一樣：房主不在房間裡就不再呼叫 host.tick
    t.eq(m.session.view, "results", "房主進了結算");
    settle(m);
    t.eq([m.client.status, m.client.idleView], ["waiting", "results"], "客端知道房主在結算畫面");
    t.eq([m.client.run?.phase, m.client.run?.result?.outcome], ["concluded", "defeat"], "客端拿到這一局的結果（結算畫面用）");
  },

  "控制台 op：沒有權限的客端送測試指令會被拒絕；房主給了權限之後就能用（作用在他自己身上）；收回後又不行"(t) {
    const m = match({ net: { latency: 30 } }).run(60, { hostCmd: idle, clientCmd: idle });
    const gold = () => m.session.forPlayer(1, () => m.session.run.gold), hostGold = () => m.session.forPlayer(0, () => m.session.run.gold);
    const g0 = gold(), h0 = hostGold();
    m.client.act("dev", { type: "gold", amount: 50 });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    t.ok(!m.client.lastResult.ok && gold() === g0, "沒有權限：拒絕，金幣沒變");
    t.ok(!m.frame.world.loot.ui.op, "客端知道自己沒有權限");
    t.ok(m.host.setOp(1, true) && !m.host.setOp(0, true), "房主給第 1 個座位權限（房主自己的座位不用給）");
    m.run(10, { hostCmd: idle, clientCmd: idle });
    t.ok(m.frame.world.loot.ui.op, "客端知道自己有權限了");
    m.client.act("dev", { type: "gold", amount: 50 });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    t.eq([gold() - g0, hostGold() - h0], [50, 0], "有權限：指令作用在送出的人自己身上");
    m.host.setOp(1, false);
    m.client.act("dev", { type: "gold", amount: 50 });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    t.eq(gold() - g0, 50, "收回之後又被拒絕");
  },

  "控制台 bot <座位>：那個座位改由電腦代打（玩家送來的輸入不用）；交還之後又聽玩家的"(t) {
    const m = match({ net: { latency: 30 } }).run(60, { hostCmd: idle, clientCmd: idle });
    const real = () => m.session.world.heroes[1];
    const p0 = { x: real().x, y: real().y };
    m.run(60, { hostCmd: idle, clientCmd: idle });
    t.ok(Math.hypot(real().x - p0.x, real().y - p0.y) < 0.01, "玩家沒有操作：英雄站著");
    t.ok(m.host.setBot(1, true));
    m.run(180, { hostCmd: idle, clientCmd: idle });
    t.ok(Math.hypot(real().x - p0.x, real().y - p0.y) > 1, "電腦代打：英雄自己動起來了");
    t.ok(m.host.seatInfo()[1].bot, "連線狀態看得到這個座位是電腦代打");
    m.host.setBot(1, false);
    m.run(20, { hostCmd: idle, clientCmd: idle });
    const p1 = { x: real().x, y: real().y };
    m.run(60, { hostCmd: idle, clientCmd: idle });
    t.ok(Math.hypot(real().x - p1.x, real().y - p1.y) < 0.6, "交還之後：玩家不動，英雄就停下來");
  },

  "客端在房主跑第一個 tick 之前就報到（開局直接進起點房）：房主回「等一下」而不是「在房間裡」；之後照常收到房間"(t) {
    const hub = createHub({ latency: 10 });
    const session = createSession({ content, storage: createMemoryStorage(), coop: true, startRoom: true });
    session.newCoopRun({ seed: 21, players: [{ id: "host", heroId: "hero.verdedge" }, { id: "guest", heroId: "hero.flinttrail" }] });
    t.eq(session.view, "room", "房主的 session 一開局就在起點房");
    const host = createHost({ session, transport: hub.endpoint("host"), refs, maxSeats: 2, names: ["房主", "朋友"], now: () => hub.now });
    const client = createClient({ transport: hub.endpoint("guest"), hostId: "host", content, refs, name: "朋友", playerId: "guest" });
    client.hello();
    for (let i = 0; i < 5; i++) hub.advance(10); // 房主還沒跑任何 tick
    t.eq([client.status, client.idleView], ["waiting", "waiting"], "客端：等房主（沒有被告知「在房間裡」卻沒有資料）");
    for (let i = 0; i < 10; i++) { host.tick(idle); hub.advance(1000 / 60); client.frame(hub.now); }
    t.eq([client.status, client.frame(hub.now)?.world.nodeType], ["room", "start"], "房主開始跑之後：客端進了起點房");
  },

  "一個人＋兩位電腦隊友（沒有任何連線）：從起點房出發，房主選路 → 電腦自動準備、馬上走；電腦會打怪；房主倒地後電腦清完房間會來遺魂救人"(t) {
    const hub = createHub();
    const session = createSession({ content, storage: createMemoryStorage(), coop: true, startRoom: true, chooseBossUpgrade: true, onWorldCreated: (w) => { w.strictHero = true; } });
    const players = [{ id: "host", name: "房主", heroId: "hero.verdedge" }, { id: "bot-1", name: "電腦 1", heroId: "hero.flinttrail", bot: true }, { id: "bot-2", name: "電腦 2", heroId: "hero.rimeforge", bot: true }];
    const host = createHost({ session, transport: hub.endpoint("host"), refs, maxSeats: 3, names: players.map((p) => p.name), now: () => hub.now });
    t.eq([host.assignBot("bot-1"), host.assignBot("bot-2")], [1, 2], "兩個電腦座位");
    session.newCoopRun({ seed: 21, players });
    const run = baseRun(session.run);
    const step = (cmd = idle) => { host.tick(cmd); hub.advance(TICK); };
    for (let i = 0; i < 30; i++) step();
    t.eq([session.view, session.world.nodeType, session.world.heroes.length], ["room", "start", 3], "三位英雄在起點房");
    // 電腦不會自己提案（有真人在）：等了 5 秒還在起點房
    for (let i = 0; i < 300; i++) step();
    t.ok(session.world.nodeType === "start" && !session.travelInfo(), "電腦隊友等真人決定去哪");
    // 房主在出口選路 → 兩位電腦馬上準備 → 立刻出發
    let w = session.world;
    w.heroes[0].x = w.room.exitAt.x; w.heroes[0].y = w.room.exitAt.y + 0.5;
    step();
    const dest = run.map.nodes[0].edges.find((i) => run.map.nodes[i].type === "combat") ?? run.map.nodes[0].edges[0];
    t.ok(session.forPlayer(0, () => session.proposeNode(dest)).ok, "房主提案");
    for (let i = 0; i < 5 && session.world === w; i++) step();
    t.ok(session.world !== w && run.currentNode === dest, "電腦自動準備：幾個 tick 內全隊就出發了（沒有等 6 秒）");
    // 戰鬥房：房主站著不動，電腦自己把房間清掉
    w = session.world;
    w.devGod = false;
    const kills0 = w.stats.kills ?? 0;
    for (let i = 0; i < 60 * 150 && session.world === w && !w.flags.cleared; i++) step();
    t.ok(w.flags.cleared && (w.stats.kills ?? 0) > kills0, `電腦隊友清掉了戰鬥房（擊殺 ${w.stats.kills}）`);
    // 房主倒地 → 清完的房間裡出現遺魂 → 電腦走過去救
    knockOut(w, w.heroes[0], null);
    for (let i = 0; i < 60 * 20 && session.world === w && w.heroes[0].knockedOut; i++) step();
    t.ok(!w.heroes[0].knockedOut && session.view === "room", "電腦隊友到遺魂旁把房主救起來了");
  },

  "同樣的網路設定與種子 → 兩場結果一樣（可重現）"(t) {
    const snap = () => { const m = match({ net: { latency: 70, jitter: 25, seed: 9 } }).run(900); return JSON.stringify(captureState(m.session.world, refs)); };
    t.eq(snap(), snap());
  },

  "客端的編輯面板操作送到房主執行：交換 Q／R 之後，房主那邊這位玩家的配裝真的換了；同一個請求重送只做一次"(t) {
    const m = match({ net: { latency: 40, loss: 0.2, ordered: false, seed: 4 } }).run(120, { hostCmd: idle, clientCmd: idle });
    const guest = () => m.session.forPlayer(1, () => m.session.run.equipment.slots);
    const before = { q: guest().q?.id, r: guest().r?.id };
    t.ok(before.q && before.r && before.q !== before.r, "一開始 Q、R 都有技能");
    m.client.act("edit", { type: "swapSkills", a: "q", b: "r" });
    m.run(240, { hostCmd: idle, clientCmd: idle }); // 掉包 20%：靠重送
    t.eq(m.client.pendingActs, 0, "收到房主的回覆了");
    t.eq({ q: guest().q?.id, r: guest().r?.id }, { q: before.r, r: before.q }, "只換了一次（重送沒有換回去）");
    t.ok(m.client.lastResult?.ok, "結果是成功");
    const host0 = m.session.forPlayer(0, () => m.session.run.equipment.slots.q?.id);
    t.ok(host0 && host0 !== before.r, "房主自己的配裝沒被動到");
    const view = m.frame.world;
    t.eq(view.loot.equipment.slots.q.id, before.r, "客端看到的配裝也更新了");
    t.ok("ui" in view.loot && "near" in view.loot.ui, "房主把互動提示放進這位玩家的資料");
  },

  "商店選單（客端）：客端看到自己的貨架（即時）、送出 buy → 扣他的金幣、東西到他身上，貨架上少一件（使用者 2026-12-04：購買改成 Ctrl 選單）"(t) {
    const m = match({ net: { latency: 40 } });
    m.run(10, { hostCmd: idle, clientCmd: idle });
    const run = baseRun(m.session.run), node = run.map.nodes.findIndex((n) => n.type === "merchant");
    t.ok(node > 0, "地圖上有商人房");
    t.ok(m.session.forPlayer(0, () => m.session.dev({ type: "tp", node })).ok, "傳送到商人房");
    m.run(60, { hostCmd: idle, clientCmd: idle });
    const guest = playerRun(run, 1);
    const view = m.frame.world, goods = view.loot.shop?.[0];
    t.ok(goods && guest.shops[node].some((g) => g.uid === goods.uid), "客端的 world.loot.shop＝他自己的貨架");
    guest.gold = goods.price + 3;
    m.client.act("edit", { type: "buy", uid: goods.uid });
    m.run(60, { hostCmd: idle, clientCmd: idle });
    t.eq(m.client.pendingActs, 0, "收到房主的回覆");
    t.eq(guest.gold, 3, "扣的是客端的金幣");
    t.ok(!m.frame.world.loot.shop.some((g) => g.uid === goods.uid), "客端看到的貨架少了那件");
    const has = (r) => r.held?.uid === goods.uid || Object.values(r.equipment.slots).some((x) => x?.uid === goods.uid) || Object.values(r.equipment.gems).flat().some((g) => g?.uid === goods.uid || g?.id === goods.id);
    t.ok(has(guest), "東西到了客端身上");
  },

  "首領之魂（客端）：客端按 F → 只有他被請去開編輯面板（editReq 變大）；他送出升級 → 升的是他自己的配裝；房主也用過才爆發"(t) {
    const m = match({ net: { latency: 40 } });
    m.session.chooseBossUpgrade = true;
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const w = m.session.world, run = baseRun(m.session.run), node = run.currentNode;
    w.entities.filter((e) => e.type === "enemy").forEach((e) => { e.alive = false; });
    w.flags.cleared = true; if (!run.cleared.includes(node)) run.cleared.push(node);
    m.session.forPlayer(0, () => m.session.dev({ type: "spawn", kind: "bossSoul" }));
    const shrine = run.shrines[node];
    w.heroes.forEach((h, i) => { h.x = shrine.x + (i - 0.5) * 0.8; h.y = shrine.y + 1; });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const req0 = m.frame.world.loot.ui.editReq;
    t.eq(m.frame.world.loot.ui.near?.kind, "shrine", "客端的提示：旁邊是首領之魂");
    m.run(1, { hostCmd: idle, clientCmd: { ...idle, interact: true } });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    t.eq(m.frame.world.loot.ui.editReq, req0 + 1, "客端被請去開編輯面板一次");
    t.ok(!m.session.forPlayer(0, () => m.session.requestEdit), "房主的面板沒有被打開");
    const guestQ = () => m.session.forPlayer(1, () => m.session.run.equipment.slots.q.level ?? 1), hostQ = () => m.session.forPlayer(0, () => m.session.run.equipment.slots.q.level ?? 1);
    const before = [hostQ(), guestQ()];
    m.client.act("edit", { type: "upgrade", target: { kind: "skill", slot: "q" } });
    m.run(60, { hostCmd: idle, clientCmd: idle });
    t.eq([hostQ(), guestQ()], [before[0], before[1] + 1], "升的是客端自己的 Q");
    t.eq(m.frame.world.loot.equipment.slots.q.level, before[1] + 1, "客端看到自己的配裝升級了");
    t.ok(!shrine.used && m.frame.world.loot.ui.near?.kind !== "shrine", "房主還沒用：不爆發；客端用過了，不再提示");
    t.ok(m.session.forPlayer(0, () => m.session.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } })).ok);
    m.run(10, { hostCmd: idle, clientCmd: idle });
    t.ok(shrine.used, "兩人都用過＝爆發");
  },

  "觀看世界裡的實體：同一個 id 一直是同一個物件（特效抓著它跟隨），內容會更新；消失的實體不留在清單裡"(t) {
    const m = match({ net: { latency: 30 } }).run(200);
    const view = m.frame.world;
    const hero = view.hero, other = view.heroes[0];
    const foe = view.entities.find((e) => e.type === "enemy");
    const pos = [other.x, other.y];
    m.run(240);
    t.ok(view.hero === hero && view.heroes[0] === other, "英雄物件沒換");
    t.ok(view.entities.includes(hero) && view.entities.includes(other), "還在 world.entities 裡（投射物本體的檢查方式）");
    t.ok(other.x !== pos[0] || other.y !== pos[1], "內容有更新（房主的英雄移動了）");
    if (foe && view.entities.some((e) => e.id === foe.id)) t.ok(view.entities.find((e) => e.id === foe.id) === foe, "敵人物件也沒換");
    const ids = new Set(m.session.world.entities.map((e) => e.id));
    t.ok(view.entities.every((e) => ids.has(e.id) || !e.alive), "沒有殘留房主已經清掉的實體");
  },

  "聊天：客端說話 → 房主與客端都收到（帶暱稱）；太長會截斷、空白不送"(t) {
    const m = match({ net: { latency: 40 } }).run(60, { hostCmd: idle, clientCmd: idle });
    m.client.say("  大家好  ");
    m.client.say("   ");
    m.host.say("x".repeat(500));
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const hostGot = m.host.takeChat(), clientGot = m.client.takeChat();
    t.eq(hostGot.map((c) => [c.seat, c.text.length]).sort(), [[0, 120], [1, 3]].sort(), "房主收到兩則（空白那則沒送、長的截到 120 字）");
    t.eq(clientGot.length, 2, "客端也收到兩則（包含自己說的）");
    t.ok(clientGot.some((c) => c.seat === 1 && c.text === "大家好"));
    t.eq(m.host.takeChat().length, 0, "取走之後就清空");
  },

  "掉線：5 秒沒消息＝失聯（英雄留在場上不動、算 0 人、聊天有系統訊息）；回來就恢復"(t) {
    const m = match({ net: { latency: 30 } }).run(120, { hostCmd: idle, clientCmd: { ...idle, mx: 1 } });
    const hero = () => m.session.world.heroes[1];
    m.host.takeChat();
    m.offline = true;
    m.run(60 * 6, { hostCmd: idle });
    t.ok(hero().away && !hero().left, "失聯");
    const x = hero().x;
    m.run(60, { hostCmd: idle });
    t.eq(hero().x, x, "失聯的英雄不再照最後的輸入一直走");
    t.ok(m.host.takeChat().some((c) => c.system === "away" && c.seat === 1), "系統訊息：失聯");
    m.offline = false;
    m.run(60, { hostCmd: idle, clientCmd: idle });
    t.ok(!hero().away, "回來了");
    t.ok(m.host.takeChat().some((c) => c.system === "back"), "系統訊息：回來");
  },

  "重連：用同一個玩家 id 從新的連線報到 → 坐回原座位、拿到完整狀態、輸入照常被接受"(t) {
    const m = match({ net: { latency: 30 } }).run(120, { hostCmd: idle, clientCmd: idle });
    const hp = m.session.world.heroes[1].hp = 77;
    m.offline = true;
    m.run(60 * 8, { hostCmd: idle });
    const again = createClient({ transport: m.hub.endpoint("guest-new"), hostId: "host", content, refs, name: "朋友", playerId: "guest" });
    again.hello();
    m.client = again; m.offline = false; m.frame = null;
    for (let i = 0; i < 30; i++) { m.host.tick(idle); m.hub.advance(TICK); m.frame = again.frame(m.hub.now) ?? m.frame; }
    t.ok(again.ready && again.seat === 1, "坐回第 2 位");
    t.ok(!m.session.world.heroes[1].away && m.session.world.heroes[1].hp === hp, "不再失聯、生命沒有回滿");
    const x = m.session.world.heroes[1].x;
    m.run(60, { hostCmd: idle, clientCmd: { ...idle, mx: 1, ax: 99 } });
    t.ok(m.session.world.heroes[1].x > x + 0.5, "新連線的輸入有被接受（序號從頭來）");
    const stranger = createClient({ transport: m.hub.endpoint("who"), hostId: "host", content, refs, playerId: "nobody" });
    stranger.hello();
    for (let i = 0; i < 20; i++) { m.host.tick(idle); m.hub.advance(TICK); stranger.frame(m.hub.now); }
    t.ok(stranger.denied && !stranger.ready, "不是這一局的人進不來");
  },

  "保留期過了（60 秒）＝離開這一局：英雄移出、人數係數不算他、再報到也回不來"(t) {
    const m = match({ net: { latency: 30 } }).run(120, { hostCmd: idle, clientCmd: idle });
    m.offline = true;
    for (let i = 0; i < 60 * 62; i++) { m.host.tick(idle); m.hub.advance(TICK); }
    const hero = m.session.world.heroes[1];
    t.ok(hero.left && !isActiveHero(hero), "離開了");
    t.eq(coopFactor(m.session.world), 0, "剩一個人：F＝0");
    t.ok(!m.session.world.flags.heroDead, "房主還在，不算失敗");
    const again = createClient({ transport: m.hub.endpoint("late"), hostId: "host", content, refs, playerId: "guest" });
    again.hello();
    for (let i = 0; i < 20; i++) { m.host.tick(idle); m.hub.advance(TICK); again.frame(m.hub.now); }
    t.ok(again.denied, "保留期過了就不能再回來");
  },

  "預測閃避：按下閃避的那一刻本機就開始衝刺（不等房主），也先播閃避事件；房主的閃避事件到了不重播；最後位置對得上"(t) {
    const m = match({ net: { latency: 100 } }).run(120, { hostCmd: idle, clientCmd: idle });
    const view = m.frame.world, real = () => m.session.world.heroes[1];
    const aim = { ...idle, ax: real().x + 5, ay: real().y };
    let localDodge = 0;
    const watch = (x) => { for (const ev of x.frame.events) if (ev.kind === "dodge" && ev.heroId === view.hero.id) localDodge++; };
    const x0 = view.hero.x;
    m.run(1, { hostCmd: idle, clientCmd: { ...aim, dodge: true }, until: watch });
    t.eq(localDodge, 1, "按下的那一幀就有閃避事件（本機先播）");
    m.run(5, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.ok(view.hero.x > x0 + 0.8, `本機已經往前衝了（${(view.hero.x - x0).toFixed(2)} 格），這時房主還沒收到`);
    t.ok(Math.abs(real().x - x0) < 0.05, "房主那邊還沒動（延遲 100ms）");
    t.eq(view.hero.action?.kind, "dash", "姿勢是衝刺");
    m.run(90, { hostCmd: idle, clientCmd: aim, until: (x) => { watch(x); } });
    t.eq(localDodge, 1, "房主的閃避事件到了：沒有播第二次");
    t.ok(Math.abs(view.hero.x - real().x) < 0.2 && real().x > x0 + 3, `最後位置跟房主對得上（房主衝了 ${(real().x - x0).toFixed(2)} 格）`);
  },

  "預測攻擊起手：按下攻擊本機就先擺出攻擊姿勢；房主確認後換成房主的動作"(t) {
    const m = match({ net: { latency: 100 } }).run(120, { hostCmd: idle, clientCmd: idle });
    const view = m.frame.world;
    const aim = { ...idle, ax: view.hero.x + 4, ay: view.hero.y, attack: true };
    m.run(2, { hostCmd: idle, clientCmd: aim });
    t.ok(["swing", "shoot"].includes(view.hero.action?.kind) && view.hero.action.predicted, "本機先擺出攻擊姿勢");
    t.ok(!m.session.world.heroes[1].action, "房主還沒收到");
    m.run(60, { hostCmd: idle, clientCmd: { ...aim, attack: false } });
    t.ok(!view.hero.action?.predicted, "之後以房主的動作為準");
  },

  "大訊息切段：進房的完整狀態切成每段 4000 字以內，組回來一模一樣；小訊息一段；每一段包成 JSON 都遠小於 16 KB"(t) {
    const m = match().run(60);
    const big = { t: "room", state: captureState(m.session.world, refs), text: "中文內容".repeat(300) };
    const parts = splitMessage(big, 7);
    t.ok(parts.length > 3, `切成 ${parts.length} 段`);
    t.ok(parts.every((p) => p.t.length <= CHUNK_CHARS && new TextEncoder().encode(JSON.stringify(p)).length < 15000), "每一段都夠小");
    const asm = createAssembler();
    let out;
    for (const p of wire(parts)) out = asm.add(p) ?? out;
    t.ok(deepEq(out, wire(big)), "組回來一樣");
    t.eq(splitMessage({ t: "in", list: [] }, 8).length, 1);
    t.eq(createAssembler().add(splitMessage({ a: 1 }, 9)[0]), { a: 1 });
  },

  "狀態裡有循環參照（例：技能狀態存了英雄物件）：房主照常跑、自己的事件不掉、客端照樣收到更新"(t) {
    // 2026-12-02 的 bug：這種欄位讓打包狀態無限遞迴 → 房主每個 tick 丟錯 → 房主的畫面掉一半事件（預警留在地上）、客端收不到狀態
    const m = match({ net: { latency: 40 } });
    m.run(60);
    const w = m.session.world, hero = w.heroes[0];
    hero.skills.q.state.selfRef = hero;
    const tick0 = m.frame.world.tick, snaps0 = m.client.stats.snaps;
    let hostEvents = 0;
    m.run(120, { until: () => { hostEvents += m.host.takeEvents().length; return false; } });
    t.ok(m.session.world === w && w.tick >= 180, "房主沒有因此停下來");
    t.ok(hostEvents > 0, `房主自己的事件照樣拿得到（${hostEvents} 筆）`);
    t.ok(m.client.stats.snaps - snaps0 > 50 && m.frame.world.tick > tick0 + 100, "客端照樣收到更新");
    t.ok(!("selfRef" in m.frame.world.heroes[0].skills.q.state), "循環的欄位沒有送過去");
  },

  "清醒夢「魚鱗」：每位玩家被扣掉的最大生命會同步到客端（血條的灰色段靠它）"(t) {
    const m = match({ net: { latency: 40 } });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const w = m.session.world;
    w.lucidFx = { ...(w.lucidFx ?? {}), fishScales: { normalRatio: 0.3, bossRatio: 0.4, meleeMultiplier: 0.7, amount: 30, more: [0, 55] } };
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const view = m.frame.world;
    t.eq([fishScalesOf(view, view.heroes[0]), fishScalesOf(view, view.heroes[1])], [30, 55], "客端算出來的魚鱗量＝房主的（第一位 30、第二位 55）");
  },

  "小頭目的特技（血棘）：客端看得到牠帶的特技、收到蓄力與預警移動的事件，追人的主刺在客端的位置跟房主一樣"(t) {
    const m = match({ net: { latency: 40 } });
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const w = m.session.world;
    w.devGod = true;
    m.session.forPlayer(0, () => m.session.dev({ type: "clear" }));
    m.run(30, { hostCmd: idle, clientCmd: idle });
    const r = m.session.forPlayer(0, () => m.session.dev({ type: "miniboss", effect: "blood_thorn" }));
    t.ok(r.ok && r.effect === "blood_thorn", "房主放了一隻血棘小頭目");
    const boss = w.entities.find((e) => e.mbEffect);
    const seen = [];
    m.run(60 * 5, { hostCmd: idle, clientCmd: idle, until: (mm) => { seen.push(...mm.frame.events); return false; } });
    const kinds = new Set(seen.map((ev) => ev.kind));
    for (const k of ["miniboss.spawn", "miniboss.cast", "telegraph", "telegraph.move"]) t.ok(kinds.has(k), `客端收到 ${k}`);
    t.eq(seen.find((ev) => ev.kind === "miniboss.spawn").effect, "blood_thorn", "橫幅知道是哪個特技");
    const mine = m.frame.world.entities.find((e) => e.id === boss.id);
    t.eq(mine?.mbEffect?.id, "blood_thorn", "客端的小頭目帶著特技（頭上的名稱靠它）");
    // 主刺還在追人的時候：房主那邊的位置＝客端最後收到的「預警移動」
    const thorns = w.entities.filter((e) => e.alive && e.type === "area" && e.sourceId === boss.id && e.shape.r === 2);
    t.ok(thorns.length >= 2, `主刺還在（${thorns.length} 根）`);
    for (const th of thorns) {
      const last = seen.filter((ev) => ev.kind === "telegraph.move" && ev.areaId === th.id).at(-1);
      t.ok(last && Math.hypot(last.x - th.shape.x, last.y - th.shape.y) < 1, "客端的預警跟著主刺移動（差距不到 1 格＝延遲的那幾個 tick）");
      const view = m.frame.world.entities.find((e) => e.id === th.id);
      t.ok(view && Math.hypot(view.shape.x - th.shape.x, view.shape.y - th.shape.y) < 1, "客端狀態裡主刺的位置也跟著");
    }
  },
};
