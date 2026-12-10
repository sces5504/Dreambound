// HD-2D 的「場景描述快照」（docs/hd2d/S2_SKELETON.md）：真的畫面（src/render/hd2d/view.js）＋假的繪製後端，記下每隔幾個 tick 交給 three.js 的場景描述
// （鏡頭姿態、地面、立牌清單、替身），跟凍結的基準 tests/hd2d_scene/scenes.json 比。之後每張 HD-2D 的票：沒被點名的部分必須完全一樣。
// 場景：暮穗林原版戰鬥房（走進戰鬥區段、走四個方向、普攻）、裂冠首領房（登場運鏡）、敵人多的熔脊戰鬥房（跟量測頁 demos/perf/scenes.js 的 crowd 同一間、同樣的設定；自動駕駛）、
//       商人房（#38：從真的一局走進去，商人、貓、攤位中間的營火）、幻膚／獵人房（#38：幻膚、獵人、小頭目、靈薄獄、心錨的記號）。
// 房間一律從 tests/arena.mjs 搭。#31 起立牌都在貼圖集裡；快照記格的鍵與大小，不記格在頁裡的位置（那是擺放順序的結果）。
// 景物（#32：地形＋樹）每一幀都是同一份：不記在每一幀裡，整份（樹的立牌、地形的摘要）在「scenery:場景」記一次（同一份的檢查在 tests/hd2d_terrain.test.mjs）。
// #58：景物多了地面小物（草叢），整份的摘要在「clutter:場景」記一次。
// #36：每一幀多了 lights（光源）與 post（後製參數）；景物的影子 sceneShadow 跟景物一樣每一幀同一份，整份的摘要在「shade:場景」記一次。
// #39：各區的場景主題（src/render/zone_packs/ 的 scenes）各有一間固定的房間（主題的 snapshot 欄位），基準各放一個檔 tests/hd2d_scene/zone_<主題>.json
//   （不放進 scenes.json：各區平行開發時不會改到同一個檔；加一區＝主題寫 snapshot、--write 產生那一區的檔）。
// #48：多人客端一個場景（房主＋一位客端走假網路，客端的觀看世界交給新畫面），基準另一個檔 tests/hd2d_scene/coop.json（scenes.json 不動）。
// 呼叫者：tests/hd2d_scene.test.mjs（比對）；重寫基準：node tests/hd2d_scene.mjs --write（畫面本來就該變的票才重寫，並在票上列出差異）。

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { DT, drainEvents } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { autopilot } from "../src/bot/autopilot.js";
import { SCENES as PERF_SCENES } from "../demos/perf/scenes.js";
import { sharedContent, skillArena, bossArena, zoneArena, runRoom, markedRoom, advance, idle, foesOf } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";
import { ZONE_SCENES } from "../src/render/zone_packs/index.js";
import { match } from "./net_harness.mjs";
import { withHero } from "../src/sim/heroes.js";

export const BASELINE_URL = new URL("./hd2d_scene/scenes.json", import.meta.url);

const content = sharedContent();
const zone = content.get("zone.duskhusk");
const CROWD = PERF_SCENES.find((s) => s.key === "crowd"); // 量測頁的「敵人多」：種子、區域索引、耐打倍率都照它，兩邊才不會各改各的

/** 每個場景：怎麼搭房間、每個 tick 按什麼、走幾個 tick、每幾個 tick 記一次。 */
const SCENES = {
  combat: {
    build: () => skillArena({ room: zone.params.roomPools.combat[0], seed: 4101, heroId: "hero.verdedge" }),
    ticks: 320, every: 16,
    // 先走到第一個戰鬥區段的中心（進區段才開戰、關門），再往右、往上、往左、往下各走 25 tick，對著第一隻敵人普攻 60 tick，最後站著
    input: (w, i) => {
      const h = w.hero;
      if (i < 100) {
        const p = w.room.sections.find((x) => x.combat).pivot, d = Math.hypot(p.x - h.x, p.y - h.y);
        return d < 0.5 ? idle({ ax: p.x, ay: p.y - 2 }) : idle({ mx: (p.x - h.x) / d, my: (p.y - h.y) / d, ax: p.x, ay: p.y });
      }
      const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
      if (i < 200) { const [mx, my] = dirs[Math.floor((i - 100) / 25)]; return idle({ mx, my, ax: h.x + mx * 3, ay: h.y + my * 3 }); }
      const foe = foesOf(w)[0];
      if (i < 260 && foe) return idle({ ax: foe.x, ay: foe.y, attack: true });
      return idle({ ax: h.x, ay: h.y + 2 });
    },
  },
  boss: {
    build: () => bossArena("enemy.riftcrown", { room: zone.params.roomPools.boss[0], seed: 4102, heroId: "hero.flinttrail", scale: { hp: 1, damage: 0 } }),
    ticks: 360, every: 20,
    // 往前走到觸發登場（約第 112 tick 開始、演 3.2 秒：鏡頭推到首領、拉近），之後站著
    input: (w, i) => idle({ my: i < 130 ? -1 : 0, ax: w.hero.x + 1, ay: w.hero.y - 3 }),
  },
  crowd: {
    build: () => zoneArena(CROWD.zone, { seed: CROWD.seed, cleared: CROWD.cleared, zoneIndex: CROWD.zoneIndex, tough: CROWD.tough }),
    ticks: 720, every: 120,
    input: (w) => autopilot(w), // 量測頁同一個自動駕駛（固定種子 → 每次一樣）
  },
  merchant: {
    build: () => runRoom("merchant", { seed: 4108 }).world, // 商人、商人的貓、攤位中間的營火、出口石環（world.loot 是 session 同步的）
    ticks: 120, every: 40,
    input: (w) => idle({ mx: 0.6, ax: w.hero.x + 2, ay: w.hero.y }), // 往右走一點
  },
  marked: {
    build: () => markedRoom({ limbo: 2 }), // 聖庇與連線、迷惘、獵人＋幻膚、小頭目（冰環）＋靈薄獄光環、外圍結晶、心錨
    ticks: 120, every: 40,
    input: (w) => idle({ ax: w.hero.x, ay: w.hero.y - 2 }),
  },
};

const r4 = (n) => Math.round(n * 1e4) / 1e4;

/** 景物的摘要：樹的立牌整份照記；地形是一大張高度圖，記大小、範圍與雜湊（高度取到 0.001）。 */
function scenerySummary(sc) {
  const t = sc.terrain;
  let hash = 2166136261, min = 0, max = 0;
  for (const h of t.heights) { hash = Math.imul(hash ^ Math.round(h * 1000), 16777619) >>> 0; min = Math.min(min, h); max = Math.max(max, h); }
  return {
    key: sc.key,
    terrain: { cell: t.cell, x0: t.x0, y0: t.y0, cols: t.cols, rows: t.rows, min, max, hash },
    frames: Object.fromEntries(sc.frames),
    trees: sc.trees,
    ...(sc.structures ? { structures: sc.structures } : {}), // 構件（橋、階梯、木樁、船；issue #63）：有才記，沒有構件的房間摘要不變
  };
}
/** 地面小物（草叢，#58）的摘要：數量、陽光下幾叢、用到的格、每一叢的位置／格／腳底高度的雜湊、前 3 叢整份。 */
function clutterSummary(cl) {
  let hash = 2166136261;
  for (const c of cl.items) for (const v of [c.foot.x, c.foot.y, c.footH]) hash = Math.imul(hash ^ Math.round(v * 1e4), 16777619) >>> 0;
  for (const c of cl.items) for (let i = 0; i < c.frame.length; i++) hash = Math.imul(hash ^ c.frame.charCodeAt(i), 16777619) >>> 0;
  return { n: cl.items.length, sunlit: cl.items.filter((c) => c.tuft?.sunlit).length, frames: Object.fromEntries(cl.frames), hash, first: cl.items.slice(0, 3) };
}
/** 螢火蟲與光柱（#61）的摘要：螢火蟲幾隻、前 3 隻整份、全部的雜湊；光柱整份（每一幀同一份，記一次）。 */
function ambientSummary(am) {
  let hash = 2166136261;
  for (const f of am.fireflies) for (const v of [f.x, f.y, f.h, f.phase, f.speed, ...f.hue]) hash = Math.imul(hash ^ Math.round(v * 1e4), 16777619) >>> 0;
  const { fireflies, ...rest } = am;
  return { n: fireflies.length, first: fireflies.slice(0, 3), hash, ...rest };
}
/** 景物影子的摘要：每個頂點照得到太陽幾成（取到 0.001）的雜湊、在影子裡（< 0.6）的頂點數。 */
function shadeSummary(sh) {
  let hash = 2166136261, shaded = 0;
  for (const v of sh.lit) { hash = Math.imul(hash ^ Math.round(v * 1000), 16777619) >>> 0; if (v < 0.6) shaded++; }
  return { key: sh.key, n: sh.lit.length, shaded, hash, sun: sh.sun };
}
const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === "number" ? r4(x) : x)));

/** 跑全部場景，回傳 { entries: Map<鍵, 摘要>, counts }。鍵：「場景@tick」＝那一幀的場景描述；「frame:格的鍵」＝那一格的大小與腳底錨點。 */
export function buildSceneSnapshot() {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  const entries = new Map(), counts = { frames: 0, billboards: 0, shadows: 0, telegraphs: 0, standIns: 0, groundMarks: 0 };
  try {
    for (const [name, s] of Object.entries(SCENES)) {
      const world = s.build();
      const backend = fakeBackend();
      const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
      view.setWorld(world);
      for (let i = 0; i < s.ticks; i++) {
        advance(world, 1, s.input(world, i));
        world.hero.hp = world.hero.maxHp;
        view.tickCamera(world);
        view.handleEvents(drainEvents(world), world);
        view.render(world, DT, "game");
        if (i % s.every !== s.every - 1) continue;
        const { scenery, sceneShadow, ambient, ...desc } = backend.last; // 景物（與它的影子）、螢火蟲與光柱每一幀都是同一份（view.js 進房時建好）：不記在每一幀裡，整份記一次（scenery:場景、shade:場景、ambient:場景）
        entries.set(`${name}@${String(i + 1).padStart(4, "0")}`, plain(desc));
        if (scenery && !entries.has(`scenery:${name}`)) entries.set(`scenery:${name}`, plain(scenerySummary(scenery)));
        if (scenery && !entries.has(`clutter:${name}`)) entries.set(`clutter:${name}`, plain(clutterSummary(scenery.clutter))); // #58：草叢（另一個鍵：原本的 scenery:* 不變）
        if (sceneShadow && !entries.has(`shade:${name}`)) entries.set(`shade:${name}`, plain(shadeSummary(sceneShadow)));
        if (ambient && !entries.has(`ambient:${name}`)) entries.set(`ambient:${name}`, plain(ambientSummary(ambient))); // #61：另一個鍵（原本的鍵不變）
        counts.frames++; counts.billboards += desc.billboards.length; counts.shadows += desc.shadows.length; counts.telegraphs += desc.telegraphs.length; counts.standIns += desc.standIns.length; counts.groundMarks += desc.groundMarks?.length ?? 0;
        for (const b of desc.billboards) {
          const f = backend.lastFrames.peek(b.frame);
          entries.set(`frame:${b.frame}`, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
        }
      }
    }
  } finally { fake.restore(); }
  return { entries, counts };
}

/** 各區固定房間的基準檔（#39）。 */
export const zoneBaselineUrl = (theme) => new URL(`./hd2d_scene/zone_${theme}.json`, import.meta.url);
/** 有固定房間的場景主題（主題寫了 snapshot：{ room, seed }）。 */
export const zoneSnapshotThemes = () => Object.entries(ZONE_SCENES).filter(([, sc]) => sc.snapshot).map(([theme]) => theme);

/** 一區的景物摘要：地形同 scenerySummary；景物立牌太多（上千個），記每一種幾個＋全部的雜湊，照擺放資料放的（id 不是 tree:）整份照記。 */
function zoneScenerySummary(sc) {
  const { trees, ...rest } = scenerySummary(sc);
  let hash = 2166136261;
  for (const b of trees) for (const v of [b.foot.x, b.foot.y, b.footH, b.size.w, b.size.h, b.shade ?? 1]) hash = Math.imul(hash ^ Math.round(v * 1e4), 16777619) >>> 0;
  for (const b of trees) for (let i = 0; i < b.frame.length; i++) hash = Math.imul(hash ^ b.frame.charCodeAt(i), 16777619) >>> 0;
  const kinds = {};
  for (const b of trees) { const k = `${b.id.split(":")[0]}/${b.kind}`; kinds[k] = (kinds[k] ?? 0) + 1; }
  return { ...rest, n: trees.length, kinds, hash, placed: trees.filter((b) => !b.id.startsWith("tree:")) };
}

/** 一區的固定房間（#39）：英雄往右、上、左、下各走 30 tick，每 40 tick 記一幀；景物、草叢、影子的摘要各記一次。回傳 { entries, counts }（格式同 buildSceneSnapshot）。 */
export function buildZoneSnapshot(theme) {
  const { room, seed } = ZONE_SCENES[theme].snapshot;
  const zoneId = content.all("zone").find((z) => Object.values(z.params.roomPools ?? {}).some((p) => p.includes(room)))?.id;
  if (!zoneId) throw new Error(`主題 ${theme} 的固定房間 ${room} 不在任何區域的房間池裡`);
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  const entries = new Map(), counts = { frames: 0, billboards: 0, lights: 0 };
  try {
    const world = zoneArena(zoneId, { room, seed, boss: content.get(room).params.type === "boss" });
    const backend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
    view.setWorld(world);
    const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
    for (let i = 0; i < 120; i++) {
      const [mx, my] = dirs[Math.floor(i / 30)];
      advance(world, 1, idle({ mx, my, ax: world.hero.x + mx * 3, ay: world.hero.y + my * 3 }));
      world.hero.hp = world.hero.maxHp;
      view.tickCamera(world);
      view.handleEvents(drainEvents(world), world);
      view.render(world, DT, "game");
      if (i % 40 !== 39) continue;
      const { scenery, sceneShadow, ambient, ...desc } = backend.last;
      entries.set(`${theme}@${String(i + 1).padStart(4, "0")}`, plain(desc));
      if (!entries.has("scenery")) entries.set("scenery", plain(zoneScenerySummary(scenery)));
      if (!entries.has("clutter")) entries.set("clutter", plain(clutterSummary(scenery.clutter)));
      if (sceneShadow && !entries.has("shade")) entries.set("shade", plain(shadeSummary(sceneShadow)));
      if (ambient && !entries.has("ambient")) entries.set("ambient", plain(ambientSummary(ambient))); // #61
      counts.frames++; counts.billboards += desc.billboards.length; counts.lights += desc.lights?.length ?? 0;
    }
  } finally { fake.restore(); }
  return { entries, counts };
}

/** 多人客端的基準檔（#48）。 */
export const COOP_BASELINE_URL = new URL("./hd2d_scene/coop.json", import.meta.url);

/**
 * 多人客端（#48）：tests/net_harness.mjs 的一場兩人連線（房主女武神＋客端硝徑、兩邊都是機器人、假網路沒有延遲抖動），
 * 客端收到的觀看世界（src/net/client_view.js）交給新畫面，每 120 tick 記一幀；景物、草叢、影子、螢火蟲的摘要各記一次。
 * 同一時刻也把房主的世界交給另一個新畫面，回傳兩邊最後一幀（hostLast／clientLast）給測試比「畫面跟房主一致」。
 */
export function buildCoopSnapshot({ ticks = 600, every = 120 } = {}) {
  const fake = installFakeWindow({ innerWidth: 1280, innerHeight: 720 });
  const entries = new Map(), counts = { frames: 0, billboards: 0, telegraphs: 0, heroes: 0 };
  let hostLast = null, clientLast = null, hostWorld = null, clientWorld = null;
  try {
    const m = match();
    const backend = fakeBackend(), hostBackend = fakeBackend();
    const view = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend });
    const hostView = createHd2dView(new FakeCanvas({ width: 1280, height: 720 }), { assets: ASSETS_DEFAULT, content, backend: hostBackend });
    let cur = null, curHost = null;
    for (let i = 0; i < ticks; i++) {
      m.run(1);
      const f = m.frame;
      if (!f) continue;
      const w = f.world, hw = m.session.world;
      if (w !== cur) { view.setWorld(w); cur = w; }
      const asHost = (fn) => withHero(hw, hw.heroes[0], fn); // 房主的畫面以房主自己的英雄為焦點（同 main.js 的 asLocal；房主的世界是嚴格模式）
      if (hw !== curHost) { asHost(() => hostView.setWorld(hw)); curHost = hw; }
      view.tickCamera(w); view.handleEvents(f.events, w); view.render(w, DT, "game");
      asHost(() => { hostView.tickCamera(hw); hostView.render(hw, DT, "game"); });
      hostLast = hostBackend.last; clientLast = backend.last; hostWorld = hw; clientWorld = w;
      if (i % every !== every - 1) continue;
      const { scenery, sceneShadow, ambient, ...desc } = backend.last;
      entries.set(`coop@${String(i + 1).padStart(4, "0")}`, plain(desc));
      if (scenery && !entries.has("scenery")) entries.set("scenery", plain(scenerySummary(scenery)));
      if (scenery && !entries.has("clutter")) entries.set("clutter", plain(clutterSummary(scenery.clutter)));
      if (sceneShadow && !entries.has("shade")) entries.set("shade", plain(shadeSummary(sceneShadow)));
      if (ambient && !entries.has("ambient")) entries.set("ambient", plain(ambientSummary(ambient)));
      counts.frames++; counts.billboards += desc.billboards.length; counts.telegraphs += desc.telegraphs.length;
      counts.heroes = Math.max(counts.heroes, desc.billboards.filter((b) => b.kind === "hero").length);
    }
  } finally { fake.restore(); }
  return { entries, counts, hostLast, clientLast, hostWorld, clientWorld };
}

/** 快照 → 基準檔的文字（一行一個鍵，照字母排）。 */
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
  for (const theme of zoneSnapshotThemes()) { // 各區的固定房間（#39）：各寫各的檔
    const zs = buildZoneSnapshot(theme), url = zoneBaselineUrl(theme);
    if (process.argv.includes("--write")) { fs.writeFileSync(url, snapshotText(zs)); console.log(`已寫入 ${fileURLToPath(url)}`); }
    else { const diff = fs.existsSync(url) ? diffSnapshot(JSON.parse(fs.readFileSync(url, "utf8")), zs) : ["還沒有基準檔（加 --write 建立）"]; console.log(`${theme}：${diff.length ? diff.join("\n") : "跟基準完全一樣"}`); }
  }
  { // 多人客端（#48）：另一個檔
    const cs = buildCoopSnapshot();
    if (process.argv.includes("--write")) { fs.writeFileSync(COOP_BASELINE_URL, snapshotText(cs)); console.log(`已寫入 ${fileURLToPath(COOP_BASELINE_URL)}`); }
    else { const diff = fs.existsSync(COOP_BASELINE_URL) ? diffSnapshot(JSON.parse(fs.readFileSync(COOP_BASELINE_URL, "utf8")), cs) : ["還沒有基準檔（加 --write 建立）"]; console.log(`coop：${diff.length ? diff.join("\n") : "跟基準完全一樣"}`); }
  }
  const snap = buildSceneSnapshot();
  const text = snapshotText(snap);
  if (process.argv.includes("--write")) { fs.mkdirSync(new URL("./", BASELINE_URL), { recursive: true }); fs.writeFileSync(BASELINE_URL, text); console.log(`已寫入基準 ${fileURLToPath(BASELINE_URL)}`); }
  else { const diff = fs.existsSync(BASELINE_URL) ? diffSnapshot(JSON.parse(fs.readFileSync(BASELINE_URL, "utf8")), snap) : ["還沒有基準檔（加 --write 建立）"]; console.log(diff.length ? diff.join("\n") : "跟基準完全一樣"); }
  console.log(`共 ${snap.entries.size} 個鍵、${(text.length / 1024).toFixed(0)} KB；涵蓋：${JSON.stringify(snap.counts)}`);
}
