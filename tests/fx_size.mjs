// 「特效大小接近判定」的量法（架構整理第 2 輪，票 #16）：每個記憶真的放一次、每個精華插在秘法匕首上打一段，
// 帶判定形狀的事件（skill.fx 的 shape、essence.proc 的 r）播出來的特效裡「最大的那一個」的代表大小 ÷ 判定大小＝比例。
// 代表大小：特效有大小選項＝那個選項的值（沒設就是預設值）；沒有選項＝原始半徑（事實的 raw，沒有就用量到的半寬）× 整體倍率。
// 判定大小：hitSize 的 reach（圓、扇形＝半徑；長方形＝長）。長方形配圓形的特效時半徑約等於長的一半，所以長方形的下限放寬。
// 呼叫者：tests/fx_size.test.mjs（檢查＋豁免清單 tests/fx_size_exempt.json）。measureSizes({ view: "hd2d" })＝同樣的量法在 HD-2D 新畫面下跑：只看貼地的特效（票 #34）。
// 用法：node tests/fx_size.mjs 印出現在超出範圍的項目；node tests/fx_size.mjs --write 重寫豁免清單（只在整理清單時用，原因欄會保留）。
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { sharedContent } from "./arena.mjs";
import { castWorld, castTick } from "./fx_snapshot.mjs";
import { loadFxModules, createFxStage, withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { fxFacts, fxMeasured, hitSize } from "../src/content/fx_facts.js";
import { PX as HD2D_PX } from "../src/render/ground.js"; // 新畫面的特效頁也是一格 16 像素（src/render/hd2d/fx_layer.js 的 size＝像素 ÷ PX）

export const EXEMPT_URL = new URL("./fx_size_exempt.json", import.meta.url);
/** 容許範圍：最大的特效 ÷ 判定。圓與扇形 0.6–1.6；長方形 0.4–1.6（圓形的特效放在長方形上，半徑≈長的一半）。 */
export const RANGE = { circle: [0.6, 1.6], arc: [0.6, 1.6], ellipse: [0.6, 1.6], rect: [0.4, 1.6] };
const PX = 16, content = sharedContent();
const r2 = (n) => Math.round(n * 100) / 100;

/** 一個播出來的特效的代表大小（像素）與它的大小是怎麼來的（how）。 */
function nominal(s, it) {
  const f = fxFacts(s.name), m = fxMeasured(s.name) ?? {}, scale = s.extra.scale ?? 1;
  if (f.size) {
    const set = s.opts[f.size] !== undefined;
    return { px: (set ? s.opts[f.size] : m.opts?.[f.size] ?? 0) * scale, how: set ? "有設大小" : "大小選項用預設值" };
  }
  const raw = f.raw ?? Math.max(m.box?.[0] ?? 0, m.box?.[1] ?? 0);
  return { px: raw * scale, how: scale !== 1 ? "整體縮放" : f.raw ? "原始大小（沒有縮放）" : "不能縮放的特效（原始大小）" };
}

/**
 * 新畫面裡這個特效在地上多大（格）：特效頁一格 16 像素平鋪在地面上（src/render/hd2d/fx_paint.js），左右不拉不縮；
 * 前後的拉長（特效事實 tilt）只改前後，不影響這裡量的左右大小。px＝代表大小（像素，含整體縮放）。
 */
const hd2dWorld = (s, px) => px / HD2D_PX;

/** 按鍵腳本（同 tests/fx_snapshot.mjs；蓄力類多一輪「馬上放開」＝最小蓄力）。 */
function scripts(def, gem) {
  if (gem) return [{ total: 260, keys: (i) => ({ attack: i < 200, q: i === 0 || i === 70 || i === 140 }) }];
  if (def.slot === "basic") return [{ total: 200, keys: (i) => ({ attack: i < 150 }) }];
  if (def.slot === "movement") return [{ total: 160, keys: (i) => ({ dodge: i === 0 || i === 80, mx: 1 }) }];
  if (def.slot === "identity") return [{ total: 260, keys: (i) => ({ attack: i < 200, w: i === 30 }) }];
  return [{ total: 240, keys: (i) => ({ q: i === 0 || i === 70 }) }, { total: 120, keys: (i) => ({ q: i === 0 || i === 3 }) }];
}

/**
 * 量全部：回傳 Map（鍵 → { lo, hi, fx, how, kind }）。鍵＝「<記憶或精華 id>|<階段>|<形狀>」；lo／hi＝這個鍵出現過的最小／最大比例
 * （蓄力類的最小與滿蓄會落在同一個鍵）；fx／how＝比例最離譜那一次最大的特效與它的大小來源。
 */
export async function measureSizes({ view = "2d" } = {}) {
  const modules = await loadFxModules(content), out = new Map();
  const note = (key, kind, ratio, fx, how) => {
    const cur = out.get(key) ?? { lo: Infinity, hi: -Infinity, kind };
    const worse = !cur.fx || Math.abs(Math.log(ratio)) > Math.abs(Math.log(cur.worst));
    out.set(key, { ...cur, lo: Math.min(cur.lo, ratio), hi: Math.max(cur.hi, ratio), ...(worse ? { fx, how, worst: ratio } : {}) });
  };
  const run = (skillId, gemId) => {
    const def = content.get(skillId);
    for (const { total, keys } of scripts(def, gemId)) {
      const world = castWorld(skillId, gemId ? [gemId] : []), stage = createFxStage(modules);
      withFixedRandom(() => {
        for (let i = 0; i < total; i++) {
          for (const ev of castTick(world, keys(i))) {
            const n0 = stage.raw.length;
            stage.handleEvents([ev], world);
            const mine = gemId ? ev.kind === "essence.proc" : ev.kind === "skill.fx" && ev.skillId === skillId; // 精華的事件沒帶精華 id：這一輪只插了這一個精華，所以都是它的
            const sized = ev.shape ?? (ev.r > 0 ? { kind: "circle", r: ev.r } : null);
            // 新畫面（view "hd2d"）：只看擺法是「貼地」的特效（票 #34）；立起來的不是地上的範圍，不跟判定比
            const spawns = stage.raw.slice(n0).filter((s) => view !== "hd2d" || s.extra.place === "ground");
            if (!mine || !sized || !spawns.length) continue;
            const reach = hitSize({}, { shape: sized }).reach * PX;
            const big = spawns.map((s) => ({ s, ...nominal(s) })).map((b) => (view === "hd2d" ? { ...b, px: hd2dWorld(b.s, b.px) * PX } : b)).sort((a, b) => b.px - a.px)[0];
            if (!(reach > 0) || !(big.px > 0)) continue;
            const phase = gemId ? `proc${ev.subKind ? ":" + ev.subKind : ""}` : `${ev.phase}${ev.secondary ? ".secondary" : ""}${ev.quiet ? ".quiet" : ""}`;
            note(`${gemId ?? skillId}|${phase}|${sized.kind}`, sized.kind, big.px / reach, big.s.name, big.how);
          }
          stage.step();
        }
      });
    }
  };
  for (const def of content.all("skill")) run(def.id, null);
  for (const def of content.all("essence")) run("skill.mystic_dagger", def.id);
  for (const v of out.values()) { v.lo = r2(v.lo); v.hi = r2(v.hi); delete v.worst; }
  return out;
}

/** 超出容許範圍的鍵（Map 的子集合）。 */
export function outOfRange(sizes) {
  return new Map([...sizes].filter(([, v]) => { const [lo, hi] = RANGE[v.kind] ?? RANGE.circle; return v.lo < lo || v.hi > hi; }));
}

export const readExempt = () => (fs.existsSync(EXEMPT_URL) ? JSON.parse(fs.readFileSync(EXEMPT_URL, "utf8")).items : {});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const off = outOfRange(await measureSizes()), old = readExempt();
  if (process.argv.includes("--write")) {
    const items = Object.fromEntries([...off].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, { ratio: v.lo === v.hi ? `${v.lo}` : `${v.lo}–${v.hi}`, fx: v.fx, why: old[k]?.why ?? `架構整理第 2 輪沒修（範圍只含稽核清單）：${v.how}` }]));
    fs.writeFileSync(EXEMPT_URL, JSON.stringify({ note: "「特效大小接近判定」的豁免清單（tests/fx_size.test.mjs）。ratio＝最大的特效 ÷ 判定（量到的）；why＝為什麼先不修。修好一項就刪掉那一行；node tests/fx_size.mjs --write 會照現況重寫（保留 why）。", items }, null, 1) + "\n");
    console.log(`寫入 ${Object.keys(items).length} 筆豁免`);
  } else {
    for (const [k, v] of off) console.log(`${old[k] ? "（已豁免）" : "（新的）  "} ${k}  ${v.lo}–${v.hi}  ${v.fx}  ${v.how}`);
    console.log(`超出範圍 ${off.size} 筆`);
  }
}
