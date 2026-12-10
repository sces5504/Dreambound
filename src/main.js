// 瀏覽器入口：組裝內容、流程（session）、畫面、輸入、音效、介面，跑固定步長遊戲迴圈。
//
// 網址參數：
//   ?assets=alt|missing      使用替代素材清單（驗收 5）
//   ?replay=<案例名>         以畫面重播 tests/cases/<案例名>.json，結束後比對 tests/goldens（驗收 4、5）
//   ?demo=1                  自動駕駛示範（也可在遊戲中按 F9 切換）
// 除錯：window.__db（session、step(n)、state()）。

import { createContent } from "./content/index.js";
import { ASSET_SETS } from "./content/assets_alt.js";
import { createSession } from "./run/session.js";
import { createMemoryStorage } from "./run/save.js";
import { createWorld, stepWorld, drainEvents, DT } from "./sim/world.js";
import { createView, loadView } from "./render/create_view.js"; // 建立畫面（HD-2D：src/render/hd2d/view.js）
import { createInput } from "./input/input.js";
import { createAudio } from "./audio/sfx.js";
import { pickMusicSlot } from "./audio/music.js";
import { createDevConsole } from "./ui/dev_console.js";
import { createUi } from "./ui/ui.js";
import { autopilot } from "./bot/autopilot.js";
import { decodeCommand } from "./run/commands.js";
import { newRun } from "./run/run.js";
import { generateEncounter, withSectionWaves } from "./run/encounters.js";
import { makeEnemyPreviewWorld, stepEnemyPreviewWorld, findEnemyMoves, scenariosFor } from "./run/codex_preview.js";
import { applyMirageSkin } from "./sim/mirage_skin.js";
import { chooseNextNode } from "./bot/route.js";
import { t } from "./content/locale.js";
import { loadSettings, saveSettings, SHAKE_LEVELS } from "./ui/settings.js";
import { applyCursor } from "./ui/cursors.js"; // 遊戲畫面的游標樣式（設定 → 游標）
import { createTitleIdle } from "./ui/title_idle.js";
import { runLoading } from "./ui/loading_screen.js";
import { markRunStarted } from "./ui/feature_lock.js"; // 大廳功能第一次玩鎖住：開過一局就解鎖
import { prefetchAudio, warmLaterMusic } from "./audio/prefetch.js";
import { startMultiplayer, createLobbyController } from "./net/mp_boot.js"; // 多人：大廳控制器；開發用入口 ?mp=host｜join

const params = new URLSearchParams(location.search);
const assets = ASSET_SETS[params.get("assets") ?? "default"] ?? ASSET_SETS.default;
const content = createContent({ assets });
const canvas = document.getElementById("game");
await loadView(); // 先載 three.js（讀取畫面寫在 index.html 裡，下載時就看得到）
const settings = loadSettings(); // 玩家設定（Esc → 設定）：鏡頭震動、音效音量、HD-2D 的景深與影子
let renderer;
try { renderer = createView(canvas, { assets, content, quality: { dof: settings.dof, shadows: settings.shadows } }); }
catch (err) { // 沒有 WebGL（瀏覽器關掉硬體加速、太舊）：three.js 建不起來。G 段（#50）之後沒有 2D 的備用畫面，在讀取畫面上說清楚
  const status = document.querySelector("#loading .ld-status");
  if (status) status.textContent = t("loading.noWebgl");
  throw err;
}
const input = createInput(canvas, (x, y) => renderer.screenToWorld(x, y));
const audio = createAudio();
renderer.setShakeScale(SHAKE_LEVELS[settings.shake]);
applyCursor(settings.cursor);
const muted = params.get("mute") === "1"; // ?mute=1：靜音（Claude 的預覽分頁用，不打擾使用者）；音效與音樂都關，改設定也不會打開
audio.setVolume(muted ? 0 : settings.volume);
audio.setMusicVolume(muted ? 0 : settings.music);
const replayName = params.get("replay");
const storage = replayName ? createMemoryStorage() : window.localStorage;

// 多人（開發用入口 ?mp=host｜join，見 src/net/mp_boot.js）：session 換成多人的替身（src/net/mp_session.js）。沒帶 mp＝單人，以下完全照舊。
let mp = params.get("mp") ? startMultiplayer({ params, content, storage }) : null;
const mpLobby = createLobbyController({ content, storage, params }); // 大廳的「建立房間／加入房間」（src/ui/screen_lobby.js 透過 actions.mp 使用）
/** 以「自己的英雄」為焦點執行 fn：多人房主的畫面、介面、音效讀 world.hero 時用（單人直接執行）。 */
const asLocal = (world, fn) => (mp ? mp.session.local(world, fn) : fn());
let session = mp ? mp.session : createSession({ content, storage, chooseBossUpgrade: true });
let paused = false;
let spectate = 0; // 多人：自己倒地後鏡頭跟第幾位還站著的隊友（A／D 或 ←／→ 切換；syncUi 算出實際的人）
let spectating = null; // 目前觀看的資訊 { name, count }（給多人 HUD 的橫幅；沒有在觀看＝null）
let pickingNode = false; // 多人：自己在出口按了 F，正在地圖上選全隊的下一個房間（房間不暫停；syncUiNow 開關）
let demo = params.get("demo") === "1";
let view = "title"; // 介面層狀態：title / lobby（大廳）/ codex / profile（個人檔案）/ game（交給 session.view）
let backdrop = makeBackdrop();
let renderedWorld = null;

/** 展示用配裝（背景與標題示範戰鬥）：四槽都裝上，示範換技能＋精華的樣子。 */
function demoEquipment(variant = 0) {
  const pick = (list) => list[variant % list.length];
  const gem = (uid, id, quality) => ({ uid, id, quality });
  return {
    slots: {
      q: { uid: 1, id: pick(["skill.lunge", "skill.fleche"]), level: 1 },
      w: { uid: 2, id: pick(["skill.whirl_blade", "skill.frost_fan", "skill.glacier_stomp"]), level: 1 },
      e: { uid: 3, id: pick(["skill.frost_fang", "skill.dusk_stake"]), level: 1 },
      r: { uid: 4, id: pick(["skill.resolve", "skill.riposte"]), level: 1 },
    },
    gems: {
      q: [gem(11, "essence.near_bastion", 40), null, null],
      w: [gem(12, "essence.thorn_halo", 40), gem(13, "essence.ember_vein", 30), null],
      e: [gem(14, "essence.return_rivet", 40), null, null],
      r: [null, null, null],
    },
    identity: pick(["skill.guardedge", "skill.vanguard"]),
    movement: "skill.quickstep",
  };
}

function makeBackdrop() {
  const w = createWorld({
    content, roomId: "room.ember_camp", roomSeed: 7, nodeType: "rest", depth: 0,
    encounter: { kind: "none", scale: { hp: 1, damage: 1 } },
    heroSetup: { heroId: "hero.verdedge", equipment: demoEquipment(0), hp: null },
  });
  w.hero.x = 13.2; w.hero.y = 12.6;
  w.hero.dir = 0.2;
  return w;
}

/** 標題畫面的「示範戰鬥」：女武神（不會倒下）由自動駕駛在林間岔口連續清怪；清完換下一個種子。純展示，不存檔。 */
let attractSeed = 1;
/**
 * 標題畫面的示範戰鬥：每一場隨機換角色、配裝（記憶＋精華）、區域與房間，有時是那個區域的首領戰（使用者 2026-11-30）。
 * 不連續兩場同角色、同區域、首領戰；首領 4 倍血、英雄無敵、登場演出略過、不畫浮空字；一般房最多 30 秒、首領戰最多 35 秒。
 * 選擇用顯示層亂數（Math.random，不影響模擬）；世界本身照常用種子。建不起來（資料問題）會退回舊的暮穗林示範。
 */
const DEMO_SECONDS = { combat: 30, boss: 35 }; // 一場示範最多幾秒（快節奏：沒打完也換下一場）
const DEMO_ZONES = ["zone.duskhusk", "zone.inkcourt", "zone.darkcave", "zone.kilnridge", "zone.frostflint", "zone.windmast", "zone.hushbell"];
let lastDemo = { hero: null, zone: null, boss: true }; // 上一場：不連續同角色、同區域、兩場首領戰
function randomDemoSetup() {
  const rnd = (n) => Math.floor(Math.random() * n), pick = (list) => list[rnd(list.length)];
  const heroes = content.all("hero").filter((h) => h.slots?.identity?.length && !h.unavailable && h.id !== lastDemo.hero);
  const hero = pick(heroes);
  const eq = newRun(content, { seed: 1 + rnd(99999), heroId: hero.id }).equipment;
  const common = content.all("skill").filter((d) => d.slot === "any" && !d.excludeFromPool);
  const used = new Set();
  const skillFrom = (list) => { const pool = list.filter((id) => !used.has(id)); const id = pool.length ? pick(pool) : null; if (id) used.add(id); return id; };
  let uid = 100;
  const slot = (id) => (id ? { uid: uid++, id, level: 1 + rnd(4) } : null);
  eq.slots.q = slot(skillFrom(hero.slots.q?.length ? hero.slots.q : common.map((d) => d.id)));
  eq.slots.w = slot(skillFrom(common.map((d) => d.id)));
  eq.slots.e = slot(skillFrom(common.map((d) => d.id)));
  eq.slots.r = slot(skillFrom(hero.slots.r?.length ? hero.slots.r : common.map((d) => d.id)));
  eq.identity = pick(hero.slots.identity);
  const essences = content.all("essence").filter((d) => !d.excludeFromPool);
  for (const k of ["q", "w", "e", "r"]) eq.gems[k] = [0, 1, 2].map((i) => (i < rnd(4) ? { uid: uid++, id: pick(essences).id, quality: 40 + rnd(160) } : null));
  const zone = content.get(pick(DEMO_ZONES.filter((z) => z !== lastDemo.zone)));
  const boss = !lastDemo.boss && Math.random() < 0.35;
  lastDemo = { hero: hero.id, zone: zone.id, boss };
  const pools = zone.params.roomPools;
  const roomId = boss ? pools.boss[0] : pick(pools.combat);
  const roomSeed = 900 + rnd(99999);
  const opts = { nodeType: boss ? "boss" : "combat", roomSeed, clearedCount: 3, difficulty: "normal", zoneIndex: 0 };
  let encounter = generateEncounter(content, zone, opts);
  encounter = withSectionWaves(content, zone, encounter, opts, content.get(roomId).params.combatSections ?? 0);
  if (boss) encounter = { ...encounter, initialDelay: 0.2, scale: { ...encounter.scale, bossHp: (encounter.scale.bossHp ?? 1) * 4 } }; // 示範：首領 4 倍血，不會被秒殺
  return { roomId, roomSeed, nodeType: boss ? "boss" : "combat", encounter, heroSetup: { heroId: hero.id, equipment: eq, hp: null, level: 2 + rnd(4) } };
}
function makeAttract() {
  let w = null;
  try {
    const d = randomDemoSetup();
    w = createWorld({ content, roomId: d.roomId, roomSeed: d.roomSeed, nodeType: d.nodeType, depth: 3, encounter: d.encounter, heroSetup: d.heroSetup });
  } catch (err) {
    console.warn("示範戰鬥建立失敗，改用預設", err);
    const wave = (ids) => ({ enemies: ids.map((id) => ({ id: `enemy.${id}` })), nextAtPopulation: 1, timeout: 10, spawnInterval: 0.25 });
    w = createWorld({
      content, roomId: "room.grove_crossing", roomSeed: 900 + attractSeed, nodeType: "combat", depth: 3,
      encounter: { kind: "waves", scale: { hp: 1, damage: 1 }, initialDelay: 0.5, waves: [wave(["buttonback", "buttonback", "bristlefoot", "mossbladder"]), wave(["burlmaul", "slatepincer", "bristlefoot"])] },
      heroSetup: { heroId: "hero.verdedge", equipment: demoEquipment(attractSeed), hp: null },
    });
  }
  const sec = w.room.sections?.find((x) => x.combat); // 快節奏：英雄直接站進第一個戰鬥區段（不用先走過大半個房間）
  if (sec?.pivot && w.nodeType !== "boss") { w.hero.x = sec.pivot.x; w.hero.y = sec.pivot.y; }
  w.devGod = true; // 示範用：不會倒下（生命最少鎖 1，同測試控制台 god；每 tick 補滿）。不調大最大生命：霜鑄的迴避等「依最大生命」的傷害會變成秒殺
  attractSeed++;
  return w;
}
let attract = makeAttract();

// ---------- 圖鑑的技能特效預覽：英雄對著打不死的木樁反覆施放選中的記憶（純展示，不存檔）----------
// 大廳（選起始配裝的「預覽」按鈕、既視感視窗）也用同一個小框（使用者 2026-12-03）。
let preview = null;
const inlinePreview = () => (view === "codex" || view === "lobby") && !!preview?.inline;
// 圖鑑內嵌特效預覽：第二個畫面（小框）畫預覽世界，不切換整個介面（使用者指示）
let previewRenderer = null, previewCanvas = null;
function ensurePreviewRenderer() {
  if (previewRenderer) return;
  previewCanvas = document.createElement("canvas");
  previewCanvas.className = "cx-preview-canvas";
  previewRenderer = createView(previewCanvas, { assets, content, box: true, quality: { dof: settings.dof, shadows: settings.shadows } }); // 小框預覽跟主畫面同一套（#48）
}
/** 圖鑑的敵人／首領預覽（世界與英雄繞圈腳本在 src/run/codex_preview.js；這裡只負責畫）。 */
function makeEnemyPreview(def, scenario) {
  return makeEnemyPreviewWorld(content, def, scenario);
}
function stepEnemyPreview(p) {
  const events = stepEnemyPreviewWorld(p);
  const w = p.world;
  if (p.inline) { previewRenderer.handleEvents(events, w); audio.handleEvents(events, w); }
  else if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events, w); }
}
const enemyMoveCache = new Map(); // 敵人 id → findEnemyMoves 結果（背景模擬找每招第一次出現的時間）

function makePreview(skillId) {
  const def = content.get(skillId);
  if (def.kind === "enemy") return makeEnemyPreview(def);
  const owner = content.all("hero").find((h) => Object.values(h.slots).some((l) => l.includes(skillId)) || Object.values(h.refs).includes(skillId)) ?? content.get("hero.verdedge");
  const eq = newRun(content, { seed: 1, heroId: owner.id }).equipment;
  if (def.slot === "identity") eq.identity = skillId;
  else if (!["basic", "movement"].includes(def.slot)) eq.slots.q = { uid: 99, id: skillId, level: 1 };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 3, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 50, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.slatepincer" }, { id: "enemy.buttonback" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId: owner.id, equipment: eq, hp: null },
  });
  w.hero.maxHp = w.hero.hp = 1e6;
  const desc = (def.descKey ? t(def.descKey) : "") ?? "";
  return { world: w, def, t: 0, basic: usesBasicAttack(def), dodge: def.slot === "movement" || (def.slot === "identity" && /迴避|位移|瞬移/.test(desc)) }; // 被動講到迴避（裂響匠…）：演示也會迴避
}
/** 預覽要不要一直普攻：普攻本身，或說明裡講到普攻／攻擊效果／攻速的記憶（強化普攻、重置普攻、普攻觸發、架式的每次命中…）；「不能普攻」不算。
 *  使用者 2026-12-03「圖鑑演示的時候不要一直普攻，除非該記憶的效果是有強化普攻的」。被動不普攻時改成反覆施放角色的起始 Q（讓「招式命中」類的被動看得到）。 */
function usesBasicAttack(def) {
  if (def.slot === "basic") return true;
  const desc = (def.descKey ? t(def.descKey) : "") ?? "";
  return /普攻|普通攻擊|攻擊效果|攻速|攻擊速度|連續命中/.test(desc.replace(/(不能|無法|不會|不可)[^，。；]*?普攻/g, ""));
}
function stepPreview() {
  if (preview.enemy) return stepEnemyPreview(preview);
  const p = preview, w = p.world, h = w.hero;
  p.t++;
  const enemies = w.entities.filter((e) => e.alive && e.type === "enemy");
  // 木樁：不死、待在英雄前方
  enemies.forEach((e, i) => { e.hp = e.maxHp; if (!e.spawning && Math.hypot(e.x - h.x, e.y - h.y) > 4.5) { e.x = h.x + (i - 1) * 1.4; e.y = h.y - 2.6; } e.statuses.stun = { until: w.tick + 2 }; });
  const target = enemies[1] ?? enemies[0];
  const aim = target ? { ax: target.x, ay: target.y } : { ax: h.x, ay: h.y - 3 };
  const slot = p.def.slot;
  const cycle = p.t % 150;
  if (cycle === 149) for (const sk of Object.values(h.skills)) { sk.cooldownUntil = 0; sk.charges = sk.maxCharges; sk.rechargeAt = 0; } // 預覽：每輪重置冷卻
  const cmd = { mx: 0, my: p.t < 40 ? -1 : 0, ...aim, attack: p.basic && p.t > 60, q: !["basic", "movement"].includes(slot) && (cycle === 0 || cycle === 60), w: false, e: false, r: false, dodge: p.dodge && cycle % 75 === 0, interact: false, dismantle: false };
  if (h.action?.kind === "charge" && h.action.t >= 60) cmd.q = true;
  stepWorld(w, cmd);
  h.hp = h.maxHp;
  const events = drainEvents(w);
  if (p.inline) { previewRenderer.handleEvents(events, w); audio.handleEvents(events, w); }
  else if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events, w); }
}

const actions = {
  toTitle() { paused = false; preview = null; if (mp) { mpLobby.forget(); location.href = location.pathname; return; } mpLobby.leave(); view = "title"; session = createSession({ content, storage, chooseBossUpgrade: true }); }, // 多人：離開＝重新載入回標題（連線一起結束）
  mp: mpLobby,
  toLobby() { paused = false; preview = null; view = "lobby"; },
  toSelect() { actions.toLobby(); }, // 舊名（標題「新的夢境」、結算「再來一局」）：選角已併進大廳
  toCodex() { paused = false; preview = null; view = "codex"; },
  toProfile() { paused = false; preview = null; view = "profile"; },
  /** host：圖鑑詳情裡的小框元素 → 內嵌預覽；沒給就全畫面預覽（除錯用）。 */
  previewSkill(id, host = null) {
    if (preview?.inline && preview.def.id === id && host) { if (previewCanvas?.parentNode !== host) host.appendChild(previewCanvas); return; } // 圖鑑重畫：沿用正在播的預覽（含點選的招式）
    preview = makePreview(id);
    if (!host) { view = "preview"; return; }
    ensurePreviewRenderer();
    host.appendChild(previewCanvas);
    preview.inline = true;
    previewRenderer.setWorld(preview.world);
  },
  stopPreview() { if (preview?.inline) preview = null; },
  /** 圖鑑：這隻敵人在預覽裡找得到的招式（[{ key, scenario, tick }]，第一次呼叫時背景模擬，之後用快取）。 */
  enemyMoves(id) {
    if (!enemyMoveCache.has(id)) enemyMoveCache.set(id, findEnemyMoves(content, content.get(id)));
    return enemyMoveCache.get(id);
  },
  /** 圖鑑：點招式 → 用找到該招的情境重建預覽，快轉到出招前 0.6 秒再播放（模擬是確定性的，所以一定重現那一招）。 */
  previewMove(id, key, host) {
    const hit = actions.enemyMoves(id).find((m) => m.key === key);
    if (!hit || !host) return false;
    const scenario = scenariosFor(content.get(id)).find((s) => s.id === hit.scenario);
    preview = makeEnemyPreview(content.get(id), scenario);
    while (preview.world.tick < hit.tick - 36) stepEnemyPreviewWorld(preview); // 快轉（不畫、事件丟掉）
    ensurePreviewRenderer();
    host.appendChild(previewCanvas);
    preview.inline = true;
    preview.playingMove = key;
    previewRenderer.setWorld(preview.world);
    return true;
  },
  newRun(opts) { session.newRun(opts); markRunStarted(); view = "game"; }, // markRunStarted：大廳功能第一次玩鎖住（src/ui/feature_lock.js）
  hasContinue: () => session.hasContinue(), // 開新局前確認會不會覆蓋續玩存檔（src/ui/confirm_dialog.js confirmNewRun）
  currentRun: () => session.run, // 暫停選單顯示清醒夢與詛咒（src/ui/screen_pause.js）
  continueRun() {
    const r = session.continueRun();
    if (!r.ok) { toast(`無法讀取存檔：${r.error}`); return; }
    view = "game";
  },
  /** 大廳「教學」：教學房（src/run/tutorial.js；不寫續玩存檔）。走進裂隙按 F 結束後 session.view＝title，syncUi 會切回標題。 */
  startTutorial() { session.startTutorial(); view = "game"; },
  chooseNode(i) {
    if (pickingNode) { pickingNode = false; session.proposeNode(i); return; } // 多人：在出口選好了下一個房間＝向全隊提案（src/run/session.js proposeNode）
    session.chooseNode(i);
  },
  cancelPick() { pickingNode = false; },
  /** 編輯模式的操作（交換／卸下／放置），見 session.edit。 */
  edit(op) {
    const r = session.edit(op);
    if (!r.ok && r.reason === "sockets-full") toast(t("ui.toast.socketsFull"));
    return r;
  },
  pause() { paused = true; },
  /** 設定（Esc → 設定）：讀取目前值／改一項（立刻套用並存檔）。 */
  settings: () => ({ ...settings }),
  setSetting(key, value) {
    settings[key] = value;
    if (key === "shake") renderer.setShakeScale(SHAKE_LEVELS[value] ?? 1);
    if (key === "cursor") applyCursor(value);
    if (key === "dof" || key === "shadows") { renderer.setQuality?.({ [key]: value }); previewRenderer?.setQuality?.({ [key]: value }); } // HD-2D 的景深、影子：下一幀就生效（小框預覽也是；舊畫面沒有這兩項）
    if (key === "volume" && !muted) audio.setVolume(value);
    if (key === "music" && !muted) audio.setMusicVolume(value);
    saveSettings(settings);
  },
  resume() { paused = false; ui.clearScreen(); },
  restartRoom() { if (session.restartRoom()) { paused = false; ui.clearScreen(); } },
};
const ui = createUi({ content, audio, actions });
// 測試控制台（~ 鍵，src/ui/dev_console.js）
const devConsole = createDevConsole({ content, getSession: () => session, bot: { get: () => demo, set: (v) => { demo = !!v; } }, refresh: () => { ui.invalidate(); if (session.view === "room" || session.view === "map") view = "game"; } });

function toast(text) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

window.addEventListener("pointerdown", () => audio.unlock(), { once: false });
document.getElementById("hud").addEventListener("contextmenu", (ev) => ev.preventDefault());
window.addEventListener("keydown", (ev) => {
  audio.unlock();
  if (ev.code === "Backquote") { ev.preventDefault(); devConsole.toggle(); return; }
  if (devConsole.open || ui.chatOpen) return; // 控制台或聊天輸入框開著：鍵盤留給它
  if (ev.code === "Escape" && view === "game" && session.view !== "results") {
    if (pickingNode) pickingNode = false; // 多人：正在選下一個房間 → Esc＝不選了
    else if (ui.editing) ui.toggleEdit(false);
    else if (paused) actions.resume(); else actions.pause();
  }
  // 編輯配裝：Ctrl（或 Tab）切換開關。戰鬥中也能用（規格），遊戲不暫停。
  if ((ev.code === "ControlLeft" || ev.code === "ControlRight" || ev.code === "Tab") && !ev.repeat && view === "game" && session.view === "room" && !paused) {
    ev.preventDefault();
    ui.toggleEdit();
  }
  // 倒地觀看隊友時：A／D（或 ←／→）切換要看的人
  if (spectating && spectating.count > 1 && !paused && !ev.repeat) {
    if (ev.code === "KeyD" || ev.code === "ArrowRight") spectate++;
    if (ev.code === "KeyA" || ev.code === "ArrowLeft") spectate--;
  }
  if (ev.code === "F9") { demo = !demo; toast(demo ? "自動示範：開" : "自動示範：關"); }
});

/** 一個模擬 tick。 */
function tick() {
  tickOnce();
  const world = currentRenderWorld();
  asLocal(world, () => renderer.tickCamera(world)); // 鏡頭在 tick 上跟隨，避免與英雄相對抖動
}
function tickOnce() {
  if (view === "game" && session.view === "room" && session.world && (!paused || mp)) { // 多人：開選單不暫停（規格 COOP_RULES 第 8 節）；輸入在選單開著時本來就停用
    const w = session.world;
    const cmd = demo ? asLocal(w, () => autopilot(w)) : input.command();
    session.step(cmd);
    const events = session.takeEvents ? session.takeEvents() : drainEvents(w); // 多人：事件由房主端／客端交出來（世界的事件已經被取走，或根本沒有模擬）
    if (w === renderedWorld && mp) { // 多人：隊友的事件以隊友為焦點畫（特效跟著施放的人）；音效全部都播；HUD 只看自己的
      mp.session.drawEvents(w, events, (list, who) => renderer.handleEvents(list, w, who));
      asLocal(w, () => { audio.handleEvents(events, w); ui.hudEvents(mp.session.ownEvents(w, events), w); });
    } else if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events, w); ui.hudEvents(events, w); }
  } else if (view === "preview" && preview) {
    stepPreview();
    input.command();
  } else if (inlinePreview()) {
    stepPreview(); // 圖鑑／大廳的小框預覽；背景營火照常
    previewRenderer.tickCamera(preview.world);
    stepWorld(backdrop, { mx: 0, my: 0, ax: 15, ay: 11, attack: false });
    const events = drainEvents(backdrop);
    if (backdrop === renderedWorld) renderer.handleEvents(events, backdrop);
    input.command();
  } else if (view === "title" && !replay) {
    // 標題：示範戰鬥（清房或 70 秒後換一場）
    const cmd = autopilot(attract);
    if (attract.cutscene && !attract.cutscene.skipped) cmd.dodge = true; // 示範：首領登場演出直接略過（快節奏）
    stepWorld(attract, cmd);
    attract.hero.hp = attract.hero.maxHp;
    const events = drainEvents(attract).filter((e) => !e.kind.startsWith("cutscene.") && e.kind !== "camera.cue"); // 示範：不出黑邊、首領名字卡
    if (attract === renderedWorld) renderer.handleEvents(events, attract); // 示範戰鬥不出音效，避免吵到選單
    if (attract.flags.cleared || attract.tick > 60 * DEMO_SECONDS[attract.nodeType === "boss" ? "boss" : "combat"]) attract = makeAttract();
    input.command();
  } else if (view !== "game" || session.view !== "room") {
    stepWorld(backdrop, { mx: 0, my: 0, ax: 15, ay: 11, attack: false });
    const events = drainEvents(backdrop);
    if (backdrop === renderedWorld) renderer.handleEvents(events, backdrop);
    input.command(); // 清掉選單中的按鍵
    if (demo && view === "game" && session.view === "map") {
      session.chooseNode(chooseNextNode(session.run));
    }
  }
}

const titleIdle = createTitleIdle(document.getElementById("ui")); // 標題閒置 10 秒：介面化灰、只看示範戰鬥（src/ui/title_idle.js）
function syncUi() {
  if (!mp) { // 大廳裡房主按了出發（或客端收到開始）：換成多人的 session
    const game = mpLobby.takeGame();
    if (game) { mp = game; session = mp.session; view = "game"; paused = false; markRunStarted(); if (mp.startClock) hostClock = mp.startClock((n) => { if (!frozen) for (let i = 0; i < n; i++) tick(); }); }
  }
  asLocal(session.world, syncUiNow);
  // 多人：自己倒地 → 鏡頭自動跟還站著的隊友（多位可以切換）；被救起就跟回自己
  spectating = null;
  if (mp && view === "game" && session.view === "room" && session.world) {
    const w = session.world, me = w.heroes[mp.session.seat ?? 0];
    const mates = me?.knockedOut ? w.heroes.filter((h) => h !== me && h.alive && !h.knockedOut && !h.left) : [];
    if (mates.length) {
      const target = mates[((spectate % mates.length) + mates.length) % mates.length];
      renderer.setFollow(target);
      spectating = { name: w.party?.[w.heroes.indexOf(target)]?.name ?? "", count: mates.length };
    } else renderer.setFollow(null);
  } else renderer.setFollow(null);
  ui.updateCoop(session, view === "game", pickingNode ? null : renderer.worldToScreen, { spectating }); // 多人 HUD（隊友框、橫幅、名牌；單人不顯示）。正在地圖上選下一個房間時不畫名牌（會蓋在地圖上）
}
/** 按住 G 現在會拆的東西：旁邊的地上物品，沒有就是手上的物品；都沒有＝null。key 給輸入層分辨「是不是同一件」（換了就重新計時）。 */
function holdTargetNow() {
  if (!input.enabled || !session.world) return null;
  const near = session.nearby();
  if (near?.kind === "item") return { key: `item${near.item.uid}`, at: near.item };
  return session.run?.held ? { key: "held", at: session.world.hero } : null;
}
input.holdKeyOf = () => holdTargetNow()?.key ?? null;
// 蓄力中放開按鍵＝放出（src/input/input.js）；引導光束（beam）不算，照舊再按停止。
// asLocal：多人時 world.hero 預設是第一個座位（房主），要換成自己的英雄，不然隊友蓄力時自己的槽會被按
input.chargingOf = (slot) => { const w = session.world; if (!w) return false; const a = asLocal(w, () => w.hero?.action); return a?.kind === "charge" && !a.beam && a.slot === slot; };
function syncUiNow() {
  titleIdle.update(view === "title" && !paused && !devConsole.open);
  if (view === "game" && session.view === "title") view = "title"; // 教學結束：回標題
  // 多人的過房提案：自己在出口按了 F → 打開地圖選全隊的下一個房間（房間不暫停）。離開房間、已經有提案、開了選單就收起來
  if (mp && session.requestMap) { session.requestMap = false; if (view === "game" && session.view === "room" && !paused && !session.coopInfo().travel) { pickingNode = true; ui.toggleEdit(false); } }
  if (pickingNode && (view !== "game" || session.view !== "room" || paused || session.coopInfo?.().travel)) pickingNode = false;
  if (pickingNode && demo) { pickingNode = false; session.proposeNode(chooseNextNode(session.run)); } // 自動示範：機器人自己選
  input.enabled = view === "game" && session.view === "room" && !paused && !devConsole.open && !ui.chatOpen && !pickingNode;
  // 按住 G 分解：只有旁邊真的有東西可分解（地上物品或手上物品）才顯示進度、播按住的聲音、在物品上畫圈
  const holdNow = holdTargetNow(), holdTarget = holdNow?.at ?? null;
  // 多人的過房提案進行中、旁邊沒有東西可拆：按一下 G 就取消提案（不用按住；使用者 2026-12-03「按 G 沒用」＝原本要按住 0.45 秒）
  input.tapDismantle = !!mp && !holdNow && input.enabled && !!session.coopInfo?.().travel;
  const hold = holdTarget ? input.dismantleHold : 0;
  audio.dismantleHold(hold);
  renderer.setHoldMarker(hold > 0 ? { x: holdTarget.x, y: holdTarget.y, p: hold } : null);
  document.getElementById("hud").style.setProperty("--hold", hold.toFixed(3));
  input.mouseEnabled = !ui.editing;
  if (paused) { ui.pause(session.view === "room" && session.run?.phase === "room"); ui.updateHud(session, false); return; }
  if (view === "title") ui.title(session.hasContinue());
  else if (view === "lobby") ui.lobby();
  else if (view === "codex") ui.codex();
  else if (view === "profile") ui.profile();
  else if (view === "preview") ui.preview(preview.def);
  else if (pickingNode) ui.map(session.run, { picking: true });
  else if (session.view === "map") ui.map(session.run);
  else if (session.view === "results") ui.results(session.run);
  else ui.clearScreen();
  ui.updateHud(session, view === "game" && session.view === "room");
  audio.playMusic(pickMusicSlot({ view, session })); // 背景音樂槽（src/audio/music.js；沒放音檔＝安靜）
  audio.update({ view, session, world: currentRenderWorld(), paused }); // 音效層每幀掛點（環境音隨畫面／區域變化；src/audio/sfx.js update，唯讀）
}

/** 這一幀要畫哪個世界：遊戲中的房間、標題的示範戰鬥，或營火背景（選角、地圖）。 */
function currentRenderWorld() {
  if (view === "game" && session.view === "room") return session.world;
  if (view === "preview" && preview) return preview.world;
  if (view === "title" && !replay) return attract;
  return backdrop;
}

let last = performance.now(), acc = 0;
let hostClock = null; // 多人房主的模擬時鐘（src/net/host_clock.js；載入完才啟動）
let frozen = false; // 除錯：凍結即時迴圈，只用 __db.advance 推進（截圖用）
function frame(now) {
  // 這一幀不管出什麼錯都要排下一幀：不然一個例外就讓整個遊戲永遠停住（多人時看起來像黑畫面／卡死）
  try { frameBody(now); } catch (err) { console.error(err); }
  requestAnimationFrame(frame);
}
function frameBody(now) {
  if (frozen) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  mp?.session.update?.(now); // 多人客端：收房主的新狀態、更新觀看世界
  let steps = 0;
  while (!hostClock && acc >= DT && steps < 8) { // 多人房主：模擬由背景計時器推進（hostClock），不靠畫面更新
    acc -= DT;
    if (replay) { replayTick(); renderer.tickCamera(currentRenderWorld()); } else tick();
    steps++;
  }
  if (acc > DT * 8) acc = 0;
  const world = currentRenderWorld();
  if (world !== renderedWorld) { asLocal(world, () => renderer.setWorld(world)); renderedWorld = world; }
  asLocal(world, () => renderer.render(world, dt, view));
  if (inlinePreview()) previewRenderer.render(preview.world, dt, "preview");
  syncUi();
}

// ---------- 畫面重播（驗收 4、5）----------
let replay = null;
let replayStorage = null;
async function startReplay(name) {
  const [{ summarizeRun, createRecordingStorage }, script, golden] = await Promise.all([
    import("../tests/harness.mjs"),
    fetch(`tests/cases/${name}.json`).then((r) => r.json()),
    fetch(`tests/goldens/${name}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  const sink = { worlds: [] };
  replayStorage = createRecordingStorage(); // 記錄每個安全節點的存檔雜湊，與基準比對
  session = createSession({ content, storage: replayStorage, onWorldCreated: (w) => { w.eventLog = []; sink.worlds.push(w); } });
  session.newRun({ seed: script.seed, heroId: script.heroId, picks: script.picks, difficulty: script.difficulty });
  view = "game";
  replay = { script, golden, summarizeRun, sink, stepIndex: 0, t: 0, fi: 0, oi: 0, cmd: null, done: false, panel: document.createElement("div") };
  replay.panel.className = "replay-panel";
  document.body.appendChild(replay.panel);
}

function replayTick() {
  const r = replay;
  if (r.done) return;
  // 重播時一個畫面 tick 推進多個模擬 tick（加速）
  for (let n = 0; n < 6 && !r.done; n++) {
    const step = r.script.steps[r.stepIndex];
    if (!step) { finishReplay(); return; }
    if (step.type === "node") { session.chooseNode(step.index); r.stepIndex++; continue; }
    while (r.fi < step.frames.length && step.frames[r.fi][0] <= r.t) r.cmd = decodeCommand(step.frames[r.fi++].slice(1));
    const ops = step.ops ?? [];
    while (r.oi < ops.length && ops[r.oi][0] <= r.t) session.edit(ops[r.oi++][1]);
    const w = session.world;
    session.step(r.cmd);
    const events = drainEvents(w);
    if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events, w); }
    r.t++;
    if (r.t >= step.ticks) { r.stepIndex++; r.t = 0; r.fi = 0; r.oi = 0; r.cmd = null; }
  }
  r.panel.textContent = `重播 ${replayName}（素材：${assets.name}）\n步驟 ${r.stepIndex + 1}/${r.script.steps.length}`;
}

function finishReplay() {
  const r = replay;
  r.done = true;
  const s = r.summarizeRun(session, replayStorage, r.sink);
  const keyHash = JSON.stringify(s.rooms.map((x) => [x.roomId, x.key, x.hitTotal, x.rngState]));
  const goldenKey = r.golden ? JSON.stringify(r.golden.rooms.map((x) => [x.roomId, x.key, x.hitTotal, x.rngState])) : null;
  const savesMatch = r.golden ? JSON.stringify(s.saveHashes) === JSON.stringify(r.golden.saveHashes) && s.saveHashes.length > 0 : null;
  const pass = r.golden ? keyHash === goldenKey && savesMatch && s.finalSaveHash === r.golden.finalSaveHash : null;
  window.__replayResult = { pass, summary: s, assets: assets.name };
  r.panel.textContent = `重播完成：${replayName}（素材：${assets.name}）\n房間順序：${s.roomOrder.join(" → ")}\n安全節點存檔 ${s.saveHashes.length} 次：${savesMatch ? "全部一致" : "不一致"}\n比對基準：${pass === null ? "（無基準檔）" : pass ? "✔ 一致" : "✘ 不一致"}`;
  r.panel.style.borderColor = pass ? "#6fe0d0" : pass === false ? "#e2493a" : "";
}

window.__db = {
  get session() { return session; },
  get preview() { return preview; },
  get previewRenderer() { return previewRenderer; }, // 除錯：圖鑑小框預覽的畫面
  content,
  step(n = 1) { for (let i = 0; i < n; i++) tick(); },
  /** 推進 n 個 tick 並畫一幀（分頁在背景、rAF 被節流時用來截圖）。 */
  advance(n = 1, framesEvery = 2) {
    for (let i = 0; i < n; i++) {
      if (replay) { replayTick(); renderer.tickCamera(currentRenderWorld()); } else tick();
      if (i % framesEvery === framesEvery - 1 || i === n - 1) {
        const world = currentRenderWorld();
        if (world !== renderedWorld) { renderer.setWorld(world); renderedWorld = world; }
        renderer.render(world, DT * framesEvery, view);
        if (inlinePreview()) previewRenderer.render(preview.world, DT * framesEvery, "preview"); // 圖鑑／大廳小框預覽
      }
    }
    syncUi();
    return this.state();
  },
  state() {
    const w = session.world;
    return { view, sessionView: session.view, phase: session.run?.phase, room: w?.roomId, tick: w?.tick, hero: w && { x: w.hero.x, y: w.hero.y, hp: w.hero.hp }, enemies: w?.entities.filter((e) => e.alive && e.type === "enemy").length };
  },
  audio,
  renderer,
  setDemo(v) { demo = v; },
  freeze(v = true) { frozen = v; },
  /** 除錯：讓房裡的敵人披上幻膚（skinId 例 "mirage.delusion"；沒給就輪流六種）。 */
  mirage(skinId) {
    const w = session.world;
    if (!w) return 0;
    const skins = content.all("mirage").map((d) => d.id);
    let i = 0;
    for (const e of w.entities) if (e.alive && e.type === "enemy" && !e.boss && !e.mirage) applyMirageSkin(w, e, skinId ?? skins[i++ % skins.length]);
    return i || w.entities.filter((e) => e.mirage).length;
  },
  actions,
};

// 讀取畫面（src/ui/loading_screen.js）：先把特效模組、音檔、字型都載好，畫一點標題畫面暖好快取，再開始主迴圈
runLoading([
  { label: t("loading.fx"), weight: 6, run: (p) => renderer.preloadAllFx((d, n) => p(n ? d / n : 1)) },
  { label: t("loading.audio"), weight: 2, run: async (p) => { await prefetchAudio((d, n) => p(n ? d / n : 1)); audio.prepare(); } }, // prepare：先建好音訊並解碼（瀏覽器准的話直接就能發聲）
  { label: t("loading.fonts"), weight: 1, run: async () => { await document.fonts?.ready; } },
  { label: t("loading.warm"), weight: 1, run: async (p) => { // 先畫幾幀標題示範戰鬥：地面、精靈、特效的快取第一次建好，進畫面不卡
    renderer.setWorld(attract); renderedWorld = attract;
    for (let i = 0; i < 20; i++) { tick(); if (i % 4 === 3) { renderer.render(attract, DT * 4, "title"); p(i / 20); await new Promise((r) => setTimeout(r, 0)); } }
  } },
 ], { needGesture: () => !muted && !replayName && audio.state !== "running" }).then(() => {
  if (!muted) warmLaterMusic(); // 其他曲子在背景慢慢下載
  if (replayName) startReplay(replayName);
  if (!mp && mpLobby.rejoin()) view = "game"; // 多人客端剛重新整理：自動連回原本的房間（60 秒內）
  else if (!mp && mpLobby.invitedCode) view = "lobby"; // 邀請連結（?room=房間碼）：直接到大廳，房間碼已經填好
  if (mp) { // 多人：直接進遊戲（房主先到地圖選路；客端等房主進房）
    view = "game";
    if (mp.startClock) hostClock = mp.startClock((n) => { if (!frozen) for (let i = 0; i < n; i++) tick(); });
  }
  requestAnimationFrame(frame);
});
