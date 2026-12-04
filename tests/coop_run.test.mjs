// 多人的一局（多人 M2）：每位玩家各自一份的狀態（src/run/players.js）與多人 session（src/run/session.js coop）。
// 這裡驗證「每個人有自己的配裝／生命／金幣、互動與提交算在按的人身上、單人存檔不被碰到、兩位機器人能一起打過好幾間房」。
// 規則還沒照規格的地方（祭壇每人一件、過房提案、倒地復活、金幣個人倍率）在 docs/PLAN.md M4／M5。

import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, SAVE_KEY, COOP_SAVE_KEY } from "../src/run/save.js";
import { newRun, refreshShop, dropHeld, pickUp } from "../src/run/run.js";
import { newCoopRun, playerRun, playerRuns, baseRun, isCoop, PLAYER_FIELDS, keepPlayers, migrateCoopRun } from "../src/run/players.js";
import { autopilot } from "../src/bot/autopilot.js";
import { curseAnchors, curseBag, slotLocked, editLocked } from "../src/sim/curses.js";
import { fishScalesOf } from "../src/sim/lucid_dreams.js";
import { dealDamage } from "../src/sim/combat.js";
import { withHero } from "../src/sim/heroes.js";
import { chooseNextNode } from "../src/bot/route.js";

const content = createContent();
const TWO = [{ id: "host", name: "房主", heroId: "hero.verdedge" }, { id: "guest", name: "朋友", heroId: "hero.flinttrail" }];
const uidsOf = (p) => [...Object.values(p.equipment.slots), ...Object.values(p.equipment.gems).flat(), p.held].filter(Boolean).map((x) => x.uid);

/** 每位玩家各用機器人算一個命令（用他的視角與他的那份 world.loot）。 */
function botCommands(session) {
  const w = session.world;
  return w.heroes.map((hero, i) => session.forPlayer(i, () => {
    if (!hero.alive) return null;
    const keep = w.loot;
    w.loot = w.lootByPlayer?.[i] ?? keep;
    try { return autopilot(w); } finally { w.loot = keep; }
  }));
}

/** 機器人在出口按了 F → session 請他選目的地：用選路機器人選一個，向全隊提案。 */
function answerMapRequests(session) {
  if (session.view !== "room") return;
  baseRun(session.run).players.forEach((_, i) => session.forPlayer(i, () => {
    if (!session.requestMap) return;
    session.requestMap = false;
    session.proposeNode(chooseNextNode(session.run, { targetRooms: 7 }));
  }));
}

/** 兩位機器人玩 rooms 間（或到結算）。回傳 session。 */
function playCoop({ seed = 21, players = TWO, rooms = 3, storage = createMemoryStorage(), strict = true } = {}) {
  const session = createSession({ content, storage, coop: true, onWorldCreated: (w) => { w.strictHero = strict; } });
  session.newCoopRun({ seed, players });
  let done = 0;
  while (session.view !== "results" && done < rooms) {
    if (session.view === "map") { session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 }))); continue; }
    const w = session.world;
    let t = 0;
    while (session.view === "room" && session.world === w && t++ < 60 * 60 * 4) { session.step(botCommands(session)); answerMapRequests(session); }
    if (session.view === "room" && session.world === w) throw new Error(`房間超時 ${session.world.roomId}`);
    done++; // 換了房間（提案的人選好目的地 → 全隊直接前往，不經地圖畫面）或回到地圖／結算
  }
  return session;
}

export default {
  "玩家視角：單人就是 run 自己；多人讀寫每人欄位＝那位玩家的，其他欄位＝共用的"(t) {
    const solo = newRun(content, { seed: 5, heroId: "hero.verdedge" });
    t.ok(playerRun(solo, 0) === solo && !isCoop(solo) && playerRuns(solo)[0] === solo);
    const run = newCoopRun(content, { seed: 5, players: TWO });
    t.ok(isCoop(run) && run.players.length === 2);
    const [a, b] = playerRuns(run);
    t.eq([a.heroId, b.heroId], ["hero.verdedge", "hero.flinttrail"]);
    t.eq([a.playerId, b.playerId, a.playerIndex, b.playerIndex], ["host", "guest", 0, 1]);
    t.ok(run.equipment === undefined && run.gold === undefined, "共用的 run 上沒有每人欄位（漏用視角會馬上出錯）");
    a.gold = 10; b.gold = 30;
    t.eq([run.players[0].gold, run.players[1].gold], [10, 30]);
    b.currentNode = 7; // 共用欄位：從任何人的視角寫都是同一份
    t.eq([run.currentNode, a.currentNode], [7, 7]);
    t.ok(baseRun(a) === run && baseRun(b) === run && playerRun(a, 1) === b);
    t.ok(PLAYER_FIELDS.every((k) => !(k in run)), "每人欄位都搬走了");
  },

  "多人開局：每位玩家的物品 uid 不重複；共用的 uid 計數接在後面"(t) {
    const run = newCoopRun(content, { seed: 5, players: [...TWO, { id: "c", heroId: "hero.rimeforge" }] });
    const all = playerRuns(run).flatMap(uidsOf);
    t.eq(new Set(all).size, all.length, "uid 全部不同");
    t.ok(run.uidSeq >= Math.max(...all), "之後新物品的 uid 不會撞到");
  },

  "多人 session：不碰單人的續玩存檔（用自己的 key）"(t) {
    const storage = createMemoryStorage();
    const solo = createSession({ content, storage });
    solo.newRun({ seed: 9, heroId: "hero.verdedge" });
    const before = storage.getItem(SAVE_KEY);
    const coop = playCoop({ storage, rooms: 1 });
    t.eq(storage.getItem(SAVE_KEY), before, "單人存檔原封不動");
    t.ok(!!storage.getItem(COOP_SAVE_KEY), "多人存在自己的位置");
    t.ok(JSON.parse(storage.getItem(COOP_SAVE_KEY)).run.players.length === 2);
    t.ok(coop.world === null || coop.world.heroes.length === 2);
  },

  "兩位機器人一起打過 3 間房（嚴格模式）：每人有自己的英雄、生命、等級、金幣；房間算清過"(t) {
    const session = playCoop({ rooms: 3 });
    const run = baseRun(session.run);
    t.ok(run.cleared.length >= 3 || session.view === "results", "清了三間（或全滅結算）");
    const [a, b] = playerRuns(run);
    t.ok(a.equipment !== b.equipment && a.heroId !== b.heroId);
    t.ok(a.level >= 1 && b.level >= 1 && a.hp >= 0 && b.hp >= 0);
    if (session.view !== "results") t.eq(a.gold, b.gold, "房裡的金幣平分（兩人起始金幣相同時）");
    t.ok(session.log.some((l) => l.type === "cleared"));
  },

  "撿取算在按的人身上：玩 6 間房之後有人撿到東西，而且同一件物品不會同時在兩個人身上"(t) {
    const session = playCoop({ rooms: 6, seed: 21 });
    t.ok(session.log.some((l) => l.type === "pickup"), "有撿取");
    const all = playerRuns(baseRun(session.run)).flatMap(uidsOf);
    t.eq(new Set(all).size, all.length, "uid 不重複");
    const fresh = newCoopRun(content, { seed: 21, players: TWO });
    const changed = playerRuns(baseRun(session.run)).map((p, i) => JSON.stringify(p.equipment) !== JSON.stringify(playerRuns(fresh)[i].equipment));
    t.ok(changed.some(Boolean), "有人的配裝變了");
  },

  "三位玩家（含房間修飾器自己更新敵人的房間）也跑得完，嚴格模式沒有漏讀"(t) {
    const session = playCoop({ rooms: 4, seed: 33, players: [...TWO, { id: "c", heroId: "hero.rimeforge" }] });
    t.ok(baseRun(session.run).cleared.length >= 4 || session.view === "results");
  },

  "同樣的種子與命令 → 兩次多人局結果一樣"(t) {
    const snap = () => { const s = playCoop({ rooms: 2, seed: 44 }); return JSON.stringify(baseRun(s.run)); };
    t.eq(snap(), snap());
  },

  "祭壇：啟動一次，每位站著的英雄各掉一件並各自保留；別人保留的不能撿，倒地後才放開"(t) {
    const session = createSession({ content, storage: createMemoryStorage(), coop: true });
    session.newCoopRun({ seed: 21, players: TWO });
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const w = session.world, run = baseRun(session.run), node = run.currentNode;
    w.flags.cleared = true; run.cleared.push(node);
    const [a, b] = w.heroes;
    const made = session.forPlayer(0, () => session.dev({ type: "spawn", kind: "skill" })); // 測試指令：在英雄前方放一座記憶祭壇
    t.ok(made.ok !== false && run.shrines[node], "祭壇放好了");
    const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
    b.x = a.x + 6; b.y = a.y; // 第二位站遠一點（撿不到）
    session.step([idle, idle]);
    a.x = run.shrines[node].x; a.y = run.shrines[node].y + 1;
    session.step([{ ...idle, interact: true }, idle]);
    for (let i = 0; i < 45; i++) session.step([idle, idle]);
    const items = run.items[node] ?? [];
    t.eq(items.length, 2, "每人一件");
    t.eq(items.map((i) => i.claim).sort(), ["guest", "host"], "各自保留");
    t.ok(run.shrines[node].used, "祭壇用過了");
    const mine = items.find((i) => i.claim === "host"), theirs = items.find((i) => i.claim === "guest");
    a.x = theirs.x; a.y = theirs.y; // 第一位站到第二位的獎勵上：撿不到
    t.ok(session.forPlayer(0, () => session.nearby())?.item?.uid !== theirs.uid, "別人保留的不算可互動");
    b.knockedOut = true; // 保留的人倒地 → 放開
    t.eq(session.forPlayer(0, () => session.nearby())?.item?.uid, theirs.uid, "保留的人倒地後就能撿");
    t.ok(mine.uid !== theirs.uid);
  },

  "首領之魂：每人各升級一次（不能用兩次）；全部站著的人都用過才爆發一次，金幣夢塵每人一份；倒地的人不擋爆發"(t) {
    const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
    const setup = (players = TWO) => {
      const session = createSession({ content, storage: createMemoryStorage(), coop: true, chooseBossUpgrade: true, onWorldCreated: (w) => { w.strictHero = true; } });
      session.newCoopRun({ seed: 21, players });
      session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
      const w = session.world, run = baseRun(session.run), node = run.currentNode;
      w.flags.cleared = true; run.cleared.push(node);
      session.forPlayer(0, () => session.dev({ type: "spawn", kind: "bossSoul" }));
      const shrine = run.shrines[node];
      shrine.bossDrop = { id: "skill.frost_fan", chance: 1 }; // 專屬掉落必中，方便看「每人各抽一次」
      session.step(players.map(() => idle));
      w.heroes.forEach((h, i) => { h.x = shrine.x + (i - 0.5) * 0.8; h.y = shrine.y + 1; });
      return { session, w, run, node, shrine };
    };
    const { session, w, run, node, shrine } = setup();
    const [p0, p1] = playerRuns(run);
    const before = [p0, p1].map((p) => ({ gold: p.gold, dust: p.dust, level: p.equipment.slots.q.level ?? 1 }));
    // 第一位：在編輯面板選 Q 升級（F 只是請介面打開面板）
    session.step([{ ...idle, interact: true }, idle]);
    t.ok(session.forPlayer(0, () => session.requestEdit) && !session.forPlayer(1, () => session.requestEdit), "只有按的人被請去開編輯面板");
    t.ok(session.forPlayer(0, () => session.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } })).ok, "第一位升級成功");
    t.eq(p0.equipment.slots.q.level ?? 1, before[0].level + 1, "升的是第一位自己的 Q");
    t.eq(p1.equipment.slots.q.level ?? 1, before[1].level, "第二位的配裝沒動");
    t.eq(shrine.usedBy, ["host"]);
    t.ok(!shrine.used && p0.gold === before[0].gold, "還有人沒用：不爆發、還沒有金幣");
    t.ok(!session.forPlayer(0, () => session.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } })).ok, "同一個人不能用第二次");
    t.ok(session.forPlayer(0, () => session.nearby())?.kind !== "shrine", "用過的人：首領之魂不再是互動目標");
    t.eq(session.forPlayer(1, () => session.nearby())?.kind, "shrine", "還沒用的人照樣能互動");
    // 第二位也用（同樣走編輯面板）→ 爆發
    t.ok(session.forPlayer(1, () => session.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } })).ok, "第二位升級成功");
    session.step([idle, idle]);
    t.ok(shrine.used, "全員用過＝爆發，祭壇結束");
    const gained = [p0, p1].map((p, i) => [p.gold - before[i].gold, p.dust - before[i].dust]);
    t.ok(gained[0][0] > 0 && gained[0][1] > 0, "有金幣與夢塵");
    t.eq(gained[0], gained[1], "每人拿到同一份（不是平分一份）");
    const drops = (run.items[node] ?? []).filter((it) => it.id === "skill.frost_fan");
    t.eq(drops.map((d) => d.claim).sort(), ["guest", "host"], "首領專屬掉落每人各抽一次、各自保留");
    session.step([idle, idle]);
    t.eq([p0.gold - before[0].gold, p1.gold - before[1].gold], [gained[0][0], gained[1][0]], "只爆發一次");

    // 倒地的人不擋：只剩一位站著，他用完就爆發（倒地的人沒有金幣）
    const k = setup();
    const [q0, q1] = playerRuns(k.run), g1 = q1.gold;
    k.w.heroes[1].knockedOut = true;
    k.session.step([{ ...idle, interact: true }, idle]);
    t.ok(k.session.forPlayer(0, () => k.session.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } })).ok);
    k.session.step([idle, idle]);
    t.ok(k.shrine.used && q1.gold === g1 && q0.gold > 0, "倒地的隊友不擋爆發，也沒有他的份");
  },

  "商店每人一份：每位玩家有自己的貨架；A 買東西只扣 A 的金幣、只少 A 的貨，買到的東西保留給 A；錢不夠買不了；刷新只換自己的；存檔每人一份"(t) {
    const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
    const session = createSession({ content, storage: createMemoryStorage(), coop: true, onWorldCreated: (w) => { w.strictHero = true; } });
    session.newCoopRun({ seed: 21, players: TWO });
    const run = baseRun(session.run), [p0, p1] = playerRuns(run);
    const node = run.map.nodes.findIndex((n) => n.type === "merchant");
    t.ok(node > 0, "地圖上有商人房");
    run.devFreeTravel = true;
    session.chooseNode(node);
    const w = session.world;
    const s0 = p0.shops[node], s1 = p1.shops[node];
    t.ok(s0.length >= 6 && s1.length >= 6 && s0 !== s1, "兩個人各有自己的貨架");
    t.ok(!s0.some((g) => s1.some((h) => h.uid === g.uid)), "貨的 uid 不重複");
    t.eq(w.lootByPlayer.map((l) => l.shop.map((g) => g.uid)), [s0.map((g) => g.uid), s1.map((g) => g.uid)], "每個人看到的是自己的貨");
    // 第二位買自己貨架上的第一件
    const goods = w.lootByPlayer[1].shop[0], price = goods.price;
    p1.gold = price + 5; p0.gold = 0;
    w.heroes[1].x = goods.x; w.heroes[1].y = goods.y + 0.5;
    w.heroes[0].x = goods.x + 8; w.heroes[0].y = goods.y;
    session.step([idle, idle]);
    t.ok(session.forPlayer(1, () => session.nearby())?.kind !== "goods", "地上的貨不是互動目標（2026-12-05 拿掉，改成營火）");
    const mer = w.loot.merchant;
    w.heroes[1].x = mer.x; w.heroes[1].y = mer.y + 1;
    session.step([idle, idle]);
    t.eq(session.forPlayer(1, () => session.nearby())?.kind, "merchant", "站在商人旁");
    session.step([idle, { ...idle, interact: true }]);
    t.ok(session.forPlayer(1, () => session.requestEdit), "對商人按 F＝打開商店選單（編輯面板）");
    t.eq(p1.gold, price + 5, "按 F 不會直接買");
    t.ok(session.forPlayer(1, () => session.edit({ type: "buy", uid: goods.uid })).ok, "選單裡買");
    t.eq(p1.gold, 5, "只扣買的人的金幣");
    t.ok(s1.find((g) => g.uid === goods.uid).sold && s0.every((g) => !g.sold), "只少買的人的貨，另一位的貨沒動");
    const gotIt = p1.held?.uid === goods.uid || Object.values(p1.equipment.slots).some((x) => x?.uid === goods.uid) || Object.values(p1.equipment.gems).flat().some((g) => g?.uid === goods.uid) || Object.values(p1.equipment.gems).flat().some((g) => g?.id === goods.id);
    t.ok(gotIt, "買到的東西直接到買的人身上（手空著）");
    t.ok(!w.lootByPlayer[1].shop.some((g) => g.uid === goods.uid), "賣掉的貨從貨架上消失");
    // 第一位站到同一個攤位：看到的是自己的貨，而且沒錢
    const mine = w.lootByPlayer[0].shop[0];
    w.heroes[0].x = mine.x; w.heroes[0].y = mine.y + 0.5;
    w.heroes[1].x = mine.x + 8;
    session.step([idle, idle]);
    t.ok(!session.forPlayer(0, () => session.edit({ type: "buy", uid: mine.uid })).ok, "錢不夠：買不了");
    t.ok(!s0.some((g) => g.sold) && p0.gold === 0, "錢不夠：買不了，貨與金幣都沒變");
    // 白金幣刷新：只換自己的貨
    p0.platinum = 1;
    const before0 = s0.map((g) => g.uid), before1 = s1.map((g) => g.uid);
    t.ok(session.forPlayer(0, () => refreshShop(content, session.run)).ok, "第一位刷新成功");
    t.ok(p0.shops[node].every((g, i) => g.uid !== before0[i]) && p0.platinum === 0, "第一位的貨換新、只花他的白金幣");
    t.eq(p1.shops[node].map((g) => g.uid), before1, "第二位的貨沒被刷新");
    // 商店選單的「刷新」按鈕（edit op refreshShop，使用者 2026-12-05）：花買的人的白金幣，選單讀的即時貨架（world.loot.shop）也跟著換
    t.ok(!session.forPlayer(1, () => session.edit({ type: "refreshShop" })).ok, "沒有白金幣：按鈕刷新失敗");
    p1.platinum = 2;
    const live1 = w.lootByPlayer[1].shop.filter((g) => !g.sold).map((g) => g.uid);
    t.ok(session.forPlayer(1, () => session.edit({ type: "refreshShop" })).ok, "選單刷新成功");
    t.eq(p1.platinum, 1, "花 1 枚");
    const now1 = w.lootByPlayer[1].shop.filter((g) => !g.sold).map((g) => g.uid);
    t.ok(now1.length === live1.length && now1.every((u) => !live1.includes(u)), "選單看到的貨全部換新");
    // 存檔讀回來：每人的貨架都在（回訪／重連不重抽）
    const saved = JSON.parse(JSON.stringify(run));
    t.eq(saved.players.map((p) => p.shops[node].length), [s0.length, s1.length], "每個人的貨架都存進存檔");
    t.ok(!("shops" in saved), "共用的 run 上沒有貨架");
    // 舊的多人存檔（貨架還是全隊共用一份）：讀進來時留給第一位，其他人之後進自己的貨
    const old = JSON.parse(JSON.stringify(run));
    old.shops = old.players[0].shops; old.players.forEach((p) => { delete p.shops; });
    migrateCoopRun(old);
    t.ok(!("shops" in old) && old.players[0].shops[node].length === s0.length && Object.keys(old.players[1].shops).length === 0, "舊存檔補上每人一份的貨架");
  },

  "詛咒作用在每位英雄：屬性類兩人都吃；心錨每人一個；靜夜只封施放的人；淡憶各封各的；詛咒解除後兩人的英雄都重建"(t) {
    const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
    const start = (curses) => {
      const session = createSession({ content, storage: createMemoryStorage(), coop: true, onWorldCreated: (w) => { w.strictHero = true; } });
      session.newCoopRun({ seed: 21, players: TWO });
      baseRun(session.run).curses = curses.map((id) => ({ id, strength: 3, type: "travel", need: 99, progress: 0 }));
      session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
      return session;
    };
    const plain = start([]).world.heroes.map((h) => h.maxHp);
    // 腦霧（最大生命 −15%）：兩位英雄都變少
    const fog = start(["brain_fog"]);
    t.ok(fog.world.heroes.every((h, i) => h.maxHp < plain[i]), "腦霧：兩人的最大生命都減少");
    // 詛咒解除（清掉）後有人提交 → 兩位英雄都照新的重建
    baseRun(fog.run).curses = [];
    t.ok(fog.forPlayer(0, () => fog.edit({ type: "swapSkills", a: "q", b: "r" })).ok);
    t.eq(fog.world.heroes.map((h) => h.maxHp), plain, "詛咒沒了：不只提交的人，隊友的英雄也重建回原本的最大生命");
    // 心錨：等待時間過後每位英雄各有一個錨
    const anchor = start(["anchor_of_mind"]);
    for (let i = 0; i < 120; i++) anchor.step([idle, idle]);
    t.eq(curseAnchors(anchor.world).map((a) => a.hero.id), anchor.world.heroes.map((h) => h.id), "心錨：每位英雄各一個");
    t.ok(curseBag(anchor.world, anchor.world.heroes[0]) === anchor.world && curseBag(anchor.world, anchor.world.heroes[1]) !== anchor.world, "第一位的資料在 world 上（單人位置不變），第二位另外放");
    // 靜夜：第二位施放 Q → 只有他的 Q/W/E/R 被封
    const night = start(["silent_night"]);
    const nw = night.world;
    nw.entities.filter((e) => e.type === "enemy").forEach((e) => { e.alive = false; });
    for (let i = 0; i < 5; i++) night.step([idle, idle]);
    const [h0, h1] = nw.heroes;
    night.step([idle, { ...idle, q: true, ax: h1.x + 3, ay: h1.y }]);
    for (let i = 0; i < 6; i++) night.step([idle, idle]);
    t.ok(slotLocked(nw, "w", nw.heroes[1]) && slotLocked(nw, "r", nw.heroes[1]), "靜夜：施放的人自己的技能被封");
    t.ok(!["q", "w", "e", "r"].some((k) => slotLocked(nw, k, nw.heroes[0])), "靜夜：隊友沒有被封");
    t.ok(editLocked(nw, { type: "swapSkills", a: "q", b: "r" }, nw.heroes[1]) && !editLocked(nw, { type: "swapSkills", a: "q", b: "r" }, nw.heroes[0]), "被封的人不能編輯那些槽；隊友可以");
    t.ok(h0 && h1);
    // 淡憶：每位英雄各自輪流被封一個槽
    const faint = start(["faint_memory"]);
    for (let i = 0; i < 10; i++) faint.step([idle, idle]);
    const locked = faint.world.heroes.map((h) => ["q", "w", "e", "r"].filter((k) => slotLocked(faint.world, k, h)).length);
    t.eq(locked, [1, 1], "淡憶：兩位英雄各有一個槽被封");
  },

  "清醒夢作用在每位英雄：魚鱗各算各的（被打的人才累積、才扣最大生命）並各自存檔；虛命繩清房後兩人都回復"(t) {
    const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
    const session = createSession({ content, storage: createMemoryStorage(), coop: true, onWorldCreated: (w) => { w.strictHero = true; } });
    session.newCoopRun({ seed: 21, players: TWO, lucidDreams: ["lucid.fish_scales", "lucid.false_lifeline"] });
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const w = session.world, run = baseRun(session.run);
    t.ok(w.lucidFx?.fishScales && w.lucidFx.falseLifeline, "清醒夢有帶進房間");
    const [h0, h1] = w.heroes, max = [h0.maxHp, h1.maxHp];
    const enemy = w.entities.find((e) => e.type === "enemy" && e.alive) ?? { id: 9999, team: "enemy", type: "enemy", alive: true, x: h1.x, y: h1.y, ad: 10, ap: 10 };
    withHero(w, h1, () => dealDamage(w, { source: enemy, target: h1, base: 40, type: "true" }));
    t.ok(fishScalesOf(w, h1) > 0 && fishScalesOf(w, h0) === 0, "只有被打的那位累積魚鱗");
    t.ok(h1.maxHp < max[1] && h0.maxHp === max[0], "只有他的最大生命變少");
    // 清房：魚鱗量各自寫回、虛命繩兩人都回復
    h0.hp = Math.round(h0.maxHp * 0.5); h1.hp = Math.round(h1.maxHp * 0.5);
    const before = [h0.hp, h1.hp];
    session.forPlayer(0, () => session.dev({ type: "clear" })); // 測試指令：通關這個房間
    for (let i = 0; i < 60 * 5 && !run.cleared.includes(run.currentNode); i++) session.step([idle, idle]);
    t.ok(run.cleared.includes(run.currentNode), "房間清掉了");
    for (let i = 0; i < 60; i++) session.step([idle, idle]);
    t.ok(w.heroes[0].hp > before[0] && w.heroes[1].hp > before[1], "虛命繩：兩位英雄都回復");
    t.ok(!(run.lucidState.fishScales > 0) && run.lucidState.fishScales1 > 0, "魚鱗量存在各自的欄位（第一位 0、第二位有值）");
  },

  "過房提案（帶目的地）：在出口按 F 的人選下一個房間 → 倒數 6 秒全隊直接前往；全員準備＝0.4 秒後走；按 G 取消；換目的地＝換提案；手上有物品要等；不合法的節點被拒絕"(t) {
    const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
    const F = { ...idle, interact: true }, G = { ...idle, dismantle: true };
    const open = () => {
      const session = createSession({ content, storage: createMemoryStorage(), coop: true });
      session.newCoopRun({ seed: 21, players: TWO });
      session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
      const w = session.world, run = baseRun(session.run);
      session.forPlayer(0, () => session.dev({ type: "clear" })); // 測試指令：直接通關這間房（出口打開）
      for (let i = 0; i < 240 && !(w.flags.exitOpen && w.flags.cleared); i++) session.step([idle, idle]);
      for (const h of w.heroes) { h.x = w.room.exitAt.x; h.y = w.room.exitAt.y + 0.5; }
      session.step([idle, idle]);
      const options = run.map.nodes[run.currentNode].edges.filter((i) => i !== run.currentNode);
      return { session, w, run, from: run.currentNode, options };
    };
    const ticksUntilLeave = (session, w, cmds, max = 600) => { let n = 0; while (session.view === "room" && session.world === w && n < max) { session.step(cmds(n)); n++; } return n; };
    const asked = (session, i) => session.forPlayer(i, () => session.requestMap);
    const pick = (session, i, node) => session.forPlayer(i, () => { session.requestMap = false; return session.proposeNode(node); });

    let { session, w, run, from, options } = open();
    t.ok(w.flags.exitOpen && options.length >= 1, "出口開了，有地方可以去");
    session.step([F, idle]);
    t.ok(asked(session, 0) && !asked(session, 1) && !session.travelInfo(), "第一位按 F：只有他被請去選目的地，還沒有提案");
    t.ok(!pick(session, 0, from).ok && !pick(session, 0, 9999).ok, "選現在這間或不存在的節點：拒絕");
    const far = run.map.nodes.findIndex((n, i) => i !== from && !options.includes(i));
    if (far >= 0) t.ok(!pick(session, 0, far).ok, "選不相鄰的節點：拒絕");
    t.ok(pick(session, 0, options[0]).ok, "選相鄰的節點：提案成立");
    t.eq([session.travelInfo()?.by, session.travelInfo()?.dest, session.travelInfo()?.ready], [0, options[0], [0]], "提案帶目的地，發起的人算準備好");
    const waited = ticksUntilLeave(session, w, () => [idle, idle]);
    t.ok(waited >= 350 && waited <= 365, `6 秒後全隊離開（等了 ${waited} tick）`);
    t.ok(session.view === "room" && session.world !== w && run.currentNode === options[0], "直接進了選好的房間，不經地圖畫面");
    t.ok(playerRuns(run).every((p) => p.roomEntry?.nodeIndex === options[0] && Number.isFinite(p.roomEntry?.roomSeed)), "每位玩家都有新房間的進房快照");

    ({ session, w, run, from, options } = open());
    session.step([F, idle]); pick(session, 0, options[0]);
    const quick = ticksUntilLeave(session, w, (n) => [idle, n === 0 ? F : idle]);
    t.ok(session.world !== w && quick < 40 && !asked(session, 1), `第二位在出口按 F＝準備（不會再開地圖）：很快就走（${quick} tick）`);

    ({ session, w, run, from, options } = open());
    session.step([F, idle]); pick(session, 0, options[0]);
    session.step([idle, G]);
    t.eq(session.travelInfo(), null, "第二位按 G：提案取消");
    t.eq(ticksUntilLeave(session, w, () => [idle, idle], 420), 420, "取消後不會離開");
    // 取消後第二位自己提案；第一位改選另一個目的地 → 舊提案換成新的
    session.step([idle, F]);
    t.ok(asked(session, 1), "第二位按 F：換他選");
    t.ok(pick(session, 1, options[0]).ok && session.travelInfo().by === 1);
    if (options.length > 1) {
      t.ok(pick(session, 0, options[1]).ok, "第一位選了別的目的地");
      t.eq([session.travelInfo().by, session.travelInfo().dest, session.travelInfo().ready], [0, options[1], [0]], "同時只有一個提案：換成新的，準備重算");
    }

    ({ session, w, run, from, options } = open());
    session.forPlayer(1, () => { session.run.held = { uid: 9999, kind: "essence", id: "essence.near_bastion", quality: 1 }; });
    session.step([F, idle]); pick(session, 0, options[0]);
    t.eq(ticksUntilLeave(session, w, () => [idle, idle], 420), 420, "第二位手上有物品：時間到也不走");
    t.eq(session.travelInfo()?.waiting, [1], "顯示在等誰");
    session.forPlayer(1, () => { session.run.held = null; });
    t.ok(ticksUntilLeave(session, w, () => [idle, idle], 10) < 10 && session.world !== w, "放好之後就走");

    // 提案之後別人不管站在哪裡，按 F＝準備；顯示「幾／幾人準備」；全員準備＝馬上走（不讀秒）；倒地的人不用準備
    ({ session, w, run, from, options } = open());
    w.heroes[1].x += 10; // 第二位離出口很遠
    session.step([F, idle]); pick(session, 0, options[0]);
    t.eq([session.travelInfo().ready, session.travelInfo().need], [[0], [0, 1]], "1／2 人準備");
    session.step([idle, F]);
    t.ok(session.world !== w && run.currentNode === options[0], "遠處的隊友按 F＝準備 → 全員準備，下一個 tick 就走了（不讀秒）");
    const three = [...TWO, { id: "third", name: "第三位", heroId: "hero.verdedge" }];
    const s3 = createSession({ content, storage: createMemoryStorage(), coop: true });
    s3.newCoopRun({ seed: 21, players: three });
    s3.chooseNode(s3.forPlayer(0, () => chooseNextNode(s3.run, { targetRooms: 7 })));
    const w3 = s3.world, idle3 = [idle, idle, idle];
    s3.forPlayer(0, () => s3.dev({ type: "clear" }));
    for (let i = 0; i < 240 && !(w3.flags.exitOpen && w3.flags.cleared); i++) s3.step(idle3);
    w3.heroes[0].x = w3.room.exitAt.x; w3.heroes[0].y = w3.room.exitAt.y + 0.5;
    w3.heroes[2].knockedOut = true; // 第三位倒地：不用他準備
    s3.step(idle3);
    s3.step([F, idle, idle]);
    const dest3 = baseRun(s3.run).map.nodes[baseRun(s3.run).currentNode].edges[0];
    t.ok(s3.forPlayer(0, () => { s3.requestMap = false; return s3.proposeNode(dest3); }).ok);
    t.eq([s3.travelInfo().ready, s3.travelInfo().need], [[0], [0, 1]], "倒地的人不算在要準備的人裡（1／2）");
    s3.step([idle, F, idle]);
    t.ok(s3.world !== w3, "兩位站著的都準備了就走，不等倒地的人");

    // 不在出口旁邊不能提案；只剩一位還能作戰＝選了就走（不用倒數）
    ({ session, w, run, from, options } = open());
    w.heroes[1].x += 12;
    t.eq(pick(session, 1, options[0]).reason, "not-at-exit", "離出口太遠：拒絕");
    w.heroes[1].knockedOut = true;
    session.step([F, idle]);
    t.ok(pick(session, 0, options[0]).ok);
    session.step([idle, idle]);
    t.ok(session.world !== w && run.currentNode === options[0], "只剩一位站著：選了就走");
    t.ok(playerRuns(run)[1].knockedOut && session.world.heroes[1].knockedOut, "倒地的隊友帶到下一間，還是倒地");
  },

  "起點房（多人，startRoom）：開局全隊先進這一區的起點房（已清、出口開著、不算一次旅行）；在出口選下一個房間 → 提案 → 進戰鬥房；每一區的起點房都進得去"(t) {
    const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
    const F = { ...idle, interact: true };
    const storage = createMemoryStorage();
    const session = createSession({ content, storage, coop: true, startRoom: true, onWorldCreated: (w) => { w.strictHero = true; } });
    session.newCoopRun({ seed: 21, players: TWO });
    const run = baseRun(session.run), w = session.world;
    t.eq([session.view, run.phase, run.currentNode, w?.nodeType], ["room", "room", 0, "start"], "開局就在起點房裡（不是地圖畫面）");
    t.ok(w.heroes.length === 2 && w.flags.cleared && w.flags.exitOpen && !!w.room.exitAt, "兩位英雄都在；房間已清、出口開著");
    t.ok(!w.entities.some((e) => e.type === "enemy" && e.alive), "起點房沒有敵人");
    t.eq([run.visited, run.cleared, run.map.hunter?.turn ?? 0], [[0], [0], 0], "不算一次旅行（獵人沒有推進）");
    t.ok(playerRuns(run).every((p) => p.roomEntry?.nodeIndex === 0 && Number.isFinite(p.roomEntry.roomSeed)), "每位玩家都有進房快照（存檔讀得回來）");
    // 重新整理（房主讀檔）：還是在起點房
    const again = createSession({ content, storage, coop: true, startRoom: true });
    t.ok(again.continueRun().ok && again.view === "room" && again.world.nodeType === "start", "續玩：回到起點房");
    // 在出口選下一個房間
    for (const h of w.heroes) { h.x = w.room.exitAt.x; h.y = w.room.exitAt.y + 0.5; }
    session.step([idle, idle]);
    session.step([idle, F]);
    t.ok(session.forPlayer(1, () => session.requestMap), "第二位在出口按 F：請他選下一個房間（不是只有房主能選）");
    const dest = run.map.nodes[0].edges[0];
    t.ok(session.forPlayer(1, () => { session.requestMap = false; return session.proposeNode(dest); }).ok, "提案成立");
    session.step([F, idle]);
    t.ok(session.world !== w && run.currentNode === dest && session.view === "room", "全員準備 → 進了選的房間");
    t.eq(run.visited, [0, dest], "這才算第一次旅行");
    // 每一區的起點房都建得起來、有出口
    const zones = content.all("zone").filter((z) => z.params.roomPools?.start?.length && !z.params.world?.useSpecialGeneration);
    t.ok(zones.length >= 6, `有起點房的區域 ${zones.length} 個`);
    for (const z of zones) {
      const s2 = createSession({ content, storage: createMemoryStorage(), coop: true, startRoom: true });
      s2.newCoopRun({ seed: 5, players: TWO });
      const r = s2.forPlayer(0, () => s2.dev({ type: "zone", id: z.id }));
      if (r && r.ok === false) continue; // 這一區不能用測試指令直接去（例：特殊區域）
      if (s2.view !== "room") s2.enterStartRoom();
      const w2 = s2.world;
      t.ok(s2.view === "room" && w2?.nodeType === "start" && !!w2.room.exitAt && w2.flags.exitOpen, `${z.id} 的起點房進得去、出口開著`);
      for (let i = 0; i < 30; i++) s2.step([idle, idle]);
    }
  },

  "多人續玩：存檔讀得回來（每位玩家的配裝、金幣都在）；可以排除沒到場的人；單人存檔照樣讀得了"(t) {
    const storage = createMemoryStorage();
    const first = playCoop({ storage, rooms: 2, seed: 21 });
    const before = JSON.parse(JSON.stringify(baseRun(first.run)));
    const again = createSession({ content, storage, coop: true });
    const r = again.continueRun();
    t.ok(r.ok, `讀檔：${r.error ?? ""}`);
    const run = baseRun(again.run);
    t.eq(run.players.map((p) => [p.id, p.heroId, p.gold, p.level]), before.players.map((p) => [p.id, p.heroId, p.gold, p.level]), "每位玩家的狀態都還原");
    t.eq(run.cleared, before.cleared);
    // 排除第二位再續玩
    const env = JSON.parse(storage.getItem(COOP_SAVE_KEY));
    t.eq(keepPlayers(env.run, ["host"]), 1);
    storage.setItem(COOP_SAVE_KEY, JSON.stringify(env));
    const solo = createSession({ content, storage, coop: true });
    t.ok(solo.continueRun().ok && baseRun(solo.run).players.length === 1, "剩一個人也讀得了（仍是多人的一局）");
    if (solo.view === "map") solo.chooseNode(solo.forPlayer(0, () => chooseNextNode(solo.run, { targetRooms: 7 })));
    t.eq(solo.world.heroes.length, 1);
    const single = createSession({ content, storage });
    single.newRun({ seed: 3, heroId: "hero.verdedge" });
    t.ok(createSession({ content, storage }).continueRun().ok, "單人續玩不受影響");
  },

  "給隊友金幣／夢塵：從自己扣、加到隊友；不能給自己、不能超過自己有的、不能是負數或小數；世界上留一個事件；單人沒有這個操作"(t) {
    const session = createSession({ content, storage: createMemoryStorage(), coop: true });
    session.newCoopRun({ seed: 5, players: TWO });
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const [a, b] = playerRuns(session.run);
    a.gold = 120; a.dust = 30; b.gold = 5; b.dust = 0;
    const give = (seat, op) => session.forPlayer(seat, () => session.edit({ type: "give", ...op }));
    t.ok(give(0, { to: 1, currency: "gold", amount: 50 }).ok, "給 50 金幣");
    t.eq([a.gold, b.gold], [70, 55], "金幣從第一位移到第二位");
    t.ok(give(0, { to: 1, currency: "dust", amount: 30 }).ok, "給全部夢塵");
    t.eq([a.dust, b.dust], [0, 30]);
    t.eq(session.world.lootByPlayer.map((l) => [l.gold, l.dust]), [[70, 0], [55, 30]], "畫面讀的那一份也更新了");
    t.eq(session.world.events.filter((e) => e.kind === "coop.give").map((e) => [e.from, e.to, e.currency, e.amount]), [[0, 1, "gold", 50], [0, 1, "dust", 30]], "留下事件（聊天欄記一行）");
    for (const [op, why] of [[{ to: 0, currency: "gold", amount: 10 }, "給自己"], [{ to: 7, currency: "gold", amount: 10 }, "沒有這個座位"], [{ to: 1, currency: "gold", amount: 71 }, "超過自己有的"],
      [{ to: 1, currency: "gold", amount: -5 }, "負數"], [{ to: 1, currency: "gold", amount: 1.5 }, "小數"], [{ to: 1, currency: "platinum", amount: 1 }, "別種貨幣"], [{ to: 1, currency: "dust", amount: 1 }, "沒有夢塵了"]]) t.ok(!give(0, op).ok, `拒絕：${why}`);
    t.eq([a.gold, b.gold, a.dust, b.dust], [70, 55, 0, 30], "被拒絕的都沒有動到");
    session.world.heroes[1].left = true;
    t.ok(!give(0, { to: 1, currency: "gold", amount: 10 }).ok, "拒絕：對方已經離開");
    session.world.heroes[1].left = false;
    t.ok(give(1, { to: 0, currency: "gold", amount: 55 }).ok, "第二位也能給回去");
    t.eq([a.gold, b.gold], [125, 0]);
    const single = createSession({ content, storage: createMemoryStorage() });
    single.newRun({ seed: 3, heroId: "hero.verdedge" });
    single.chooseNode(chooseNextNode(single.run, { targetRooms: 7 }));
    t.ok(!single.edit({ type: "give", to: 1, currency: "gold", amount: 1 }).ok, "單人：拒絕");
  },

  "精華也能分享：一位丟到地上，隊友撿得起來、可以裝上（使用者 2026-12-04 問：記憶可以分享，精華可以嗎）"(t) {
    const session = createSession({ content, storage: createMemoryStorage(), coop: true });
    session.newCoopRun({ seed: 5, players: TWO });
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const base = baseRun(session.run), [a, b] = playerRuns(session.run);
    a.held = { kind: "essence", uid: base.uidSeq++, id: "essence.gift_blossom", quality: 100 };
    const uid = a.held.uid, [ha, hb] = session.world.heroes;
    t.ok(dropHeld(a, ha).ok, "第一位丟下");
    const item = base.items[base.currentNode].find((it) => it.uid === uid);
    t.ok(item && !item.claim, "丟下的精華在地上、沒有保留給誰");
    t.ok(pickUp(content, b, uid, hb).ok, "第二位撿得起來");
    t.ok(b.held?.uid === uid || Object.values(b.equipment.gems).flat().some((g) => g?.uid === uid), "到了第二位手上");
    t.ok(!a.held && !Object.values(a.equipment.gems).flat().some((g) => g?.uid === uid), "第一位身上沒有了");
    // 保留給第一位的精華（祭壇、商店來的都帶 claim）：撿起、裝上、再丟出去 → 隊友撿得到
    const gem = { kind: "essence", uid: base.uidSeq++, id: "essence.kitchen_spice", quality: 80, claim: a.playerId, x: ha.x, y: ha.y };
    (base.items[base.currentNode] ??= []).push(gem);
    t.ok(pickUp(content, a, gem.uid, ha).ok && a.held?.uid === gem.uid, "第一位撿起保留給他的精華");
    t.ok(!("claim" in a.held), "到手之後保留就失效");
    t.ok(dropHeld(a, ha).ok, "丟出去");
    const back = base.items[base.currentNode].find((it) => it.uid === gem.uid);
    t.ok(back && !back.claim, "地上的不再保留給誰");
    t.ok(!session.forPlayer(1, () => session.reservedForOther?.(session.world, back)), "隊友不會被擋");
    b.held = null;
    t.ok(pickUp(content, b, gem.uid, hb).ok, "隊友撿得起來");
  },
  "結局放下手上的物品：每位玩家手上的都放下（放在自己腳邊），不是只有第一位"(t) {
    const session = createSession({ content, storage: createMemoryStorage(), coop: true });
    session.newCoopRun({ seed: 5, players: TWO });
    session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
    const base = baseRun(session.run), [a, b] = playerRuns(session.run);
    a.held = { kind: "essence", uid: base.uidSeq++, id: "essence.gift_blossom", quality: 100 };
    b.held = { kind: "essence", uid: base.uidSeq++, id: "essence.kitchen_spice", quality: 100 };
    const uids = [a.held.uid, b.held.uid], before = (base.items[base.currentNode] ?? []).length;
    session.world.flags.dropHeldRequested = true;
    session.step(botCommands(session));
    t.eq([a.held, b.held], [null, null], "兩位手上都空了");
    const dropped = base.items[base.currentNode].filter((it) => uids.includes(it.uid));
    t.eq(dropped.length, 2, "兩件都在地上");
    t.eq(base.items[base.currentNode].length, before + 2);
  },
};
