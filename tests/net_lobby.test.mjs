// 多人大廳的連線邏輯（src/net/lobby.js）：入座、暱稱、選角、準備、房主的設定、開始、滿了、版本不同、離開。
// 用假網路（src/net/transport_memory.js）；最後一項把大廳接到真的房主端／客端，確認開始之後直接進遊戲。

import { createHub } from "../src/net/transport_memory.js";
import { createHostLobby, createClientLobby } from "../src/net/lobby.js";
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { contentRefs } from "../src/net/snapshot.js";
import { createHost } from "../src/net/host.js";
import { createClient } from "../src/net/client.js";
import { chooseNextNode } from "../src/bot/route.js";
import { startPlayers } from "../src/net/mp_boot.js";

function room(guests = ["g1"]) {
  const hub = createHub({ latency: 20 });
  const host = createHostLobby({ transport: hub.endpoint("host"), me: { id: "p-host", name: "房主" } });
  const clients = guests.map((g) => { const transport = hub.endpoint(g); return { transport, lobby: createClientLobby({ transport, hostId: "host", me: { id: `p-${g}`, name: `朋友${g}` } }) }; });
  const settle = () => { for (let i = 0; i < 12; i++) hub.advance(20); }; // 一來一回要好幾趟
  return { hub, host, clients, settle };
}
const pick = (heroId) => ({ heroId, picks: {}, stars: [], dejavu: null });

export default {
  "入座：客端加入後大家看到同一份座位表；暱稱、房主標記、自己是第幾位"(t) {
    const r = room(["g1", "g2"]);
    r.clients.forEach((c) => c.lobby.join());
    r.settle();
    t.eq(r.host.seats.map((s) => [s.name, s.host]), [["房主", true], ["朋友g1", false], ["朋友g2", false]]);
    t.eq(r.clients.map((c) => c.lobby.you), [1, 2]);
    t.eq(r.clients[0].lobby.seats, r.host.seats, "客端看到的跟房主一樣");
  },

  "選角與準備：全員選好且其他人都準備了房主才能開始；改角色或房主改設定 → 準備清掉"(t) {
    const r = room();
    const c = r.clients[0].lobby;
    c.join(); r.settle();
    t.ok(!r.host.canStart(), "還沒選角");
    r.host.setPick(pick("hero.verdedge"));
    c.setPick(pick("hero.flinttrail")); r.settle();
    t.ok(!r.host.canStart(), "客端還沒準備");
    c.setReady(true); r.settle();
    t.ok(r.host.canStart() && r.host.seats[1].ready && r.host.seats[1].heroId === "hero.flinttrail");
    c.setPick(pick("hero.rimeforge")); r.settle();
    t.ok(!r.host.canStart() && !r.host.seats[1].ready, "換角色＝要重新準備");
    c.setReady(true); r.settle();
    r.host.setSettings({ difficulty: "hard" }); r.settle();
    t.ok(!r.host.canStart() && !c.ready && c.settings.difficulty === "hard", "房主改難度＝大家要重新準備，客端看得到設定");
    t.ok(!createHostLobby({ transport: createHub().endpoint("solo"), me: { id: "x", name: "一個人" } }).canStart(), "只有一個人不能開多人");
  },

  "全隊的設定只有房主能決定：客端看到房主選的難度、靈薄獄、清醒夢、幻膚、種子；客端沒有改設定的入口；靈薄獄開局時客端的既視感被拿掉"(t) {
    const r = room();
    const c = r.clients[0].lobby;
    c.join(); r.host.setPick(pick("hero.verdedge")); c.setPick({ ...pick("hero.flinttrail"), dejavu: "skill.frost_fan" }); c.setReady(true); r.settle();
    const settings = { difficulty: "hard", limbo: 2, lucid: ["lucid.a", "lucid.b"], mirageSkin: true, seed: 4242 };
    r.host.setSettings(settings); r.settle();
    t.eq(c.settings, settings, "客端拿到房主完整的設定（清醒夢是清單，不只是數量）");
    t.ok(!c.ready && !r.host.canStart(), "設定變了＝重新準備");
    t.ok(typeof c.setSettings !== "function", "客端的大廳沒有改設定的方法");
    r.clients[0].transport.send("host", { t: "lobby.settings", settings: { difficulty: "easy" } }); r.settle(); // 就算客端亂送，房主也不認
    t.eq(r.host.settings, settings, "房主不接受客端送來的設定");
    c.setReady(true); r.settle();
    const seats = r.host.start();
    const limboPlayers = startPlayers(seats, { heroId: "hero.verdedge", picks: {}, stars: [], dejavu: "skill.whirl_blade", limbo: 2 });
    t.eq(limboPlayers.map((p) => p.dejavu), [null, null], "靈薄獄：誰都不能帶既視感");
    const normalPlayers = startPlayers(seats, { heroId: "hero.verdedge", picks: {}, stars: [], dejavu: "skill.whirl_blade", limbo: 0 });
    t.eq(normalPlayers.map((p) => [p.heroId, p.dejavu]), [["hero.verdedge", "skill.whirl_blade"], ["hero.flinttrail", "skill.frost_fan"]], "一般：每個人帶自己的既視感、角色");
  },

  "電腦隊友：房主在空位加電腦（永遠準備好）→ 一個人也能開始；可以換角色、移除；客端看得到；房主改設定不會清掉電腦的準備；開始時交出電腦的座位"(t) {
    const solo = createHostLobby({ transport: createHub().endpoint("host"), me: { id: "p-host", name: "房主" } });
    solo.setPick(pick("hero.verdedge"));
    t.ok(!solo.canStart(), "只有自己：不能開始");
    t.ok(solo.addBot("hero.flinttrail", "電腦 1") && solo.addBot("hero.rimeforge", "電腦 2"), "加兩位電腦隊友");
    t.eq(solo.seats.map((x) => [x.name, x.bot, x.ready, x.heroId]), [["房主", false, true, "hero.verdedge"], ["電腦 1", true, true, "hero.flinttrail"], ["電腦 2", true, true, "hero.rimeforge"]]);
    t.ok(solo.canStart(), "一位真人＋電腦：可以開始");
    t.ok(solo.setBotHero(1, "hero.rivetshade") && solo.seats[1].heroId === "hero.rivetshade", "電腦換角色");
    t.ok(!solo.setBotHero(0, "hero.rivetshade") && !solo.removeBot(0), "真人的座位不能這樣改");
    t.ok(solo.removeBot(1) && solo.seats.length === 2 && solo.seats[1].name === "電腦 2", "移除一位：後面的往前補");
    solo.setSettings({ difficulty: "hard" });
    t.ok(solo.canStart(), "房主改設定：電腦還是準備好的");
    const players = solo.start();
    t.eq(players.map((p) => [p.id, !!p.bot, p.heroId]), [["p-host", false, "hero.verdedge"], ["bot-2", true, "hero.rimeforge"]], "開始：交出電腦的座位（bot）");
    // 有朋友在的房間：電腦佔一個位子，朋友看得到；滿四個之後不能再加
    const r = room(["g1"]);
    r.clients[0].lobby.join(); r.settle();
    t.ok(r.host.addBot("hero.rimeforge", "電腦 1")); r.settle();
    t.eq(r.clients[0].lobby.seats.map((x) => x.bot), [false, false, true], "客端看得到電腦隊友");
    t.ok(r.host.addBot("hero.rimeforge", "電腦 2") && !r.host.addBot("hero.rimeforge", "電腦 3"), "最多四個座位");
    r.host.setPick(pick("hero.verdedge")); r.clients[0].lobby.setPick(pick("hero.flinttrail")); r.clients[0].lobby.setReady(true); r.settle();
    t.ok(r.host.canStart(), "真人都準備了就能開始（電腦不用等）");
    // 續玩：存檔裡的電腦隊友自動回來
    const again = createHostLobby({ transport: createHub().endpoint("host"), me: { id: "p-host", name: "房主" }, resume: [{ id: "p-host", name: "房主", heroId: "hero.verdedge" }, { id: "bot-1", name: "電腦 1", heroId: "hero.rimeforge" }] });
    t.ok(again.canStart() && again.seats[1].bot && !again.seats[1].absent, "續玩：電腦隊友直接在座位上");
    t.eq(again.start().map((p) => !!p.bot), [false, true]);
  },

  "可以選同一個角色；滿四人之後第五個被拒絕；版本不同被拒絕；離開後座位空出來"(t) {
    const r = room(["g1", "g2", "g3", "g4"]);
    r.clients.forEach((c) => { c.lobby.join(); c.lobby.setPick(pick("hero.verdedge")); });
    r.settle();
    t.eq(r.host.seats.length, 4);
    t.eq(r.clients[3].lobby.denied, "full", "第五位：滿了");
    t.eq(r.host.seats.filter((s) => s.heroId === "hero.verdedge").length, 3, "同角色可以");
    r.clients[0].lobby.leave(); r.settle();
    t.eq(r.host.seats.length, 3, "離開後空出座位");
    const old = r.hub.endpoint("old");
    let reply = null; old.onMessage = (from, msg) => { reply = msg; };
    old.send("host", { t: "lobby.join", name: "舊版", playerId: "p-old", v: 0 }); r.settle();
    t.eq(reply?.reason, "version");
  },

  "開始：房主拿到照座位順序的玩家資料；客端收到開始；之後同一條連線直接進遊戲（房主端＋客端）"(t) {
    const content = createContent(), refs = contentRefs(content);
    const r = room();
    const c = r.clients[0];
    c.lobby.join(); r.settle();
    r.host.setPick(pick("hero.verdedge"));
    c.lobby.setPick(pick("hero.flinttrail")); c.lobby.setReady(true); r.settle();
    const players = r.host.start(); r.settle();
    t.eq(players.map((p) => [p.id, p.heroId, p.peer]), [["p-host", "hero.verdedge", null], ["p-g1", "hero.flinttrail", "g1"]]);
    t.ok(c.lobby.started, "客端知道開始了");
    // 接到遊戲：房主開多人局、照座位把連線入座；客端報到
    const session = createSession({ content, storage: createMemoryStorage(), coop: true });
    const hostTransport = r.hub.endpoint("host"); // 同一個端點名稱＝同一條連線
    const host = createHost({ session, transport: hostTransport, refs, maxSeats: players.length });
    players.forEach((p) => { if (p.peer !== null) host.assign(p.peer); });
    session.newCoopRun({ seed: 5, players });
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const client = createClient({ transport: c.transport, hostId: "host", content, refs, name: "朋友g1", playerId: "p-g1" });
    client.hello();
    for (let i = 0; i < 60; i++) { host.tick(null); r.hub.advance(1000 / 60); client.frame(r.hub.now); }
    t.ok(client.ready && client.seat === 1, "客端進到房間、坐第 2 位");
    const stranger = r.hub.endpoint("late");
    let said = null; stranger.onMessage = (from, msg) => { said = msg; };
    stranger.send("host", { t: "hello", v: 1 }); r.settle();
    t.eq(said?.t, "full", "開始之後陌生人進不來");
  },

  "續玩的大廳：座位照存檔排好；只有原本的隊友（同一個玩家 id）能坐回去、角色不能換；陌生人被拒絕；沒來的人出發時排除"(t) {
    const hub = createHub({ latency: 20 });
    const settle = () => { for (let i = 0; i < 12; i++) hub.advance(20); };
    const saved = [{ id: "p-host", name: "房主", heroId: "hero.verdedge" }, { id: "p-a", name: "阿甲", heroId: "hero.flinttrail" }, { id: "p-b", name: "阿乙", heroId: "hero.rimeforge" }];
    const host = createHostLobby({ transport: hub.endpoint("host"), me: { id: "p-host", name: "房主" }, resume: saved });
    t.eq(host.seats.map((s) => [s.heroId, s.absent]), [["hero.verdedge", false], ["hero.flinttrail", true], ["hero.rimeforge", true]]);
    const a = createClientLobby({ transport: hub.endpoint("a"), hostId: "host", me: { id: "p-a", name: "阿甲" } });
    const x = createClientLobby({ transport: hub.endpoint("x"), hostId: "host", me: { id: "p-x", name: "路人" } });
    a.join(); x.join(); settle();
    t.eq(x.denied, "notInRun", "不是這一局的人");
    t.ok(a.you === 1 && !host.seats[1].absent, "原本的隊友坐回第 2 位");
    a.setPick({ heroId: "hero.cinderloom" }); a.setReady(true); settle();
    t.eq(host.seats[1].heroId, "hero.flinttrail", "角色照存檔，不能換");
    t.ok(host.canStart(), "到場的人都準備了就能走");
    t.eq(host.start().map((p) => p.id), ["p-host", "p-a"], "沒來的第三位被排除");
  },
};
