// 遊戲流程驅動（瀏覽器與測試共用）：把「一局 run」和「目前房間 world」接在一起，
// 並在安全節點自動存檔。畫面層只要呼叫這裡的方法、讀 session.view 決定顯示什麼。
//
// view（畫面該顯示什麼）：
//   "title"   標題（可能有續玩）      "map"     地圖選路
//   "room"    房間中（world 有值）    "results" 結算
//
// 房間內的物品互動都從「模擬的按鍵」來（F 互動、G 拆解、拿著東西時按技能鍵＝放進那個槽），
// 所以錄下的命令就能完整重播。編輯模式（Ctrl＋滑鼠拖曳）走 session.edit(op)，錄成腳本的 op。

import { devOp } from "./dev_tools.js";
import { createWorld, stepWorld, ticks, emit, moveEntity } from "../sim/world.js";
import { rebuildHero } from "../sim/hero.js";
import { dist } from "../sim/geometry.js";
import {
  newRun, enterNode, roomSetup, onRoomCleared, onHeroDied, summarizeWorld, heroSetupOf, leaveRoom,
  advanceZone, concludeEnding, enterDreamZone, leaveFinalZone, hasStartRoom, enterStartRoom, useShrine, bossSoulUse, bossSoulBurst, stockShopFor, buyItem, hasMerchant, sellHeld, useGuidance, prayAnitya, absorbSmallSoul, petCat, upgradeItem, dismantleEquipped, sellEquipped, pickUp, placeHeld, dropHeld, dismantle, swapSkills, swapGems, unequip, dropMiniBossReward, refreshShop, ACTIVE_SLOTS,
} from "./run.js";
import { createSaveStore } from "./save.js";
import { applyWorldFlags } from "./run_events.js";
import { useRoomProp, useEditShrine, placeHatredChaos, EDIT_CONTEXT, EDIT_SHRINES } from "./room_props.js";
import { applyRunEffects } from "../sim/batches/roommods_more.js";
import { nearExit } from "../sim/room_sections.js";
import { shopStandPositions } from "./shop_stands.js";
import { merchantFled } from "./hunted_room.js";
import { withAntechamber, antechamberReached, finishAntechamber } from "./boss_antechamber.js";
import { tutorialRun, tutorialSetup } from "./tutorial.js";
import { tickTutorialLessons } from "./tutorial_lessons.js";
import { knockPrimusDoor } from "../sim/batches/zone_special_primus_door.js";
import { isLoopEnd } from "./loop.js";
import { runZones } from "./run.js";
import { syncLucidFromWorld, lucidGuidance } from "./lucid_run.js"; // 清醒夢：魚鱗／宿命沼寫回、指引祭壇
import { editLocked } from "../sim/curses.js"; // 詛咒「淡憶」：封住的槽不能編輯
import { isCoop, baseRun, playerRun, playerRuns, playerCount, newCoopRun, spreadRoomEntry, migrateCoopRun, giveCurrency } from "./players.js"; // 多人：每位玩家的視角
import { pushFocus, popFocus, isActiveHero, isPresentHero } from "../sim/heroes.js";
import { guidanceBurst } from "../sim/room_mods.js"; // 指引祭壇的回復大圈
import { heroMaxHp } from "./run.js";
import { COOP_SAVE_KEY, COOP_RESULT_KEY } from "./save.js";
import { isAdjacent } from "./mapgen.js";
import { starsOnTrade, dustIncome } from "./star_effects.js"; // 星座「買賣藥香」、「夢塵癮」
import { dropRegenOrb } from "../sim/progression.js";

export const INTERACT_RANGE = 2.6; // 祭壇／營火
export const PICKUP_RANGE = 1.6; // 地上物品
const SHRINE_DELAY = 0.5; // 規格：互動後 0.5 秒掉出物品
const RIFT_OFFSET = 6; // 「初始之夢」裂隙：放在出口旁這麼多格（離出口與祭壇都超過互動距離，F 不會搶到；假設）
const DEFEAT_DELAY = 4; // 全倒後幾秒才進結算（規格 RUN_PROGRESSION「失敗與結局」：≥ 4 秒）
const RIFT_CONFIRM = 3; // 裂隙（與要確認的出口）要在這幾秒內再按一次 F 才走（代替規格的「是／取消」確認視窗；假設）
/** 用 room_props.js useRoomProp 處理的道具種類（F）。 */
const MORE_PROPS = ["choice", "pot", "disintegration", "stash", "destiny", "strayMemory", "hatred", "fallenStar", "hatredReward", "artifactGiver", "backpack"]; // backpack：獵人佔領的商人房（src/run/hunted_room.js） // artifactGiver：樞光庭起點房的神器給予者
/** 英雄是用哪份配裝＋局內效果建的（這些變了才重建英雄）。 */
const equipKeyOf = (run) => JSON.stringify([run.equipment, run.smallSoul ?? 0, run.chaos ?? null, (run.curses ?? []).map((c) => [c.id, c.strength])]); // permStats 不在這裡：房內已經加過，只記錄給下一次建英雄

/**
 * coop：多人的 session（房主端）。存檔用多人自己的 key；s.run 在「處理某位玩家」時是那位玩家的視角（src/run/players.js），
 * 其他時候是共用的 run。單人（coop＝false）跟以前完全一樣。
 */
/** startRoom（多人）：開局與換區後先進那一區的「起點房」，在出口選下一個房間（規格；使用者 2026-12-01）。沒開＝直接到地圖畫面由第一位選（測試預設）。 */
export function createSession({ content, storage, onWorldCreated = null, chooseBossUpgrade = false, coop = false, startRoom = false }) {
  const store = createSaveStore(storage, coop ? { save: COOP_SAVE_KEY, result: COOP_RESULT_KEY } : undefined);
  const saveRun = store.save;
  store.save = (run) => (run?.tutorial ? undefined : saveRun(baseRun(run))); // 教學（run.tutorial）永遠不寫續玩存檔（src/run/tutorial.js）；多人：存共用的那份
  let runRef = null; // 共用的 run（單人＝唯一的 run）
  let seat = null; // 正在處理第幾位玩家（多人；forPlayer 設定）
  const equipKeys = []; // 每位玩家的英雄是用哪份配裝建的
  const editRequests = []; // 每位玩家「請打開編輯面板」的請求（首領之魂）
  const mapRequests = []; // 每位玩家「請打開地圖選下一個房間」的請求（多人：在出口按 F）
  const s = {
    content, store,
    world: null,
    view: "title",
    deathTimer: 0,
    victoryTimer: 0,
    shrineAt: -1, // 祭壇啟動中：在這個 tick 掉出物品
    chooseBossUpgrade, // 瀏覽器：首領之魂打開編輯面板讓玩家選要升級哪一件（測試／機器人＝false，照舊隨機）
    // requestEdit（下面定義）：給介面：請打開編輯面板（首領之魂）。多人：每個座位各一個
    log: [], // 流程紀錄（驗收比對用）：{ type, ... }

    hasContinue: () => store.hasSave(),

    newRun(opts) {
      s.run = newRun(content, opts);
      s.world = null;
      s.view = "map";
      s.log.push({ type: "newRun", seed: opts.seed, heroId: opts.heroId, picks: opts.picks ?? null, mirageSkin: !!s.run.mirageSkin, ...(s.run.lucidDreams ? { lucidDreams: s.run.lucidDreams } : {}), ...(s.run.limbo ? { limbo: s.run.limbo.depth } : {}) });
      store.save(s.run); // 安全節點：選角開局
    },

    /** 讀取續玩。phase=room → 從進房節點重建房間（遭遇中重開）；已清的房間保留地上物品。 */
    continueRun() {
      const loaded = store.load(content);
      if (!loaded.ok) return loaded;
      s.run = loaded.run;
      migrateCoopRun(s.run); // 舊的多人存檔補上每人一份的欄位（商店）
      s.world = null;
      s.log.push({ type: "continue", phase: s.run.phase, node: s.run.currentNode });
      if (s.run.phase === "room") buildWorld();
      else { s.view = "map"; enterStartIfAny(); } // 多人：存在地圖上的檔（剛開局、剛換區）接著進起點房
      return { ok: true };
    },

    /** 進入節點（地圖選路）。opts.direct：房間直接指定的下一個節點（樞光庭，不經地圖）。 */
    chooseNode(index, opts) {
      const setup = forPlayer(0, () => enterNode(content, s.run, index, opts)); // 多人：由第一位的視角進房（共用的地圖、獵人只推進一次）
      spreadRoomEntry(s.run); // 多人：每位玩家各自的進房快照
      if (coopRun()) runRef.players.forEach((_, i) => { if (i > 0) forPlayer(i, () => stockShopFor(content, s.run, index)); }); // 多人：其他人各進自己的貨（商店每人一份）
      s.log.push({ type: "enter", node: index, roomId: setup.roomId, nodeType: setup.nodeType });
      store.save(s.run); // 安全節點：進房前
      buildWorld();
    },

    /**
     * 教學（規格教學房 room.0147）：獨立入口，大廳／標題可以直接呼叫。不經地圖、不寫存檔；走進裂隙離開後 view 回到 "title"、tutorialDone＝true。
     * opts：{ heroId（預設燧痕，規格教學角色）, seed }。
     */
    startTutorial(opts = {}) {
      s.run = tutorialRun(content, opts);
      s.world = null;
      s.tutorialDone = false;
      s.log.push({ type: "tutorial", heroId: s.run.heroId });
      buildWorld();
    },

    /** 重打此房：從存檔的進房節點重建（同種子＝同遭遇）。 */
    restartRoom() {
      const loaded = store.load(content);
      if (!loaded.ok || loaded.run.phase !== "room") return false;
      s.run = loaded.run;
      s.log.push({ type: "restartRoom", node: s.run.currentNode });
      buildWorld();
      return true;
    },

    /** 推進一個 tick。單人：command＝那位玩家的命令。多人：陣列，照座位（沒有的給 null）。 */
    step(command) {
      const w = s.world;
      if (!w || s.view === "results") return;
      if (coopRun()) {
        const commands = runRef.players.map((_, i) => forPlayer(i, () => placeByKey(w, (Array.isArray(command) ? command[i] : i === 0 ? command : null) ?? null)));
        stepWorld(w, commands);
        return afterStepCoop(w);
      }
      stepWorld(w, placeByKey(w, command));
      afterStep(w);
    },

    /**
     * 編輯模式的操作（一次提交）：
     *   { type:"swapSkills", a, b } { type:"swapGems", from:{slot,index}, to:{slot,index} }
     *   { type:"unequip", target:{ kind:"skill"|"essence", slot, index? } } { type:"place", slot } { type:"dropHeld" }
     *   { type:"dismantle"|"sell", target:{ kind:"skill"|"essence"|"held", slot?, index? } }（賣出只在商人房）
     */
    edit(op) {
      const run = s.run, hero = s.world?.hero;
      if (op?.type === "give") { // 多人：把金幣／夢塵給隊友（倒地、終局鎖編輯時也能給；檢查在 giveCurrency）
        if (!run || run.phase !== "room" || !s.world) return { ok: false, reason: "not-in-room" };
        const r = s.world.heroes[op.to]?.left ? { ok: false, reason: "left" } : giveCurrency(run, op.to, op.currency, op.amount); // 已經離開的人不收（錢會消失）
        if (r.ok) emit(s.world, "coop.give", { from: r.from, to: r.to, currency: r.currency, amount: r.amount });
        return commit("give", r, op);
      }
      if (!run || run.phase !== "room" || !hero?.alive) return { ok: false, reason: "not-in-room" };
      if (s.world.flags.editLocked) return { ok: false, reason: "locked" }; // 終局：技能編輯鎖（三誓斷界者死亡後）
      if (editLocked(s.world, op, hero)) return { ok: false, reason: "locked" }; // 詛咒「淡憶」：被封住的槽不能編輯（src/sim/curses.js）
      if (op.type === "buy") return buyFromMenu(op.uid); // 商店選單（編輯面板的「商人」區）
      if (op.type === "refreshShop") return refreshFromMenu(); // 商店選單的「刷新」按鈕（白金幣）
      const r = op.type === "swapSkills" ? swapSkills(run, op.a, op.b)
        : op.type === "swapGems" ? swapGems(run, op.from, op.to)
        : op.type === "unequip" ? unequip(run, op.target, hero)
        : op.type === "place" ? placeHeld(content, run, op.slot, hero)
        : op.type === "dropHeld" ? dropHeld(run, hero)
        : op.type === "dismantle" ? dismantleEquipped(content, run, op.target)
        : op.type === "sell" ? sellEquipped(content, run, op.target)
        : op.type === "upgrade" ? editUpgrade(op.target)
        : { ok: false, reason: "unknown-op" };
      if (r.ok && op.type === "sell") tradePotion(s.world);
      if (r.ok && (op.type === "dismantle" || op.type === "sell")) emit(s.world, op.type === "sell" ? "item.sell" : "item.dismantle", { x: hero.x, y: hero.y, gained: r.gained });
      if (r.ok && r.event) emit(s.world, r.event, { x: hero.x, y: hero.y, ...r });
      if (!r.ok && op.type === "upgrade") emit(s.world, "loadout.denied", { reason: r.reason });
      return commit(op.type, r, op);
    },

    /** 測試控制台的操作（src/run/dev_tools.js；介面 src/ui/dev_console.js）。 */
    dev(op) {
      return devOp(s, op, { commit, syncLoot, buildWorld });
    },

    /** 出口等待確認中（樞光庭起點房按過一次 F；HUD 換提示）。 */
    exitConfirming: () => !!s.world && s.exitConfirmUntil > s.world.tick,
    loopExit: () => !!s.world && loopExitHere(), // 這個出口通往下一週目（HUD 提示「再按一次：進入第 N 週目」）

    /** 目前英雄附近可互動的東西（UI 提示與機器人用）。 */
    nearby() {
      const w = s.world;
      if (!w) return null;
      return nearbyTarget(w);
    },
  };

  /** 手上拿著東西時，技能鍵＝「放進這個槽」（不施放）。回傳要交給模擬的命令。 */
  function placeByKey(w, command) {
    if (s.run.held && command) {
      const slot = ACTIVE_SLOTS.find((k) => command[k]);
      if (slot) {
        command = { ...command, q: false, w: false, e: false, r: false };
        const r = commit("place", placeHeld(content, s.run, slot, w.hero), { slot });
        if (!r.ok) emit(w, "loadout.denied", { reason: r.reason, slot });
      }
    }
    return command;
  }

  function buildWorld() {
    const setupOf = () => (s.run.tutorial ? tutorialSetup(content, s.run) : withAntechamber(content, s.run, roomSetup(content, s.run))); // 教學房（src/run/tutorial.js）；首領節點先走前廳（src/run/boss_antechamber.js）
    const setups = coopRun() ? runRef.players.map((_, i) => forPlayer(i, setupOf)) : [setupOf()]; // 多人：每位玩家算自己的英雄設定（房間設定用第一位的）
    const setup = setups[0];
    if (coopRun() && setup.lucid) setup.lucid.fishScalesAll = setups.map((x) => x.lucid?.fishScales ?? 0); // 清醒夢「魚鱗」：每位玩家各自的累積量
    s.world = createWorld(coopRun() ? { ...setup, heroSetups: setups.map((x) => x.heroSetup) } : setup);
    s.world.devGod = !!s.devGod; // 測試控制台的 god
    s.world.devNoCd = !!s.devNoCd; // 測試控制台的 nocd
    s.world.huntLevel = s.run.map.hunter?.huntLevel ?? 0; // 獵殺威脅等級（忘咆等技能讀）
    if (coopRun()) s.world.party = runRef.players.map((p) => ({ id: p.id, name: p.name })); // 多人：隊伍名單（照座位；HUD 的隊友框用）
    s.world.heroes.forEach((hero, i) => applyRunEffects(s.world, hero, { ...setups[i].heroSetup.runFx, fillCharges: true }, setups[i].heroSetup.hp)); // 混沌祭壇屬性、詛咒（跨房）；進房補滿迴避充能
    s.travel = null; // 多人的過房提案
    s.travelDest = null; // 提案通過後要直接前往的節點
    s.travelGo = null; // 這個 tick 要離開房間（"exit"｜"dream"）
    mapRequests.length = 0;
    s.deathTimer = 0;
    s.victoryTimer = 0;
    s.riftConfirmUntil = -1;
    s.exitConfirmUntil = -1;
    s.shrineAt = -1;
    s.unsavedCommits = false; // 戰鬥中有沒有被擋下、還沒寫進存檔的提交（midRunSaveAllowed）
    if (coopRun()) runRef.players.forEach((_, i) => forPlayer(i, () => { s.equipKey = equipKeyOf(s.run); }));
    else s.equipKey = equipKeyOf(s.run);
    s.clearMark = setup.alreadyCleared ? { dust: 0, gold: 0, broken: 0 } : null; // 清房後撿到的夢塵／金幣（星塵、清房後才打的礦石）也要寫回
    s.view = "room";
    settleProps(s.world);
    syncLoot();
    for (const c of s.run.liftedCurses ?? []) emit(s.world, "rmm.curseLifted", { x: s.world.heroes[0].x, y: s.world.heroes[0].y, id: c.id }); // 走進房間時解除的詛咒
    s.run.liftedCurses = [];
    onWorldCreated?.(s.world);
  }

  // s.run：單人＝那一局；多人＝正在處理的玩家的視角（沒有在處理誰＝共用的 run，上面沒有配裝、金幣等每人欄位）
  Object.defineProperty(s, "run", {
    get: () => (runRef && seat !== null ? playerRun(runRef, seat) : runRef),
    set: (v) => { runRef = v ? baseRun(v) : v; },
    enumerable: true,
  });
  // s.equipKey：目前（這位玩家的）英雄是用哪份配裝建的（配裝真的變了才重建英雄）
  Object.defineProperty(s, "equipKey", { get: () => equipKeys[seat ?? 0] ?? "", set: (v) => { equipKeys[seat ?? 0] = v; }, enumerable: true });
  // s.requestEdit：請（這位玩家的）介面打開編輯面板。房主自己的介面直接讀；其他座位由 src/net/host.js 轉給客端
  Object.defineProperty(s, "requestEdit", { get: () => !!editRequests[seat ?? 0], set: (v) => { editRequests[seat ?? 0] = !!v; }, enumerable: true });
  // s.requestMap：請（這位玩家的）介面打開地圖，讓他選全隊的下一個房間（多人的過房提案；選好後呼叫 s.proposeNode）
  Object.defineProperty(s, "requestMap", { get: () => !!mapRequests[seat ?? 0], set: (v) => { mapRequests[seat ?? 0] = !!v; }, enumerable: true });
  const coopRun = () => isCoop(runRef);
  /** 以第 i 位玩家的身分執行 fn：s.run＝他的視角、world.hero＝他的英雄、world.loot＝他看到的那一份（商店每人不同）。單人直接執行。 */
  function forPlayer(i, fn, w = s.world) { // w：要對準哪個房間（預設＝目前的；剛離開房間時要指定舊的那個）
    if (!coopRun()) return fn();
    const prev = seat, hero = w?.heroes[i] ?? null;
    seat = i;
    if (hero) pushFocus(w, hero);
    if (w?.lootByPlayer?.[i]) w.loot = w.lootByPlayer[i];
    try { return fn(); } finally {
      if (hero) popFocus(w);
      seat = prev;
      if (w?.lootByPlayer) w.loot = w.lootByPlayer[prev ?? 0] ?? w.loot; // 換回外面那位的（中途 syncLoot 重算過也拿新的）
    }
  }
  s.forPlayer = forPlayer;
  /** 多人：開一局（opts 見 src/run/players.js newCoopRun）。 */
  s.newCoopRun = (opts) => {
    if (!coop) throw new Error("這個 session 不是多人的（createSession({ coop: true })）");
    s.run = newCoopRun(content, opts);
    s.world = null;
    s.view = "map";
    s.log.push({ type: "newCoopRun", seed: opts.seed, heroes: opts.players.map((p) => p.heroId) });
    store.save(s.run);
    enterStartIfAny();
  };
  /**
   * 多人（startRoom 開著）：現在在地圖上、這一區有起點房 → 全隊進起點房（已清、出口開著；有人在出口按 F 選下一個房間＝提案）。
   * 這樣開局與換區後就不用「房主在地圖畫面替大家選」。回傳有沒有進。
   */
  s.enterStartRoom = () => enterStartIfAny(); // 測試控制台換區之後、測試用
  function enterStartIfAny() {
    if (!coop || !startRoom || !coopRun() || !hasStartRoom(content, runRef)) return false;
    forPlayer(0, () => enterStartRoom(content, s.run));
    spreadRoomEntry(s.run);
    s.log.push({ type: "enterStart", node: runRef.currentNode, roomId: runRef.map.nodes[runRef.currentNode].roomId });
    store.save(s.run);
    buildWorld();
    return true;
  }

  /** 把 run 裡這個房間的祭壇／地上物品同步給 world（顯示與機器人讀）。多人：每位玩家一份（world.lootByPlayer），world.loot＝正在處理的那位的（沒有在處理誰＝第一位的）。 */
  function syncLoot() {
    if (!coopRun() || !s.world) return syncLootFor();
    const w = s.world;
    const list = runRef.players.map((_, i) => forPlayer(i, () => { syncLootFor(); return w.loot; }));
    w.lootByPlayer = list;
    w.loot = list[seat ?? 0];
  }
  function syncLootFor() {
    const w = s.world, run = s.run;
    if (!w) return;
    const node = run.currentNode;
    const shrine = run.shrines[node] ?? null;
    // 商人貨架：依房間的 shopStands 擺位置（已賣出的不顯示）
    const fled = merchantFled(run.map.nodes[node]); // 被獵人佔領：商人撤離（src/run/hunted_room.js）
    const goods = fled ? [] : run.shops[node] ?? [];
    const stands = shopStandPositions(w.room.def?.params?.shopStands ? w.room.def.params : content.get(w.roomId).params, goods.length); // 6–10 件：多的攤位排在外圈（shop_stands.js）
    const shop = goods.map((g, i) => ({ ...g, x: stands[i]?.x ?? 15, y: stands[i]?.y ?? 12 })).filter((g) => !g.sold);
    // 房間修飾器的道具（指引祭壇、升級之井；金礦石是模擬實體）
    const props = (run.roomProps?.[node] ?? []).map((p, index) => ({ ...p, index, lockedNow: !!p.locked && !run.cleared.includes(node) })).filter((p) => p.kind !== "goldStone" && p.kind !== "dreamStone") // 礦石是模擬實體（src/sim/room_mods.js），不是 F 互動的道具
      .filter((p) => p.owner === undefined || p.owner === run.playerId); // 多人：只屬於某位玩家的道具（料理鍋）別人看不到
    const rift = run.dreamRift?.node === node && run.dreamRift.x !== undefined ? { x: run.dreamRift.x, y: run.dreamRift.y, confirm: s.riftConfirmUntil > w.tick } : null; // 「初始之夢」裂隙（畫面、HUD 讀）
    const unmanned = content.get(w.roomId).params.fixedProps?.find((f) => f.kind === "unmannedMerchant"); // 無人商店（樞光庭起點房）：看不見的商人，一樣能賣東西
    w.loot = { node, shrine, dreamRift: rift, items: run.items[node] ?? [], held: run.held, dust: run.dust, gold: run.gold, equipment: run.equipment, shop, merchant: w.nodeType === "merchant" && !fled ? w.room.altar : unmanned ? { x: unmanned.x, y: unmanned.y } : null, merchantHidden: !!unmanned && w.nodeType !== "merchant", props, mods: run.map.nodes[node].mods ?? [], placeKey: `${run.loopIndex ?? 0}:${run.zoneIndex ?? 0}:${node}` }; // placeKey：這個房間在整局裡的身分（週目:區域:節點；星座「敲竹槓」記每位商人的上限）
    w.flags.altarReady = !!(shrine && !shrine.used && s.shrineAt < 0);
    w.flags.altarClaimed = !!shrine?.used;
  }

  /** 套用一次提交：成功 → 紀錄、存檔、（配裝有變才）依新配裝重建英雄、同步畫面。 */
  /** 把技能的跨房狀態（技能資料 persistKeys）寫回 run.itemState、精華的狀態（gem.state）寫回 run.gemState（都依 uid）、星座的狀態寫回 run.starState（依星 id）。 */
  function syncPersist(w) {
    if (!w?.hero) return;
    syncLucidFromWorld(s.run, w); // 清醒夢：魚鱗量、宿命沼的擊殺時間（沒選時什麼都不做）
    for (const sk of Object.values(w.hero.skills)) {
      const keys = sk?.params?.persistKeys ?? sk?.def?.persistKeys; // params.persistKeys：星座加的（stars_more_skill.js set）
      if (!keys || !sk.uid) continue;
      s.run.itemState = s.run.itemState ?? {};
      s.run.itemState[sk.uid] = Object.fromEntries(keys.map((k) => [k, sk.state[k]]));
    }
    // 星座：只寫有內容的狀態（依星 id；沒有這類星時存檔完全不變）
    for (const [id, st] of Object.entries(w.hero.starState ?? {})) {
      if (!st || !Object.keys(st).length) continue;
      s.run.starState = s.run.starState ?? {};
      s.run.starState[id] = structuredClone(st);
    }
    // 精華：只寫有內容的狀態（沒有這類精華時存檔完全不變）
    for (const [uid, st] of Object.entries(w.hero.gemState ?? {})) {
      if (!st || !Object.keys(st).length) continue;
      s.run.gemState = s.run.gemState ?? {};
      s.run.gemState[uid] = structuredClone(st);
    }
  }

  /** （這位玩家的）配裝或局內效果變了 → 依新的重建他的英雄。沒變就什麼都不做。多人要在 forPlayer 裡呼叫。 */
  function refreshHero(w, type) {
    const key = equipKeyOf(s.run);
    if (!w || key === s.equipKey) return;
    {
      s.equipKey = key;
      const old = w.hero;
      let hp = w.hero.hp;
      const dodge = w.hero.skills.movement?.charges;
      // 盾心卸下（規格 ESSENCE_SHIELD_CORE）：生命＝max(1, 裝備時的生命比例 × 新最大生命)
      const equippedUids = new Set(Object.values(s.run.equipment.gems).flat().filter(Boolean).map((g) => g.uid));
      let refill = null;
      for (const [uid, st] of Object.entries(s.run.gemState ?? {})) {
        if (st?.savedRatio !== undefined && !equippedUids.has(Number(uid))) { refill = st.savedRatio; delete s.run.gemState[uid]; }
      }
      const setup = heroSetupOf(s.run, hp);
      rebuildHero(w, setup);
      if (coopRun()) { // 多人：倒地、失聯、離開的狀態不是配裝的一部分，重建後照舊
        for (const k of ["knockedOut", "downTick", "away", "left", "hidden"]) if (old[k] !== undefined) w.hero[k] = old[k];
        if (old.knockedOut || old.left) w.hero.hittable = false;
      }
      if (refill !== null) { hp = Math.max(1, Math.round(refill * w.hero.maxHp)); w.hero.hp = Math.min(w.hero.maxHp, hp); }
      applyRunEffects(w, w.hero, setup.runFx, hp);
      if (dodge !== undefined && w.hero.skills.movement) w.hero.skills.movement.charges = Math.min(w.hero.skills.movement.maxCharges ?? dodge, Math.max(w.hero.skills.movement.charges, dodge));
      emit(w, "loadout.change", { kind: type });
    }
  }

  /** 星座「買賣藥香」：買賣成功後在商人旁掉回復球（每位商人有次數上限，src/run/star_effects.js starsOnTrade）。 */
  function tradePotion(w) {
    if (!w || !starsOnTrade(content, s.run)) return;
    const at = w.loot?.merchant ?? w.room.altar ?? w.hero;
    dropRegenOrb(w, at.x, at.y + 1.2);
  }

  function commit(type, result, data = {}) {
    if (!result?.ok) return result;
    const w = s.world;
    syncPersist(w);
    s.log.push({ type, tick: w?.tick ?? 0, ...data, ...(result.gained ? { gained: result.gained } : {}) });
    if (w) settleItems(w);
    refreshHero(w, type);
    // 多人：詛咒、清醒夢的效果是全隊共用的——這次提交如果改到它們（拿到／解除詛咒），其他人的英雄也要照新的重建
    if (coopRun() && w) runRef.players.forEach((_, i) => { if (i !== (seat ?? 0)) forPlayer(i, () => refreshHero(w, type)); });
    persistHpAfterClear(w);
    if (midRunSaveAllowed(w)) store.save(s.run); // 戰鬥中（還沒清房）不寫續玩存檔：清房時一起存（規格 IsEligibleForMidRunSave）
    else s.unsavedCommits = true;
    syncLoot();
    return result;
  }

  /**
   * 清完的房間（或非戰鬥房）裡生命變了（指引祭壇補血、崩解祭壇付生命換金幣…）：跟著這次提交寫回 run。
   * 不寫的話重開遊戲會退回清房當時的生命——補的血不見，付掉的生命退回來但金幣留著（可以重複刷）。
   */
  function persistHpAfterClear(w) {
    const run = s.run;
    if (!w?.hero?.alive || !w.flags.cleared || run.phase !== "room") return;
    const hp = Math.max(1, Math.round(w.hero.hp));
    run.hp = hp; // 清過的房間重建時用這個
    if (run.roomEntry && !run.cleared.includes(run.currentNode)) run.roomEntry.hp = hp; // 非戰鬥房（還沒離開）重建時用進房時的生命
  }

  /**
   * 規格 RUN_CONTINUATION「IsEligibleForMidRunSave」：途中存檔要已清房（也不在獵人迎接波中）。
   * 本作：戰鬥房／首領房的 world.flags.cleared 還是 false 時，提交只改記憶體裡的 run（照樣套用、記錄、重建英雄），
   * 不寫存檔；清房時（afterStep 的清房分支）連同戰鬥中的編輯一起存。這時重新整理＝回到進房存檔重打整間房，
   * 戰鬥中的編輯、拆解、撿取跟這場戰鬥一起退回（全有或全無，uid 不會重複套用）。商人房、起點房一進來就是已清，照常存。
   */
  function midRunSaveAllowed(w) {
    return !w || w.flags.cleared;
  }

  /** 道具位置推出障礙物（第一次進房後寫回 run，之後固定）。 */
  function settleProps(w) {
    for (const p of s.run.roomProps?.[s.run.currentNode] ?? []) {
      const probe = { x: p.x, y: p.y, r: 0.8 };
      moveEntity(w, probe, 0, 0);
      p.x = Math.round(probe.x * 16) / 16; p.y = Math.round(probe.y * 16) / 16;
    }
    for (const e of w.entities) if (e.type === "prop" && e.propIndex !== undefined) { const p = s.run.roomProps[s.run.currentNode][e.propIndex]; e.x = p.x; e.y = p.y; } // 模擬自己生的道具（夢塵石、幻影）沒有 propIndex
  }

  const hasEquipment = (run) => ACTIVE_SLOTS.some((k) => run.equipment.slots[k] || run.equipment.gems[k].some(Boolean));
  /** 多人：這位玩家已經用過這個首領之魂了嗎（每人一次；規格 BOSS_SOUL「已使用名單」）。 */
  const soulUsedByMe = (shrine) => coopRun() && shrine?.type === "bossSoul" && (shrine.usedBy ?? []).includes(s.run.playerId);
  /** 可以選升級目標的首領之魂（還沒用、站在旁邊、身上有配裝）。 */
  function nearBossSoul(w) {
    const a = w.loot.shrine;
    if (!s.chooseBossUpgrade || !a || a.type !== "bossSoul" || !w.flags.altarReady || !hasEquipment(s.run) || soulUsedByMe(a)) return null;
    return dist(w.hero.x, w.hero.y, a.x, a.y) <= INTERACT_RANGE + 1 ? { kind: "bossSoul", x: a.x, y: a.y } : null;
  }

  /** 英雄旁邊可以在編輯面板「升級」的祭壇（升級之井、末日之口、昇華祭壇、命運祭壇、首領之魂；鎖住的不算）。 */
  function nearEditShrine(w) {
    if (!w) return null;
    const soul = nearBossSoul(w);
    if (soul) return soul;
    const near = (w.loot.props ?? []).filter((p) => EDIT_SHRINES.includes(p.kind) && !(p.locked && !w.flags.cleared) && !(p.used && p.kind !== "destiny") && dist(w.hero.x, w.hero.y, p.x, p.y) <= INTERACT_RANGE + 1);
    return near.sort((a, b) => dist(w.hero.x, w.hero.y, a.x, a.y) - dist(w.hero.x, w.hero.y, b.x, b.y))[0] ?? null; // 取最近的一座
  }
  const nearWell = (w) => !!nearEditShrine(w);
  /** 編輯面板用：站在可升級的祭壇旁（同時記下是哪一座，upgradeCost 顯示那座的價格）。 */
  s.nearWell = () => { const p = nearEditShrine(s.world); EDIT_CONTEXT.prop = p; EDIT_CONTEXT.run = s.run; return !!p; };
  s.editShrine = () => nearEditShrine(s.world); // 介面可用來換「升級」按鈕的文字（kind：well／maw／ascension／destiny）

  /** 編輯面板「升級」：依旁邊的祭壇決定做什麼。 */
  function editUpgrade(target) {
    const p = nearEditShrine(s.world);
    if (!p) return { ok: false, reason: "no-well" };
    if (p.kind === "well") return upgradeItem(content, s.run, target);
    if (p.kind === "bossSoul") return useBossSoulOn(s.world, target);
    return useEditShrine(content, s.run, p.index, target);
  }

  /** 首領之魂：玩家在編輯面板選好目標 → 立刻升級並爆出獎勵（規格的 0.5 秒延遲只是演出，這裡直接給）。 */
  function useBossSoulOn(w, target) {
    if (coopRun()) return coopSoulUse(w, target);
    const r = useShrine(content, s.run, s.run.currentNode, target);
    if (!r.ok) return r;
    w.flags.altarReady = false;
    emit(w, "shrine.use", { x: w.loot.shrine.x, y: w.loot.shrine.y, type: "bossSoul" });
    if (r.item) emit(w, "item.drop", { x: r.item.x, y: r.item.y, kind: r.item.kind, id: r.item.id, unique: true });
    emit(w, "bossSoul.burst", { x: w.loot.shrine.x, y: w.loot.shrine.y, gold: r.gold, dust: r.dust, upgraded: r.upgraded });
    return r;
  }

  /**
   * 多人的首領之魂（規格 BOSS_SOUL.md、COOP_RULES 第 4 節）：這位玩家升級一件自己的配裝（target＝編輯面板選的；null＝加權隨機），記進已使用名單。
   * 全部還能作戰的英雄都用過 → coopSoulBurstCheck 爆發一次（每人一份金幣夢塵、每人各抽一次首領專屬掉落）。要在 forPlayer 裡呼叫。
   * 假設：出口不因為還有人沒用就鎖住（本作單人本來就可以不拿首領之魂直接走；過房提案有 6 秒可以取消）。
   */
  function coopSoulUse(w, target) {
    const r = bossSoulUse(content, s.run, s.run.currentNode, target);
    if (!r.ok) return r;
    const a = w.loot.shrine;
    emit(w, "shrine.use", { x: a.x, y: a.y, type: "bossSoul" });
    emit(w, "bossSoul.take", { x: a.x, y: a.y, upgraded: r.upgraded });
    return r;
  }
  /** 每 tick：首領之魂是不是每位還能作戰的英雄都用過了（倒地、失聯、離開的人不擋）→ 爆發。 */
  function coopSoulBurstCheck(w) {
    const shrine = runRef.shrines?.[runRef.currentNode];
    if (!shrine || shrine.type !== "bossSoul" || shrine.used || !shrine.usedBy?.length) return;
    const present = runRef.players.map((p, i) => (isPresentHero(w.heroes[i]) ? i : -1)).filter((i) => i >= 0);
    if (!present.length || !present.every((i) => shrine.usedBy.includes(runRef.players[i].id))) return;
    const r = bossSoulBurst(content, present.map((i) => playerRun(runRef, i)), runRef.currentNode);
    if (!r.ok) return;
    emit(w, "bossSoul.burst", { x: shrine.x, y: shrine.y, gold: r.gold, dust: r.dust, upgraded: null });
    r.items.forEach((item, k) => {
      item.x += (k - (r.items.length - 1) / 2) * 1.3; // 排成一排，不要疊在一起
      emit(w, "item.drop", { x: item.x, y: item.y, kind: item.kind, id: item.id, unique: true, claim: item.claim });
    });
    forPlayer(present[0], () => commit("bossSoulBurst", { ok: true }, { node: runRef.currentNode }));
  }

  /** 地上物品若落在牆或障礙物裡（例如小頭目倒在石頭邊），推到最近的可走位置（1/16 格量化，存檔前做）。 */
  function settleItems(w) {
    for (const item of s.run.items[s.run.currentNode] ?? []) {
      const probe = { x: item.x, y: item.y, r: 0.45 };
      moveEntity(w, probe, 0, 0);
      item.x = Math.round(probe.x * 16) / 16;
      item.y = Math.round(probe.y * 16) / 16;
    }
  }

  /**
   * 英雄附近可互動的目標。站在出口的 F 範圍內、而且離出口比離道具／商人／裂隙都近時，回傳 { kind: "exit" }（審查 B1：出口不會被旁邊的道具搶走）。
   * 例外（假設）：地上物品與還沒用的獎勵祭壇照舊優先——原版首領房的首領之魂與出口都在場地中心，掉落物也在旁邊，誤按會直接離開這一區。
   * noExit：只找物品與道具（G 拆解用，不讓出口吃掉 G）。
   */
  function nearbyTarget(w, { noExit = false } = {}) {
    const h = w.hero;
    const exitD = !noExit && nearExit(w) ? dist(h.x, h.y, w.room.exitAt.x, w.room.exitAt.y) : Infinity;
    let best = null, bestD = PICKUP_RANGE;
    for (const item of w.loot.items) {
      if (reservedForOther(w, item)) continue; // 多人：別人保留的獎勵不能撿、不能拆
      const d = dist(h.x, h.y, item.x, item.y);
      if (d <= bestD) { best = item; bestD = d; }
    }
    if (best) return { kind: "item", item: best };
    // 地上的貨不畫、不是互動目標（使用者 2026-12-05：「移除商人前面地板那些商品，用營火替換」；攤位的位置照舊存在 loot.shop，選單用）
    // 道具、商人、祭壇：取最近的一個（避免重疊時某個永遠按不到）
    const cands = [];
    for (const p of w.loot.props ?? []) {
      if (p.used) continue;
      const locked = p.locked && !w.flags.cleared; // 清房後才能用（規格 lockedUntilCleared）
      cands.push({ d: dist(h.x, h.y, p.x, p.y) + (p.kind === "choice" ? -0.02 : 0), t: { kind: locked ? "locked" : p.kind, prop: p } });
    }
    if (w.loot.merchant) cands.push({ d: dist(h.x, h.y, w.loot.merchant.x, w.loot.merchant.y), t: { kind: s.run.held ? "sell" : "merchant" } });
    const a = w.loot.shrine;
    if (a && w.flags.altarReady && !soulUsedByMe(a)) cands.push({ d: dist(h.x, h.y, a.x, a.y) - 0.01, t: { kind: "shrine" } }); // 多人的首領之魂：自己用過就不再是互動目標
    const rift = w.loot.dreamRift;
    if (rift) cands.push({ d: dist(h.x, h.y, rift.x, rift.y), t: { kind: "dreamRift", confirm: s.riftConfirmUntil > w.tick } });
    const near = cands.filter((c) => c.d <= INTERACT_RANGE).sort((x, y) => x.d - y.d)[0];
    if (exitD < (near?.d ?? Infinity) && near?.t.kind !== "shrine") return { kind: "exit" };
    return near?.t ?? null;
  }

  function onInteract(w) {
    const run = s.run;
    const target = nearbyTarget(w);
    if (target?.kind === "exit" || (!target && nearExit(w))) { // 原版房間：出口按 F 離開（離出口比離其他互動目標近時；src/sim/room_sections.js）
      if (w.room.exitKind === "primusDoor") { knockPrimusDoor(w); return; } // 樞光庭門廊：敲門演出，完成後才離開
      if ((w.room.exitConfirm || loopExitHere()) && !(s.exitConfirmUntil > w.tick)) { s.exitConfirmUntil = w.tick + ticks(RIFT_CONFIRM); emit(w, "exit.confirm", { x: w.room.exitAt.x, y: w.room.exitAt.y }); return; } // 樞光庭起點房：再按一次才走
      s.exitConfirmUntil = -1;
      w.flags.exitReached = true; return;
    }
    if (target?.kind === "dreamRift") { // 「初始之夢」裂隙：第一次 F 要求確認，RIFT_CONFIRM 秒內再按才進去（規格預設選否）
      if (!target.confirm) { s.riftConfirmUntil = w.tick + ticks(RIFT_CONFIRM); emit(w, "dreamRift.confirm", { x: w.loot.dreamRift.x, y: w.loot.dreamRift.y }); syncLoot(); return; }
      s.riftConfirmUntil = -1;
      w.flags.dreamRiftEntered = true; // 下面 afterStep 跟出口一起處理（離開房間）
      return;
    }
    if (target?.kind === "item") {
      if (run.held) dropHeld(run, w.hero); // 手上有東西：先放下，再撿新的（兩個一起算一次提交）
      const r = pickUp(content, run, target.item.uid, w.hero);
      commit("pickup", r, { uid: target.item.uid, id: target.item.id });
      if (r.ok) emit(w, "item.pickup", { x: w.hero.x, y: w.hero.y, kind: target.item.kind, merged: !!r.merged, held: !!r.held });
      return;
    }
    if (target?.kind === "shrine" && s.shrineAt < 0 && nearBossSoul(w)) { // 首領之魂：打開編輯面板選要升級哪一件
      s.requestEdit = true;
      emit(w, "well.hint", { x: w.loot.shrine.x, y: w.loot.shrine.y });
      return;
    }
    if (target?.kind === "shrine" && coopRun() && w.loot.shrine.type === "bossSoul") { // 多人的首領之魂、沒有編輯面板可選（機器人、身上沒有配裝）：直接加權隨機升級一件
      commit("bossSoul", coopSoulUse(w, null), { node: run.currentNode });
      return;
    }
    if (target?.kind === "shrine" && s.shrineAt < 0) {
      s.shrineAt = w.tick + ticks(SHRINE_DELAY);
      w.flags.altarReady = false;
      emit(w, "shrine.use", { x: w.loot.shrine.x, y: w.loot.shrine.y, type: w.loot.shrine.type });
      return;
    }
    if (target?.kind === "merchant") { s.requestEdit = true; return; } // 商人：打開編輯面板的商店區（使用者 2026-12-04：購買改成 Ctrl 選單；白金幣刷新在選單裡的按鈕）
    if (target?.kind === "guidance") {
      const r = useGuidance(content, run, target.prop.index, w.hero.maxHp);
      if (r.ok) {
        // 1 秒後炸開半徑 15 格的回復圈，圈裡每位英雄都回復（src/sim/room_mods.js guidanceBurst）。按的人：清醒夢的魚鱗恢復、閃夢瓶改給夢塵（src/run/lucid_run.js）；隊友照祭壇比例
        const user = w.hero, ratio = target.prop.healRatio ?? 0, userHeal = lucidGuidance(content, run, w, target.prop, r.heal);
        guidanceBurst(w, target.prop.x, target.prop.y, (h) => (h === user ? userHeal : w.lucidFx?.flask ? 0 : h.maxHp * ratio));
        emit(w, "guidance.use", { x: target.prop.x, y: target.prop.y, heal: Math.round(userHeal) });
      }
      else emit(w, "loadout.denied", { reason: r.reason });
      commit("guidance", r);
      return;
    }
    if (target?.kind === "anitya") {
      const r = prayAnitya(content, run, target.prop.index);
      if (r.ok) emit(w, "anitya.pray", { x: target.prop.x, y: target.prop.y, count: r.count, need: r.need, challenge: r.challenge });
      commit("anitya", r);
      return;
    }
    if (target?.kind === "cat") {
      const r = petCat(content, run, target.prop.index);
      if (r.ok) emit(w, "cat.pet", { x: target.prop.x, y: target.prop.y, gained: r.gained });
      commit("cat", r);
      return;
    }
    if (target?.kind === "smallSoul") {
      const r = absorbSmallSoul(content, run, target.prop.index);
      commit("smallSoul", r); // 提交會重建英雄，小魂立刻生效
      if (r.ok) emit(s.world, "smallSoul.gain", { x: target.prop.x, y: target.prop.y, stacks: r.stacks });
      return;
    }
    if (target?.kind === "well") { emit(w, "well.hint", { x: target.prop.x, y: target.prop.y }); return; } // 升級在編輯面板（Ctrl）
    if (["maw", "ascension"].includes(target?.kind)) { emit(w, "well.hint", { x: target.prop.x, y: target.prop.y }); return; } // 末日之口、昇華祭壇：在編輯面板（Ctrl）
    if (target && MORE_PROPS.includes(target.kind)) { interactMore(w, target.prop); return; }
    if (target?.kind === "sell") {
      const r = sellHeld(content, run);
      if (r.ok) emit(w, "item.sell", { x: w.hero.x, y: w.hero.y, gained: r.gained });
      if (r.ok) tradePotion(w);
      commit("sell", r);
      return;
    }
    if (run.held) commit("dropHeld", dropHeld(run, w.hero));
  }

  function onDismantle(w) {
    const run = s.run;
    const target = nearbyTarget(w, { noExit: true });
    let uid = target?.kind === "item" ? target.item.uid : null;
    if (!uid && run.held) { dropHeld(run, w.hero); uid = run.items[run.currentNode].at(-1).uid; }
    if (!uid) return;
    const r = dismantle(content, run, uid);
    commit("dismantle", r, { uid });
    if (r.ok) emit(w, "item.dismantle", { x: w.hero.x, y: w.hero.y, gained: r.gained });
  }

  /**
   * 多人的每 tick 收尾：先處理每位玩家自己按的 F／G，再用第一位玩家的身分跑共用流程（祭壇掉落、清房、失敗、出口）。
   * 清房／離開時把其他玩家的英雄狀態寫回他們自己的那份，房裡得到的金幣夢塵平分。
   * （還沒照規格的地方——祭壇每人一件、過房提案、倒地——在 docs/PLAN.md M4／M5。）
   */
  function afterStepCoop(w) {
    w.flags.interactRequested = false; w.flags.dismantleRequested = false; // 多人看每位英雄自己的請求
    if (w.flags.exitReached) { w.flags.exitReached = false; exitPressed(w, 0, false); } // 舊的矩形房：有人走出出口（不知道是誰，算第一位提的）
    w.heroes.forEach((hero, i) => {
      const f = hero.interactRequested, g = hero.dismantleRequested;
      hero.interactRequested = hero.dismantleRequested = false;
      if (s.world !== w || runRef.phase !== "room" || !isPresentHero(hero)) return; // 倒地、失聯的人不能互動
      // 過房提案進行中按 G（旁邊沒有東西可拆、手上也沒東西）＝取消提案
      if (g && s.travel && !playerRun(runRef, i).held && forPlayer(i, () => nearbyTarget(w, { noExit: true }))?.kind !== "item") { cancelTravel(w, i); return; }
      // 過房提案進行中、自己還沒準備：不管站在哪裡，按 F＝準備（使用者 2026-12-01；準備之後 F 才回到平常的互動）
      if (f && s.travel && !s.travel.ready.has(i)) { s.travel.ready.add(i); emit(w, "travel.ready", { by: i }); return; }
      if (f) forPlayer(i, () => onInteract(w));
      if (w.flags.exitReached || w.flags.dreamRiftEntered) { // 這位玩家在出口（或裂隙）按了 F → 提案／表示準備好了
        const dream = !!w.flags.dreamRiftEntered;
        w.flags.exitReached = w.flags.dreamRiftEntered = false;
        exitPressed(w, i, dream);
      }
      if (g && s.world === w) forPlayer(i, () => onDismantle(w));
    });
    if (s.world !== w) return;
    coopSoulBurstCheck(w);
    travelTick(w);
    if (s.travelGo) { w.flags[s.travelGo === "dream" ? "dreamRiftEntered" : "exitReached"] = true; s.travelGo = null; } // 提案通過（或只剩一位）：這個 tick 全隊離開
    const wasCleared = runRef.cleared.includes(runRef.currentNode), phase = runRef.phase;
    forPlayer(0, () => afterStep(w));
    if (phase !== "room") return;
    // 清房、結算：把每位玩家英雄的狀態寫回並存檔。（離開房間、進首領房的寫回在 afterStep 裡、建下一間房之前就做了：coopSyncPlayers）
    const clearedNow = !wasCleared && runRef.cleared.includes(runRef.currentNode);
    if (s.world === w && (clearedNow || runRef.phase === "concluded")) {
      coopSyncPlayers(w, { keepHp: runRef.phase === "concluded" });
      store.save(runRef);
    }
  }
  /**
   * 多人：把每位玩家英雄現在的狀態寫回他自己的那份（倒地；第一位以外的人還有生命、等級、經驗、技能／精華的跨房狀態、清醒夢的魚鱗量——
   * 第一位的在共用流程裡已經寫了）。**一定要在建下一間房之前呼叫**（下一間房的英雄是照這些欄位建的）。
   * leaving：離開這個房間（清掉其他人的進房快照）；keepHp：已經結算，不動生命。
   */
  function coopSyncPlayers(w, { leaving = false, keepHp = false } = {}) {
    if (!coopRun()) return;
    playerRuns(runRef).forEach((p, i) => {
      const hero = w.heroes[i];
      if (!hero) return;
      p.knockedOut = !!hero.knockedOut; // 倒地帶到下一間（換區時 coopZoneReset 解除）
      if (i === 0) return;
      forPlayer(i, () => syncPersist(w), w);
      if (!keepHp) p.hp = Math.max(1, Math.round(hero.hp));
      p.level = hero.level; p.exp = Math.round(hero.exp ?? 0);
      if (leaving) p.roomEntry = null;
    });
  }
  /** 多人：換區（進下一區、下一週目、樞光庭）＝倒地的人解除並回滿（規格 HERO_KNOCKOUT「跨區轉場」）。每個人的貨架、每區的星座／精華效果在 run.js advanceZone 做。 */
  function coopZoneReset() {
    if (!coopRun()) return;
    for (const p of playerRuns(runRef)) if (p.knockedOut) { p.knockedOut = false; p.hp = heroMaxHp(content, p); }
  }
  /**
   * 多人的記憶／精華祭壇（規格 COOP_RULES 第 4 節）：啟動一次，掉落的當下每位「有效、存活、未倒地」的英雄各抽一件，
   * 各自保留（item.claim＝那位玩家的 id：他還能作戰時別人不能撿、不能拆）。首領之魂另外處理（每人一次，coopSoulUse）。
   */
  function coopShrine(w, shrine) {
    const node = runRef.currentNode, got = [];
    runRef.players.forEach((player, i) => {
      if (!isPresentHero(w.heroes[i])) return; // 倒地、失聯的人沒有
      shrine.used = false; // useShrine 會標成用過：讓下一位也能抽
      const r = forPlayer(i, () => useShrine(content, s.run, node));
      if (r.ok && r.item) { r.item.claim = player.id; got.push(r.item); }
    });
    shrine.used = true;
    got.forEach((item, k) => { // 排成一排，不要疊在一起
      item.x += (k - (got.length - 1) / 2) * 1.3;
      emit(w, "item.drop", { x: item.x, y: item.y, kind: item.kind, id: item.id, claim: item.claim });
    });
    commit("shrine", { ok: true }, { node, count: got.length });
  }
  /**
   * 商店選單買東西（編輯面板的「商人」區，edit op { type:"buy", uid }）：付錢後直接拿到（自動裝進空槽或拿在手上，同撿起）；
   * 手上已經拿著東西就掉在腳邊（多人：保留給買的人，規格 COOP_RULES 第 3 節）。地上的貨架只是外觀，賣掉就不見。
   */
  function buyFromMenu(uid) {
    const run = s.run, w = s.world, hero = w.hero;
    if (!hasMerchant(content, run)) return { ok: false, reason: "no-merchant" };
    const r = buyItem(content, run, uid, hero);
    if (!r.ok) { emit(w, "loadout.denied", { reason: r.reason }); return commit("buy", r, { uid }); }
    const item = r.item;
    const took = run.held ? { ok: false } : pickUp(content, run, item.uid, hero);
    if (took.ok) Object.assign(r, { taken: true, placed: took.placed, merged: !!took.merged, held: !!took.held });
    else {
      if (coopRun()) item.claim = run.playerId;
      emit(w, "item.drop", { x: item.x, y: item.y, kind: item.kind, id: item.id, bought: true, ...(item.claim ? { claim: item.claim } : {}) });
    }
    emit(w, "item.buy", { x: hero.x, y: hero.y, price: r.price ?? 0, kind: item.kind, id: item.id });
    tradePotion(w);
    syncLoot();
    return commit("buy", r, { uid });
  }

  /** 用 1 枚白金幣刷新貨架（商店選單的「刷新」按鈕；使用者 2026-12-05。原本在商人旁按 F）。貨架換了要 syncLoot（選單與多人客端讀 world.loot.shop）。 */
  function refreshFromMenu() {
    const run = s.run, w = s.world;
    if (!hasMerchant(content, run)) return { ok: false, reason: "no-merchant" };
    const r = refreshShop(content, run);
    if (r.ok) emit(w, "shop.refresh", { x: w.loot.merchant?.x ?? w.hero.x, y: w.loot.merchant?.y ?? w.hero.y, left: run.platinum });
    else emit(w, "loadout.denied", { reason: r.reason });
    syncLoot();
    return commit("refreshShop", r);
  }

  /** 這件地上物品現在被別人保留著嗎（多人；保留的人倒地或不在了就放開）。要在 forPlayer 裡呼叫。 */
  function reservedForOther(w, item) {
    if (!coopRun() || !item.claim || item.claim === s.run.playerId) return false;
    const owner = runRef.players.findIndex((p) => p.id === item.claim);
    return owner >= 0 && isPresentHero(w.heroes[owner]); // 保留的人倒地、失聯或離開就放開
  }

  // ── 多人的過房提案（規格 COOP_RULES 第 7 節；摘要 docs/spec/COOP.md 第 5 節）──
  // 不分房：一人在出口提案，倒數 6 秒後全隊一起走；全員都準備了就 0.4 秒後走；任何人可以取消（按住 G）。
  // 提案帶目的地（規格「建立一個目的地提案」；使用者決定 Q12）：在出口按 F 的人自己開地圖選節點（房間不暫停），選定＝提案，全隊直接前往那個節點、不再經過地圖畫面。
  //   出口沒有得選的（首領房通往下一區／下一週目、「初始之夢」裂隙、樞光庭直接指定的下一間、最後一區通關）＝不帶目的地的提案。
  //   提案進行中別人按 F＝準備（不管站在哪裡）；全員都準備了就馬上走、不讀秒；倒地／失聯的人不用準備。選了不同的目的地＝取消舊的、換成新的提案（同時只有一個）。
  // 只剩一位還能作戰＝不用倒數（一樣要選目的地）。場上還有首領＝取消。有人手上拿著物品＝等他處理（不自動丟下）。
  // 假設／簡化：開局與換區後的第一張地圖沒有出口可以提案 → 由房主在地圖畫面選；
  //   規格「出口走得到的地上還有無主的記憶／精華就不能走」沒做（本作單人本來就可以留下物品）。
  const TRAVEL = { seconds: 6 }; // 全員都準備了就不讀秒、馬上走（使用者 2026-12-01；規格是再等 0.4 秒）
  const activeSeats = (w) => w.heroes.map((h, i) => (isPresentHero(h) ? i : -1)).filter((i) => i >= 0); // 失聯的人不參與提案
  /** 這個出口離開後要在地圖上選下一個房間嗎（要＝提案的人先選目的地）。 */
  const exitNeedsChoice = (w) => !runRef.zoneCleared && !runRef.tutorial && directNext(w) === null && runRef.phase === "room";
  /** 這個節點現在能當目的地嗎（相鄰；測試控制台的自由傳送＝任何節點）。 */
  const validDest = (index) => Number.isInteger(index) && !!runRef.map.nodes[index] && index !== runRef.currentNode && (!!runRef.devFreeTravel || isAdjacent(runRef.map, runRef.currentNode, index));
  /** 有人在出口（或裂隙）按了 F。 */
  function exitPressed(w, seat, dream) {
    if (s.travel) { s.travel.ready.add(seat); return; } // 已經有提案：表示準備好了
    if (!dream && exitNeedsChoice(w)) { mapRequests[seat] = true; return; } // 請他的介面打開地圖選目的地（選好 → proposeNode）
    proposeTravel(w, seat, { dream });
  }
  function proposeTravel(w, seat, { dream = false, dest = null } = {}) {
    if (activeSeats(w).length <= 1) { s.travelDest = dest; s.travelGo = dream ? "dream" : "exit"; return; } // 只剩一位：直接走
    s.travel = { by: seat, dream, dest, end: w.tick + ticks(TRAVEL.seconds), ready: new Set([seat]), waiting: [] };
    emit(w, "travel.propose", { by: seat, seconds: TRAVEL.seconds, dest });
  }
  /**
   * 多人：這位玩家在出口選好了下一個房間 → 提案（要在 forPlayer 裡呼叫；房主的介面直接呼叫，客端經由 src/net/host.js 的一次性操作）。
   * 房主這邊重新檢查：人還在出口旁、還能作戰、節點真的走得到、場上沒有首領。
   */
  s.proposeNode = (index) => {
    const w = s.world, i = seat ?? 0;
    if (!coopRun() || !w || runRef.phase !== "room" || s.view !== "room") return { ok: false, reason: "not-in-room" };
    if (!isPresentHero(w.heroes[i]) || (w.room.exitAt && !nearExit(w))) return { ok: false, reason: "not-at-exit" }; // 舊的矩形房沒有出口點：不檢查距離
    if (!exitNeedsChoice(w) || !validDest(index)) return { ok: false, reason: "bad-node" };
    if (w.entities.some((e) => e.alive && e.boss)) return { ok: false, reason: "boss" };
    if (s.travel && s.travel.dest === index) { s.travel.ready.add(i); return { ok: true, joined: true }; }
    if (s.travel) cancelTravel(w, i); // 換目的地：先取消舊的提案（規格：不能同時有兩個）
    proposeTravel(w, i, { dest: index });
    return { ok: true };
  };
  function cancelTravel(w, seat) {
    if (!s.travel) return;
    s.travel = null;
    emit(w, "travel.cancel", { by: seat });
  }
  function travelTick(w) {
    const tr = s.travel;
    if (!tr) return;
    if (w.entities.some((e) => e.alive && e.boss)) return cancelTravel(w, -1); // 首領還在：取消
    if (tr.dest !== null && !validDest(tr.dest)) return cancelTravel(w, -1); // 目的地不能去了（不應該發生；保險）
    const seats = activeSeats(w); // 倒地、失聯、離開的人不用準備（＝算已經準備好）
    if (!(w.tick >= tr.end || seats.every((i) => tr.ready.has(i)))) return;
    tr.waiting = seats.filter((i) => playerRun(runRef, i).held); // 手上還拿著物品的人：等他放好（規格：不自動丟下）
    if (tr.waiting.length) return;
    s.travel = null;
    s.travelDest = tr.dest;
    emit(w, "travel.go", { by: tr.by, dest: tr.dest });
    s.travelGo = tr.dream ? "dream" : "exit"; // afterStepCoop 交給共用流程離開房間
  }
  /** 給介面：目前的過房提案（沒有＝null）。dest＝目的地節點（null＝這個出口沒有得選）。 */
  /** need＝要準備的人（還能作戰的）；ready＝其中已經準備的。介面顯示「ready.length／need.length 人準備」。 */
  s.travelInfo = () => {
    if (!s.travel || !s.world) return null;
    const need = activeSeats(s.world);
    return { seconds: Math.max(0, Math.ceil((s.travel.end - s.world.tick) / 60)), by: s.travel.by, dest: s.travel.dest, ready: need.filter((i) => s.travel.ready.has(i)), need, waiting: s.travel.waiting };
  };

  /** 房間統計。多人：金幣與夢塵是全隊合計 → 先平分（每人拿 total ÷ 人數，無條件捨去；規格的個人倍率與隨機取整在 M5）。 */
  function roomSummary(w) {
    const sum = summarizeWorld(w);
    if (!coopRun()) return sum;
    const n = playerCount(runRef);
    return { ...sum, goldGained: Math.floor((sum.goldGained ?? 0) / n), dustGained: Math.floor((sum.dustGained ?? 0) / n) };
  }
  /** 多人：第一位玩家以外的人也拿到同一份平分的金幣／夢塵。 */
  function shareToOthers(gold, dust) {
    if (!coopRun()) return;
    playerRuns(runRef).forEach((p, i) => { if (i > 0) { p.gold = Math.max(0, (p.gold ?? 0) + gold); p.dust = Math.max(0, (p.dust ?? 0) + dustIncome(content, p, dust, "room")); } }); // 夢塵癮看每位玩家自己的星座
  }

  function afterStep(w) {
    const run = s.run;
    // 房內直接給 run 的金幣（星座「敲竹槓」打商人）
    if (w.flags.runGold) { run.gold = Math.max(0, run.gold + w.flags.runGold); w.flags.runGold = 0; commit("runGold", { ok: true }); } // 負值＝扣（玻璃口袋）
    if (w.flags.runGoldSeats) { // 多人：第一位以外的人打商人拿到的金幣，給打的那位（src/sim/heroes.js seatTag）
      for (const [i, n] of Object.entries(w.flags.runGoldSeats)) if (runRef.players?.[i]) { const pr = playerRun(runRef, Number(i)); pr.gold = Math.max(0, pr.gold + n); }
      w.flags.runGoldSeats = null;
      commit("runGold", { ok: true });
    }
    // 房內留給 run 層的事件（歸炬銷毀、赤冥槍、精華成長／破碎／消耗、永久屬性）
    if (run.phase === "room" && (w.flags.consumedSkills?.length || w.flags.crimsonLanceLodged || w.flags.essenceEvents?.length || w.flags.cleanseCurses || w.flags.destroySkills?.length)) { // cleanseCurses：淨域解除詛咒；destroySkills：破碎重生摧毀記憶
      const out = {};
      if (applyWorldFlags(content, run, w, out)) {
        if (out.quiet) { // 只有 quiet 的變更（贈禮花破碎）：存檔但不在戰鬥中重建英雄（重建會打斷動作）
          if (coopRun()) runRef.players.forEach((_, i) => forPlayer(i, () => { s.equipKey = equipKeyOf(s.run); })); // 多人：變的可能是任何一位的配裝
          else s.equipKey = equipKeyOf(run);
        }
        commit("worldFlags", { ok: true });
      }
    }
    if (run.phase === "room" && antechamberReached(w)) { finishAntechamber(run); s.log.push({ type: "antechamber", node: run.currentNode, tick: w.tick }); coopSyncPlayers(w); store.save(run); buildWorld(); return; } // 首領前廳走完 → 首領房（多人：先把每個人的生命等寫回，首領房的英雄照它建）
    if (w.flags.interactRequested) { w.flags.interactRequested = false; if (run.phase === "room") onInteract(w); }
    if (w.flags.dismantleRequested) { w.flags.dismantleRequested = false; if (run.phase === "room") onDismantle(w); }
    // 祭壇啟動 0.5 秒後掉出物品
    if (s.shrineAt >= 0 && w.tick >= s.shrineAt && coopRun() && run.shrines[run.currentNode] && run.shrines[run.currentNode].type !== "bossSoul") {
      s.shrineAt = -1;
      coopShrine(w, run.shrines[run.currentNode]); // 多人：每位有效的英雄各一件
    } else if (s.shrineAt >= 0 && w.tick >= s.shrineAt) {
      s.shrineAt = -1;
      const r = useShrine(content, run, run.currentNode);
      if (r.ok && r.item) emit(w, "item.drop", { x: r.item.x, y: r.item.y, kind: r.item.kind, id: r.item.id, unique: !!r.bossSoul });
      if (r.ok && r.bossSoul) emit(w, "bossSoul.burst", { x: w.loot.shrine.x, y: w.loot.shrine.y, gold: r.gold, dust: r.dust, upgraded: r.upgraded });
      commit("shrine", r, { node: run.currentNode });
    }
    if (run.tutorial) tickTutorialLessons(s, w, syncLoot); // 教學的配裝課程（祭壇、編輯、拆解、升級之井；src/run/tutorial_lessons.js）
    // 小頭目倒下：清房後在倒下處掉一個物品（清房前不改存檔，遭遇中重開才會跟原本一致）
    while (w.flags.miniBossDrops.length && run.phase === "room" && w.hero.alive && run.cleared.includes(run.currentNode)) {
      const at = w.flags.miniBossDrops.shift();
      const r = dropMiniBossReward(content, run, at.x, at.y); // 混沌漩渦（3 選 1）
      settleProps(w); // 選項珠推出牆外
      syncLoot();
      emit(w, "chaos.appear", { x: at.x, y: at.y });
      if (r.item) emit(w, "item.drop", { x: r.item.x, y: r.item.y, kind: r.item.kind, id: r.item.id, miniBoss: true });
      commit("miniBossDrop", { ok: true }, { group: r.group });
    }
    // 清房：從祭壇佇列決定有沒有祭壇，並存檔
    if (w.flags.cleared && run.phase === "room" && ["combat", "boss"].includes(w.nodeType) && !run.cleared.includes(run.currentNode)) {
      syncPersist(w);
      const summary = roomSummary(w);
      onRoomCleared(content, run, summary, w.room.altar);
      shareToOthers(summary.goldGained ?? 0, summary.dustGained ?? 0);
      s.clearMark = { dust: w.stats.dustGained ?? 0, gold: w.stats.goldGained ?? 0, broken: (w.flags.propsBroken ?? []).length };
      announceCurses(w);
      s.log.push({ type: "cleared", node: run.currentNode, tick: w.tick, hp: Math.round(w.hero.hp), shrine: run.shrines[run.currentNode]?.type ?? null });
      if (run.shrines[run.currentNode]) emit(w, "shrine.appear", { x: w.room.altar.x, y: w.room.altar.y, type: run.shrines[run.currentNode].type });
      if (placeDreamRift(w)) emit(w, "dreamRift.appear", { x: run.dreamRift.x, y: run.dreamRift.y });
      store.save(run); // 連同戰鬥中被擋下的提交一起存
      s.unsavedCommits = false;
      syncLoot();
    }
    // 戰鬥中被擋下的提交：清房後補存（被獵人佔領的回訪房不走上面的清房分支，也要存）
    if (w.flags.guidanceHealed) { // 指引祭壇的回復圈 1 秒後才補血：補完再提交一次，重開遊戲才不會退回補血前（persistHpAfterClear）
      w.flags.guidanceHealed = false;
      if (coopRun()) runRef.players.forEach((_, i) => forPlayer(i, () => commit("guidanceHeal", { ok: true })));
      else commit("guidanceHeal", { ok: true });
    }
    if (s.unsavedCommits && w.flags.cleared && run.phase === "room") { s.unsavedCommits = false; store.save(run); }
    // 迎接波打完、房間也清了：記下來（不記的話每次重開遊戲都再刷一次迎接波、再拿一次它的金幣，出口也重新鎖上）
    if (w.welcome?.state === "done" && run.roomEntry?.hunted && run.phase === "room" && run.cleared.includes(run.currentNode)) { run.roomEntry.hunted = false; store.save(run); }
    syncAfterClear(w);
    // 終局（樞光庭：三誓斷界者死亡後的光柱演出完成）：放下手持物、成功結算（只提交一次）
    if (w.flags.dropHeldRequested) {
      w.flags.dropHeldRequested = false;
      if (coopRun()) runRef.players.forEach((_, i) => forPlayer(i, () => { if (s.run.held && s.run.phase === "room" && w.hero) commit("dropHeld", dropHeld(s.run, w.hero)); })); // 多人：每位玩家手上的都放下（放在他自己腳邊）
      else if (run.held && run.phase === "room") commit("dropHeld", dropHeld(run, w.hero));
    }
    if (w.flags.ending && run.phase === "room") {
      syncPersist(w);
      if (concludeEnding(content, run, summarizeWorld(w), w.flags.ending)) { s.log.push({ type: "ending", ending: w.flags.ending, node: run.currentNode, tick: w.tick }); store.save(run); }
    }
    // 首領勝利：稍等演出後結算
    if (run.phase === "concluded" && run.result?.outcome === "victory") {
      if (++s.victoryTimer > ticks(2.5)) finish();
      return;
    }
    // 英雄倒下（全倒）：等 4 秒（規格 RUN_PROGRESSION「失敗與結局」至少 4 秒）後結算
    if (w.flags.heroDead) {
      if (run.phase !== "concluded") {
        onHeroDied(content, run, summarizeWorld(w));
        s.log.push({ type: "death", node: run.currentNode, tick: w.tick });
        store.save(run);
      }
      if (++s.deathTimer > ticks(DEFEAT_DELAY)) finish();
      return;
    }
    // 走出出口（或走進「初始之夢」裂隙）→ 地圖（手上的東西自動放回地上，不帶出房間）
    if (w.flags.exitReached && run.tutorial) { // 教學完成：回標題（沒有結算、沒有存檔）
      s.log.push({ type: "tutorialDone", tick: w.tick });
      s.tutorialDone = true; s.run = null; s.world = null; s.view = "title";
      return;
    }
    if (w.flags.exitReached || w.flags.dreamRiftEntered) {
      const dream = !!w.flags.dreamRiftEntered;
      w.flags.exitReached = false; w.flags.dreamRiftEntered = false;
      if (run.phase === "room") {
        if (run.held) dropHeld(run, w.hero);
        syncPersist(w); // 沒經過清房的房間（商人房等）也要寫回技能／精華的跨房狀態
        leaveRoom(run, w.hero.hp, w.hero.level, w.hero.exp);
        coopSyncPlayers(w, { leaving: true }); // 多人：其他人的生命、等級、倒地…寫回（下面可能直接建下一間房）
        s.log.push({ type: dream ? "dreamRift" : "exit", node: run.currentNode, tick: w.tick });
        const next = dream ? null : directNext(w);
        if (dream ? enterDreamZone(content, run) : run.zoneCleared && advanceZone(content, run)) {
          s.log.push({ type: "zone", zoneId: run.zoneId, zoneIndex: run.zoneIndex }); // 首領之後進下一區（裂隙：樞光庭）
          coopZoneReset(); // 多人：換區＝倒地的人解除並回滿
          if (dream) { s.chooseNode(0, { direct: true }); return; } // 規格 TravelToZone：直接進樞光庭的起點房
          if (enterStartIfAny()) return; // 多人：進新一區的起點房
        } else if (leaveFinalZone(content, run)) { store.save(run); finish(); return; } // 最後一區的首領房走一般出口＝通關
        else if (next !== null) { s.chooseNode(next, { direct: true }); return; } // 樞光庭：起點出口 → 門廊、敲門 → 首領房（不經地圖）
        const picked = s.travelDest; // 多人：提案的人已經選好目的地 → 全隊直接前往，不經地圖畫面
        s.travelDest = null;
        if (picked !== null && picked !== undefined && run.phase === "map" && validDest(picked)) { s.chooseNode(picked); return; }
        store.save(run);
        s.world = null;
        s.view = "map";
      }
    }
  }

  /** 週目最後一區的首領房、首領已倒：一般出口＝開始下一週目（規格「普通版在迴圈最後區顯示開始下一輪確認」，預設否 → 本作再按一次 F）。 */
  function loopExitHere() {
    const run = s.run;
    return !!run && run.phase === "room" && !!run.zoneCleared && run.map.nodes[run.currentNode]?.type === "boss" && isLoopEnd(content, run, runZones(content, run));
  }

  /**
   * 房間出口直接指定的下一個節點（規格 portals[].nextNodeIndex、Shrine_PrimusDoor 的 LoadNode）：只用在特殊生成的區域（樞光庭三個節點同一點、地圖上選不了）。
   * 一般區域的出口照舊回地圖。沒有＝null。
   */
  function directNext(w) {
    if (!content.get(s.run.zoneId).params.world?.useSpecialGeneration) return null;
    const next = w.room.layout?.exits?.find((e) => Number.isInteger(e.next) && e.next >= 0)?.next;
    return next !== undefined && next !== s.run.currentNode && s.run.map.nodes[next] ? next : null;
  }

  /**
   * 「初始之夢」裂隙的位置（清房時放一次、存進 run；規格用房間的裂隙點位，本作沒有收錄，假設）：
   * 出口旁 RIFT_OFFSET 格，朝英雄進場的方向（原版首領房的出口與祭壇都在場地中心）；推出牆外，1/16 格量化。
   */
  function placeDreamRift(w) {
    const r = s.run.dreamRift;
    if (!r || r.node !== s.run.currentNode || r.x !== undefined) return false;
    const room = w.room, t = room.exitTrigger;
    const ex = room.exitAt ?? { x: t.x + t.w / 2, y: t.y + t.h / 2 }, to = room.entryAt ?? room.heroSpawn ?? { x: room.w / 2, y: room.h };
    const L = Math.hypot(to.x - ex.x, to.y - ex.y), dx = L > 1 ? (to.x - ex.x) / L : 0, dy = L > 1 ? (to.y - ex.y) / L : 1;
    const probe = { x: ex.x + dx * RIFT_OFFSET, y: ex.y + dy * RIFT_OFFSET, r: 0.8 };
    moveEntity(w, probe, 0, 0);
    r.x = Math.round(probe.x * 16) / 16; r.y = Math.round(probe.y * 16) / 16;
    return true;
  }

  /** 這批修飾器的道具（room_props.js useRoomProp）：F 互動 → 改英雄（崩解付生命、升級）→ 事件 → 提交。 */
  function interactMore(w, prop) {
    const run = s.run;
    const r = useRoomProp(content, run, prop.index, { x: w.hero.x, y: w.hero.y, hp: w.hero.hp, maxHp: w.hero.maxHp });
    if (!r.ok) { emit(w, "loadout.denied", { reason: r.reason ?? "used" }); return; }
    if (r.hpCost) {
      w.hero.hp = Math.max(1, w.hero.hp - r.hpCost);
      if (run.roomEntry) run.roomEntry.hp = Math.max(1, Math.round((run.roomEntry.hp ?? w.hero.hp) - r.hpCost)); // 重打此房不會退回付掉的生命
    }
    if (r.chaos) placeHatredChaos(content, run, prop, r.chaos); // 憎恨的獎賞抽到混沌祭壇
    if (r.levels) { w.hero.level = Math.min(30, w.hero.level + r.levels); run.level = w.hero.level; } // 腐化混沌「最大等級」：立刻升級（重建英雄時帶入）
    if (r.event !== "item.drop") emit(w, r.event ?? "rmm.use", { x: prop.x, y: prop.y, kind: prop.kind, gold: r.gold ?? 0, dust: r.dust ?? 0, hpCost: Math.round(r.hpCost ?? 0), option: r.option ?? null, strength: r.strength ?? null, curse: r.curse ?? null, jackpot: !!r.jackpot, node: r.node ?? null, id: r.id ?? null });
    for (const it of r.items ?? []) emit(w, "item.drop", { x: it.x, y: it.y, kind: it.kind, id: it.id });
    if (r.levels) s.equipKey = ""; // 等級變了：強制重建英雄
    commit(`prop.${prop.kind}`, r, { index: prop.index });
  }

  /** 清房後在房裡得到的夢塵／金幣（星塵、純夢的夢塵、清房後才打碎的礦石）：直接寫回 run 並存檔。 */
  function syncAfterClear(w) {
    const run = s.run, m = s.clearMark;
    if (!m || run.phase !== "room" || !run.cleared.includes(run.currentNode)) return;
    const dust = w.stats.dustGained ?? 0, gold = w.stats.goldGained ?? 0, broken = w.flags.propsBroken ?? [];
    if (dust === m.dust && gold === m.gold && broken.length === m.broken) return;
    const n = coopRun() ? playerCount(runRef) : 1; // 多人：清房後撿到的也平分
    const dDust = n > 1 ? Math.floor((dust - m.dust) / n) : dust - m.dust, dGold = n > 1 ? Math.floor((gold - m.gold) / n) : gold - m.gold;
    run.dust = Math.max(0, run.dust + dDust);
    run.gold = Math.max(0, (run.gold ?? 0) + dGold);
    shareToOthers(dGold, dDust);
    for (const i of broken.slice(m.broken)) if (typeof i === "number" && run.roomProps?.[run.currentNode]?.[i]) run.roomProps[run.currentNode][i].used = true;
    s.clearMark = { dust, gold, broken: broken.length };
    store.save(run);
    syncLoot();
  }

  /** 詛咒解除（清房的擊殺數、進房的步數）：顯示並重建英雄。 */
  function announceCurses(w) {
    const lifted = s.run.liftedCurses ?? [];
    if (!lifted.length) return;
    s.run.liftedCurses = [];
    for (const c of lifted) emit(w, "rmm.curseLifted", { x: w.hero.x, y: w.hero.y, id: c.id });
    commit("curseLifted", { ok: true });
  }

  function finish() {
    s.view = "results";
    s.log.push({ type: "results", outcome: s.run.result.outcome });
  }

  return s;
}
