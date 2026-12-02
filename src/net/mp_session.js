// 多人時給主程式與介面用的「session 替身」：主程式（src/main.js）與介面原本只認單人的 session，
// 這裡包一層，讓它們用同樣的方式跟多人打交道。
//   hostFacade   房主：背後是真的多人 session。介面看到的 run＝房主自己那一份；操作都以房主的座位執行；step＝推進全隊的模擬。
//   clientFacade 客端：沒有 session。world＝觀看世界；step＝把輸入送給房主；配裝、金幣從房主送來的資料讀。
// 兩者都有 takeEvents()（這段時間該播的事件）與 local(world, fn)（以自己的英雄為焦點執行 fn，畫面與介面讀 world.hero 用）。
// 呼叫者：src/net/mp_boot.js。

import { playerRun } from "../run/players.js";
import { withHero, heroById } from "../sim/heroes.js";
import { knockOut, reviveHero } from "../sim/knockout.js";

/** 把事件依「是哪位英雄的」切成連續的幾段（沒標的算自己的）：畫面處理每一段時把 world.hero 對準那位英雄。 */
function eventRuns(events, localId) {
  const runs = [];
  for (const ev of events) {
    const id = ev.heroId ?? localId;
    if (runs.length && runs[runs.length - 1].heroId === id) runs[runs.length - 1].events.push(ev);
    else runs.push({ heroId: id, events: [ev] });
  }
  return runs;
}

/** meta＝{ room（房間碼）, net()（傳輸狀態 { status, error }）, rate()（房主每秒實際推進幾次模擬；還沒有＝null）}。 */
export function hostFacade(session, host, seat = 0, meta = {}) {
  const asMe = (name) => (...args) => session.forPlayer(seat, () => session[name](...args));
  return {
    isMultiplayer: true, role: "host", seat, host,
    /** 給多人 HUD（src/ui/hud_coop.js）。 */
    coopInfo: () => ({ role: "host", room: meta.room ?? "", seat, net: meta.net?.() ?? null, rate: meta.rate?.() ?? null, status: "room", travel: session.travelInfo?.() ?? null }),
    get view() { return session.view; },
    get world() { return session.world; },
    get run() { return session.run ? playerRun(session.run, seat) : null; },
    get log() { return session.log; },
    get requestEdit() { return session.requestEdit; },
    set requestEdit(v) { session.requestEdit = v; },
    /** 請打開地圖選全隊的下一個房間（自己在出口按了 F）；選好後呼叫 proposeNode。 */
    get requestMap() { return session.forPlayer(seat, () => session.requestMap); },
    set requestMap(v) { session.forPlayer(seat, () => { session.requestMap = v; }); },
    proposeNode: asMe("proposeNode"),
    hasContinue: () => false,
    /** 聊天：send(文字)、take()＝取走新訊息 [{ seat, name, text }｜{ seat, name, system }]。 */
    chat: { send: (text) => host.say(text), take: () => host.takeChat() },
    step(command) { host.tick(command); },
    takeEvents: () => host.takeEvents(),
    chooseNode: (index, opts) => session.chooseNode(index, opts),
    edit: asMe("edit"), dev: asMe("dev"), nearby: asMe("nearby"), nearWell: asMe("nearWell"), editShrine: asMe("editShrine"),
    exitConfirming: asMe("exitConfirming"), loopExit: asMe("loopExit"),
    restartRoom: () => false, continueRun: () => ({ ok: false, error: "multiplayer" }),
    /** 測試控制台的多人指令（src/ui/dev_console.js）。 */
    debug: {
      role: "host", controls: meta.controls ?? null,
      status: () => ({ role: "host", room: meta.room, rate: meta.rate?.() ?? null, epoch: host.epoch, seats: host.seatInfo(), tick: session.world?.tick ?? null }),
      silenceSeat: (i, seconds) => host.silenceSeat(i, seconds),
      /** 給（收回）第 i 個座位測試指令的權限；第 i 個座位改由電腦代打（交還）。 */
      op: (i, on) => host.setOp(i, on),
      bot: (i, on) => host.setBot(i, on),
      /** 讓第 i 位的英雄倒地／救起（測試倒地、遺魂、復活）。 */
      down(i) { const w = session.world, h = w?.heroes[i]; if (!h || h.knockedOut) return false; knockOut(w, h, null); return true; },
      revive(i) { const w = session.world, h = w?.heroes[i]; return !!h && reviveHero(w, h, 1); },
    },
    local: (world, fn) => (world?.heroes?.length > 1 && world.heroes[seat] ? withHero(world, world.heroes[seat], fn) : fn()),
    /** 畫面處理事件：每一段以「那位英雄」為焦點（隊友的招式特效才會跟著隊友）。draw(events, who) 由主程式給；who＝{ localId, mate }：這一段是不是隊友的（隊友造成的鏡頭震動要調輕，src/render/renderer.js feedbackScale）。 */
    drawEvents(world, events, draw) {
      const localId = world?.heroes?.[seat]?.id;
      for (const run of eventRuns(events, localId)) withHero(world, heroById(world, run.heroId) ?? world.heroes[seat], () => draw(run.events, { localId, mate: run.heroId !== localId }));
    },
    /** 只跟自己有關的事件（HUD 的技能閃光等不要被隊友的事件觸發）。 */
    ownEvents: (world, events) => { const id = world?.heroes?.[seat]?.id; return events.filter((ev) => ev.heroId === undefined || ev.heroId === id); },
  };
}

const NO_EQUIPMENT = { slots: {}, gems: { q: [null, null, null], w: [null, null, null], e: [null, null, null], r: [null, null, null] } };

export function clientFacade(client, meta = {}) {
  let frame = null, events = [], editReq = null, mapReq = null; // editReq／mapReq：房主上次送來的「請打開編輯面板／地圖」次數
  return {
    isMultiplayer: true, role: "client", client,
    get seat() { return client.seat; },
    /** "room"；房主不在房間裡時跟著房主的畫面（"map"｜"results"）；還沒連上＝"waiting"。 */
    get view() { const v = frame ? "room" : client.idleView ?? "waiting"; return v === "room" && !frame ? "waiting" : v; }, // 沒有房間資料就不算在房間裡
    get world() { return frame?.world ?? null; },
    /** 介面要的一局資料（自己這一份）：房主進房／回地圖時送來的，加上房間裡即時的配裝、手上物品、金幣夢塵。 */
    get run() {
      const base = client.run, loot = frame?.world.loot;
      if (!loot) return base;
      return { ...(base ?? {}), phase: "room", equipment: loot.equipment ?? base?.equipment ?? NO_EQUIPMENT, held: loot.held ?? null, gold: loot.gold ?? 0, dust: loot.dust ?? 0, platinum: loot.platinum ?? 0 };
    },
    coopInfo: () => ({ role: "client", room: meta.room ?? "", seat: client.seat, net: meta.net?.() ?? null, rate: null, status: client.status, travel: frame?.world.loot?.ui?.travel ?? null, silentMs: client.silentMs, denied: client.denied }),
    log: [],
    requestEdit: false,
    requestMap: false, // 房主請我打開地圖選下一個房間（在出口按了 F）
    /** 在出口選好了下一個房間：送給房主提案。 */
    proposeNode(index) { client.act("travel", { node: index }); return { ok: true, pending: true }; },
    chat: { send: (text) => client.say(text), take: () => client.takeChat() },
    hasContinue: () => false,
    /** 每幀呼叫：收新狀態、更新觀看世界。 */
    update(now) {
      const f = client.frame(now);
      if (f) { frame = f; events.push(...f.events); } else if (!client.ready) frame = null;
      // 房主請這位玩家打開編輯面板（首領之魂）：次數變多＝新的請求（第一次看到的數字只當基準，重連不會誤開）
      const req = frame?.world.loot?.ui?.editReq;
      if (req !== undefined) { if (editReq !== null && req > editReq) this.requestEdit = true; editReq = req; }
      const mreq = frame?.world.loot?.ui?.mapReq;
      if (mreq !== undefined) { if (mapReq !== null && mreq > mapReq) this.requestMap = true; mapReq = mreq; }
    },
    step(command) { client.sendInput(command); },
    takeEvents() { const out = events; events = []; return out; },
    // 介面提示：房主算好放在自己那份戰利品資料裡（host.js refreshUiHints）
    nearby: () => frame?.world.loot?.ui?.near ?? null, nearWell: () => !!frame?.world.loot?.ui?.well, editShrine: () => frame?.world.loot?.ui?.editShrine ?? null,
    exitConfirming: () => !!frame?.world.loot?.ui?.exitConfirming, loopExit: () => !!frame?.world.loot?.ui?.loopExit,
    /** 編輯面板的操作：送給房主執行。先回「成功」讓面板繼續，真正的結果會出現在房主之後送來的配裝裡（被拒絕就什麼都不會變）。 */
    edit(op) { client.act("edit", op); return { ok: true, pending: true }; },
    /** 測試指令：房主給過權限（控制台 op <座位>）才能用——送給房主執行，結果之後反映在狀態裡。 */
    dev(op) {
      if (!frame?.world.loot?.ui?.op) return { ok: false, reason: "只有房主能用測試指令（請房主在控制台輸入：op 你的座位編號）" };
      client.act("dev", op);
      return { ok: true, pending: true };
    },
    chooseNode() {}, // 房主不在房間裡時的地圖：只有房主能選
    restartRoom: () => false, continueRun: () => ({ ok: false, error: "multiplayer" }),
    debug: {
      role: "client", controls: meta.controls ?? null,
      status: () => ({ role: "client", room: meta.room, seat: client.seat, status: client.status, silentMs: Math.round(client.silentMs), epoch: client.epoch, stats: client.stats, unacked: client.pending, net: client.net }),
    },
    local: (world, fn) => fn(), // 觀看世界的 world.hero 本來就是自己的英雄
    drawEvents(world, events, draw) {
      if (!world) return;
      const localId = world.heroes[client.seat]?.id;
      for (const run of eventRuns(events, localId)) {
        world.focusHero = run.heroId === localId ? null : world.heroes.find((h) => h.id === run.heroId) ?? null;
        try { draw(run.events, { localId, mate: run.heroId !== localId }); } finally { world.focusHero = null; }
      }
    },
    ownEvents: (world, events) => { const id = world.heroes[client.seat]?.id; return events.filter((ev) => ev.heroId === undefined || ev.heroId === id); },
  };
}
