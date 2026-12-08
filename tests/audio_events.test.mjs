// 聲音的對照表（src/audio/event_sounds.js）與肉質（src/audio/materials.js）：每個 emit 的事件都有列、每隻敵人都有肉質、
// 每一列實際播的鍵都在它自己宣告的 keys 裡、自己／隊友的受傷分開、暴擊不疊兩個受擊、src/audio/event_sites.js 沒過期。
// 聲音是純顯示層：這裡只呼叫純函式，不碰模擬。
import { readFileSync } from "node:fs";
import { createContent } from "../src/content/index.js";
import { EVENT_SOUNDS, soundsFor, makeQuery } from "../src/audio/event_sounds.js";
import { ENEMY_MATERIAL, MATERIALS, materialOf } from "../src/audio/materials.js";
import { EVENT_SITES, UI_SITES } from "../src/audio/event_sites.js";
import { scanEmits, scanUi } from "../tools/audio/event_sites.mjs";
import { allEvents } from "../src/sim/event_catalog.js";

const content = createContent();
const enemies = content.all("enemy");
const keysOf = (list) => list.map((s) => s.key);

/** 兩位英雄的假房間：h1＝本機（world.hero）、h2＝隊友；e1 是一隻木頭敵人、e2 是一隻甲殼敵人。 */
function room({ coop = true } = {}) {
  const h1 = { id: 1, team: "hero", type: "hero", contentId: "hero.verdedge", x: 0, y: 0 };
  const h2 = { id: 2, team: "hero", type: "hero", contentId: "hero.flinttrail", x: 3, y: 0 };
  const e1 = { id: 10, team: "enemy", contentId: "enemy.bristlefoot", x: 2, y: 1 };
  const e2 = { id: 11, team: "enemy", contentId: "enemy.buttonback", x: -2, y: 1 };
  const heroes = coop ? [h1, h2] : [h1];
  return { hero: h1, heroes, entities: [...heroes, e1, e2], content };
}

const baseTests = {
  "每隻敵人與首領都有肉質；肉質只用定義過的八種"(t) {
    t.ok(enemies.length >= 50, `敵人數 ${enemies.length}`);
    for (const e of enemies) t.ok(ENEMY_MATERIAL[e.id], `${e.id} 沒有分肉質（src/audio/materials.js）`);
    for (const [id, m] of Object.entries(ENEMY_MATERIAL)) t.ok(MATERIALS.includes(m), `${id} 的肉質 ${m}`);
    t.eq(materialOf("enemy.not_a_thing"), "flesh", "沒列到＝肉");
  },

  "事件目錄的每個事件都在對照表（有聲音或刻意安靜）；對照表沒有重複的事件"(t) {
    const known = new Set(EVENT_SOUNDS.map((r) => r.event));
    t.eq(known.size, EVENT_SOUNDS.length, "重複的事件列");
    const missing = allEvents().map((e) => e.name).filter((k) => !known.has(k)); // 目錄 src/sim/event_catalog.js 涵蓋名稱是算出來的事件（反方向在 tests/event_consumers.test.mjs）
    t.eq(missing, [], "新事件要加進 src/audio/event_sounds.js");
    for (const r of EVENT_SOUNDS) t.ok(r.silent || (r.play && r.keys?.length && r.when), `${r.event}：要嘛 silent，要嘛 keys＋when＋play`);
  },

  "src/audio/event_sites.js 沒過期（新增事件、搬檔或改介面音之後跑 node tools/audio/event_sites.mjs）"(t) {
    // 只比「哪個事件／介面音在哪些檔案」，不比行號（改模擬的其他地方不會害這個測試失敗；行號只是給人看的）
    const files = (sites) => Object.fromEntries(Object.entries(sites).sort().map(([k, v]) => [k, [...new Set(v.map((x) => x.split(":")[0]))].sort()]));
    t.eq(files(EVENT_SITES), files(scanEmits()));
    t.eq(files(UI_SITES), files(scanUi()));
    for (const k of Object.keys(UI_SITES)) t.ok(["hover", "click", "open", "close", "equip", "deny", "start", "claim"].includes(k), `介面音 ${k} 沒有對應的音效`);
  },

  "每一列實際播的鍵都在它宣告的 keys 裡（試各種元素、階段、角色、目標）"(t) {
    const world = room();
    const q = makeQuery(world);
    const skillIds = content.all("skill").map((s) => s.id).slice(0, 80);
    const variants = [];
    for (const heroId of [1, 2, undefined]) for (const el of [undefined, "fire", "cold", "light", "dark"]) {
      variants.push({ heroId, element: el, targetId: 10, targetTeam: "enemy", x: 1, y: 1 });
      variants.push({ heroId, element: el, targetId: 1, targetTeam: "hero", crit: true, heavy: true, boss: true, miniBoss: true });
    }
    for (const phase of ["cast", "release", "strike", "buff", "blink", "charge", "start", "end", "windup"]) for (const skillId of skillIds) variants.push({ heroId: 1, phase, skillId, shape: { kind: "circle", r: 3 } });
    for (const skill of ["lunge", "backstep", "frostFan", "inkBolt", "resolve", "x"]) variants.push({ heroId: 1, skill });
    for (const r of EVENT_SOUNDS) {
      if (r.silent) continue;
      for (const v of variants) {
        let out;
        try { out = soundsFor({ kind: r.event, ...v }, q); } catch (err) { t.ok(false, `${r.event} 拋錯：${err.message}`); break; }
        for (const s of out) {
          t.ok(r.keys.includes(s.key), `${r.event} 播了沒宣告的鍵 ${s.key}`);
          t.ok(s.gain > 0 && s.gain <= 1.2 && s.prio >= 0 && s.prio <= 100, `${r.event} 的音量／優先`);
        }
      }
    }
  },

  "沒有房間（world＝null）也不會拋錯"(t) {
    const q = makeQuery(null);
    for (const r of EVENT_SOUNDS) soundsFor({ kind: r.event, heroId: 1, targetId: 10 }, q);
    t.ok(true);
  },

  "受擊依肉質：木頭敵人＝hit_wood、甲殼＝hit_shell、礦石依種類、最後一擊也對；暴擊＝肉質受擊＋重音，不會疊兩個受擊"(t) {
    const q = makeQuery(room());
    t.eq(keysOf(soundsFor({ kind: "hit", heroId: 1, targetId: 10, targetTeam: "enemy" }, q)), ["hit_wood"]);
    t.eq(keysOf(soundsFor({ kind: "hit", heroId: 1, targetId: 11, targetTeam: "enemy", crit: true }, q)), ["hit_shell", "crit_accent"]);
    const crit = keysOf(soundsFor({ kind: "hit", heroId: 1, targetId: 10, targetTeam: "enemy", crit: true, element: "fire", tag: "skill" }, q));
    t.eq(crit.filter((k) => k.startsWith("hit_")).length, 1, "只有一個受擊");
    t.ok(!keysOf(soundsFor({ kind: "hit", heroId: 1, targetId: 10, targetTeam: "enemy" }, q)).some((k) => k === "hit_metal"), "木頭不是金屬聲");
    t.eq(keysOf(soundsFor({ kind: "death", contentId: "enemy.bristlefoot", team: "enemy" }, q)), ["death_wood"]);
    const w = room(); w.entities.push({ id: 20, type: "prop", kind: "dreamStone", team: "enemy", x: 0, y: 2 }, { id: 21, type: "prop", kind: "goldStone", team: "enemy", x: 0, y: 3 });
    const qp = makeQuery(w);
    t.eq(keysOf(soundsFor({ kind: "hit", targetId: 20, targetType: "prop", targetTeam: "enemy" }, qp)), ["hit_crystal"], "夢塵石");
    t.eq(keysOf(soundsFor({ kind: "hit", targetId: 21, targetType: "prop", targetTeam: "enemy" }, qp)), ["hit_stone"], "金礦石");
    const remembered = new Map([[99, "enemy.buttonback"]]);
    t.eq(keysOf(soundsFor({ kind: "hit", targetId: 99, targetTeam: "enemy" }, makeQuery(room(), remembered))), ["hit_shell"], "最後一擊時敵人已經不在 entities：用記住的種類");
    t.eq(keysOf(soundsFor({ kind: "death", contentId: "enemy.riftcrown", team: "enemy", boss: true }, q)), ["boss_death_earth"], "首領倒下依屬性（裂冠＝大地）");
  },

  "多人：自己被打＝受傷警示（高優先、不分左右）；隊友被打＝很小聲；隊友的普攻比自己的小聲"(t) {
    const q = makeQuery(room());
    const self = soundsFor({ kind: "hit", targetId: 1, targetTeam: "hero", sourceId: 10 }, q);
    t.eq(keysOf(self), ["hit_hero"]);
    t.ok(self[0].prio >= 80 && self[0].at === null, "自己的受傷提示不會被擠掉、不分左右");
    const mate = soundsFor({ kind: "hit", targetId: 2, targetTeam: "hero", sourceId: 10 }, q);
    t.ok(!keysOf(mate).includes("hit_hero") && mate.every((s) => s.gain < 0.3), "隊友被打不是自己的受傷聲");
    const mine = soundsFor({ kind: "swing", heroId: 1 }, q)[0], theirs = soundsFor({ kind: "shot", heroId: 2 }, q)[0];
    t.eq([mine.key, theirs.key], ["swing", "shot_rifle"], "依角色換武器聲");
    t.ok(theirs.gain < mine.gain, "隊友的聲音比較小");
    const single = makeQuery(room({ coop: false }));
    t.eq(keysOf(soundsFor({ kind: "hit", targetId: 1, targetTeam: "hero" }, single)), ["hit_hero"], "單人");
  },

  "金幣／夢塵／升級只有自己的才響"(t) {
    const q = makeQuery(room());
    for (const kind of ["gold", "dust", "levelup"]) {
      if (!EVENT_SOUNDS.some((r) => r.event === kind && !r.silent)) continue;
      t.ok(soundsFor({ kind, heroId: 1, amount: 5 }, q).length > 0, `${kind} 自己的有聲音`);
      t.eq(soundsFor({ kind, heroId: 2, amount: 5 }, q).length, 0, `${kind} 隊友的不響`);
    }
  },

  "聲音只在顯示層：模擬與一局流程不 import 任何 src/audio"(t) {
    const files = Object.values(scanEmits()).flat().map((s) => s.split(":")[0]);
    for (const f of new Set(files)) t.ok(!/from\s+["'][^"']*audio\//.test(readFileSync(new URL(`../${f}`, import.meta.url), "utf8")), `${f} import 了聲音`);
  },
};

// ── 首領招式（src/audio/boss_moves.js）與記憶／精華的特效聲（src/audio/fx_sounds.js），2026-12-03 第二批 ──
import { BOSS_THEME, BOSS_MOVES, THEMES, moveOf, createBossWatcher } from "../src/audio/boss_moves.js";
import { recipeFamily, familyOf, essenceForProc, STRIKE_KEY, PROC_KEY } from "../src/audio/fx_sounds.js";

const TYPES = ["melee", "slam", "dash", "beam", "volley", "magic", "void", "summon", "blink", "roar", "grab", "guard", "silent"];

export const bossTests = {
  "每位首領都有屬性；每一招的類型、屬性都是定義過的"(t) {
    for (const e of enemies.filter((x) => x.boss)) t.ok(THEMES.includes(BOSS_THEME[e.id]), `${e.id} 沒有屬性（src/audio/boss_moves.js BOSS_THEME）`);
    for (const [id, moves] of Object.entries(BOSS_MOVES)) for (const [a, spec] of Object.entries(moves)) {
      const [type, theme] = spec.split(":");
      t.ok(TYPES.includes(type), `${id}.${a} 的類型 ${type}`);
      if (theme) t.ok(THEMES.includes(theme), `${id}.${a} 的屬性 ${theme}`);
    }
    t.eq(moveOf("enemy.bristlefoot", "attack"), null, "小怪不算");
    t.eq(moveOf("enemy.polaris", "monsterScream"), { type: "roar", theme: "dark" });
    t.eq(moveOf("enemy.riftcrown", "someNewStomp").type, "slam", "沒列到的招式用名字猜");
  },

  "首領出招：招式開始＝起手聲，蓄勢結束＝出手聲（一招一次）；轉階段不響"(t) {
    const watch = createBossWatcher();
    const boss = { id: 50, boss: true, contentId: "enemy.winterking", x: 0, y: 0, alive: true, action: null };
    const world = { entities: [boss] };
    const keys = () => watch.scan(world).map((s) => s.key);
    t.eq(keys(), []);
    boss.action = { name: "swipe", index: 0, phases: [{ name: "windup" }, { name: "strike" }, { name: "recover" }] };
    t.eq(keys(), ["boss_tell_melee"]);
    t.eq(keys(), [], "同一個階段不重播");
    boss.action.index = 1; t.eq(keys(), ["boss_swing"]);
    boss.action.index = 2; t.eq(keys(), [], "收招不響");
    boss.action = { name: "auraBlade", index: 0, phases: [{ name: "cast" }, { name: "wave" }] };
    t.eq(keys(), ["boss_cast_ice"], "法術：屬性的施法聲");
    boss.action = { name: "roar", index: 0, phases: [{ name: "roar" }] };
    t.eq(keys(), ["boss_roar"]);
    boss.action = { name: "titanDash", index: 0, phases: [{ name: "dash" }] };
    boss.contentId = "enemy.cinder_titan";
    t.eq(keys(), ["boss_dash"], "一開始就出手的招式：直接出手聲");
    boss.action = { name: "phaseChange", index: 0, phases: [{ name: "rise" }] }; boss.contentId = "enemy.duskweaver";
    t.eq(keys(), [], "轉階段由 boss.phase 事件發聲");
    const small = { id: 51, contentId: "enemy.bristlefoot", x: 0, y: 0, action: { name: "attack", index: 0, phases: [{ name: "windup" }] } };
    world.entities.push(small);
    t.eq(keys(), [], "小怪不經過這裡");
  },

  "首領的範圍落下照那一招：近戰＝斬擊落地、大範圍砸地＝震地、法術＝屬性爆炸；首領的預警只輕輕提示；大招依屬性"(t) {
    const boss = { id: 60, boss: true, contentId: "enemy.polaris", x: 0, y: 0, action: { name: "holyAtk", index: 1, phases: [] } };
    const area = { id: 61, type: "area", sourceId: 60, x: 1, y: 1 };
    const w = { hero: { id: 1, x: 0, y: 0 }, heroes: [{ id: 1 }], entities: [{ id: 1, x: 0, y: 0 }, boss, area], content };
    const q = makeQuery(w);
    const hit = (shape) => keysOf(soundsFor({ kind: "area.hit", areaId: 61, team: "enemy", style: "danger", shape }, q));
    t.eq(hit({ kind: "circle", r: 2 }), ["boss_slash_impact"]);
    boss.action.name = "holyRainFire"; t.eq(hit({ kind: "circle", r: 2 }), ["boss_impact_holy"]);
    boss.action.name = "monsterJumpStomp"; t.eq(hit({ kind: "circle", r: 4 }), ["boss_quake"]);
    t.eq(hit({ kind: "circle", r: 1.5 }), ["boss_land"]);
    // 範圍已經不在 entities：用預警記下的出手者
    const memo = { content: new Map(), areaSource: new Map([[99, 60]]) };
    boss.action.name = "holyScatter";
    t.eq(keysOf(soundsFor({ kind: "area.hit", areaId: 99, team: "enemy", shape: { kind: "circle", r: 1 } }, makeQuery(w, memo))), ["boss_impact_holy"]);
    t.eq(keysOf(soundsFor({ kind: "telegraph", areaId: 61, sourceId: 60, team: "enemy", style: "boss" }, q)), ["enemy_warn"], "首領的預警不再疊重大預警");
    t.eq(keysOf(soundsFor({ kind: "boss.ultimate", entityId: 60 }, q)), ["boss_ult_holy"]);
  },

  "記憶的聲音照特效配方：大部分有命中特效的記憶認得出聲音家族；精華觸發認得出種類"(t) {
    const skills = content.all("skill").filter((d) => d.fx?.pfx && Object.keys(d.fx.pfx).some((k) => k.startsWith("strike") && d.fx.pfx[k]?.length)); // 空陣列＝刻意不播命中特效（鐵砧之心），不算
    const known = skills.filter((d) => STRIKE_KEY[recipeFamily(d, "strike")]);
    t.ok(known.length / skills.length > 0.9, `命中特效認得出的比例 ${known.length}/${skills.length}`);
    const lunge = content.get("skill.lunge");
    t.eq(recipeFamily(lunge, "strike"), "slam", "躍刺：落地＋刺擊 → 先配到重落地");
    const procs = content.all("essence").filter((d) => d.fx?.procKind && d.fx?.proc);
    const kp = procs.filter((d) => PROC_KEY[familyOf(d.fx.proc)]);
    t.ok(kp.length / procs.length > 0.8, `精華觸發認得出的比例 ${kp.length}/${procs.length}`);
    if (procs[0]) t.eq(essenceForProc(content, procs[0].fx.procKind), procs[0]);
    const q = makeQuery(room());
    const ev = { kind: "skill.fx", heroId: 1, skillId: "skill.lunge", phase: "strike", shape: { kind: "circle", r: 1 } };
    t.eq(keysOf(soundsFor(ev, q)), ["skill_slam"]);
  },
};

export default { ...baseTests, ...bossTests };
