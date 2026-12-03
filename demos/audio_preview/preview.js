// 試聽頁的程式：讀候選清單（assets/audio/takes/index.json）→ 依分頁列出每個聲音的候選版本，可播放、標記、匯出。
// 音樂與環境音照遊戲的方式循環（loopStart／loopEnd），有「跳到接縫前」按鈕檢查循環接得順不順。
// 「事件對照」分頁讀 src/audio/event_sounds.js 的 EVENT_SOUNDS（每個模擬事件 → 哪個聲音、在哪裡觸發）。
// 標記存在 localStorage（dreambound.audioMarks）；匯出＝複製 JSON。

const ROOT = "../../assets/audio/";
const MARK_KEY = "dreambound.audioMarks";
const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (v != null) el.setAttribute(k, v); }
  for (const kid of kids.flat()) if (kid != null) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
};

const ctx = new AudioContext();
const master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
const ext = new Audio().canPlayType('audio/ogg; codecs="opus"') ? ".ogg" : ".m4a";
const buffers = new Map();
const load = (file) => {
  if (!buffers.has(file)) buffers.set(file, fetch(ROOT + file + ext).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)));
  return buffers.get(file);
};

let marks = JSON.parse(localStorage.getItem(MARK_KEY) || "{}");
const saveMarks = () => localStorage.setItem(MARK_KEY, JSON.stringify(marks));
const markOf = (id) => (marks[id] ??= { pick: null, redo: [], redoAll: false, note: "" });

// ── 播放 ──
let oneShot = null; // 目前的短音效
let looper = null;  // 目前的循環（音樂／環境）：{ src, startedAt, offset, take, onTick }
function stopAll() {
  try { oneShot?.stop(); } catch { /* 已停 */ }
  oneShot = null;
  if (looper) { try { looper.src.stop(); } catch { /* 已停 */ } looper.ui?.reset(); looper = null; }
}
async function playOneShot(take) {
  await ctx.resume();
  const buf = await load(take.file);
  try { oneShot?.stop(); } catch { /* 已停 */ }
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(master); src.start();
  oneShot = src;
}
async function playLoop(take, ui, from = 0) {
  await ctx.resume();
  const buf = await load(take.file);
  if (looper) { try { looper.src.stop(); } catch { /* 已停 */ } looper.ui?.reset(); }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  if (take.loopStart != null) { src.loopStart = take.loopStart; src.loopEnd = take.loopEnd; }
  src.connect(master);
  src.start(0, from);
  looper = { src, startedAt: ctx.currentTime - from, take, ui, buf };
  ui.playing();
}
/** 循環中的播放位置（秒，已經換算回循環區間）。 */
function loopPos() {
  if (!looper) return 0;
  const { take, startedAt, buf } = looper;
  let t = ctx.currentTime - startedAt;
  const ls = take.loopStart ?? 0, le = take.loopEnd ?? buf.duration;
  if (t > le) t = ls + ((t - le) % (le - ls));
  return t;
}
setInterval(() => looper?.ui?.tick(loopPos(), looper.take.loopEnd ?? looper.buf.duration), 100);
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// ── 畫面 ──
const TABS = [
  { key: "music", label: "背景音樂", test: (it) => it.kind === "music" },
  { key: "ambience", label: "環境音", test: (it) => it.kind === "ambience" },
  { key: "combat", label: "戰鬥", test: (it) => it.kind === "sfx" && /^(combat|element|magic)\./.test(it.cue) },
  { key: "hero", label: "角色", test: (it) => it.kind === "sfx" && /^hero\./.test(it.cue) },
  { key: "enemy", label: "敵人／首領", test: (it) => it.kind === "sfx" && /^(enemy|boss)\./.test(it.cue) },
  { key: "world", label: "房間／物品", test: (it) => it.kind === "sfx" && /^(world|item|result|tutorial|party)\./.test(it.cue) },
  { key: "ui", label: "介面", test: (it) => it.kind === "sfx" && /^ui\./.test(it.cue) },
  { key: "events", label: "事件對照（哪裡會播）", test: () => false },
];
let tab = localStorage.getItem("dreambound.audioTab") || "music";
let data = { items: {} }, sounds = {}, music = {};

function inGame(it) {
  const v = it.kind === "music" ? music[it.id] : sounds[it.id];
  const files = [v].flat().map((x) => (typeof x === "object" && x ? x.file : x)).filter(Boolean);
  return files.length ? `遊戲中使用：${files.join("、")}` : "";
}

function renderItem(it) {
  const m = markOf(it.id);
  const box = h("div", { class: "item" + (m.redoAll ? " marked-redo" : m.pick ? " marked-pick" : "") });
  const takesRow = h("div", { class: "takes" });
  const refresh = () => { box.replaceWith(renderItem(it)); };
  const isLoop = it.kind !== "sfx";
  let player = null;
  if (isLoop) {
    const prog = h("progress", { max: 1, value: 0 });
    const time = h("span", { class: "time" }, "—");
    const label = h("span", { class: "quiet" }, "");
    player = h("div", { class: "player" }, label, prog, time);
    player.ui = (take) => ({
      playing() { label.textContent = `▶ take ${take.n}`; },
      tick(pos, end) { prog.value = pos / end; time.textContent = `${fmt(pos)} / ${fmt(end)}（循環 ${fmt(take.loopStart ?? 0)}–${fmt(end)}）`; },
      reset() { label.textContent = ""; prog.value = 0; time.textContent = "—"; },
    });
  }
  for (const take of it.takes) {
    const cls = "take" + (m.pick === take.n ? " pick" : "") + (m.redo.includes(take.n) ? " redo" : "");
    const meta = `${take.seconds}s${take.lufs != null && take.lufs > -60 ? ` · ${take.lufs} LUFS` : ""}`;
    const buttons = [
      h("button", { class: "play", onclick: () => (isLoop ? playLoop(take, player.ui(take)) : playOneShot(take)) }, `▶ ${take.n}`),
    ];
    if (isLoop) buttons.push(h("button", { title: "跳到循環接縫前 4 秒，聽接回開頭順不順", onclick: () => playLoop(take, player.ui(take), Math.max(0, take.loopEnd - 4)) }, "接縫"));
    buttons.push(
      h("span", { class: "meta" }, meta),
      h("button", { class: "mk ok", title: "用這個", onclick: () => { m.pick = m.pick === take.n ? null : take.n; m.redo = m.redo.filter((x) => x !== take.n); m.redoAll = false; saveMarks(); refresh(); } }, "✓"),
      h("button", { class: "mk no", title: "這個不行", onclick: () => { m.redo = m.redo.includes(take.n) ? m.redo.filter((x) => x !== take.n) : [...m.redo, take.n]; if (m.pick === take.n) m.pick = null; saveMarks(); refresh(); } }, "✗"),
    );
    takesRow.append(h("div", { class: cls }, ...buttons));
  }
  const note = h("input", { placeholder: "想要怎樣（可不填）：例「太尖、要更低沉」「要更短」", value: m.note || "" });
  note.addEventListener("change", () => { m.note = note.value; saveMarks(); });
  box.append(
    h("div", {}, h("div", { class: "name" }, it.use || it.id), h("div", { class: "id" }, it.id + (it.cue ? ` · ${it.cue}` : "")), h("div", { class: "ingame" }, inGame(it))),
    takesRow,
  );
  if (player) box.append(player);
  box.append(
    h("div", { class: "row2" }, note, h("button", { class: "redoall" + (m.redoAll ? " on" : ""), onclick: () => { m.redoAll = !m.redoAll; if (m.redoAll) m.pick = null; saveMarks(); refresh(); } }, "全部重做")),
    h("details", {}, h("summary", {}, "生成提示詞"), it.prompt),
  );
  return box;
}

// 遊戲裡的音效鍵 → 試聽頁的項目 id（只有兩個改了名字）
const KEY_TO_ID = { swing: "swing_blade", hit_hero: "hero_hurt" };
const playKey = (k) => { const id = KEY_TO_ID[k] ?? k; const it = data.items[id]; const t = it && (it.takes.find((x) => x.n === markOf(id).pick) ?? it.takes[0]); if (t) playOneShot(t); };
const keyButton = (k) => h("button", { onclick: () => playKey(k), title: data.items[KEY_TO_ID[k] ?? k]?.use ?? "" }, "▶ " + k);
const siteList = (sites = []) => [...sites.slice(0, 6).map((s) => h("div", {}, h("code", {}, s))), ...(sites.length > 6 ? [h("div", { class: "quiet" }, `…共 ${sites.length} 處`)] : [])];

async function renderEvents(list) {
  let mod, sites;
  try { [mod, sites] = await Promise.all([import("../../src/audio/event_sounds.js"), import("../../src/audio/event_sites.js")]); }
  catch { list.append(h("p", { class: "quiet" }, "（讀不到 src/audio/event_sounds.js／event_sites.js）")); return; }
  const rows = mod.EVENT_SOUNDS ?? [];
  const sounding = rows.filter((r) => !r.silent).length;
  list.append(h("p", { class: "quiet" }, `模擬事件 ${rows.length} 種：${sounding} 種有聲音、${rows.length - sounding} 種刻意安靜。▶ 播的是你目前 ✓ 的版本（沒選就第一個）。同一張表：docs/AUDIO.md。`));
  const table = h("table", { class: "map" }, h("tr", {}, h("th", {}, "模擬事件"), h("th", {}, "播什麼"), h("th", {}, "條件／節流"), h("th", {}, "誰發出這個事件（檔案:行）")));
  for (const r of rows) {
    table.append(h("tr", {},
      h("td", {}, h("code", {}, r.event)),
      h("td", {}, r.silent ? h("span", { class: "quiet" }, "刻意不發聲") : (r.keys ?? []).map(keyButton)),
      h("td", {}, r.silent ?? r.when ?? ""),
      h("td", {}, siteList(sites.EVENT_SITES[r.event])),
    ));
  }
  list.append(table);
  list.append(h("h3", {}, "介面音（固定一個檔案）"));
  const ui = h("table", { class: "map" }, h("tr", {}, h("th", {}, "介面動作"), h("th", {}, "播什麼"), h("th", {}, "呼叫位置（檔案:行）")));
  for (const [kind, s] of Object.entries(sites.UI_SITES).sort()) ui.append(h("tr", {}, h("td", {}, h("code", {}, kind)), h("td", {}, keyButton("ui_" + kind)), h("td", {}, siteList(s))));
  list.append(ui);
}

function render() {
  const tabs = $("#tabs"); tabs.textContent = "";
  for (const t of TABS) {
    const n = Object.values(data.items).filter(t.test).length;
    tabs.append(h("button", { class: t.key === tab ? "on" : "", onclick: () => { tab = t.key; localStorage.setItem("dreambound.audioTab", tab); render(); } }, t.label + (t.key === "events" ? "" : ` (${n})`)));
  }
  const list = $("#list"); list.textContent = "";
  if (tab === "events") { renderEvents(list); return; }
  const t = TABS.find((x) => x.key === tab);
  const items = Object.values(data.items).filter(t.test);
  if (!items.length) list.append(h("p", { class: "quiet" }, "這一類還沒有生成。"));
  for (const it of items) list.append(renderItem(it));
  const all = Object.values(data.items);
  const picked = all.filter((it) => markOf(it.id).pick).length;
  $("#stat").textContent = `共 ${all.length} 個聲音、${all.reduce((s, it) => s + it.takes.length, 0)} 個候選 · 已選 ${picked} · 格式 ${ext}`;
}

function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.add("on"); setTimeout(() => el.classList.remove("on"), 1800); }

$("#vol").addEventListener("input", (e) => { master.gain.value = Number(e.target.value); });
$("#stop").addEventListener("click", stopAll);
$("#clear").addEventListener("click", () => { if (confirm("清除所有標記？")) { marks = {}; saveMarks(); render(); } });
$("#export").addEventListener("click", async () => {
  const out = {};
  for (const [id, m] of Object.entries(marks)) if (m.pick || m.redo.length || m.redoAll || m.note) out[id] = m;
  const text = "試聽標記：\n" + JSON.stringify(out, null, 1);
  try { await navigator.clipboard.writeText(text); toast("已複製，貼到對話給 Claude"); } catch { prompt("複製下面的文字", text); }
});

const getJson = (url) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
[data, sounds, music] = await Promise.all([getJson(ROOT + "takes/index.json"), getJson(ROOT + "sounds.json"), getJson(ROOT + "music.json")]);
data.items ??= {};
render();
