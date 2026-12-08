// 特效的「解析結果快照」（架構整理第 2 輪的安全網，docs/arch/R2_FX_FACTS.md）：
// 用假的特效橋接跑真正的播放器，記下每一筆配方項目最後交給特效庫的東西（名稱、位置、選項、倍率、角度）。
// 之後每張票拿它跟凍結的基準 tests/fx_snapshot/resolved.json 比：沒被點名的項目必須完全一樣。
// 分四部分：
//   recipe:  每一筆配方項目（記憶各階段、精華、fx_recipes.js 的每張表）× 固定的幾種判定形狀，直接交給播放器。
//   body:    投射物本體（記憶的 proj、樣式表、敵人自己的樣式）。本體由 draw_world 每幀呼叫 ensureProjectile 產生，不經事件。
//   cast:    每個記憶真的施放一次，事件經過真正的 event_fx／skill_fx（挑哪一份配方、真正的判定形狀）。
//   gem:     每個精華插在一個記憶上打一段，事件同上（精華觸發 essence.proc）。
//   enemy:   每隻敵人／首領在圖鑑的預覽世界裡打一段時間（每種情境各一次），事件經過真正的 event_fx／area_hit_fx。
// 呼叫者：tests/fx_snapshot.test.mjs（比對）；重寫基準：node tests/fx_snapshot.mjs --write（只有畫面本來就該變的票才重寫，並在票上列出差異）。

import fs from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { stepWorld } from "../src/sim/world.js";
import * as TABLES from "../src/content/fx_recipes.js";
import { hexToRgb } from "../src/render/fx_player.js";
import { makeEnemyPreviewWorld, stepEnemyPreviewWorld, scenariosFor } from "../src/run/codex_preview.js";
import { loadFxModules, createFxStage, withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { sharedContent, idle, startingGear, skillArena } from "./arena.mjs";

export const BASELINE_URL = new URL("./fx_snapshot/resolved.json", import.meta.url);

const content = sharedContent();
const isList = (v) => Array.isArray(v) && v.some((it) => it && typeof it.fx === "string");

/** 一張表裡所有的配方清單：[{ path, list }]（path＝表名/鍵/…）。 */
function listsIn(value, path, out = []) {
  if (isList(value)) out.push({ path, list: value });
  else if (Array.isArray(value)) value.forEach((v, i) => listsIn(v, `${path}/${i}`, out));
  else if (value && typeof value === "object") for (const k of Object.keys(value)) listsIn(value[k], `${path}/${k}`, out);
  return out;
}

/** 全部配方清單：記憶與精華（內容裡真的有的）＋ fx_recipes.js 的每張表。col＝播放時重新上色的顏色。 */
export function allRecipeLists() {
  const out = [];
  for (const def of content.all("skill")) for (const { path, list } of listsIn(def.fx?.pfx ?? {}, def.id)) out.push({ group: "記憶與精華", path, list, col: hexToRgb(def.fx.color), skillId: def.id });
  for (const def of content.all("essence")) for (const { path, list } of listsIn({ proc: def.fx?.proc, proj: def.fx?.proj }, def.id)) out.push({ group: "記憶與精華", path, list, col: hexToRgb(def.fx.color) });
  for (const name of ["HERO_FX", "EVENT_FX", "PROJECTILE_FX", "AREA_FX", "ZONE_FX", "ENEMY_FX", "MIRAGE_FX", "SKILL_FALLBACK_FX"]) for (const { path, list } of listsIn(TABLES[name], name)) out.push({ group: "其他配方表", path, list, col: null });
  return out;
}

/** 這份清單是不是投射物本體（由 ensureProjectile 播，不經 play）。 */
const isBody = (path) => /\/(proj|body)$/.test(path) && !/\/proj\/[^/]+\/(hit|fizzle)$/.test(path);

// ---------- recipe：每一筆配方項目 × 固定的判定形狀 ----------

/** 固定的幾種事件（h＝英雄、foe＝一隻敵人）。none＝沒有判定形狀、只帶欄位的事件；mirror＝連段第二下（鏡像）。 */
function shapeEvents(h, foe) {
  const dir = 0.7, common = { entityId: foe.id, targetId: foe.id, seconds: 2, power: 0.5 };
  return {
    none: { ...common, x: h.x + 3, y: h.y - 1, dir, r: 3, length: 5, distance: 4, halfArc: 0.8, fromX: h.x, fromY: h.y, toX: h.x + 4, toY: h.y - 2 },
    circleS: { ...common, shape: { kind: "circle", x: h.x + 2, y: h.y - 1, r: 1.5 } },
    circleB: { ...common, shape: { kind: "circle", x: h.x + 2, y: h.y - 1, r: 4 } },
    arcN: { ...common, shape: { kind: "arc", x: h.x, y: h.y, r: 4, dir, halfArc: 0.6 } },
    arcW: { ...common, shape: { kind: "arc", x: h.x, y: h.y, r: 5.5, dir, halfArc: 1.3 } },
    rect: { ...common, shape: { kind: "rect", x: h.x, y: h.y, length: 6, width: 2.5, offset: 3, dir } },
    mirror: { ...common, stage: 1, shape: { kind: "arc", x: h.x, y: h.y, r: 4, dir: 2.6, halfArc: 0.6 } },
    self: { entityId: h.id, targetId: h.id, seconds: 2, x: h.x, y: h.y, dir }, // 受益者是英雄自己（配方寫 self: true 的增益）
  };
}

/** 同一個事件、判定大 1.5 倍、方向轉一點（測「事件一直來就更新同一個實例」的配方）。 */
function bigger(ev) {
  const s = ev.shape;
  if (s) return { ...ev, shape: { ...s, ...(s.r ? { r: s.r * 1.5 } : {}), ...(s.length ? { length: s.length * 1.5 } : {}), ...(s.dir !== undefined ? { dir: s.dir + 0.4 } : {}) } };
  return { ...ev, r: (ev.r ?? 1) * 1.5, length: (ev.length ?? 1) * 1.5, distance: (ev.distance ?? 1) * 1.5, dir: (ev.dir ?? 0) + 0.4 };
}

function recipeEntries(stage, entries, counts) {
  const world = skillArena({ heroId: "hero.verdedge", line: 2.5 });
  const h = world.hero, foe = world.entities.find((e) => e.type === "enemy" && e.alive);
  h.dir = 0.3;
  const events = shapeEvents(h, foe);
  withFixedRandom(() => {
    for (const { group, path, list, col, skillId } of allRecipeLists()) {
      if (isBody(path)) continue;
      list.forEach((it, i) => {
        if (!it?.fx) return;
        counts[group] = (counts[group] ?? 0) + 1;
        const byResult = new Map(); // 解析結果 → 哪幾種形狀得到它（結果一樣的形狀併成一筆）
        for (const [label, ev] of Object.entries(events)) {
          stage.reset();
          const n0 = stage.records.length;
          stage.fxp.play([it], { ...ev, skillId }, world, col, path);
          if (it.sustain) { stage.fxp.play([it], { ...bigger(ev), skillId }, world, col, path); stage.sealFinals(n0); } // 持續更新的：同一個事件再來一次、判定變大，記下實例被改成什麼（final）
          const got = JSON.stringify(stage.records.slice(n0).map(lean));
          byResult.set(got, [...(byResult.get(got) ?? []), label]);
        }
        entries.set(`recipe:${path}#${i}:${it.fx}`, Object.fromEntries([...byResult].map(([got, labels]) => [labels.join("|"), JSON.parse(got)])));
      });
    }
  }, { always: true });
}

// ---------- body：投射物本體 ----------

function bodyEntries(stage, entries, counts) {
  const world = skillArena({ heroId: "hero.verdedge", line: 2.5 });
  const h = world.hero;
  let seq = 0;
  const fire = (key, fields) => {
    const p = { id: 900000 + seq++, type: "projectile", alive: true, x: h.x + 2, y: h.y - 1, dir: 0.7, r: 0.4, team: "enemy", ...fields };
    world.entities.push(p);
    stage.reset();
    const n0 = stage.records.length;
    stage.fxp.ensureProjectile(p, world);
    world.entities.pop();
    const got = stage.records.slice(n0).map(lean);
    entries.set(`body:${key}`, got);
    counts["投射物本體"] = (counts["投射物本體"] ?? 0) + got.length;
  };
  withFixedRandom(() => {
    for (const def of content.all("skill")) if (def.fx?.pfx?.proj?.length) fire(def.id, { skillId: def.id, team: "hero" });
    for (const style of Object.keys(TABLES.PROJECTILE_FX)) fire(`PROJECTILE_FX/${style}`, { style, team: style === "heroDefault" ? "hero" : "enemy" });
    fire("PROJECTILE_FX/(沒有這個樣式：英雄預設)", { style: "__none__", team: "hero" });
    fire("PROJECTILE_FX/(沒有這個樣式：敵人預設)", { style: "__none__", team: "enemy" });
    fire("PROJECTILE_FX/(左右交替的斬波)", { style: "heroDefault", team: "hero", waveSide: 1 });
    // 敵人自己的樣式（ENEMY_FX[敵人].proj）與區域的樣式（ZONE_FX[區域].proj）：放一隻那種敵人當來源
    const zoneEnemy = (zoneId) => { let id = null; JSON.stringify(content.get(zoneId), (k, v) => { if (!id && typeof v === "string" && v.startsWith("enemy.") && !TABLES.ENEMY_FX[v]?.proj) id = v; return v; }); return id; };
    const sources = [...Object.entries(TABLES.ENEMY_FX).filter(([, v]) => v?.proj).map(([id, v]) => [id, v.proj, `ENEMY_FX/${id}`]),
      ...Object.entries(TABLES.ZONE_FX).filter(([id, v]) => v?.proj && content.has(id)).map(([id, v]) => [zoneEnemy(id), v.proj, `ZONE_FX/${id}`])];
    for (const [enemyId, proj, label] of sources) {
      if (!enemyId) continue;
      const src = { id: 899999, type: "enemy", alive: true, contentId: enemyId, x: h.x + 4, y: h.y - 2, dir: 0 };
      world.entities.push(src);
      for (const style of Object.keys(proj)) fire(`${label}/proj/${style}`, { style, sourceId: src.id });
      world.entities.splice(world.entities.indexOf(src), 1);
    }
  }, { always: true });
}

// ---------- cast／enemy：真的事件經過真正的事件對應 ----------

/** 拿掉等於預設值的欄位（倍率 1、速度 1、不略過、前景、沒有結束條件…），基準檔才不會太大。 */
const DEFAULTS = { scale: 1, scaleY: 1, speed: 1, skip: 0, layer: "front", until: false, turned: false, follows: false };
const lean = (r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => DEFAULTS[k] !== v));

/** 一段播放紀錄 → 摘要：n＝幾次、hash＝整段（含位置與角度）的雜湊、kinds＝去掉位置與角度後每一種各幾次。 */
function summarize(records) {
  const kinds = {};
  for (const r of records) {
    const { x, y, follow, opts, final, ...rest } = r;
    const { angle, ...o } = opts;
    if (final) { const { angle: _a, ...fo } = final.opts; if (JSON.stringify(fo) !== JSON.stringify(o)) rest.finalOpts = fo; } // 播出來之後被改過的選項（sustain）
    const key = JSON.stringify(lean({ ...rest, opts: o, turned: angle !== undefined, follows: follow !== undefined }));
    kinds[key] = (kinds[key] ?? 0) + 1;
  }
  // 雜湊不含擺法（place，票 #34 加的欄位）：擺法只出現在 kinds 的鍵裡，位置、角度那些照舊由雜湊把關
  return { n: records.length, hash: createHash("sha1").update(JSON.stringify(records.map(({ place, ...r }) => r))).digest("hex").slice(0, 16), kinds: Object.fromEntries(Object.entries(kinds).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

const ownerOf = (skillId) => content.all("hero").find((h) => Object.values(h.slots).some((list) => list.includes(skillId))) ?? content.get("hero.verdedge");

/** 技能測試場：記憶裝在它的槽（可替換的裝 Q），W 放一把秘法匕首（「施放記憶後」的被動、回溯刻度要先放別的記憶）。 */
export function castWorld(skillId, gems = []) {
  const def = content.get(skillId), hero = ownerOf(skillId);
  const eq = startingGear(hero.id);
  eq.gems.q = [0, 1, 2].map((i) => (gems[i] ? { uid: 800 + i, id: gems[i], quality: 50 } : null));
  if (def.slot === "identity") eq.identity = skillId; else if (def.slot === "movement") eq.movement = skillId; else if (def.slot === "basic") eq.basic = skillId; else eq.slots.q = { uid: 99, id: skillId, level: 1 };
  if (skillId !== "skill.mystic_dagger") eq.slots.w = { uid: 98, id: "skill.mystic_dagger", level: 1 };
  return skillArena({ heroId: hero.id, equipment: eq, scale: { hp: 4, damage: 1 }, line: 2.5, log: true });
}

/** 每種槽位的按鍵腳本：[第幾 tick 起, 按什麼]…（共 total 個 tick）。 */
function castScript(def) {
  if (def.slot === "basic") return { total: 200, keys: (i) => ({ attack: i < 150 }) }; // 普攻按住 2.5 秒（連段、第四下的被動）
  if (def.slot === "movement") return { total: 160, keys: (i) => ({ dodge: i === 0 || i === 80, mx: 1 }) };
  if (def.slot === "identity") return { total: 260, keys: (i) => ({ attack: i < 200, w: i === 30 }) }; // 被動：一直普攻＋放一次別的記憶
  return { total: 240, keys: (i) => ({ q: i === 0 || i === 70 }) }; // 按一下 → 70 tick 後再按（再按／蓄力放開）
}

/** 英雄與敵人都不會死（每 tick 補血），瞄準第一隻敵人。回傳這一 tick 新發的事件。 */
export function castTick(w, cmd) {
  const n0 = w.eventLog.length;
  const target = w.entities.find((e) => e.type === "enemy" && e.alive);
  stepWorld(w, idle({ ax: target?.x ?? w.hero.x, ay: target?.y ?? w.hero.y - 3, ...cmd }));
  for (const e of w.entities) if (e.type === "enemy" && e.alive) e.hp = Math.max(e.hp, e.maxHp * 0.5);
  w.hero.hp = Math.max(w.hero.hp, w.hero.maxHp * 0.6);
  return w.eventLog.slice(n0);
}

/**
 * 把一個 tick 的事件交給畫面：事件對應 → 每個活著的投射物補本體 → 推進特效時間。
 * tap（選用）＝事件輸出快照的接頭（tests/event_snapshots.mjs）：由它一次交一個事件、記下每個事件的輸出。
 */
export function showTick(stage, world, events, tap = null) {
  if (tap) tap.dispatch(stage, world, events); else stage.handleEvents(events, world);
  for (const e of world.entities) if (e.type === "projectile" && e.alive !== false) stage.fxp.ensureProjectile(e, world);
  stage.step();
}

/**
 * 真的施放一個記憶，回傳 { records, raw, events }（events＝全部模擬事件，含每個 skill.fx 的判定形狀）。
 * script＝自訂按鍵腳本（預設照槽位）；setup(world)＝開始前先動手腳（例：把記憶升級）；gems＝插在 Q 槽的精華 id；tap＝見 showTick。
 */
export function castSkill(modules, skillId, { script = null, setup = null, gems = [], tap = null } = {}) {
  const def = content.get(skillId), world = castWorld(skillId, gems), stage = createFxStage(modules, tap ? { feedback: tap.feedback } : {});
  const { total, keys } = script ?? castScript(def);
  setup?.(world);
  const events = [];
  withFixedRandom(() => { for (let i = 0; i < total; i++) { const evs = castTick(world, keys(i, world)); events.push(...evs); showTick(stage, world, evs, tap); } });
  stage.sealFinals();
  return { records: stage.records, raw: stage.raw, events, world };
}

function castEntries(modules, entries, counts, collector) {
  for (const def of content.all("skill")) {
    const { records } = castSkill(modules, def.id, { tap: collector?.scenario(`cast:${def.id}`) });
    entries.set(`cast:${def.id}`, summarize(records));
    counts["施放記憶（真的事件）"] = (counts["施放記憶（真的事件）"] ?? 0) + records.length;
  }
}

/** 精華：插在 Q 槽的秘法匕首上，一直普攻＋放三次 Q（會觸發的就錄到；要特定條件才觸發的只有 recipe 那一部分）。 */
function gemEntries(modules, entries, counts, collector) {
  for (const def of content.all("essence")) {
    const { records } = castSkill(modules, "skill.mystic_dagger", {
      gems: [def.id], tap: collector?.scenario(`gem:${def.id}`),
      script: { total: 260, keys: (i) => ({ attack: i < 200, q: i === 0 || i === 70 || i === 140 }) },
    });
    entries.set(`gem:${def.id}`, summarize(records));
    counts["精華（真的事件）"] = (counts["精華（真的事件）"] ?? 0) + records.length;
  }
}

function enemyEntries(modules, entries, counts, collector) {
  for (const def of content.all("enemy")) {
    const all = []; // 這隻敵人每種情境（階段、困難版…）接在一起算一筆
    const tap = collector?.scenario(`enemy:${def.id}`);
    for (const scenario of scenariosFor(def)) {
      const p = makeEnemyPreviewWorld(content, def, scenario), stage = createFxStage(modules, tap ? { feedback: tap.feedback } : {});
      const ticks = Math.round(((def.boss ? 60 : 30) + (scenario.kills ?? 0) * (scenario.wait ?? 12)) * 60);
      withFixedRandom(() => { for (let i = 0; i < ticks; i++) showTick(stage, p.world, stepEnemyPreviewWorld(p), tap); });
      stage.sealFinals();
      all.push(...stage.records);
    }
    entries.set(`enemy:${def.id}`, summarize(all));
    counts["敵人與首領（真的事件）"] = (counts["敵人與首領（真的事件）"] ?? 0) + all.length;
  }
}

/**
 * 建立整份快照：{ entries: Map（鍵 → 內容）, counts: 每一部分涵蓋幾筆 }。
 * collector（選用）＝事件輸出快照的收集器（tests/event_snapshots.mjs）：施放、精華、敵人那三部分的事件同時交給它，不用再跑一次。
 */
export async function buildFxSnapshot({ collector = null } = {}) {
  const modules = await loadFxModules(content);
  const entries = new Map(), counts = {};
  const stage = createFxStage(modules);
  recipeEntries(stage, entries, counts);
  bodyEntries(stage, entries, counts);
  castEntries(modules, entries, counts, collector);
  gemEntries(modules, entries, counts, collector);
  enemyEntries(modules, entries, counts, collector);
  return { entries, counts };
}

/** 快照 → 基準檔的文字（一行一個鍵，鍵照字母排，git diff 一眼看得出哪一項變了）。 */
export function snapshotText({ entries, counts }) {
  const lines = [...entries.keys()].sort().map((k) => `${JSON.stringify(k)}: ${JSON.stringify(entries.get(k))}`);
  return `{\n"#counts": ${JSON.stringify(counts)},\n${lines.join(",\n")}\n}\n`;
}

/** 跟基準比：回傳差異的訊息陣列（空的＝完全一樣）。 */
export function diffSnapshot(baseline, { entries, counts }) {
  const out = [];
  const now = Object.fromEntries([...entries].map(([k, v]) => [k, JSON.stringify(v)]));
  for (const k of Object.keys(baseline)) if (k !== "#counts" && !(k in now)) out.push(`少了：${k}`);
  for (const [k, v] of Object.entries(now)) {
    if (!(k in baseline)) { out.push(`多了：${k}`); continue; }
    const was = JSON.stringify(baseline[k]);
    if (was !== v) out.push(`變了：${k}\n      基準：${was.slice(0, 600)}\n      現在：${v.slice(0, 600)}`);
  }
  if (!out.length && JSON.stringify(baseline["#counts"]) !== JSON.stringify(counts)) out.push(`涵蓋數量變了：${JSON.stringify(baseline["#counts"])} → ${JSON.stringify(counts)}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const snap = await buildFxSnapshot();
  const text = snapshotText(snap);
  if (process.argv.includes("--write")) { fs.mkdirSync(new URL("./", BASELINE_URL), { recursive: true }); fs.writeFileSync(BASELINE_URL, text); console.log(`已寫入基準 ${fileURLToPath(BASELINE_URL)}`); }
  else { const diff = fs.existsSync(BASELINE_URL) ? diffSnapshot(JSON.parse(fs.readFileSync(BASELINE_URL, "utf8")), snap) : ["還沒有基準檔（加 --write 建立）"]; console.log(diff.length ? diff.join("\n") : "跟基準完全一樣"); }
  console.log(`共 ${snap.entries.size} 個鍵、${(text.length / 1024).toFixed(0)} KB；涵蓋：${JSON.stringify(snap.counts)}`);
}
