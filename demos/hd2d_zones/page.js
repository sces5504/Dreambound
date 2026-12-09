// 區域場景對照頁的即時對照（index.html 載入）：選區、選房間（分起點／戰鬥／商人／首領前廳／首領房），兩個畫面（frame.html：舊畫面、新畫面）建同一間房、英雄站同一個點；
// 點任一邊的地板 → 兩邊的英雄一起搬過去；上一間／下一間、打一場（自動駕駛）、說明（這間房的場景主題的 about，rooms.js aboutOf；#62）。網址的 #<區域 id>/<房間 id> 記住看到哪裡。
// 分頁「截圖集」在 gallery.js；「重截截圖」在 capture.js（?capture=1 一進來就重截；window.__zonesCapture() 給代理呼叫）。

import { createContent } from "../../src/content/index.js";
import { sceneZones, aboutOf, buildZoneOf } from "./rooms.js";
import { showGallery } from "./gallery.js";
import { captureAll } from "./capture.js";

const $ = (id) => document.getElementById(id);
const content = createContent();
const zones = sceneZones(content);
const panes = [$("old"), $("new")];
let zi = 0, ri = 0, fighting = false;

/** 等兩個畫面都準備好（frame.js 建好畫面、特效模組載完）。 */
const frameApi = (el) => new Promise((ok) => { const poll = () => (el.contentWindow?.__frame ? el.contentWindow.__frame.ready.then(() => ok(el.contentWindow.__frame)) : setTimeout(poll, 50)); poll(); });
const frames = await Promise.all(panes.map(frameApi));

const zone = () => zones[zi], room = () => zone().rooms[ri];
const roomOpts = (z, r, extra = {}) => ({ zone: buildZoneOf(z, r), room: r.id, nodeType: r.nodeType, group: r.group, ...extra });

function renderZones() {
  $("zones").replaceChildren(...zones.map((z, i) => {
    const b = document.createElement("button");
    b.textContent = z.name; b.className = i === zi ? "on" : "";
    b.onclick = () => go(i, defaultRoom(z));
    return b;
  }));
  const sel = $("room");
  sel.replaceChildren(...[...new Set(zone().rooms.map((r) => r.groupLabel))].map((label) => {
    const g = document.createElement("optgroup");
    g.label = label;
    zone().rooms.forEach((r, i) => { if (r.groupLabel === label) g.append(new Option(`${r.name}（${r.id.slice(5)}）`, i)); });
    return g;
  }));
  sel.value = ri;
  const a = aboutOf(content, room().id); // 這間房的場景主題（特殊首領房用自己的）；新區照 docs/hd2d/D1_ZONE_RECIPE.md 在主題寫 about 就會出現
  const esc = (v) => String(v).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);
  $("caption").innerHTML = `<b>${esc(a.title)}</b>　${esc(a.text)}` + (a.notes.length ? `<ul>${a.notes.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : "");
}

const defaultRoom = (z) => Math.max(0, z.rooms.findIndex((r) => r.group === "combat"));

/** 換到第 i 區的第 j 間房（兩個畫面一起建）。 */
function go(i, j) {
  zi = i; ri = j; fighting = false;
  $("fight").className = ""; $("fight").textContent = "打一場";
  renderZones();
  const r = room(), p = frames[1].load(roomOpts(zone(), r));
  frames[0].load(roomOpts(zone(), r, p)); // 舊畫面用新畫面算好的同一個點
  history.replaceState(null, "", `#${zone().id}/${r.id}`);
  $("fight").disabled = r.group !== "combat" && r.group !== "boss";
  status(p);
}

function status(p) {
  const r = room();
  $("status").textContent = fighting ? `${r.name}：打一場中（自動駕駛，英雄不會倒下）。再按一次「停止」回到只看場景。`
    : `${r.name}（${r.id}）　英雄在 (${p.x.toFixed(1)}, ${p.y.toFixed(1)})。點任一邊的地板＝兩邊的英雄一起搬過去。`;
}

window.addEventListener("message", (ev) => {
  if (ev.origin !== location.origin || ev.data?.type !== "zones.pick") return;
  const { x, y } = ev.data;
  frames.forEach((f) => f.at(x, y));
  status({ x, y });
});

const step = (d) => {
  const n = zone().rooms.length;
  if (ri + d >= 0 && ri + d < n) return go(zi, ri + d);
  const z2 = (zi + (d > 0 ? 1 : zones.length - 1)) % zones.length;
  go(z2, d > 0 ? 0 : zones[z2].rooms.length - 1);
};
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
$("room").onchange = (e) => go(zi, Number(e.target.value));
$("home").onclick = () => go(zi, ri);
$("fight").onclick = () => {
  fighting = !fighting;
  frames.forEach((f) => f.fight(fighting));
  $("fight").className = fighting ? "on" : ""; $("fight").textContent = fighting ? "停止" : "打一場";
  status(frames[1].world.hero);
};
document.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "PageDown") step(1); if (e.key === "ArrowLeft" || e.key === "PageUp") step(-1); });

const tab = (live) => {
  $("live").classList.toggle("hidden", !live); $("liveBar").classList.toggle("hidden", !live); $("gallery").classList.toggle("hidden", live);
  $("tabLive").className = live ? "on" : ""; $("tabGallery").className = live ? "" : "on";
  if (!live) showGallery($("gallery"));
};
$("tabLive").onclick = () => tab(true);
$("tabGallery").onclick = () => tab(false);

/** 重截全部截圖（capture.js）：畫面暫時換成固定大小，截完回到原本那一間。 */
async function recapture() {
  const back = [zi, ri];
  $("capture").disabled = true;
  let r = null, error = null;
  try { r = await captureAll({ zones, frames, panes, onProgress: (s) => { $("status").textContent = s; } }); } catch (err) { error = err; }
  $("capture").disabled = false;
  go(...back);
  delete $("gallery").dataset.loaded; // 截圖集下次重讀
  $("status").textContent = error ? `截圖失敗：${error.message}`
    : `截圖完成：${r.images} 張，寫進 docs/img/hd2d/zones_compare/（README.md、index.json 一起更新）。` + (r.warnings.length ? `　注意：${r.warnings.join("；")}` : "");
  if (error) throw error;
  return r;
}
$("capture").onclick = () => recapture();
window.__zonesCapture = recapture;

// 網址 #<區域 id>/<房間 id>；?gallery=1 直接開截圖集；?capture=1 一進來就重截
function fromHash() {
  const [hz, hr] = decodeURIComponent(location.hash.slice(1)).split("/");
  const z = Math.max(0, zones.findIndex((x) => x.id === hz)), r = zones[z].rooms.findIndex((x) => x.id === hr);
  if (z !== zi || r !== ri || !frames[1].world) go(z, r >= 0 ? r : defaultRoom(zones[z]));
}
window.addEventListener("hashchange", fromHash);
fromHash();
const q = new URLSearchParams(location.search);
if (q.get("gallery") === "1") tab(false);
if (q.get("capture") === "1") recapture();
