// HD-2D 的房間物件與特殊記號（issue #38）：房門、出口、傳送祭壇、祭壇、礦石、商人與攤位（裝飾營火）、房間修飾器的道具；
// 幻膚、獵人、小頭目、靈薄獄、詛咒心錨的記號。驗的是對外行為（經過真的新畫面＋假的後端 → 場景描述）：
//   1. 每一種東西都變成立牌（貼圖集的格，格是真的畫出來的）或地面記號／覆蓋層記號，沒有東西留在圓點替身；
//   2. 互動提示（腳下光圈、頭上小菱形）對上物件的立牌；
//   3. 房門關上／打開、出口開啟、傳送祭壇的畫面跟著模擬的狀態變。
// 房間一律從 tests/arena.mjs 搭（商人房 runRoom＝從真的一局走進去；幻膚／獵人 markedRoom）；施工筆記 docs/hd2d/S10_ROOM_OBJECTS.md。

import { DT, drainEvents, addEntity } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView, DOOR_RUNE_SPACING } from "../src/render/hd2d/view.js";
import { PX } from "../src/render/ground.js";
import { SPAWN_KINDS } from "../src/run/dev_tools.js";
import { interactables, stones } from "../src/render/interact_marks.js";
import { sharedContent, runRoom, markedRoom, emptyRoom, advance, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { forceClearRoom } from "../src/sim/encounter.js";
import { pointsAlong, ROOM_FX_NAMES, createRoomFx } from "../src/render/room_fx.js";
import { loadFxModule } from "../src/render/pixelfx_cores.js";
import { loadFxModules } from "../tools/fx_compare/recorder.mjs";
import { curseAnchors } from "../src/sim/curses.js";

const content = sharedContent();
const modules = await loadFxModules(content); // 特效模組（房門、出口、營火、祭壇光柱是 pixelfx：新畫面的特效層要真的載好才播得出來）
for (const n of ROOM_FX_NAMES) if (!modules.has(n)) modules.set(n, await loadFxModule(n)); // 房門特效：瀏覽器裡是 room_fx.js 自己 preload（不在共用的預載名單）

/** 新畫面接上 world；frame() 畫一幀回傳場景描述（step＝true 時模擬先走一步）。 */
function stage(world, { fx = false } = {}) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  const backend = fakeBackend();
  const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend, ...(fx ? { fxModules: modules } : {}) });
  view.setWorld(world);
  const frame = ({ step = false, input = idle() } = {}) => {
    if (step) advance(world, 1, input);
    view.tickCamera(world); view.handleEvents(drainEvents(world), world); view.render(world, DT, "game");
    return backend.last;
  };
  return { view, backend, frame, done: () => fake.restore() };
}
const cards = (desc, kind) => desc.billboards.filter((b) => b.kind === kind);
const at = (b, x, y, eps = 1e-6) => Math.abs(b.foot.x - x) <= eps && Math.abs(b.foot.y - y) <= eps;
/** 格是真的畫出來的：貼圖集那一格有不透明的像素。 */
function painted(atlas, key) {
  const c = atlas.peek(key), page = atlas.pages[c.page];
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (page.words[(c.y + y) * page.size + c.x + x] >>> 24) return true;
  return false;
}

/** 戰鬥房（從真的一局走進去），清房後用測試控制台把每一種可以放的東西各放一個（排成一圈；跟玩家在遊戲裡用 spawn 指令一樣走 session）。 */
function spawnedRoom() {
  const { session, world } = runRoom("combat");
  session.dev({ type: "clear" });
  const kinds = Object.keys(SPAWN_KINDS).filter((k) => k !== "chaosHigh" && k !== "essence" && k !== "bossSoul");
  const cx = world.hero.x, cy = world.hero.y;
  kinds.forEach((kind, i) => {
    const h = session.world.hero, a = (i / kinds.length) * Math.PI * 2;
    h.x = cx; h.y = cy; h.dir = a;
    const r = session.dev({ type: "spawn", kind });
    if (!r.ok) throw new Error(`spawn ${kind}：${r.reason}`);
  });
  session.world.hero.x = cx; session.world.hero.y = cy + 6;
  return { session, world: session.world, kinds };
}

export default {
  "商人房：商人、商人的貓、攤位中間的裝飾營火、出口石環都是立牌，格是真的畫出來的；沒有圓點替身"(t) {
    const { world } = runRoom("merchant");
    const s = stage(world);
    try {
      const desc = s.frame();
      const m = world.loot.merchant, cat = world.loot.props.find((p) => p.kind === "cat");
      const st = content.get(world.roomId).params.shopStands.slice(0, 4); // 營火＝前四個攤位的中心（使用者 2026-12-05）
      const fire = { x: st.reduce((a, p) => a + p.x, 0) / 4, y: st.reduce((a, p) => a + p.y, 0) / 4 };
      t.ok(cards(desc, "merchant").some((b) => at(b, m.x, m.y)), "商人站在 loot.merchant");
      t.ok(cards(desc, "cat").some((b) => at(b, cat.x, cat.y)), "貓在牠的位置");
      t.ok(cards(desc, "campfire").some((b) => at(b, fire.x, fire.y)), "營火在攤位中間");
      const stones = cards(desc, "exitStone");
      t.eq(stones.length, 10, "出口石環 10 顆");
      for (const b of stones) t.ok(Math.abs(Math.hypot(b.foot.x - world.room.exitAt.x, b.foot.y - world.room.exitAt.y) - 1.3) < 1e-6, "石頭在出口半徑 1.3 的圓上（地面上真的圓）");
      for (const kind of ["merchant", "cat", "campfire", "exitStone"]) t.ok(painted(s.backend.lastFrames, cards(desc, kind)[0].frame), `${kind} 的格有畫東西`);
      t.eq(desc.standIns, [], "沒有圓點替身");
    } finally { s.done(); }
  },

  "房間道具、礦石、祭壇、選項珠與混沌漩渦：每一個都是立牌（格是真的畫出來的），互動提示的光圈與小菱形對上物件"(t) {
    const { world } = spawnedRoom();
    const s = stage(world);
    try {
      const desc = s.frame();
      const atlas = s.backend.lastFrames;
      for (const p of world.loot.props) {
        const b = desc.billboards.find((c) => at(c, p.x, p.y) && (c.kind === "roomProp" || c.kind === "cat"));
        t.ok(b, `${p.kind}（${p.x}, ${p.y}）有立牌`);
        t.ok(painted(atlas, b.frame), `${p.kind} 的格有畫東西`);
      }
      for (const e of stones(world)) t.ok(desc.billboards.some((c) => c.kind === "ore" && c.id === e.id && painted(atlas, c.frame)), `礦石 ${e.kind} 是立牌`);
      t.ok(cards(desc, "altar").some((c) => at(c, world.loot.shrine.x, world.loot.shrine.y)), "祭壇台座");
      t.ok(cards(desc, "altarCore").length === 1, "祭壇上的晶核");
      t.ok(cards(desc, "vortex").length >= 1, "混沌漩渦");
      t.eq(desc.standIns, [], "沒有圓點替身");
      // 互動提示對上物件：每一個可以按 F 的東西腳下的光圈、頭上的小菱形，都跟它的立牌同一個腳底；小菱形在立牌頂端附近或上面
      const items = desc.overlay.items;
      for (const it of interactables(world)) {
        const b = desc.billboards.find((c) => at(c, it.x, it.y));
        t.ok(b, `可互動的 ${it.kind} 有立牌`);
        t.ok(items.some((m) => m.mark === "halo" && Math.abs(m.at.x - it.x) < 1e-9 && Math.abs(m.at.y - (it.y + 1 / PX)) < 1e-9), `${it.kind} 腳下有光圈`);
        if (it.kind === "choice") continue;
        const d = items.find((m) => m.mark === "diamond" && Math.abs(m.at.x - it.x) < 1e-9 && Math.abs(m.at.y - it.y) < 1e-9);
        t.ok(d, `${it.kind} 頭上有小菱形`);
        const top = b.size.h * b.anchor.y + (b.offset?.y ?? 0); // 立牌在腳底以上多高（世界單位）
        t.ok(d.at.up >= top * 0.5, `${it.kind} 的小菱形（${d.at.up.toFixed(2)}）不會掉在立牌下半身（立牌高 ${top.toFixed(2)}）`);
      }
      for (const e of stones(world)) t.ok(items.some((m) => m.mark === "halo" && Math.abs(m.at.x - e.x) < 1e-9), "礦石腳下有光圈");
    } finally { s.done(); }
  },

  "房門、出口、傳送祭壇的特效（跟舊畫面同一份 room_fx.js，畫在特效層）：關門 → 門線上的符文圈；開門 → 收掉、冒煙；出口開了 → 傳送門；傳送祭壇的符文圈；石環是立牌"(t) {
    const world = emptyRoom({ room: content.get("zone.duskhusk").params.roomPools.combat[0], seed: 4104 });
    const sec = world.room.sections.find((x) => x.combat && x.doors.length);
    world.hero.x = sec.pivot.x; world.hero.y = sec.pivot.y;
    const s = stage(world, { fx: true });
    const fxAt = (desc, name) => desc.effects.filter((f) => f.fx === name);
    const want = sec.doors.flatMap((d) => pointsAlong(d.corners, DOOR_RUNE_SPACING)); // 門線上的符文圈：新畫面比 1.10（3.2 格一個）稀（票 #53，效能）
    t.ok(DOOR_RUNE_SPACING > 3.2 && want.length < sec.doors.flatMap((d) => pointsAlong(d.corners, 3.2)).length, `新畫面的符文圈比 1.10 少（每 ${DOOR_RUNE_SPACING} 格一個）`);
    const onDoor = (f) => want.some((p) => Math.abs(f.foot.x - p.x) < 1e-3 && Math.abs(f.foot.y - p.y) < 1e-3);
    try {
      let desc = s.frame();
      t.eq(fxAt(desc, "arcane/rune-circle").filter(onDoor).length, 0, "還沒關門：門線上沒有符文圈");
      for (let i = 0; i < 10 && world.room.activeSection !== sec; i++) desc = s.frame({ step: true });
      t.ok(world.room.activeSection === sec, "走進區段、門關上（模擬）");
      desc = s.frame();
      const runes = fxAt(desc, "arcane/rune-circle").filter(onDoor);
      t.eq(runes.length, want.length, `門線上每 ${DOOR_RUNE_SPACING} 格一個符文圈`);
      for (const d of sec.doors) t.ok(runes.some((f) => pointsAlong(d.corners, DOOR_RUNE_SPACING).some((p) => Math.abs(f.foot.x - p.x) < 1e-3 && Math.abs(f.foot.y - p.y) < 1e-3)), "每一道門都還有符文圈（看得出門線）");
      for (const p of want) t.ok(runes.some((f) => Math.abs(f.foot.x - p.x) < 1e-3 && Math.abs(f.foot.y - p.y) < 1e-3), "符文圈在門線上");
      t.ok(runes.every((f) => f.place === "ground"), "符文圈貼地（特效事實的擺法）");
      let thorns = 0;
      for (let i = 0; i < 40; i++) thorns = Math.max(thorns, fxAt(s.frame(), "nature/thorns").length);
      t.ok(thorns > 0, "剛關門：荊棘長出來");
      const stone0 = cards(desc, "exitStone")[0].frame;
      t.eq(fxAt(desc, "arcane/portal").length, 0, "出口還沒開：沒有傳送門");
      forceClearRoom(world);
      let poofed = false;
      for (let i = 0; i < 900 && !world.flags.exitOpen; i++) { desc = s.frame({ step: true }); poofed ||= fxAt(desc, "spawn/poof").length > 0; }
      t.ok(world.flags.exitOpen, "清房後出口開了（模擬）");
      desc = s.frame();
      t.ok(poofed, "門打開時冒煙");
      t.eq(fxAt(desc, "arcane/rune-circle").filter(onDoor).length, 0, "門開了：門線上的符文圈收掉");
      const portal = fxAt(desc, "arcane/portal");
      t.ok(portal.length === 1 && Math.abs(portal[0].foot.x - world.room.exitAt.x) < 1e-3 && Math.abs(portal[0].foot.y - world.room.exitAt.y) < 1e-3, "出口的傳送門在出口");
      t.ok(cards(desc, "exitStone")[0].frame !== stone0, "出口開了，石環換成亮的顏色（同 1.10）");
    } finally { s.done(); }
    const hush = emptyRoom({ room: "room.spec_0133", seed: 4105, encounter: "none" });
    for (const l of hush.room.links) { hush.hero.x = l.from.x; hush.hero.y = l.from.y + 1.5; } // 站到傳送祭壇旁邊（畫面外的特效不畫）
    const s2 = stage(hush, { fx: true });
    try {
      const desc = s2.frame();
      for (const l of hush.room.links.slice(-1)) {
        t.eq(cards(desc, "linkStone").filter((b) => Math.abs(Math.hypot(b.foot.x - l.from.x, b.foot.y - l.from.y) - 0.8) < 1e-6).length, 8, "傳送祭壇的石環 8 顆、半徑 0.8");
        t.ok(fxAt(desc, "arcane/rune-circle").some((f) => Math.abs(f.foot.x - l.from.x) < 1e-3 && Math.abs(f.foot.y - l.from.y) < 1e-3), "傳送祭壇的符文圈");
      }
    } finally { s2.done(); }
  },

  "營火的火焰、祭壇的光柱是特效（同 1.10）：商人房的營火在攤位中間燒、甦醒的祭壇有光柱"(t) {
    const { world } = runRoom("merchant");
    const s = stage(world, { fx: true });
    try {
      const desc = s.frame();
      const base = cards(desc, "campfire")[0];
      t.ok(desc.effects.some((f) => f.fx.startsWith("fire/") && Math.abs(f.foot.x - base.foot.x) < 1e-3), "營火的火焰在營火上");
    } finally { s.done(); }
    const { world: w2 } = spawnedRoom();
    const s2 = stage(w2, { fx: true });
    try {
      const desc = s2.frame();
      const sh = w2.loot.shrine;
      t.ok(w2.flags.altarReady && desc.effects.some((f) => Math.abs(f.foot.x - sh.x) < 1e-3 && f.fx === (ASSETS_DEFAULT.bindings.find((b) => b.contentId === "*" && b.event === "altar")?.asset.effect ?? "pickups/loot-beam")), "甦醒的祭壇有光柱");
    } finally { s2.done(); }
  },

  "幻膚、獵人、小頭目、靈薄獄、心錨：染色與外框疊在敵人立牌上、腳下有環、頭上的記號照 1.10 的順序疊、聖庇連線、首領光環、外圍結晶"(t) {
    const world = markedRoom({ limbo: 2 });
    const s = stage(world);
    try {
      const desc = s.frame();
      const atlas = s.backend.lastFrames, foes = world.entities.filter((e) => e.type === "enemy" && e.alive);
      const body = (e) => desc.billboards.find((b) => b.id === e.id && b.kind === "enemy");
      const rings = (desc.groundMarks ?? []).filter((m) => m.shape === "ring");
      for (const e of foes.filter((x) => x.mirage)) {
        const tint = desc.billboards.find((b) => b.id === e.id && b.kind === "mirageTint"), b = body(e);
        t.ok(tint && at(tint, b.foot.x, b.foot.y) && tint.size.w === b.size.w && tint.size.h === b.size.h, `幻膚 ${e.mirage.id}：染色立牌跟身體同腳底同大小`);
        t.ok(tint.fade > 0.2 && tint.fade < 0.4 && (tint.layer ?? 0) > 0, "半透明、排在身體前面");
        const c = atlas.peek(tint.frame), page = atlas.pages[c.page], want = content.get(e.mirage.id).color;
        const px = [...Array(c.w * c.h).keys()].map((i) => page.words[(c.y + ((i / c.w) | 0)) * page.size + c.x + (i % c.w)]).filter((v) => v >>> 24);
        t.ok(px.length > 0 && px.every((v) => v === px[0]), "染色格是單一顏色的剪影");
        t.eq([px[0] & 255, (px[0] >> 8) & 255, (px[0] >> 16) & 255], [1, 3, 5].map((i) => parseInt(want.slice(i, i + 2), 16)), "剪影是幻膚的顏色");
        t.ok(rings.some((m) => m.x === e.x && m.y === e.y && Math.abs(m.r - e.r * 1.5) < 1e-9), "腳下幻膚色的環（地面上真的圓）");
      }
      for (const e of foes.filter((x) => x.hunter)) {
        const edge = desc.billboards.find((b) => b.id === e.id && b.kind === "hunterEdge"), b = body(e);
        t.ok(edge && at(edge, b.foot.x, b.foot.y) && Math.abs(edge.size.w - b.size.w - (2 * (e.renderScale ?? 1)) / PX) < 1e-9, "獵人：外框立牌比身體每邊大 1 像素（照體型放大）");
        t.ok(rings.some((m) => m.x === e.x && m.y === e.y && Math.abs(m.r - e.r * 1.6) < 1e-9 && m.color[0] === 255), "獵人腳下的紅環");
      }
      const head = (e) => desc.overlay.items.filter((i) => i.id === e.id && i.slot !== undefined && i.mark !== "guardedge").map((i) => i.mark); // 守鋒破綻（#37）看英雄的被動，這裡不管
      const both = foes.find((e) => e.hunter && e.mirage);
      t.eq(head(both), ["hp", "mirageShield", "mirageDiamond", "hunter"], "頭上的順序（同 1.10）：血條 → 幻膚護盾條 → 幻膚菱形 → 獵人三角");
      const mb = foes.find((e) => e.miniBoss);
      t.eq(head(mb), ["hp", "minibossName"], "小頭目頭上有特技名稱");
      t.eq(desc.overlay.items.find((i) => i.id === mb.id && i.mark === "minibossName").effect, "ice_aura", "名稱帶特技 id");
      const links = desc.overlay.items.filter((i) => i.mark === "sanctifyLink");
      const protectedFoes = foes.filter((e) => e.statuses.mirageProtected);
      t.ok(protectedFoes.length >= 2 && links.length === protectedFoes.length, "每隻被庇護的怪物一條聖庇連線");
      t.eq(desc.overlay.items.filter((i) => i.mark === "mirageAura").length, protectedFoes.length, "被庇護的怪物身上有金色光圈");
      const src = foes.find((e) => e.mirage?.id === "mirage.sanctification");
      for (const l of links) t.ok(l.from.x === src.x && l.from.y === src.y, "連線從聖庇幻膚那隻拉過來");
      // 靈薄獄：小頭目腳下暗紅圓片＋虛線環、往上飄的餘燼；房間外圍有結晶
      t.ok((desc.groundMarks ?? []).some((m) => m.shape === "disc" && m.x === mb.x && m.color[0] === 60), "小頭目腳下暗紅圓片");
      t.ok(rings.some((m) => m.x === mb.x && m.dash), "小頭目腳下的虛線環");
      t.ok(desc.overlay.items.some((i) => i.mark === "limboEmbers" && i.id === mb.id), "往上飄的餘燼");
      const shards = cards(desc, "limboShard");
      t.ok(shards.length > 20 && painted(atlas, shards[0].frame), "外圍的結晶是立牌");
      // 心錨：地上的錨（覆蓋層畫錨與錨鍊）＋腳下的圈
      const [{ anchor }] = curseAnchors(world);
      t.ok(desc.overlay.items.some((i) => i.mark === "curseAnchor" && i.at.x === anchor.x && i.at.y === anchor.y), "心錨的錨與錨鍊");
      t.ok(rings.some((m) => m.x === anchor.x && m.y === anchor.y && Math.abs(m.r - 7 / PX) < 1e-9), "錨腳下的圈");
      t.eq(desc.standIns, [], "沒有圓點替身");
    } finally { s.done(); }
  },

  "遺魂、夢魘之石、伏擊召喚陣、遙憶的幻影、燃燒的樹都是立牌；會動的東西是固定幾格的循環（不會每幀多一格）"(t) {
    const world = emptyRoom({ room: content.get("zone.duskhusk").params.roomPools.combat[0], seed: 4106, encounter: "none" });
    const h = world.hero;
    // 只給畫面看的實體（模擬不往前走）：欄位照模擬建它們的地方（src/sim/knockout.js 的遺魂、roommods_more.js 的 spawnInert、遙憶的幻影）
    const soul = addEntity(world, { type: "prop", kind: "soul", look: "soul", team: "neutral", hittable: false, body: false, x: h.x + 2, y: h.y, r: 0.5, hp: 1, maxHp: 1, statuses: {} });
    const stone = addEntity(world, { type: "enemy", team: "enemy", look: "nightmareStone", x: h.x - 2, y: h.y, r: 0.8, hp: 3, maxHp: 6, statuses: {}, shields: [], marks: {} });
    const spawner = addEntity(world, { type: "enemy", team: "enemy", look: "ambushSpawner", x: h.x, y: h.y - 3, r: 1, hp: 40, maxHp: 60, statuses: {}, shields: [], marks: {} });
    const phantom = addEntity(world, { type: "prop", kind: "phantom", contentId: "enemy.buttonback", team: "enemy", x: h.x + 3, y: h.y - 2, r: 0.5, dir: 0, statuses: {} });
    world.burningTrees = [{ x: h.x - 4, y: h.y + 2, r: 0.7 }];
    const s = stage(world);
    try {
      let desc = s.frame();
      const atlas = s.backend.lastFrames;
      for (const e of [soul, stone, spawner]) t.ok(desc.billboards.some((b) => b.id === e.id && b.kind === "roomLook" && painted(atlas, b.frame)), `${e.look} 是立牌`);
      const ph = desc.billboards.find((b) => b.id === phantom.id);
      t.ok(ph?.kind === "phantom" && ph.frame.startsWith("enemy.buttonback|") && ph.fade < 0.6, "幻影：半透明的敵人身影（敵人的格）");
      t.ok(cards(desc, "treeFire").some((b) => at(b, h.x - 4, h.y + 2) && painted(atlas, b.frame)), "燃燒的樹的火苗");
      t.eq(desc.standIns, [], "沒有圓點替身");
      const before = atlas.size;
      for (let i = 0; i < 300; i++) s.frame(); // 5 秒：每種東西的循環都轉過好幾圈
      const grown = atlas.size - before;
      for (let i = 0; i < 300; i++) desc = s.frame();
      t.eq(atlas.size - before, grown, "再跑 5 秒不會多任何一格（循環的格都畫過了）");
      t.ok(grown < 80, `循環的格數有上限（${grown}）`);
    } finally { s.done(); }
  },

  "幻膚與詛咒的浮空字、清醒夢的橫幅（照 1.10 的文字與顏色）；英雄迷惘時畫面邊緣慢慢泛粉紅"(t) {
    const world = emptyRoom({ room: content.get("zone.duskhusk").params.roomPools.combat[0], seed: 4107, encounter: "none" });
    const s = stage(world);
    try {
      const h = world.hero;
      s.view.handleEvents([
        { kind: "mirage.break", skin: "mirage.delusion", x: h.x, y: h.y },
        { kind: "curse.anchorSnap", x: h.x, y: h.y, ax: h.x, ay: h.y },
        { kind: "lucid.marsh", x: h.x, y: h.y, gold: 12, curse: null, dust: 0 },
      ], world);
      let desc = s.frame();
      const texts = desc.overlay.items.filter((i) => i.mark === "text");
      t.ok(texts.some((m) => m.color === content.get("mirage.delusion").color), "幻膚破碎：幻膚顏色的字");
      t.ok(texts.some((m) => m.color === "#ff8ad0"), "錨鍊斷裂的字");
      t.ok(texts.some((m) => m.text === "+12" && m.color === "#ffd36a"), "宿命沼的金幣");
      t.ok(desc.overlay.items.some((i) => i.mark === "banner" && i.color === "#ffa59e"), "宿命沼的橫幅");
      t.ok(!desc.overlay.items.some((i) => i.mark === "delusionEdge"), "沒迷惘：沒有粉紅邊");
      h.statuses.delusional = { stacks: 90, until: Infinity };
      desc = s.frame();
      const first = desc.overlay.items.find((i) => i.mark === "delusionEdge")?.level ?? 0;
      t.ok(first > 0 && first < 0.05, `第一幀只亮一點點（${first}）`);
      for (let i = 0; i < 120; i++) desc = s.frame();
      t.eq(desc.overlay.items.find((i) => i.mark === "delusionEdge").level, 0.5, "兩秒後到 90 層的強度 0.5（同 1.10）");
    } finally { s.done(); }
  },

  "舊畫面的房門符文圈照舊：沒給間距＝每 3.2 格一個（同 1.10）"(t) {
    const world = emptyRoom({ room: content.get("zone.duskhusk").params.roomPools.combat[0], seed: 4104 });
    const sec = world.room.sections.find((x) => x.combat && x.doors.length);
    const spawned = [];
    const rc = { fx: { spawn: (name, x, y) => { const inst = { name, x, y, fx: { done: () => false } }; spawned.push(inst); return inst; }, stop() {} }, looping: new Map(), asset: () => null };
    const roomFx = createRoomFx(rc);
    roomFx.update(world);
    world.room.activeSection = sec;
    roomFx.update(world);
    const doorRunes = spawned.filter((f) => f.name === "arcane/rune-circle").length - world.room.links.length;
    t.eq(doorRunes, sec.doors.flatMap((d) => pointsAlong(d.corners, 3.2)).length);
  },
};
