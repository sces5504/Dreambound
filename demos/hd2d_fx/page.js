// HD-2D 全部技能的對照頁（票 #35；demos/hd2d_fx/index.html 載入；做法 docs/hd2d/S12_FX_COMPARE.md）。
// 一個真的新畫面（src/render/hd2d/view.js＋three.js 後端，整頁只有一個 WebGL）輪流放每一項：記憶裝在它的槽、精華插在秘法匕首上，
// 在施放場（tests/arena.mjs 的 castWorld／castTick，跟特效解析快照同一套）照腳本真的打，事件交給新畫面；判定形狀畫在上面另一張 2D 畫布（地面上的框線，同一個鏡頭）。
// 項目清單：tools/fx_compare/items.mjs 的 everyItem（全部記憶與精華，照圖鑑分組）。擺法標籤照「真的播出來的特效實例」（含配方的 place、通用表），沒播過的先照配方推。
// 標準腳本觸發不了的精華：照它的 procKind 在敵人身上示範一次（半徑 1.5 格的圈；只在這一頁的畫面，不是模擬的事件），清單上標「示範」。
// 給 Claude 驗證用（分頁藏起來時 requestAnimationFrame 不跑）：window.__fx.show(id, tick) 同步跑到那個 tick 並畫一幀，回傳這一幀的特效與擺法。

import { sharedContent, castWorld, castTick } from "../../tests/arena.mjs";
import { everyItem } from "../../tools/fx_compare/items.mjs";
import { ASSETS_DEFAULT } from "../../src/content/assets.js";
import { DT } from "../../src/sim/world.js";
import { t } from "../../src/content/locale.js";
import { fxPlace, fxMixed, fxSplit } from "../../src/content/fx_facts.js";
import { createHd2dView } from "../../src/render/hd2d/view.js";
import { createThreeBackend } from "../../src/render/hd2d/three_scene.js";
import { createOverlayCanvas } from "../../src/render/hd2d/overlay_canvas.js";
import { groundToScreen } from "../../src/render/hd2d/camera.js";
import { shapeOutline } from "../../src/render/hd2d/telegraph_mesh.js";

const content = sharedContent();
const ITEMS = everyItem(content);
const byKey = new Map(ITEMS.map((it) => [it.key, it]));
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TAIL = 90; // 腳本跑完再等幾個 tick（讓特效播完）才從頭

// ---- 新畫面：特效模組先全部載好（給 view 一份模組表 → 不偷偷載入，同樣的輸入畫出同樣的東西） ----
const canvas = $("game");
const modules = new Map();
const view = createHd2dView(canvas, { assets: ASSETS_DEFAULT, content, backend: createThreeBackend(canvas), overlayLayer: createOverlayCanvas(canvas), fxModules: modules, fxHold: false }); // fxHold: false：這一頁要逐 tick 看特效（走一格、¼ 速），一次性特效每幀都畫（遊戲裡照 30 fps，票 #53）
$("status").textContent = "載入特效…";
await view.preloadAllFx((done, total) => { $("status").textContent = `載入特效 ${done}/${total}`; });

// ---- 擺法標籤 ----
const LABEL = { ground: "貼地", stand: "立起來", mixed: "混合型", split: "拆兩層", none: "沒有特效", demo: "示範" };
/** 一個特效（name，這次的擺法 place）在新畫面的標籤：拆兩層 ＞ 混合型（還沒拆）＞ 貼地／立起來。 */
const labelOf = (name, place) => (fxSplit(name) ? "split" : fxMixed(name) ? "mixed" : place);
const recipeLists = (def) => (def.kind === "skill" ? Object.values(def.fx?.pfx ?? {}) : [def.fx?.proc ?? [], def.fx?.proj ?? []]);
/** 還沒播過的項目：照配方推（沒寫配方的記憶走通用表，播過才知道）。 */
function guessOf(it) {
  const fx = new Map();
  for (const list of recipeLists(it.def)) for (const r of list) if (r?.fx) fx.set(r.fx, { label: labelOf(r.fx, r.place ?? fxPlace(r.fx)), place: r.place ?? fxPlace(r.fx), n: 0 });
  return { fx, shapes: 0, demo: false, guessed: true };
}
const seen = new Map(); // 項目的 key → 真的播過的紀錄 { fx: Map(name → { label, place, n }), shapes, demo }
/** 這一項的紀錄：播過就照播出來的；播過但標準腳本沒播出任何特效、配方卻有寫的（要特定條件的被動），留配方推的標籤並標「腳本沒播出」。 */
function summaryOf(it) {
  const got = seen.get(it.key);
  if (!got) return guessOf(it);
  if (got.fx.size) return got;
  const g = guessOf(it);
  return g.fx.size ? { ...g, idle: true, demo: got.demo } : got;
}
const labelsOf = (sum) => { const s = new Set([...sum.fx.values()].map((f) => f.label)); if (!s.size) s.add("none"); if (sum.demo) s.add("demo"); return [...s]; };

// ---- 放一項 ----
const run = { it: null, world: null, tick: 0, shapes: [], ids: new Set(), sum: null, demoAt: -1, firstHit: -1, playing: true, speed: 1, acc: 0 };
const isMine = (it, ev) => (it.kind === "essence" ? ev.kind === "essence.proc" : ev.kind === "skill.fx" && ev.skillId === it.id);
// 哪些事件算這一項的（其他的照樣交給畫面，只是不記進擺法紀錄）：自己的 skill.fx／essence.proc、帶這個記憶 id 的；普攻的揮砍；
// 記憶放出去之後沒帶 id 的（旋斬的每一下、投射物結束…），扣掉一定不是它的（敵人、預警、命中與死亡、層數、護盾、狀態、普攻）
const GENERIC = /^(enemy\.|telegraph|area\.|hit|death|pip|shield|status|exp\.|swing|orb\.|boss\.|cutscene|camera)/;
function ownEvent(it, ev) {
  if (isMine(it, ev) || ev.skillId === it.id) return true;
  if (ev.skillId || it.kind !== "skill") return false;
  if (it.def.slot === "basic") return ev.kind.startsWith("swing") || (ev.kind.startsWith("projectile.") && ev.team === "hero"); // 普攻：揮砍、射出去的（標準腳本裡只有普攻在射）
  return it.def.slot !== "identity" && !GENERIC.test(ev.kind);
}
const shapeOf = (ev) => ev.shape ?? (ev.r > 0 ? { kind: "circle", x: ev.x, y: ev.y, r: ev.r } : null);

/** 只跑模擬（不畫）找第一次命中：沒有＝精華要示範。 */
function precheck(it) {
  const w = castWorld(it.cast, it.gems);
  for (let i = 0; i < it.script.total; i++) if (castTick(w, it.script.keys(i)).some((ev) => isMine(it, ev) && shapeOf(ev))) return i;
  return -1;
}

function start(it) {
  run.it = it;
  run.world = castWorld(it.cast, it.gems);
  run.tick = 0; run.shapes = []; run.ids = new Set(); run.proj = new Set(); run.acc = 0;
  run.sum = { fx: new Map(), shapes: 0, demo: false };
  run.firstHit = precheck(it);
  run.demoAt = run.firstHit < 0 && it.kind === "essence" && it.def.fx?.procKind && it.def.fx?.proc ? 40 : -1;
  view.setWorld(run.world);
  view.tickCamera(run.world);
}

/** 走一個 tick：模擬（腳本跑完就不按鍵）→ 事件交給新畫面 → 更新（不畫）。 */
/** 新出現的特效實例：mineOf(inst) 是這一項的才記進紀錄（名稱、這次的擺法、次數）。 */
function note(mineOf) {
  for (const inst of view.effects.store.live) {
    if (run.ids.has(inst.id)) continue;
    run.ids.add(inst.id);
    if (!mineOf(inst)) continue;
    const cur = run.sum.fx.get(inst.name) ?? { label: labelOf(inst.name, inst.place), place: inst.place, n: 0 };
    cur.n++; run.sum.fx.set(inst.name, cur);
  }
}

function stepOnce() {
  const { it, world } = run;
  if (run.tick >= it.script.total + TAIL) { start(it); return; }
  let evs = castTick(world, run.tick < it.script.total ? it.script.keys(run.tick) : {});
  if (run.tick === run.demoAt) { // 示範：照 procKind 在第一隻敵人身上觸發一次（只在這一頁的畫面）
    const foe = world.entities.find((e) => e.type === "enemy" && e.alive) ?? world.hero;
    evs = [...evs, { kind: "essence.proc", tick: world.tick, subKind: it.def.fx.procKind, x: foe.x, y: foe.y, r: 1.5, dir: world.hero.dir }];
    run.sum.demo = true;
  }
  for (const ev of evs) if (isMine(it, ev)) { const s = shapeOf(ev); if (s) { run.shapes.push({ s, phase: ev.phase ?? (ev.kind === "essence.proc" ? "proc" : ""), until: run.tick + 45 }); run.sum.shapes++; } }
  // 只記這一項自己的特效：這一項的事件（skill.fx／essence.proc、帶這個記憶 id 的）先交，記下新的實例；其他（敵人出招、命中火花）後交、不記
  const mine = evs.filter((ev) => ownEvent(it, ev)), rest = evs.filter((ev) => !mine.includes(ev));
  view.tickCamera(world);
  view.handleEvents(mine, world);
  note(() => true);
  view.handleEvents(rest, world);
  note(() => false);
  view.update(world, DT, "game");
  for (const ev of mine) if (ev.kind === "projectile.spawn") run.proj.add(ev.projId);
  note((inst) => inst.projectileId != null && (run.proj.has(inst.projectileId) || world.entities.find((e) => e.id === inst.projectileId)?.skillId === it.id)); // 這一項射出去的投射物本體
  run.tick++;
  run.shapes = run.shapes.filter((x) => x.until > run.tick);
  if (run.tick === it.script.total + 1) { seen.set(it.key, run.sum); paintRow(it); }
}

function draw() {
  view.drawFrame(run.world);
  drawOutlines();
  paintInfo();
}

// ---- 判定框線（地面上的形狀，同一個鏡頭；shapeOutline＝預警網格用的同一份外框） ----
const oc = $("outline"), octx = oc.getContext("2d");
const COLORS = { strike: "#ffffff", zone: "#ffd34d", proc: "#c99bff" };
function drawOutlines() {
  const W = Math.round(innerWidth * devicePixelRatio), H = Math.round(innerHeight * devicePixelRatio);
  if (oc.width !== W || oc.height !== H) { oc.width = W; oc.height = H; }
  octx.clearRect(0, 0, W, H);
  const pose = view.camera.drawPose();
  octx.lineWidth = 1.5 * devicePixelRatio;
  for (const { s, phase, until } of run.shapes) {
    const parts = s.kind === "ring" ? [{ ...s, kind: "circle" }, ...(s.inner ? [{ ...s, kind: "circle", r: s.inner }] : [])] : [s];
    octx.strokeStyle = COLORS[phase] ?? "#9aa39c";
    octx.globalAlpha = Math.min(1, (until - run.tick) / 20);
    for (const p of parts) {
      const o = shapeOutline(p);
      if (!o) continue;
      octx.beginPath();
      o.ring.forEach(([x, y], i) => { const q = groundToScreen(pose, x, y); i ? octx.lineTo(q.nx * W, q.ny * H) : octx.moveTo(q.nx * W, q.ny * H); });
      octx.closePath(); octx.stroke();
    }
  }
  octx.globalAlpha = 1;
}

// ---- 清單 ----
const groupName = (g) => {
  if (g.startsWith("hero.")) return `${t(content.get(g).nameKey)}的記憶`;
  const [kind, r] = g.split(":");
  return `${kind === "skill" ? "通用記憶" : "精華"}・${t("rarity." + r)}`;
};
const ui = { kind: "all", filter: "all", text: "" };
const KINDS = { all: "全部", skill: "記憶", essence: "精華" };
const FILTERS = { all: "全部", split: "有拆兩層", mixed: "有混合型（還沒拆）", ground: "有貼地", stand: "有立起來", none: "沒有特效", demo: "要示範的" };
for (const [k, label] of Object.entries(KINDS)) $("kinds").insertAdjacentHTML("beforeend", `<button data-kind="${k}">${label}</button>`);
for (const [k, label] of Object.entries(FILTERS)) $("filters").insertAdjacentHTML("beforeend", `<button data-filter="${k}">${label}</button>`);
const badges = (sum) => labelsOf(sum).map((l) => `<span class="b ${l}">${LABEL[l]}</span>`).join("");
const rowHtml = (it) => { const sum = summaryOf(it); return `<span class="nm">${esc(t(it.def.nameKey))}</span>${badges(sum)}${sum.idle ? `<span class="seen">（配方；腳本沒播出）</span>` : sum.guessed ? `<span class="seen">（配方）</span>` : ""}`; };
const visible = (it) => {
  if (ui.kind !== "all" && it.kind !== ui.kind) return false;
  if (ui.text && !`${t(it.def.nameKey)} ${it.id}`.toLowerCase().includes(ui.text)) return false;
  return ui.filter === "all" || labelsOf(summaryOf(it)).includes(ui.filter);
};
function paintList() {
  let html = "", last = null, n = 0;
  for (const it of ITEMS) {
    if (!visible(it)) continue;
    if (it.group !== last) { html += `<div class="grp">${esc(groupName(it.group))}</div>`; last = it.group; }
    html += `<div class="it${run.it === it ? " sel" : ""}" data-key="${it.key}">${rowHtml(it)}</div>`;
    n++;
  }
  $("list").innerHTML = html;
  $("count").textContent = `${n} / ${ITEMS.length} 項（記憶 ${ITEMS.filter((x) => x.kind === "skill").length}、精華 ${ITEMS.filter((x) => x.kind === "essence").length}；真的播過 ${seen.size}）`;
  for (const b of document.querySelectorAll("[data-kind]")) b.classList.toggle("on", b.dataset.kind === ui.kind);
  for (const b of document.querySelectorAll("[data-filter]")) b.classList.toggle("on", b.dataset.filter === ui.filter);
}
function paintRow(it) { const row = document.querySelector(`.it[data-key="${CSS.escape(it.key)}"]`); if (row) row.innerHTML = rowHtml(it); }
const visibleItems = () => ITEMS.filter(visible);

// ---- 詳情 ----
let infoKey = "";
function paintInfo() {
  const { it, sum } = run;
  $("status").textContent = `tick ${run.tick}/${it.script.total}${run.playing ? "" : "（暫停）"}　特效 ${view.stats.fx}　畫特效 ${view.stats.fxPaint.toFixed(2)} ms`;
  const key = `${it.key}|${sum.fx.size}|${[...sum.fx.values()].map((f) => f.n).join(",")}|${sum.shapes}|${sum.demo}`;
  if (key === infoKey) return;
  infoKey = key;
  const rows = [...sum.fx].map(([name, f]) => `<tr><td>${esc(name)}</td><td><span class="b ${f.label}">${LABEL[f.label]}</span>${f.label === "mixed" ? `（暫時${LABEL[f.place]}）` : f.label === "split" ? `（${fxSplit(name).how === "band" ? "照地上那一層的厚度切" : "模組分開畫"}）` : ""}</td><td>×${f.n}</td></tr>`).join("");
  const owner = it.hero ? t(content.get(it.hero).nameKey) : it.kind === "skill" ? "通用" : "精華";
  $("info").innerHTML = `<h2>${esc(t(it.def.nameKey))}</h2><div class="sub">${esc(it.id)}・${esc(owner)}・${esc(t("rarity." + it.rarity))}${it.kind === "essence" ? "・插在秘法匕首上" : ""}</div>
    <table>${rows || `<tr><td colspan="3">還沒有特效${run.tick < it.script.total ? "（還在跑）" : "（這一項的標準腳本沒有播出特效）"}</td></tr>`}</table>
    <div class="note">判定形狀 ${sum.shapes} 次${run.firstHit >= 0 ? `（第一次在 tick ${run.firstHit}）` : ""}。${sum.demo ? "標準腳本觸發不了這個精華：在敵人身上示範一次（半徑 1.5 格的圈，不是真的判定）。" : run.firstHit < 0 ? "標準腳本裡沒有帶判定形狀的事件（被動、增益之類）。" : ""}
    ${it.def.unavailable ? "　這一項目前拿不到（unavailable）。" : ""}</div>`;
}

// ---- 操作 ----
function select(it, { scroll = true } = {}) {
  if (!it) return;
  start(it);
  history.replaceState(null, "", `#${it.key}`);
  for (const r of document.querySelectorAll(".it.sel")) r.classList.remove("sel");
  const row = document.querySelector(`.it[data-key="${CSS.escape(it.key)}"]`);
  row?.classList.add("sel");
  if (scroll) row?.scrollIntoView({ block: "nearest" });
  infoKey = "";
  draw();
}
function move(d) { const list = visibleItems(), i = list.indexOf(run.it); select(list[Math.max(0, Math.min(list.length - 1, i + d))] ?? list[0]); }
$("list").addEventListener("click", (e) => { const row = e.target.closest(".it"); if (row) select(byKey.get(row.dataset.key), { scroll: false }); });
$("kinds").addEventListener("click", (e) => { if (e.target.dataset.kind) { ui.kind = e.target.dataset.kind; paintList(); } });
$("filters").addEventListener("click", (e) => { if (e.target.dataset.filter) { ui.filter = e.target.dataset.filter; paintList(); } });
$("search").addEventListener("input", (e) => { ui.text = e.target.value.trim().toLowerCase(); paintList(); });
$("prev").onclick = () => move(-1);
$("next").onclick = () => move(1);
const setPlaying = (on) => { run.playing = on; $("play").textContent = on ? "暫停" : "繼續"; };
$("play").onclick = () => setPlaying(!run.playing);
$("step").onclick = () => { setPlaying(false); stepOnce(); draw(); };
$("restart").onclick = () => { start(run.it); draw(); };
$("first").onclick = () => { show(run.it.key, Math.max(0, run.firstHit + 6)); setPlaying(false); };
$("speed").onchange = (e) => { run.speed = Number(e.target.value); };
addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.key === "ArrowDown" || e.key === "j") { move(1); e.preventDefault(); }
  else if (e.key === "ArrowUp" || e.key === "k") { move(-1); e.preventDefault(); }
  else if (e.key === " ") { setPlaying(!run.playing); e.preventDefault(); }
  else if (e.key === ".") $("step").onclick();
  else if (e.key === "r") $("restart").onclick();
  else if (e.key === "f") $("first").onclick();
});

/** 掃描全部：每一項照腳本跑一次（只更新、不畫），算出真的播出的擺法，清單的標籤與篩選就準了。跑完回到原本那一項。 */
async function scanAll(onProgress = () => {}) {
  const back = run.it;
  let t0 = performance.now();
  for (const [i, it] of ITEMS.entries()) {
    start(it);
    while (run.tick <= it.script.total) stepOnce();
    if (performance.now() - t0 > 200) { onProgress(i + 1); await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); } // 偶爾讓畫面喘口氣（分頁藏起來時計時器會變慢，所以不要太常讓）
  }
  select(back, { scroll: false });
  paintList();
}
$("scan").onclick = async () => { const b = $("scan"); b.disabled = true; await scanAll((n) => { b.textContent = `掃描中 ${n}/${ITEMS.length}`; }); b.textContent = "掃描全部（完成）"; b.disabled = false; };

// ---- 迴圈 ----
let lastT = 0;
function frame(now) {
  const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0;
  lastT = now;
  if (run.playing) { run.acc += (dt / DT) * run.speed; while (run.acc >= 1) { run.acc -= 1; stepOnce(); } }
  draw();
  requestAnimationFrame(frame);
}

/**
 * 同步跑到第 tick 個 tick、畫一幀（不靠 requestAnimationFrame：分頁藏起來時也能檢查）。回傳這一幀的特效（擺法、part、腳底、大小）與這一項目前的紀錄。
 */
function show(key, tick = 0) {
  const it = byKey.get(key) ?? ITEMS[key];
  if (run.it !== it) select(it); else start(it);
  while (run.tick < tick) stepOnce();
  draw();
  const desc = view.effects.describe(run.world, view.camera.drawPose());
  return { key: it.key, tick: run.tick, effects: desc.map((e) => ({ id: e.id, fx: e.fx, place: e.place, part: e.part, layer: e.layer, size: [+e.size.w.toFixed(2), +e.size.h.toFixed(2)] })), shapes: run.shapes.map((x) => x.s.kind), seen: [...run.sum.fx].map(([n, f]) => `${n}:${f.label}`), stats: { ...view.stats } };
}
window.__fx = { items: ITEMS, show, scanAll, view, seen, run, labelsOf: (key) => labelsOf(summaryOf(byKey.get(key))), summaryOf: (key) => summaryOf(byKey.get(key)) };

paintList();
select(byKey.get(decodeURIComponent(location.hash.slice(1))) ?? ITEMS[0]);
requestAnimationFrame(frame);
