// 架構整理第 2 輪收尾的檢查（票 #16）：
// 1. 畫面程式裡不能再手寫技能畫面——技能的畫面一律寫成特效配方（docs/CONTENT_RULES.md）。使用者看過、決定保留的五種列在允許清單，只擋新的。
// 2. 順帶打到的命中（事件標 quiet）：記憶有寫 strike.quiet 就只播那一條小的（冰拳架式的拳衝，票 #13）。
// 3. 循環特效的畫面快取（src/render/fx_custom/_loop_cache.js）：重播的呼叫跟直接畫的一樣；同一格不重算；亮度不進鍵；種子收成 3 種。
import fs from "node:fs";
import { sharedContent } from "./arena.mjs";
import { loadFxModules, createFxStage, withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { castWorld } from "./fx_snapshot.mjs";
import { Tape, loopFrame, loopStats } from "../src/render/fx_custom/_loop_cache.js";

const content = sharedContent();
const RENDER = new URL("../src/render/", import.meta.url);

/**
 * 「畫面程式直接讀技能／戰鬥狀態來畫東西」的寫法。只掃 src/render/ 最上層的檔案；
 * 配方的播放器與事件對應（讀狀態是它們的工作）、敵人的動作狀態不掃；角色造型（sprites/）、特效模組（fx_custom/）、區域包不在這一層。
 */
const SKIP = new Set(["fx_player.js", "skill_fx.js", "event_fx.js", "enemy_anim.js"]);
const STATE = /\.def\.behavior\s*===|\.guard\b|\.shields\b|skills(\.\w+|\[[^\]]+\])\??\.state|\bsk\.state|["']skill\.[a-z_]+["']|glow\s*=\s*a\.kind ===|afterimages\.(some|push)|kind === "reticle"/;
/** 允許清單：{ file, has＝那一行裡的一段字, why }。前五項＝使用者 2026-12-08 看過「改之前」的圖後決定保留的手寫畫面；其餘不是技能畫面。 */
const ALLOWED = [
  { file: "draw_world.js", has: 'sk.def.behavior === "resolve"', why: "架式的腳下青光（使用者決定保留）" },
  { file: "draw_world.js", has: "if (h.shields.length)", why: "護盾的橢圓圈（使用者決定保留）" },
  { file: "draw_world.js", has: "afterimages.some(", why: "迴避與位移的殘影（使用者決定保留）" },
  { file: "hero_weapon.js", has: 'glow = a.kind === "charge"', why: "蓄力時武器上的光線（使用者決定保留；HD-2D #31 從 draw_world.js 原樣搬到兩套畫面共用的 hero_weapon.js）" },
  { file: "overlay.js", has: 'mk.kind === "reticle"', why: "標記的準星圈（使用者決定保留）" },
  { file: "hero_weapon.js", has: 'glow = a.kind === "lunge"', why: "突刺時武器發亮：武器本體是角色造型的一部分（同上，從 draw_world.js 搬過來）" },
  { file: "draw_world.js", has: "e.shields?.some((sh) => sh.mirage)", why: "敵人血條上方留位置給幻膚的護盾條（介面，不是技能畫面）" },
  { file: "mirage_fx.js", has: "e.shields.filter((s) => s.mirage)", why: "幻膚的護盾條（介面）" },
  { file: "overlay.js", has: 'def.behavior === "vanguard"', why: "先鋒權的斷環（稽核 B4 列為允許：讀數型的提示）" },
];
function handDrawn() {
  const hits = [];
  for (const file of fs.readdirSync(RENDER).filter((f) => f.endsWith(".js") && !SKIP.has(f)).sort())
    fs.readFileSync(new URL(file, RENDER), "utf8").split("\n").forEach((line, i) => { if (STATE.test(line) && !/^\s*(\/\/|\*)/.test(line)) hits.push({ file, line: i + 1, text: line.trim() }); });
  return hits;
}

/** 假的 Painter：把呼叫記成字串。 */
const recorder = () => { const calls = [], rec = (m) => (...a) => calls.push([m, ...a].join(",")); return { calls, px: rec("px"), dot: rec("dot"), light: rec("light"), blend: rec("blend"), glow: rec("glow") }; };

export default {
  "畫面程式裡沒有新的手寫技能畫面（技能的畫面寫成特效配方；保留的五種在允許清單）"(t) {
    const hits = handDrawn();
    const extra = hits.filter((h) => !ALLOWED.some((a) => a.file === h.file && h.text.includes(a.has)));
    t.eq(extra.map((h) => `src/render/${h.file}:${h.line}  ${h.text.slice(0, 90)}`), [], "畫面程式直接讀技能狀態來畫：改成特效配方（hold 看模擬狀態，src/content/buff_fx.js），不要手寫");
    const unused = ALLOWED.filter((a) => !hits.some((h) => a.file === h.file && h.text.includes(a.has)));
    t.eq(unused.map((a) => `${a.file}：${a.has}`), [], "允許清單裡已經不存在的項目要刪掉");
    t.ok(STATE.test('    if (h.guard && h.guard.until > world.tick) {'), "掃得到原本手寫的格擋弧線那種寫法（票 #15 刪掉的）");
    t.ok(!hits.some((h) => /\.guard\b/.test(h.text)), "格擋的畫面已經不在畫面程式裡");
  },

  async "順帶打到的命中（quiet）：記憶寫了 strike.quiet 就只播那一條；沒寫的記憶照舊播整套"(t) {
    const modules = await loadFxModules(content);
    const play = (skillId, quiet) => {
      const world = castWorld(skillId), stage = createFxStage(modules), h = world.hero;
      withFixedRandom(() => stage.handleEvents([{ kind: "skill.fx", skillId, phase: "strike", heroId: h.id, entityId: h.id, x: h.x, y: h.y - 2, dir: -Math.PI / 2, ...(quiet ? { quiet: true } : {}), shape: { kind: "circle", x: h.x, y: h.y - 2, r: 0.55, dir: -Math.PI / 2 } }], world), { always: true });
      return stage.records.map((r) => r.fx);
    };
    const fist = content.get("skill.ice_fist").fx.pfx;
    t.eq(play("skill.ice_fist", true), fist["strike.quiet"].map((it) => it.fx), "冰拳架式的拳衝每打到一個敵人：只有一個小的命中");
    t.eq(fist["strike.quiet"].length, 1);
    t.ok(play("skill.ice_fist", false).length >= 3, "正常的重拳照舊是整套");
    const other = content.all("skill").find((d) => d.fx?.pfx?.strike?.length > 1 && !d.fx.pfx["strike.quiet"] && !d.fx.pfx["strike.small"]);
    t.eq(play(other.id, true), play(other.id, false), `${other.id}：沒寫 strike.quiet 的記憶，quiet 的命中播的特效不變`);
  },

  "畫面快取的帶子：錄下來再重播，呼叫跟直接畫的一模一樣"(t) {
    const paint = (p) => { p.px(1, 2, 0xff112233); p.dot(3.5, 4.5, 0xff445566, 0.5); p.light(5, 6, 0xff778899, 0.25); p.blend(7, 8, 0xff112233, 0.75); p.glow(9, 10, 12, 0xffaabbcc, 0.5); p.dot(1, 1, 0xff000001, 0); };
    const direct = recorder(), replay = recorder(), tape = new Tape();
    paint(direct); paint(tape); tape.seal().play(replay);
    t.eq(replay.calls, direct.calls.filter((c) => c !== "dot,1,1,4278190081,0"), "透明度 0 的點不錄；其餘順序與參數一樣");
    const viaShade = new Tape(), out = recorder();
    viaShade.shade(0, 0, 1, 0, (x, y, o) => { o.c = 0xff010203; o.a = 0.5; o.l = 0xff040506; o.k = 0.25; });
    viaShade.seal().play(out);
    t.eq(out.calls.filter((c) => c.startsWith("dot")).length, out.calls.filter((c) => c.startsWith("light")).length, "shade：每一格一個點＋一個光");
    t.ok(out.calls.length >= 4);
  },

  "畫面快取：同一格、同樣的選項只算一次；選項不同、時間換格才重算；亮度不算、種子收成 3 種"(t) {
    let made = 0;
    const make = () => { made++; const tp = new Tape(); tp.px(made, 0, 0xff000000 + made); return [tp]; };
    const name = `test-${Date.now()}`, o = { radius: 40, seed: 7, light: 0.3 };
    const h0 = loopStats.hits, m0 = loopStats.misses;
    const a = loopFrame(name, o, 0.01, 2, make), b = loopFrame(name, { ...o, light: 0.9 }, 0.09, 2, make);
    t.ok(a === b && made === 1, "同一格（每秒 10 格：0.01 與 0.09 秒）＋亮度不同：重播同一卷");
    t.ok(loopFrame(name, { ...o, seed: 10 }, 0.05, 2, make) === a && made === 1, "種子 7 與 10 收成同一種（除以 3 的餘數）");
    loopFrame(name, { ...o, seed: 8 }, 0.05, 2, make);
    t.eq(made, 2, "另一種種子：重算");
    loopFrame(name, { ...o, radius: 41 }, 0.05, 2, make);
    t.eq(made, 3, "選項不同：重算");
    loopFrame(name, o, 0.15, 2, make);
    t.eq(made, 4, "時間換到下一格：重算");
    t.ok(loopFrame(name, o, 2.05, 2, make) === a && made === 4, "過了一個循環回到同一格：重播");
    // 橋接每幀把螢幕位置寫進選項（fx_bridge.js）：鏡頭在動、或同樣的池子在別的位置，都要共用同一格
    t.ok(loopFrame(name, { ...o, x: 120, y: 80 }, 0.05, 2, make) === a && loopFrame(name, { ...o, x: 121, y: 300, angle: 1.2 }, 0.05, 2, make) === a && made === 4, "螢幕位置與方向不算進鍵");
    t.eq([loopStats.hits - h0, loopStats.misses - m0], [5, 4], "計數：重播 5 次、重算 4 次");
  },
};
