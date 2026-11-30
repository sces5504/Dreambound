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
import { createRenderer } from "./render/renderer.js";
import { createInput } from "./input/input.js";
import { createAudio } from "./audio/sfx.js";
import { createDevConsole } from "./ui/dev_console.js";
import { createUi } from "./ui/ui.js";
import { autopilot } from "./bot/autopilot.js";
import { decodeCommand } from "./run/commands.js";
import { newRun } from "./run/run.js";
import { makeEnemyPreviewWorld, stepEnemyPreviewWorld, findEnemyMoves, PREVIEW_SCENARIOS } from "./run/codex_preview.js";
import { applyMirageSkin } from "./sim/mirage_skin.js";
import { chooseNextNode } from "./bot/route.js";
import { t } from "./content/locale.js";
import { loadSettings, saveSettings, SHAKE_LEVELS } from "./ui/settings.js";

const params = new URLSearchParams(location.search);
const assets = ASSET_SETS[params.get("assets") ?? "default"] ?? ASSET_SETS.default;
const content = createContent({ assets });
const canvas = document.getElementById("game");
const renderer = createRenderer(canvas, { assets, content });
const input = createInput(canvas, (x, y) => renderer.screenToWorld(x, y));
const audio = createAudio();
const settings = loadSettings(); // 玩家設定（Esc → 設定）：鏡頭震動、音效音量
renderer.setShakeScale(SHAKE_LEVELS[settings.shake]);
audio.setVolume(settings.volume);
if (params.get("mute") === "1") audio.setVolume(0); // ?mute=1：靜音（Claude 的預覽分頁用，不打擾使用者）
const replayName = params.get("replay");
const storage = replayName ? createMemoryStorage() : window.localStorage;

let session = createSession({ content, storage, chooseBossUpgrade: true });
let paused = false;
let demo = params.get("demo") === "1";
let view = "title"; // 介面層狀態：title / select / codex / game（交給 session.view）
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

/** 標題畫面的「示範戰鬥」：青鋒（不會倒下）由自動駕駛在林間岔口連續清怪；清完換下一個種子。純展示，不存檔。 */
let attractSeed = 1;
function makeAttract() {
  const wave = (ids) => ({ enemies: ids.map((id) => ({ id: `enemy.${id}` })), nextAtPopulation: 1, timeout: 10, spawnInterval: 0.25 });
  const w = createWorld({
    content, roomId: ["room.grove_crossing", "room.mossy_hollow", "room.ruined_hall"][attractSeed % 3], roomSeed: 900 + attractSeed, nodeType: "combat", depth: 3,
    encounter: {
      kind: "waves", scale: { hp: 1, damage: 1 }, initialDelay: 0.5,
      waves: [
        wave(["buttonback", "buttonback", "bristlefoot", "mossbladder"]),
        wave(["bristlefoot", "mossbladder", "buttonback", "slatepincer"]),
        wave(["burlmaul", "slatepincer", "bristlefoot"]),
      ],
    },
    heroSetup: { heroId: "hero.verdedge", equipment: demoEquipment(attractSeed), hp: null },
  });
  w.hero.maxHp = w.hero.hp = 999999; // 示範用：不會倒下
  attractSeed++;
  return w;
}
let attract = makeAttract();

// ---------- 圖鑑的技能特效預覽：英雄對著打不死的木樁反覆施放選中的記憶（純展示，不存檔）----------
let preview = null;
// 圖鑑內嵌特效預覽：第二個畫面（小框）畫預覽世界，不切換整個介面（使用者指示）
let previewRenderer = null, previewCanvas = null;
function ensurePreviewRenderer() {
  if (previewRenderer) return;
  previewCanvas = document.createElement("canvas");
  previewCanvas.className = "cx-preview-canvas";
  previewRenderer = createRenderer(previewCanvas, { assets, content, box: true });
}
/** 圖鑑的敵人／首領預覽（世界與英雄繞圈腳本在 src/run/codex_preview.js；這裡只負責畫）。 */
function makeEnemyPreview(def, scenario) {
  return makeEnemyPreviewWorld(content, def, scenario);
}
function stepEnemyPreview(p) {
  const events = stepEnemyPreviewWorld(p);
  const w = p.world;
  if (p.inline) { previewRenderer.handleEvents(events, w); audio.handleEvents(events); }
  else if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events); }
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
  return { world: w, def, t: 0 };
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
  const cmd = { mx: 0, my: p.t < 40 ? -1 : 0, ...aim, attack: p.t > 60 && (["basic", "identity"].includes(slot) || cycle > 20), q: !["basic", "movement", "identity"].includes(slot) && (cycle === 0 || cycle === 60), w: false, e: false, r: false, dodge: slot === "movement" && cycle % 75 === 0, interact: false, dismantle: false };
  if (h.action?.kind === "charge" && h.action.t >= 60) cmd.q = true;
  stepWorld(w, cmd);
  h.hp = h.maxHp;
  const events = drainEvents(w);
  if (p.inline) { previewRenderer.handleEvents(events, w); audio.handleEvents(events); }
  else if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events); }
}

const actions = {
  toTitle() { paused = false; preview = null; view = "title"; session = createSession({ content, storage, chooseBossUpgrade: true }); },
  toSelect() { paused = false; view = "select"; },
  toCodex() { paused = false; preview = null; view = "codex"; },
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
    const scenario = PREVIEW_SCENARIOS.find((s) => s.id === hit.scenario);
    preview = makeEnemyPreview(content.get(id), scenario);
    while (preview.world.tick < hit.tick - 36) stepEnemyPreviewWorld(preview); // 快轉（不畫、事件丟掉）
    ensurePreviewRenderer();
    host.appendChild(previewCanvas);
    preview.inline = true;
    preview.playingMove = key;
    previewRenderer.setWorld(preview.world);
    return true;
  },
  newRun(opts) { session.newRun(opts); view = "game"; },
  continueRun() {
    const r = session.continueRun();
    if (!r.ok) { toast(`無法讀取存檔：${r.error}`); return; }
    view = "game";
  },
  chooseNode(i) { session.chooseNode(i); },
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
    if (key === "volume") audio.setVolume(value);
    saveSettings(settings);
  },
  resume() { paused = false; ui.clearScreen(); },
  restartRoom() { if (session.restartRoom()) { paused = false; ui.clearScreen(); } },
};
const ui = createUi({ content, audio, actions });
// 測試控制台（~ 鍵，src/ui/dev_console.js）
const devConsole = createDevConsole({ content, getSession: () => session, refresh: () => { ui.invalidate(); if (session.view === "room" || session.view === "map") view = "game"; } });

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
  if (devConsole.open) return; // 控制台開著：鍵盤留給控制台
  if (ev.code === "Escape" && view === "game" && session.view !== "results") {
    if (ui.editing) ui.toggleEdit(false);
    else if (paused) actions.resume(); else actions.pause();
  }
  // 編輯配裝：Ctrl（或 Tab）切換開關。戰鬥中也能用（規格），遊戲不暫停。
  if ((ev.code === "ControlLeft" || ev.code === "ControlRight" || ev.code === "Tab") && !ev.repeat && view === "game" && session.view === "room" && !paused) {
    ev.preventDefault();
    ui.toggleEdit();
  }
  if (ev.code === "F9") { demo = !demo; toast(demo ? "自動示範：開" : "自動示範：關"); }
});

/** 一個模擬 tick。 */
function tick() {
  tickOnce();
  renderer.tickCamera(currentRenderWorld()); // 鏡頭在 tick 上跟隨，避免與英雄相對抖動
}
function tickOnce() {
  if (view === "game" && session.view === "room" && !paused) {
    const w = session.world;
    const cmd = demo ? autopilot(w) : input.command();
    session.step(cmd);
    const events = drainEvents(w);
    if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events); ui.hudEvents(events, w); }
  } else if (view === "preview" && preview) {
    stepPreview();
    input.command();
  } else if (view === "codex" && preview?.inline) {
    stepPreview(); // 圖鑑小框預覽；背景營火照常
    previewRenderer.tickCamera(preview.world);
    stepWorld(backdrop, { mx: 0, my: 0, ax: 15, ay: 11, attack: false });
    const events = drainEvents(backdrop);
    if (backdrop === renderedWorld) renderer.handleEvents(events, backdrop);
    input.command();
  } else if (view === "title" && !replay) {
    // 標題：示範戰鬥（清房或 70 秒後換一場）
    stepWorld(attract, autopilot(attract));
    const events = drainEvents(attract);
    if (attract === renderedWorld) renderer.handleEvents(events, attract); // 示範戰鬥不出音效，避免吵到選單
    if (attract.flags.cleared || attract.tick > 60 * 70) attract = makeAttract();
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

function syncUi() {
  input.enabled = view === "game" && session.view === "room" && !paused && !devConsole.open;
  input.mouseEnabled = !ui.editing;
  if (paused) { ui.pause(session.view === "room" && session.run?.phase === "room"); ui.updateHud(session, false); return; }
  if (view === "title") ui.title(session.hasContinue());
  else if (view === "select") ui.select();
  else if (view === "codex") ui.codex();
  else if (view === "preview") ui.preview(preview.def);
  else if (session.view === "map") ui.map(session.run);
  else if (session.view === "results") ui.results(session.run);
  else ui.clearScreen();
  ui.updateHud(session, view === "game" && session.view === "room");
}

/** 這一幀要畫哪個世界：遊戲中的房間、標題的示範戰鬥，或營火背景（選角、地圖）。 */
function currentRenderWorld() {
  if (view === "game" && session.view === "room") return session.world;
  if (view === "preview" && preview) return preview.world;
  if (view === "title" && !replay) return attract;
  return backdrop;
}

let last = performance.now(), acc = 0;
let frozen = false; // 除錯：凍結即時迴圈，只用 __db.advance 推進（截圖用）
function frame(now) {
  if (frozen) { last = now; requestAnimationFrame(frame); return; }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= DT && steps < 8) {
    acc -= DT;
    if (replay) { replayTick(); renderer.tickCamera(currentRenderWorld()); } else tick();
    steps++;
  }
  if (acc > DT * 8) acc = 0;
  const world = currentRenderWorld();
  if (world !== renderedWorld) { renderer.setWorld(world); renderedWorld = world; }
  renderer.render(world, dt, view);
  if (view === "codex" && preview?.inline) previewRenderer.render(preview.world, dt, "preview");
  syncUi();
  requestAnimationFrame(frame);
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
    if (w === renderedWorld) { renderer.handleEvents(events, w); audio.handleEvents(events); }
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
        if (view === "codex" && preview?.inline) previewRenderer.render(preview.world, DT * framesEvery, "preview"); // 圖鑑小框預覽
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

renderer.fxReady.then(() => {
  if (replayName) startReplay(replayName);
  requestAnimationFrame(frame);
});
