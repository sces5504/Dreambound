// 音效／音樂的可替換音檔槽（assets/audio/sounds.json、music.json；src/audio/sfx.js、music.js）：
// 清單和程式一致、README 有列、選曲規則、沒填或讀不到音檔時安靜不出錯。
import { readFileSync } from "node:fs";
import { createContent } from "../src/content/index.js";
import { musicSlots, musicSlotChain, pickMusicSlot, resolveMusic, createMusic, FINAL_ZONE } from "../src/audio/music.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const content = createContent();
const zoneIds = content.all("zone").map((z) => z.id);
const music = JSON.parse(read("assets/audio/music.json"));
const sounds = JSON.parse(read("assets/audio/sounds.json"));
const readme = read("assets/audio/README.md");
const realKeys = (obj) => Object.keys(obj).filter((k) => !k.startsWith("_"));

/** 假的 AudioContext：記錄建了幾個音源。 */
function fakeCtx() {
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const ctx = {
    currentTime: 0, started: [],
    createGain: () => ({ gain: param(), connect: (x) => x }),
    createBufferSource: () => { const s = { connect: (x) => x, start() { ctx.started.push(s); }, stop() { s.stopped = true; } }; return s; },
    decodeAudioData: async (data) => ({ decoded: data }),
  };
  return ctx;
}
const response = (ok, body) => ({ ok, status: ok ? 200 : 404, json: async () => body, arrayBuffer: async () => body });

export default {
  "music.json 的槽位＝程式的槽位（每個區域一般曲＋首領曲、首領、最終首領、標題、大廳、勝敗）；README 每格都有列"(t) {
    const slots = musicSlots(zoneIds);
    t.eq(realKeys(music).sort(), [...slots].sort(), "新增區域要補 music.json");
    for (const k of ["title", "lobby", "boss", "boss_final", "victory", "defeat", "zone_default"]) t.ok(slots.includes(k), k);
    for (const k of slots) t.ok(readme.includes("`" + k + "`"), `README 沒列 ${k}`);
    t.ok(realKeys(music).every((k) => music[k] === ""), "預設全部空（沒有附音檔）");
  },

  "sounds.json 的鍵＝sfx.js 裡 sample() 用到的鍵；README 每個鍵都有列"(t) {
    const src = read("src/audio/sfx.js");
    const used = new Set();
    for (const m of src.matchAll(/sample\(([^)]*?)(?:,\s*\{|\))/g)) for (const q of m[1].matchAll(/"([a-z_]+)"/g)) used.add(q[1]);
    t.ok(used.has("swing_heavy") && used.has("ambience_loop"), "解析得到三元運算子裡的鍵");
    t.eq(realKeys(sounds).sort(), [...used].sort());
    for (const k of used) t.ok(readme.includes("`" + k + "`"), `README 沒列 ${k}`);
  },

  "選曲：標題、大廳／圖鑑、地圖與房間＝該區、首領房＝該區首領、最終區＝boss_final、結算勝敗"(t) {
    const run = { zoneId: "zone.inkcourt", currentNode: 1, map: { nodes: [{ type: "start" }, { type: "combat" }, { type: "boss" }] } };
    const world = { flags: {}, entities: [] };
    t.eq(pickMusicSlot({ view: "title" }), "title");
    t.eq(pickMusicSlot({ view: "lobby" }), "lobby");
    t.eq(pickMusicSlot({ view: "codex" }), "lobby");
    t.eq(pickMusicSlot({ view: "game", session: { view: "map", run } }), "zone_inkcourt");
    t.eq(pickMusicSlot({ view: "game", session: { view: "room", run, world } }), "zone_inkcourt");
    t.eq(pickMusicSlot({ view: "game", session: { view: "room", run, world: { flags: {}, entities: [{ boss: true, alive: true }] } } }), "boss_inkcourt", "一般房出現首領（隱藏首領）");
    const bossRun = { ...run, currentNode: 2 };
    t.eq(pickMusicSlot({ view: "game", session: { view: "room", run: bossRun, world } }), "boss_inkcourt");
    t.eq(pickMusicSlot({ view: "game", session: { view: "room", run: bossRun, world: { flags: { cleared: true }, entities: [] } } }), "zone_inkcourt", "首領房清完回到區域曲");
    t.eq(pickMusicSlot({ view: "game", session: { view: "room", run: { ...bossRun, zoneId: FINAL_ZONE }, world } }), "boss_final");
    t.eq(pickMusicSlot({ view: "game", session: { view: "results", run: { ...run, result: { outcome: "victory" } } } }), "victory");
    t.eq(pickMusicSlot({ view: "game", session: { view: "results", run: { ...run, result: { outcome: "defeat" } } } }), "defeat");
  },

  "退回：區域曲 → zone_default；首領曲、最終首領 → boss；沒填＝null"(t) {
    t.eq(musicSlotChain("zone_darkcave"), ["zone_darkcave", "zone_default"]);
    t.eq(musicSlotChain("boss_final"), ["boss_final", "boss"]);
    t.eq(resolveMusic({ boss: "b.ogg" }, "boss_final"), { slot: "boss", entry: { volume: 1, file: "b.ogg" } });
    t.eq(resolveMusic({ zone_default: { file: "z.ogg", volume: 0.5 } }, "zone_hushbell").entry.volume, 0.5);
    t.eq(resolveMusic(music, "boss_final"), null, "預設清單全空");
  },

  async "播放器：清單全空＝不讀任何音檔；讀不到的檔案只警告一次、安靜；有檔案就循環播放，同一首不重頭"(t) {
    const fetched = [], warns = [];
    const log = { warn: (...a) => warns.push(a) };
    // 1) 預設（全空）
    let ctx = fakeCtx();
    let player = createMusic(ctx, {}, { fetchImpl: async (url) => { fetched.push(url); return response(true, music); }, log });
    player.play("title"); await player.settle();
    t.eq(fetched, ["assets/audio/music.json"]);
    t.eq(ctx.started.length, 0);
    // 2) 清單本身讀不到
    ctx = fakeCtx();
    player = createMusic(ctx, {}, { fetchImpl: async () => { throw new Error("offline"); }, log });
    player.play("lobby"); await player.settle();
    t.eq([ctx.started.length, player.file], [0, null]);
    // 3) 填了但檔案不存在
    ctx = fakeCtx();
    player = createMusic(ctx, {}, { fetchImpl: async (url) => (url.endsWith(".json") ? response(true, { title: "missing.ogg", lobby: "missing.ogg" }) : response(false)), log });
    player.play("title"); await player.settle();
    player.play("lobby"); await player.settle();
    t.eq([ctx.started.length, player.file, warns.length], [0, null, 1]);
    // 4) 有檔案
    ctx = fakeCtx();
    const manifest = { zone_default: "forest.ogg", boss: { file: "boss.ogg", loopStart: 4 } };
    player = createMusic(ctx, {}, { fetchImpl: async (url) => (url.endsWith(".json") ? response(true, manifest) : response(true, url)), log });
    player.play("zone_duskhusk"); await player.settle();
    t.eq([ctx.started.length, player.file, ctx.started[0].loop], [1, "forest.ogg", true]);
    player.play("zone_inkcourt"); await player.settle();
    t.eq(ctx.started.length, 1, "退回到同一首：不重頭");
    player.play("boss_inkcourt"); await player.settle();
    t.eq([ctx.started.length, player.file, ctx.started[1].loopStart, ctx.started[0].stopped], [2, "boss.ogg", 4, true], "換曲：新的開始、舊的淡出後停");
    player.play("title"); await player.settle();
    t.eq([player.file, ctx.started[1].stopped], [null, true], "沒填的槽：淡出變安靜");
  },
};
