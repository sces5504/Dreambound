// 特效的「解析結果」錄製器：假的特效橋接（只記下播放器最後交給特效庫的名稱、位置、選項、倍率）＋真正的播放器與事件對應。
// 特效的描述（meta：loop、duration、預設選項）用特效庫模組自己的，所以播放器算出來的東西跟遊戲裡一樣；不載入 fx_bridge.js（它要畫布）。
// 呼叫者：tests/fx_snapshot.mjs（解析結果快照）、tools/fx_compare/before.mjs（「改之前」的圖）。只讀模擬，不改任何東西。
// 背景：docs/arch/R2_FX_FACTS.md（架構整理第 2 輪）。

import { createHash } from "node:crypto";
import { createFxPlayer } from "../../src/render/fx_player.js";
import { createEventFx } from "../../src/render/event_fx.js";
import { createVfx } from "../../src/render/vfx.js";
import { createMirageFx } from "../../src/render/mirage_fx.js";
import { createMiniBossFx } from "../../src/render/miniboss_fx.js";
import { createCurseFx } from "../../src/render/curse_fx.js";
import { allFxNames } from "../../src/content/fx_recipes.js";
import { fxNamesIn } from "../../src/render/skill_fx.js";
import { ASSETS_DEFAULT } from "../../src/content/assets.js";
import { directFx, fxPlace } from "../../src/content/fx_facts.js";
import { loadFxModule } from "../../src/render/pixelfx_cores.js";

/** 載入內容用到的全部特效模組（名稱 → 模組）。素材清單綁的特效（燃燒、暈眩的狀態圖示…）也算。 */
export async function loadFxModules(content) {
  const bound = ASSETS_DEFAULT.bindings.map((b) => b.asset?.effect).filter((n) => typeof n === "string");
  const names = [...new Set([...allFxNames(), ...fxNamesIn(content), ...directFx(), ...bound])].sort();
  const modules = new Map();
  for (const name of names) modules.set(name, await loadFxModule(name));
  return modules;
}

const round = (n) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : String(n));
const isColor = (c) => typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c);

/** 把選項變成純資料：數字取到小數 3 位、函式記 "fn"、身體精靈（actor）記 "actor"、色盤（4 色以上）記成「幾色:雜湊」（基準檔才不會被色碼塞滿）。 */
export function plain(v) {
  if (typeof v === "number") return round(v);
  if (typeof v === "function") return "fn";
  if (Array.isArray(v) && v.length >= 4 && v.every(isColor)) return `色盤${v.length}:${createHash("sha1").update(v.join()).digest("hex").slice(0, 8)}`;
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === "object") {
    if (v.mask || v.pixels) return "actor";
    const out = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = plain(v[k]);
    return out;
  }
  return v;
}

/**
 * 假的畫面＋真的播放器與事件對應。
 * records＝每次 spawn 當下記的純資料：{ fx, x, y, opts, scale, scaleY, speed, skip, layer, follow, until, place }
 *   place：HD-2D 新畫面的擺法（播放器給的 extra.place；直接用名稱產生的看特效事實），票 #34 加的欄位。
 *   follow：有跟隨函式時，當下回傳的位置（已經不在＝"gone"）；until：有沒有結束條件。
 * raw＝同一批 spawn 的原始參數（離線畫圖用：opts 是真正交出去的物件、inst 是交回給播放器的實例）。
 * step(dt)＝照 fx_bridge.update 的流程推進（跟隨對象不在就停、結束條件成立就停、播完就收）。
 * feedback（選用，一個陣列）：把「特效以外的畫面回饋」一筆一筆記進去（震動、閃光、光源、波紋、色差類、標記、受擊閃白、
 *   後座、殘影、屍體、持續效果、循環特效的登記、預警的增減、傷害數字）。不給＝跟以前一樣全部不做事。
 *   架構整理第 3 輪的「事件輸出快照」用它（tests/event_snapshots.mjs）；只記錄，不改任何東西的結果。
 */
export function createFxStage(modules, { feedback = null } = {}) {
  const records = [], raw = [], live = [];
  const juice = { time: 0, aberration: 0, zoomKick: 0, flash: 0, wave: null, desat: 0 }, looping = feedback ? loggingMap(feedback, "looping") : new Map();
  const noop = () => {};
  const fx = {
    has: (name) => modules.has(name),
    meta: (name) => modules.get(name)?.meta ?? null,
    paletteSize: (name) => modules.get(name)?.meta?.options?.palette?.length ?? 6,
    spawn(name, x, y, opts = {}, extra = {}) {
      const meta = modules.get(name)?.meta;
      if (!meta) throw new Error(`特效 ${name} 沒有載入（配方用了清單以外的名稱？）`);
      let t = 0, stopAt = Infinity;
      const D = meta.duration ?? 1, speed = extra.speed ?? 1;
      const inst = {
        name, x, y, follow: extra.follow ?? null, until: extra.until ?? null, layer: extra.layer ?? "front", speed,
        fx: { options: opts, stop() { if (stopAt === Infinity) stopAt = t; }, done: () => t - stopAt >= 0.3 || (!meta.loop && t >= D), update(dt) { t += dt; } },
      };
      let followed;
      if (extra.follow) { try { followed = plain(extra.follow()) ?? "gone"; } catch (err) { followed = `error: ${err.message}`; } }
      records.push({ fx: name, x: round(x), y: round(y), opts: plain(opts), scale: round(extra.scale ?? 1), scaleY: round(extra.scaleY ?? extra.scale ?? 1), ...(extra.band ? { band: round(extra.band) } : {}), speed: round(speed), skip: round(extra.skip ?? 0), layer: inst.layer, ...(extra.follow ? { follow: followed } : {}), until: !!extra.until, place: extra.place ?? fxPlace(name) });
      raw.push({ name, x, y, opts, extra, inst });
      live.push(inst);
      return inst;
    },
    stop(inst) { inst?.fx.stop(); },
  };
  // 假的精靈：播放器只讀寬高與像素（配方寫 actor 的特效要有身體才會播）
  const sprite = { canvas: { width: 8, height: 12, getContext: () => ({ getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) }) }, ax: 4, ay: 12, top: 12 };
  const bindings = new Map(ASSETS_DEFAULT.bindings.map((b) => [`${b.contentId}|${b.event}`, b.asset]));
  const rc = {
    fx, juice, looping, vfx: createVfx(), cam: { shake: 0 }, markers: [], flashUntil: new Map(), transientLights: [], afterimages: [], ghosts: [], corpses: [], recoil: new Map(), sustains: [],
    shake: noop, flash: noop, addLight: noop, wave: noop, playEffect: () => null,
    ...(feedback ? feedbackRecorders(feedback, juice) : {}),
    asset: (contentId, event) => bindings.get(`${contentId}|${event}`) ?? bindings.get(`*|${event}`) ?? null,
    entityById: (world, id) => world.entities.find((e) => e.id === id),
    spriteOf: () => sprite, heroSpriteOf: () => sprite,
  };
  rc.fxp = createFxPlayer(rc);
  rc.mirage = createMirageFx(rc);
  rc.miniboss = createMiniBossFx(rc);
  rc.curseFx = createCurseFx(rc);
  const { handleEvents } = createEventFx(rc);
  function step(dt = 1 / 60) {
    juice.time += dt;
    for (let i = live.length - 1; i >= 0; i--) {
      const inst = live[i];
      if (inst.follow && !inst.follow()) inst.fx.stop();
      if (inst.until?.()) inst.fx.stop();
      inst.fx.update(dt * inst.speed);
      if (inst.fx.done()) live.splice(i, 1);
    }
  }
  /**
   * 播出來之後又被改過的實例（配方寫 sustain：事件一直來就更新同一個實例的大小、角度、位置，不重播）：
   * 把最後的樣子補記在那一筆紀錄的 final 上（{ x, y, opts }；沒變的不加）。交出紀錄之前呼叫。
   */
  function sealFinals(from = 0) {
    for (let i = from; i < records.length; i++) {
      const r = records[i], now = { x: round(raw[i].inst.x), y: round(raw[i].inst.y), opts: plain(raw[i].opts) };
      if (JSON.stringify(now) !== JSON.stringify({ x: r.x, y: r.y, opts: r.opts })) r.final = now; else delete r.final;
    }
  }
  /** 清掉還在播的東西（下一筆從乾淨的畫面開始；紀錄不清）。 */
  function reset() { live.length = 0; looping.clear(); rc.fxp.clear(); }
  return { rc, fxp: rc.fxp, handleEvents, records, raw, step, reset, sealFinals, juice, looping };
}

// ---------- 特效以外的畫面回饋（createFxStage 的 feedback 選項）----------

/** 記下 set／delete 的 Map（值不記：多半是特效實例；鍵通常含實體 id）。 */
function loggingMap(log, name, value = null) {
  const m = new Map();
  m.set = function (k, v) { log.push({ op: `${name}+`, key: k, ...(value ? value(v) : {}) }); return Map.prototype.set.call(this, k, v); };
  m.delete = function (k) { if (this.has(k)) log.push({ op: `${name}-`, key: k }); return Map.prototype.delete.call(this, k); };
  return m;
}

/** 記下 push 與 splice 的陣列。 */
function loggingArray(log, name, item) {
  const a = [];
  a.push = function (...xs) { for (const x of xs) log.push({ op: `${name}+`, ...item(x) }); return Array.prototype.push.apply(this, xs); };
  a.splice = function (start, n, ...xs) { const out = Array.prototype.splice.call(this, start, n, ...xs); for (const x of out) log.push({ op: `${name}-`, ...item(x) }); return out; };
  return a;
}

/** 一個物件 → 純資料（時間欄位改成「從現在起幾秒」）。 */
const since = (juice, t) => round((t ?? 0) - juice.time);

/** renderer.js 那幾個畫面回饋函式與共用陣列的「只記錄」版本。 */
function feedbackRecorders(log, juice) {
  const vfx = createVfx();
  // 照樣交給真的 vfx：預警在不在會決定之後播哪個特效
  const named = { addTelegraph: (ev) => plain(ev), removeTelegraph: (areaId) => ({ areaId }), syncTelegraph: (areaId, shape) => ({ areaId, shape: plain(shape) }), number: (x, y, amount, opts) => ({ x: round(x), y: round(y), amount: round(amount), opts: plain(opts ?? {}) }) };
  for (const [name, fields] of Object.entries(named)) {
    const real = vfx[name].bind(vfx);
    vfx[name] = (...args) => { log.push({ op: `vfx.${name}`, ...fields(...args) }); return real(...args); };
  }
  return {
    vfx,
    shake: (v) => log.push({ op: "shake", v: round(v) }),
    flash: (v, color) => log.push({ op: "flash", v: round(v), color: plain(color) }),
    addLight: (x, y, r, color, intensity, life) => log.push({ op: "light", x: round(x), y: round(y), r: round(r), color: plain(color), intensity: round(intensity), life: round(life) }),
    wave: (x, y, strength) => log.push({ op: "wave", x: round(x), y: round(y), strength: round(strength) }),
    markers: loggingArray(log, "marker", (m) => plain({ ...m, t: undefined })),
    flashUntil: loggingMap(log, "flashUntil", (v) => ({ for: since(juice, v) })),
    recoil: loggingMap(log, "recoil", (v) => ({ dir: round(v.dir), heavy: !!v.heavy })),
    afterimages: loggingArray(log, "afterimage", (a) => ({ for: since(juice, a.until) })),
    corpses: loggingArray(log, "corpse", (c) => plain({ ...c, born: undefined, life: c.life })),
    sustains: loggingArray(log, "sustain", (s) => ({ for: since(juice, s.until), end: !!s.end })),
  };
}

/** 色差、推近、去色這類「寫一個值、之後慢慢衰減」的畫面回饋：讀出非零的、再歸零（每個事件前後各呼叫一次）。 */
export function takeJuice(juice) {
  const out = {};
  for (const k of ["aberration", "zoomKick", "desat"]) if (juice[k]) { out[k] = round(juice[k]); juice[k] = 0; }
  return out;
}

/** 在 fn 執行期間把顯示層的亂數換成固定的（配方的 chance、特效橋接的 seed）。always＝每次都回傳 0（chance 一定播）；不然用固定種子的序列。 */
export function withFixedRandom(fn, { always = false, seed = 12345 } = {}) {
  const real = Math.random;
  let s = seed >>> 0;
  Math.random = always ? () => 0 : () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  try { return fn(); } finally { Math.random = real; }
}
