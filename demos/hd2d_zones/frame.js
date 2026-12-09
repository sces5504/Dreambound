// 區域場景對照頁的一個畫面（frame.html 載入；?view=hd2d＝新畫面，其他＝舊畫面 1.10）：建房間（demos/perf/scenes.js 的 buildWorld，固定種子 → 兩個畫面的房間一模一樣）、
// 英雄站著（敵人拿掉）或「打一場」（自動駕駛真的跑模擬）、點地板 → 告訴上層（page.js 再叫兩個畫面都把英雄搬過去）、截圖（畫一幀馬上抄下來：新畫面的 WebGL 不保留畫面）。
// 對外：window.__frame＝{ ready, load(房間), at(x, y), fight(開關), capture(寬, 高) }；page.js 直接呼叫（同一個網站）。

import { createContent } from "../../src/content/index.js";
import { ASSET_SETS } from "../../src/content/assets_alt.js";
import { stepWorld, drainEvents, DT } from "../../src/sim/world.js";
import { createView, loadView } from "../../src/render/create_view.js";
import { autopilot } from "../../src/bot/autopilot.js";
import { buildWorld } from "../perf/scenes.js";
import { heroSpot, snapWalkable } from "./rooms.js";

const params = new URLSearchParams(location.search);
const view = params.get("view") === "hd2d" ? "hd2d" : null;
const canvas = document.getElementById("game");
const content = createContent({ assets: ASSET_SETS.default });
await loadView(view);
const renderer = createView(canvas, { assets: ASSET_SETS.default, content, view });
const ready = renderer.preloadAllFx(); // 房門、出口、營火的特效模組先載好（不然截圖少了它們）

let world = null, room = null, fighting = false, acc = 0, last = 0;

/** 把房間建出來（opts＝{ zone, room, nodeType, group, x?, y? }）；fight＝敵人留著、之後每幀跑模擬。回傳英雄的位置。 */
function load(opts, { fight = false } = {}) {
  room = opts;
  const w = buildWorld(content, { zone: opts.zone, room: opts.room, nodeType: opts.nodeType, boss: opts.nodeType === "boss", seed: 4100, cleared: 3, zoneIndex: 3 });
  if (opts.nodeType === "merchant") w.loot = { ...w.loot, merchant: w.room.altar }; // 商人站在祭壇的位置（同 src/run/session.js 的 loot.merchant）
  if (!fight) w.entities = w.entities.filter((e) => e.type !== "enemy");
  const p = opts.x !== undefined ? { x: opts.x, y: opts.y } : heroSpot(w, opts.group);
  if (!fight || opts.group !== "combat") { w.hero.x = p.x; w.hero.y = p.y; } // 打一場的戰鬥房：從出生點走進去（自動駕駛會找區段）
  drainEvents(w);
  world = w; fighting = fight; acc = 0;
  renderer.setWorld(w);
  frames(30);
  return { x: w.hero.x, y: w.hero.y };
}

/** 推 n 幀畫面（不跑模擬）。 */
function frames(n = 1) {
  for (let i = 0; i < n; i++) { renderer.tickCamera(world); renderer.render(world, DT, "game"); }
}

/** 跑一個 tick 的模擬（打一場）：自動駕駛、首領登場演出略過、英雄補滿血。 */
function step() {
  const cmd = autopilot(world);
  if (world.cutscene && !world.cutscene.skipped) cmd.dodge = true;
  stepWorld(world, cmd);
  world.hero.hp = world.hero.maxHp;
  renderer.handleEvents(drainEvents(world), world);
  renderer.tickCamera(world);
}

function loop(now) {
  if (world) {
    if (fighting) {
      acc = Math.min(acc + (last ? (now - last) / 1000 : DT), DT * 6); // 固定 60 Hz（120 Hz 螢幕也不會跑兩倍快）；卡住最多補 6 步
      while (acc >= DT) { step(); acc -= DT; }
      renderer.render(world, DT, "game");
    } else frames(1);
  }
  last = now;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/** 英雄搬到 (x, y)（已對齊可走格）。 */
function at(x, y) {
  if (!world) return;
  world.hero.x = x; world.hero.y = y;
  renderer.setWorld(world);
  frames(30);
}

/** 截圖：畫 n 幀、馬上把畫面（新畫面＋覆蓋層）抄到一張 w×h 的畫布（同一個呼叫裡抄，WebGL 才還有內容）。 */
function capture(w, h, n = 60) {
  frames(n);
  const out = document.createElement("canvas");
  out.width = w; out.height = h;
  const g = out.getContext("2d");
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.drawImage(canvas, 0, 0, w, h);
  const overlay = document.querySelector(".hd2d-overlay");
  if (overlay) g.drawImage(overlay, 0, 0, w, h);
  return out;
}

// 點地板：換成世界座標、對齊到最近的可走格，交給上層（兩個畫面一起搬）。單獨開這一頁時自己搬。
canvas.addEventListener("click", (ev) => {
  if (!world) return;
  const p = renderer.screenToWorld(ev.clientX, ev.clientY), q = snapWalkable(world, p.x, p.y);
  if (!q) return;
  if (window.parent !== window) window.parent.postMessage({ type: "zones.pick", x: q.x, y: q.y }, location.origin);
  else at(q.x, q.y);
});

window.__frame = { ready, load, at, capture, fight: (on) => room && load({ ...room, x: undefined, y: undefined }, { fight: on }), get world() { return world; }, renderer };

// 單獨開：&zone=…&room=…（不給 room＝那一區第一間戰鬥房）
if (window.parent === window && params.get("zone")) {
  await ready;
  const zone = content.get(params.get("zone")), id = params.get("room") || zone.params.roomPools.combat[0];
  const type = content.get(id).params.type, group = type === "rest" ? "start" : type;
  load({ zone: zone.id, room: id, group, nodeType: type });
}
