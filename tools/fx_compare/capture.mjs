// 對照頁的圖（架構整理第 2 輪）：照 tools/fx_compare/items.mjs 的清單，真的在模擬裡把每一項做出來，錄下它交給特效庫的東西，
// 離線畫成連續圖（疊上判定框線）存成 PNG，並寫出清單檔給對照頁 demos/fx_compare/ 讀。
// 用法：node tools/fx_compare/capture.mjs before [key…]    「改之前」→ docs/img/fx_compare/before/＋demos/fx_compare/before.json
//       node tools/fx_compare/capture.mjs after [key…]     「改之後」→ docs/img/fx_compare/after/＋demos/fx_compare/after.json（可以一直重跑）
// 「改之前」已經存在的圖不會被覆蓋（改了配方再跑就不是「之前」了）；真的要重截加 --force，而且要在還沒改的 commit 上跑。
// 只讀模擬與配方，不改任何東西。

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ITEMS, SCREENSHOTS } from "./items.mjs";
import { loadFxModules, createFxStage, withFixedRandom, plain } from "./recorder.mjs";
import { renderStrip, writePng } from "./render.mjs";
import { castWorld, castTick } from "../../tests/fx_snapshot.mjs";
import { sharedContent } from "../../tests/arena.mjs";
import { fxFamily } from "../../src/content/fx_facts.js";
import { t } from "../../src/content/locale.js";

const [, , which, ...rest] = process.argv;
if (which !== "before" && which !== "after") { console.error("用法：node tools/fx_compare/capture.mjs before|after [--force] [key…]"); process.exit(1); }
const force = rest.includes("--force"), only = rest.filter((a) => !a.startsWith("--"));
const imgDir = new URL(`../../docs/img/fx_compare/${which}/`, import.meta.url), listUrl = new URL(`../../demos/fx_compare/${which}.json`, import.meta.url);
fs.mkdirSync(imgDir, { recursive: true });

const content = sharedContent(), modules = await loadFxModules(content);
const r3 = (n) => Math.round(n * 1000) / 1000;
const roundShape = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === "number" ? r3(v) : v]));

/** 預設的按鍵腳本（同 tests/fx_snapshot.mjs 的規則；release＝蓄力類第幾個 tick 放開）。 */
function keysFor(item, def) {
  if (item.script) return item.script;
  if (item.gem) return (i) => ({ attack: i < 400, q: i % 70 === 0, mx: i > 100 && i < 160 ? 1 : 0 });
  if (def.slot === "basic") return (i) => ({ attack: true });
  if (def.slot === "movement") return (i) => ({ dodge: i === 0, mx: 1 });
  if (def.slot === "identity") return (i) => ({ attack: true, w: i === 30 });
  return (i) => ({ q: i === 0 || i === (item.release ?? 70) });
}

/** 真的做出這一項：回傳 { spawns, shapes, hero, tick, events }；沒發生＝null。 */
function capture(item) {
  const skillId = item.gem ? item.host ?? "skill.mystic_dagger" : item.skillId, def = content.get(skillId);
  const world = castWorld(skillId, item.gem ? [item.gem] : []), stage = createFxStage(modules), keys = keysFor(item, def);
  let seen = 0, found = null;
  withFixedRandom(() => {
    for (let i = 0; i < (item.total ?? 500) && !found; i++) {
      const hits = [];
      item.eachTick?.(i, world);
      for (const ev of castTick(world, keys(i))) {
        const n0 = stage.raw.length;
        stage.handleEvents([ev], world);
        if (item.pick(ev)) hits.push({ ev, spawns: stage.raw.slice(n0) });
      }
      if (hits.length && seen++ === (item.nth ?? 0)) found = { tick: i, hits };
      for (const e of world.entities) if (e.type === "projectile" && e.alive !== false) stage.fxp.ensureProjectile(e, world);
      if (!found) stage.step();
    }
  });
  if (!found) return null;
  const spawns = found.hits.flatMap((h) => h.spawns).map((s) => {
    const at = s.extra.follow?.() ?? null; // 跟著英雄／實體的：用當下的位置與角度
    if (at?.angle !== undefined) s.opts.angle = at.angle;
    return { ...s, x: at?.x ?? s.x, y: at?.y ?? s.y };
  });
  // 每個特效幾秒後被收掉（配方的 life／hold…）：世界停在這一刻，只推進畫面時間去問
  const t0 = stage.juice.time;
  for (let k = 1; k <= 240; k++) { stage.juice.time = t0 + k / 60; for (const s of spawns) if (s.stopAfter === undefined && s.extra.until?.()) s.stopAfter = k / 60; }
  const gemDef = item.gem ? content.get(item.gem) : null;
  const shapes = found.hits.map(({ ev }) => roundShape(ev.shape ?? { kind: "circle", x: ev.x, y: ev.y, r: ev.r ?? gemDef.params.radius }));
  return { spawns, shapes, hero: { x: world.hero.x, y: world.hero.y, dir: world.hero.dir }, tick: found.tick, events: found.hits.map((h) => h.ev), def: gemDef ?? def };
}

const list = fs.existsSync(listUrl) ? JSON.parse(fs.readFileSync(listUrl, "utf8")) : { items: [] };
const entries = new Map(list.items.map((it) => [it.key, it]));
let made = 0, kept = 0, missing = [];
for (const item of ITEMS) {
  if (only.length && !only.includes(item.key)) continue;
  const file = new URL(`${item.key}.png`, imgDir);
  if (which === "before" && fs.existsSync(file) && entries.has(item.key) && !force) { kept++; continue; }
  const got = capture(item);
  if (!got) { missing.push(item.key); continue; }
  const strip = renderStrip(modules, got.spawns, { shapes: got.shapes, hero: got.hero });
  writePng(fileURLToPath(file), strip.img);
  const ev = got.events[0];
  entries.set(item.key, {
    key: item.key, ticket: item.ticket, audit: item.audit, id: got.def.id, name: t(got.def.nameKey), note: item.note, ...(which === "after" && item.fixed ? { fixed: item.fixed } : {}),
    event: ev.kind === "essence.proc" ? `essence.proc（${ev.subKind}）` : `skill.fx ${ev.phase}${got.events.some((e) => e.secondary) ? "（含次要判定）" : ""}`, tick: got.tick,
    shapes: got.shapes, shapeFrom: ev.shape || ev.r ? "模擬事件" : "資料的 params.radius（事件沒帶半徑）",
    image: `docs/img/fx_compare/${which}/${item.key}.png`, cell: strip.cell, frames: strip.times.length, times: strip.times, span: strip.span,
    // 這一刻交給特效庫的東西（只留跟大小、位置有關的；完整的在 tests/fx_snapshot/resolved.json）
    spawns: got.spawns.map((s) => ({ fx: s.name, family: fxFamily(s.name), dx: r3(s.x / 16 - got.shapes[0].x), dy: r3(s.y / 16 - got.shapes[0].y), scale: s.extra.scale, scaleY: s.extra.scaleY, speed: s.extra.speed, stopAfter: s.stopAfter, opts: plain(Object.fromEntries(Object.entries(s.opts).filter(([k]) => !["palette", "sparks", "stone", "light", "actor"].includes(k)))) })),
    family: got.spawns.map((s) => fxFamily(s.name)).find(Boolean) ?? null,
  });
  made++;
}
const order = new Map(ITEMS.map((it, i) => [it.key, i]));
const items = [...entries.values()].sort((a, b) => (order.get(a.key) ?? 999) - (order.get(b.key) ?? 999));
fs.mkdirSync(new URL("./", listUrl), { recursive: true });
// 手寫畫面的截圖（從遊戲畫面截的，這個工具不產生）：圖在就列進清單
const screenshots = SCREENSHOTS.filter((sh) => fs.existsSync(new URL(`${sh.key}.png`, imgDir))).map((sh) => ({ ...sh, name: sh.name, skillName: t(content.get(sh.skill).nameKey), image: `docs/img/fx_compare/${which}/${sh.key}.png` }));
fs.writeFileSync(listUrl, JSON.stringify({ note: "由 tools/fx_compare/capture.mjs 產生，不要手改", pixelsPerCell: 16, items, screenshots }, null, 1) + "\n");
console.log(`${which}：手寫畫面的截圖 ${screenshots.length}／${SCREENSHOTS.length} 張；新畫 ${made} 張、保留 ${kept} 張${missing.length ? `、沒發生（沒有圖）：${missing.join(" ")}` : ""}；清單 ${fileURLToPath(listUrl)}`);
