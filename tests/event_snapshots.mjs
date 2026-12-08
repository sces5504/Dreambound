// 事件的「輸出快照」（架構整理第 3 輪：事件目錄的安全網，docs/arch/R3_EVENT_CATALOG.md、票 #22）：
// 真的事件一筆一筆交給真的消費者，記下每個事件造成了什麼，存成兩份基準：
//   feedback（tests/event_snapshots/feedback.json）：畫面的事件特效（event_fx.js 與它轉交的幻膚、小頭目、詛咒、技能特效）對每個事件
//            播了哪些特效（交給特效庫的東西）＋其他畫面回饋（震動、閃光、光源、波紋、色差類、標記與橫幅、受擊閃白、後座、殘影、屍體、
//            持續效果、循環特效、預警的增減、傷害數字）。上一輪的 resolved.json 只記特效，而且配方那部分是直接播、不經過分派；
//            這份是經過分派的，所以「純轉發的分支改成查表」（#26）刪掉分支後，畫面一不一樣看這份。
//   sound（tests/event_snapshots/sound.json）：音效對照表（src/audio/event_sounds.js 的 soundsFor）對每個事件回傳的聲音清單
//            （音效鍵、音量、優先、節流鍵、有沒有位置）。
// 事件從哪裡來（每一部分各自是基準裡的一組鍵）：
//   cast:／gem:／enemy:  跟解析結果快照同一次執行（tests/fx_snapshot.mjs 的施放每個記憶、每個精華、每隻敵人在預覽世界）。
//   run:                 重播 29 個凍結的單人腳本（tests/baseline/；一局的流程、撿東西、祭壇、房間道具、詛咒、清醒夢…）。
//   sample:              上面都沒出現過的事件名稱：整套測試裡觀察到的一筆真的事件（tests/event_snapshots/samples.json 的 samples，
//                        node tools/event_inventory.mjs --observe --write-samples 產生；整套測試發不出來的用同一個檔案裡手寫的 synthetic），
//                        用真的 emit 在技能測試場重新發一次。
// 每個鍵的內容照事件名稱分：{ 事件名稱: { n＝幾筆, hash＝全部輸出（含位置）的雜湊, ops／sounds＝去掉位置後每一種各幾次 } }。
// 呼叫者：tests/event_snapshots.test.mjs（比對）、tests/fx_snapshot.test.mjs（共用同一次執行）。
// 重寫基準：node tests/event_snapshots.mjs --write（只有畫面或聲音本來就該變的票才重寫；這一輪不該有）。

import fs from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { emit, setEmitWatcher } from "../src/sim/world.js";
import { soundsFor, makeQuery } from "../src/audio/event_sounds.js";
import { createFxStage, withFixedRandom, takeJuice, loadFxModules } from "../tools/fx_compare/recorder.mjs";
import { buildFxSnapshot, showTick } from "./fx_snapshot.mjs";
import { replayScript } from "./sp_trace.mjs";
import { SCENARIOS } from "./sp_scenarios.mjs";
import { sharedContent, skillArena } from "./arena.mjs";

export const FEEDBACK_URL = new URL("./event_snapshots/feedback.json", import.meta.url);
export const SOUND_URL = new URL("./event_snapshots/sound.json", import.meta.url);
export const SAMPLES_URL = new URL("./event_snapshots/samples.json", import.meta.url);

const content = sharedContent();
const sha = (text) => createHash("sha1").update(text).digest("hex").slice(0, 16);

/** 去掉位置、實體 id、時間、傷害數字的欄位（摘要裡「每一種各幾次」用；這些照樣進雜湊）。 */
const POSITIONAL = new Set(["x", "y", "fromX", "fromY", "toX", "toY", "follow", "key", "id", "areaId", "targetId", "entityId", "sourceId", "heroId", "laneId", "angle", "final",
  "seq", "tick", "startTick", "hitTick", "endTick", "amount", "dir", "start", "aim", "rotation", "length", "distance"]);
function shapeOf(v) {
  if (Array.isArray(v)) return v.map(shapeOf);
  if (v && typeof v === "object") { const out = {}; for (const k of Object.keys(v)) if (!POSITIONAL.has(k)) out[k] = shapeOf(v[k]); return out; }
  return v;
}
/** 一筆輸出（特效紀錄或畫面回饋）→ 摘要用的種類字串。 */
// 特效紀錄的擺法（place：HD-2D 的欄位，票 #34）不進事件的輸出快照（種類字串與雜湊都不含）：它是特效解析快照那邊的欄位
const sigOf = (item) => (item.fx ? `fx ${item.fx} ${JSON.stringify(shapeOf({ ...item, fx: undefined, place: undefined, opts: shapeOf(item.opts) }))}` : `${item.op} ${JSON.stringify(shapeOf({ ...item, op: undefined }))}`);

/**
 * 收集器：每個情境（鍵）一個桶；scenario(key) 回傳交給 tests/fx_snapshot.mjs 的「接頭」（stage 用的 feedback 陣列＋dispatch）。
 * dispatch 一次交一個事件給畫面（handleEvents([ev])，跟一次交整批一樣：分派裡沒有跨事件的批次狀態），切出這個事件造成的輸出；
 * 同一批事件再照 src/audio/sfx.js handleEvents 的做法查聲音。
 */
export function createOutputCollector() {
  const buckets = new Map(); // 鍵 → { fb: Map(事件名稱 → [輸出…]), snd: Map(事件名稱 → [聲音清單…]) }
  const coverage = {}; // 事件名稱 → 經過分派的次數（全部情境加總）
  function scenario(key, { catchErrors = false } = {}) {
    const log = [];
    const bucket = buckets.get(key) ?? { fb: new Map(), snd: new Map() };
    buckets.set(key, bucket);
    const memo = { content: new Map(), areaSource: new Map() };
    let memoWorld = null;
    const add = (map, kind, out) => { const list = map.get(kind) ?? []; list.push(out); map.set(kind, list); };
    return {
      feedback: log,
      dispatch(stage, world, events) {
        for (const ev of events) {
          takeJuice(stage.juice);
          const r0 = stage.records.length, l0 = log.length;
          let error;
          if (catchErrors) { try { stage.handleEvents([ev], world); } catch (err) { error = String(err.message); } }
          else stage.handleEvents([ev], world);
          const juice = takeJuice(stage.juice);
          add(bucket.fb, ev.kind, { fx: stage.records.slice(r0), fb: log.slice(l0), ...(Object.keys(juice).length ? { juice } : {}), ...(error ? { error } : {}) });
          coverage[ev.kind] = (coverage[ev.kind] ?? 0) + 1;
        }
        // ── 聲音：照 src/audio/sfx.js 的 handleEvents（記憶敵人的肉質、範圍的出手者；預警事件先記出手者）──
        if (world !== memoWorld) { memoWorld = world; memo.content.clear(); memo.areaSource.clear(); }
        for (const e of world?.entities ?? []) {
          if (e.team === "enemy" && e.contentId) memo.content.set(e.id, e.contentId);
          else if (e.type === "area" && e.sourceId) memo.areaSource.set(e.id, e.sourceId);
        }
        for (const ev of events) if (ev.kind === "telegraph" && ev.sourceId) memo.areaSource.set(ev.areaId, ev.sourceId);
        if (memo.content.size > 600) memo.content.clear();
        if (memo.areaSource.size > 600) memo.areaSource.clear();
        const q = makeQuery(world, memo);
        for (const ev of events) {
          let list;
          try { list = soundsFor(ev, q).map((s) => ({ key: s.key, gain: Math.round(s.gain * 1000) / 1000, prio: s.prio, th: s.th, at: s.at ? [Math.round(s.at.x * 1000) / 1000, Math.round(s.at.y * 1000) / 1000] : null })); }
          catch (err) { list = [{ error: String(err.message) }]; }
          add(bucket.snd, ev.kind, list);
        }
      },
    };
  }
  /** 收完之後：兩份快照（鍵 → 內容）＋每個事件名稱經過分派幾次。要等特效的 sealFinals 之後再呼叫（紀錄的 final 會補上）。 */
  function results() {
    const feedback = new Map(), sound = new Map();
    for (const [key, { fb, snd }] of buckets) {
      const f = {}, s = {};
      for (const kind of [...fb.keys()].sort()) {
        const outs = fb.get(kind), ops = {};
        for (const o of outs) { for (const item of [...o.fx, ...o.fb]) { const k = sigOf(item); ops[k] = (ops[k] ?? 0) + 1; } if (o.juice) { const k = `juice ${JSON.stringify(o.juice)}`; ops[k] = (ops[k] ?? 0) + 1; } if (o.error) { const k = `error ${o.error}`; ops[k] = (ops[k] ?? 0) + 1; } }
        f[kind] = { n: outs.length, hash: sha(JSON.stringify(outs.map((o) => ({ ...o, fx: o.fx.map(({ place, ...r }) => r) })))), ops: sortKeys(ops) };
      }
      for (const kind of [...snd.keys()].sort()) {
        const lists = snd.get(kind), sounds = {};
        for (const list of lists) for (const p of list) { const k = p.error ? `error ${p.error}` : `${p.key} ${p.gain} ${p.prio} ${p.th ? p.th.join("/") : "-"} ${p.at ? "at" : "-"}`; sounds[k] = (sounds[k] ?? 0) + 1; }
        s[kind] = { n: lists.length, hash: sha(JSON.stringify(lists)), sounds: sortKeys(sounds) };
      }
      feedback.set(key, f); sound.set(key, s);
    }
    return { feedback, sound, coverage: sortKeys(coverage) };
  }
  return { scenario, results, coverage: () => coverage };
}
const sortKeys = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

// ---------- run：重播凍結的單人腳本 ----------

function runEntries(modules, collector) {
  const dir = fileURLToPath(new URL("./baseline/", import.meta.url));
  for (const spec of SCENARIOS) {
    const script = JSON.parse(gunzipSync(fs.readFileSync(`${dir}${spec.name}.script.json.gz`)).toString("utf8"));
    const tap = collector.scenario(`run:${spec.name}`);
    let world = null, stage = null, lastSeq = 0;
    const finish = () => stage?.sealFinals();
    replayScript(script, (session, w) => {
      if (!w) return;
      if (w !== world) { finish(); world = w; stage = createFxStage(modules, { feedback: tap.feedback }); lastSeq = 0; }
      // 這個 tick 新發的事件（不取走 world.events：重播不能跟凍結時不一樣）
      let i = w.events.length;
      while (i > 0 && w.events[i - 1].seq > lastSeq) i--;
      const events = w.events.slice(i);
      if (events.length) lastSeq = events[events.length - 1].seq;
      withFixedRandom(() => showTick(stage, w, events, tap));
    }, content);
    finish();
  }
}

// ---------- sample：上面都沒出現過的事件，各發一筆觀察到的真的事件 ----------

/** 觀察到的事件（samples.json）→ 用真的 emit 在技能測試場重發（seq、tick、多人的 heroId 照 emit 的規則重新加上；原本的 subKind 換回資料裡的 kind）。 */
function sampleEntries(modules, collector, covered) {
  if (!fs.existsSync(SAMPLES_URL)) return [];
  const file = JSON.parse(fs.readFileSync(SAMPLES_URL, "utf8"));
  const samples = { ...file.synthetic, ...file.samples }; // 觀察到的優先；觀察不到的用手寫的（synthetic）
  const used = [];
  for (const name of Object.keys(samples).sort()) {
    if (covered[name]) continue;
    const world = skillArena({ heroId: "hero.verdedge", line: 2.5 });
    const { seq, tick, kind, subKind, ...data } = samples[name];
    if (subKind !== undefined) data.kind = subKind;
    const n0 = world.events.length;
    // 手寫的樣本（整套測試發不出來的事件）重新發的時候不給測試執行器的掛點看：它是人造的，不該讓「整套測試沒發出過」的報告以為發過了
    const prev = file.samples[name] ? undefined : setEmitWatcher(null);
    try { emit(world, name, data); } finally { if (prev !== undefined) setEmitWatcher(prev); }
    const events = world.events.slice(n0);
    const tap = collector.scenario(`sample:${name}`, { catchErrors: true });
    const stage = createFxStage(modules, { feedback: tap.feedback });
    withFixedRandom(() => { showTick(stage, world, events, tap); for (let i = 0; i < 30; i++) stage.step(); });
    stage.sealFinals();
    used.push(name);
  }
  return used;
}

let built = null;
/** 一次執行建出三份快照（特效解析結果、畫面輸出、聲音輸出）；同一個行程裡只算一次。 */
export function buildAllSnapshots() {
  return (built ??= (async () => {
    const collector = createOutputCollector();
    const fx = await buildFxSnapshot({ collector });
    const modules = await loadFxModules(content);
    runEntries(modules, collector);
    const sampled = sampleEntries(modules, collector, { ...collector.coverage() });
    const { feedback, sound, coverage } = collector.results();
    return { fx, feedback: { entries: feedback, counts: { coverage } }, sound: { entries: sound, counts: { coverage } }, sampled };
  })());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { snapshotText, diffSnapshot } = await import("./fx_snapshot.mjs");
  const all = await buildAllSnapshots();
  for (const [name, url] of [["feedback", FEEDBACK_URL], ["sound", SOUND_URL]]) {
    const snap = all[name], text = snapshotText(snap);
    if (process.argv.includes("--write")) { fs.mkdirSync(new URL("./", url), { recursive: true }); fs.writeFileSync(url, text); console.log(`已寫入基準 ${fileURLToPath(url)}`); }
    else { const diff = fs.existsSync(url) ? diffSnapshot(JSON.parse(fs.readFileSync(url, "utf8")), snap) : ["還沒有基準檔（加 --write 建立）"]; console.log(`${name}：${diff.length ? diff.slice(0, 20).join("\n") : "跟基準完全一樣"}`); }
    console.log(`  ${name}：${snap.entries.size} 個鍵、${(text.length / 1024).toFixed(0)} KB`);
  }
  const cov = all.feedback.counts.coverage;
  console.log(`經過分派的事件名稱 ${Object.keys(cov).length} 個（觀察樣本補了 ${all.sampled.length} 個）`);
}
