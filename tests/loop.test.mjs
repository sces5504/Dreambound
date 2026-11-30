// 週目與難度成長（docs/spec/LOOPS.md、src/run/loop.js、src/run/difficulty.js、src/run/loot_scaling.js）：
// 縮放數值照規格 C# 公式另外算一份比對（zi 0..8 × 四種難度）、寂鐘原首領走一般出口 → 第 2 週目（區域索引 4、暮穗林、縮放正確）、
// 困難首領區域、spawnOncePerLoop、舊存檔遷移、掉落等級／品質隨區域成長、森林星座看區域 id。
import { createContent } from "../src/content/index.js";
import { newRun, advanceZone, roomModsFor, rollSkill, rollEssence } from "../src/run/run.js";
import { zoneScaling, difficultyScale } from "../src/run/difficulty.js";
import { planZones, hardBossZonesFor, isHardBossZone, banOncePerLoopMods, startLoop } from "../src/run/loop.js";
import { rollSkillLevel, rollGemQuality, skillLevelRange, gemQualityRange } from "../src/run/loot_scaling.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, createSaveStore, SAVE_KEY } from "../src/run/save.js";
import { createRng, restoreRng } from "../src/sim/rng.js";
import { killEntity } from "../src/sim/combat.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const close = (a, b, eps = 1e-5) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

// ---- 規格公式的獨立實作（DewDifficultySettings.GetScaledZoneIndex、GameManager.Get*MultiplierByScaling、GetMultiplier_Imp） ----
const SPEC_FACTORS = { // catalogs/settings_and_pools.json：healthFactorBeforeLoop／AfterLoop、damageFactorBeforeLoop／AfterLoop
  easy: { hb: 0.65, ha: 1.0, db: 0.7, da: 0.9 },
  normal: { hb: 0.8, ha: 1.0, db: 0.75, da: 0.9 },
  hard: { hb: 1.0, ha: 1.15, db: 0.8875, da: 1.15 },
  nightmare: { hb: 1.0, ha: 1.2, db: 0.95, da: 1.25 },
};
const specIndex = (zi, before, after) => Math.min(zi, 4) * before + Math.max(zi - 4, 0) * after;
function specMult(x, a, b, c, d, ls) {
  const get = (v) => a * v ** 3 + b * v ** 2 + c * v + d;
  return x <= ls ? get(x) : get(ls) + (get(ls + 1) - get(ls)) * (x - ls);
}
const strong = (x) => specMult(x, 0.0566392339721777, 0.209036492019735, 0.407011935005335, 0.999998990190336, 30);
const weak = (x) => specMult(x, -4.10471677947602e-8, 0.481667070394692, 0.19833143379239, 0.999997791915299, 20);
const universal = (x) => specMult(x, 0.000109450559046085, 0.505623339094561, 0.249726671939049, 0.917160073613465, 8);
function specScaling(diff, zi) {
  const f = SPEC_FACTORS[diff], zh = specIndex(zi, f.hb, f.ha), zd = specIndex(zi, f.db, f.da);
  return { hp: weak(zh) + (strong(zh) - weak(zh)) * 0.15, miniBossHp: weak(zh) + (strong(zh) - weak(zh)) * 0.7, bossHp: strong(zh), damage: universal(zd) };
}

/** 從新局用測試控制台走到週目最後一區（寂鐘原）的首領房、打倒首領、站到出口。 */
function toLoopEndBoss(seed = 6, difficulty = "normal") {
  const s = createSession({ content, storage: createMemoryStorage() });
  s.newRun({ seed, heroId: "hero.verdedge", difficulty });
  while (content.get(s.run.zoneId).params.tier !== 3) if (!s.dev({ type: "zone" }).ok) throw new Error("走不到 tier 3");
  s.dev({ type: "boss" });
  const w = s.world;
  const goal = w.room.sections?.find((x) => x.combat)?.goal ?? w.room.heroSpawn;
  w.hero.x = goal.x; w.hero.y = goal.y;
  for (let i = 0; i < 60 * 60 && !w.flags.exitOpen; i++) { const b = w.entities.find((e) => e.alive && e.boss); if (b && !b.spawning) killEntity(w, b, w.hero); w.hero.hp = w.hero.maxHp; s.step(idle()); }
  w.flags.altarReady = false; // 原版首領房的出口和首領靈魂祭壇都在場地中心：這裡略過祭壇
  w.hero.x = w.room.exitAt.x; w.hero.y = w.room.exitAt.y;
  return s;
}

export default {
  "縮放：zi 0..8 × 四種難度＝規格公式（zi ≤ 4 只有 before 段，zi ≥ 5 加 after 段）"(t) {
    for (const diff of Object.keys(SPEC_FACTORS)) {
      for (let zi = 0; zi <= 8; zi++) {
        const a = zoneScaling(diff, zi), b = specScaling(diff, zi);
        for (const k of ["hp", "miniBossHp", "bossHp", "damage"]) t.ok(close(a[k], b[k]), `${diff} zi=${zi} ${k}: ${a[k]} vs 規格 ${b[k]}`);
      }
      t.ok(zoneScaling(diff, 5).hp > zoneScaling(diff, 4).hp && zoneScaling(diff, 8).damage > zoneScaling(diff, 5).damage, `${diff}：第 2 週目繼續成長`);
    }
    // 割線外插（Universal linearStart 8）：夢魘 zi 8 的傷害索引 = 4×0.95 + 4×1.25 = 8.8 > 8
    t.ok(close(zoneScaling("nightmare", 8).damage, universal(8) + (universal(9) - universal(8)) * 0.8), "超過 linearStart 用 Get(ls+1)−Get(ls)");
    // 幾個好記的點
    t.ok(close(zoneScaling("normal", 4).hp, 6.5267), "普通 zi 4 一般怪生命 ×6.53");
    t.ok(close(zoneScaling("normal", 5).hp, specScaling("normal", 5).hp) && specIndex(5, 0.8, 1) === 4.2, "普通 zi 5 的生命索引 4.2");
  },

  "寂鐘原首領 → 一般出口按兩次 F → 第 2 週目：區域索引 4、暮穗林、重抽路線、縮放照 zi 4"(t) {
    const s = toLoopEndBoss(6);
    t.eq([s.run.zoneIndex, s.run.loopIndex], [3, 0]);
    t.ok(s.loopExit(), "出口通往下一週目");
    s.step(idle({ interact: true })); s.step(idle());
    t.eq(s.view, "room", "第一次 F 只要求確認");
    s.step(idle({ interact: true })); s.step(idle());
    const run = s.run;
    t.eq([s.view, run.loopIndex, run.zoneIndex, run.zoneId, run.currentNode], ["map", 1, 4, "zone.duskhusk", 0]);
    t.eq(run.zonePlan, planZones(content, run.seed, 1), "第 2 週目的路線（每週目重抽）");
    t.eq(run.zonePlan.map((z) => content.get(z).params.tier), [0, 1, 2, 3]);
    t.eq(run.result, null, "沒有結算");
    // 進一個戰鬥房：怪物縮放＝zi 4（森林在第 1 週目是 zi 0）
    const node = run.map.nodes[0].edges.map((i) => run.map.nodes[i]).find((n) => n.type === "combat");
    s.chooseNode(node.index);
    const enc = s.world.encounter, want = difficultyScale("normal", 4, content.get("zone.duskhusk"));
    if (!(node.mods ?? []).length) t.ok(close(enc.scale.hp, want.hp) && close(enc.scale.damage, want.damage), `生命倍率 ${enc.scale.hp}`);
    else t.ok(enc.scale.hp >= want.hp, "有修飾器：至少是 zi 4 的倍率");
    t.ok(close(want.hp, specScaling("normal", 4).hp) && close(want.damage, specScaling("normal", 4).damage), "zi 4 照規格");
    t.eq(enc.zoneIndex, 4);
  },

  "第 2 週目繼續走：zi 5 的區域用 after 段；存檔／讀檔保留週目"(t) {
    const s = toLoopEndBoss(11);
    s.step(idle({ interact: true })); s.step(idle()); s.step(idle({ interact: true })); s.step(idle());
    t.eq(s.run.loopIndex, 1);
    t.ok(advanceZone(content, s.run), "進下一區");
    t.eq([s.run.zoneIndex, content.get(s.run.zoneId).params.tier], [5, 1]);
    const sc = difficultyScale("normal", 5, content.get(s.run.zoneId));
    t.ok(close(sc.hp, specScaling("normal", 5).hp) && close(sc.bossHp, specScaling("normal", 5).bossHp / specScaling("normal", 5).hp), "zi 5 縮放");
    const storage = createMemoryStorage(), store = createSaveStore(storage);
    store.save(s.run);
    const back = createSaveStore(storage).load(content);
    t.ok(back.ok, back.error);
    t.eq([back.run.loopIndex, back.run.zoneIndex], [1, 5]);
  },

  "結算記錄週目：第 2 週目倒下 → result.loopIndex 1"(t) {
    const s = toLoopEndBoss(6);
    s.step(idle({ interact: true })); s.step(idle()); s.step(idle({ interact: true })); s.step(idle());
    const node = s.run.map.nodes[0].edges[0];
    s.chooseNode(node);
    s.world.flags.heroDead = true; // 直接當作倒下（session 等 4 秒後結算，規格「失敗與結局」）
    for (let i = 0; i < 60 * 5 && s.view !== "results"; i++) s.step(idle());
    t.eq(s.view, "results");
    t.eq([s.run.result.outcome, s.run.result.loopIndex, s.run.result.zoneIndex], ["defeat", 1, 4]);
  },

  "困難首領區域（規格 hardVariantBossZones）：普通 0、困難 1、夢魘 2；第 2 週目在 4..7 重選"(t) {
    t.eq(hardBossZonesFor(5, "normal", 0, -1), []);
    t.eq(hardBossZonesFor(5, "easy", 0, -1), []);
    const h = hardBossZonesFor(5, "hard", 0, -1), n = hardBossZonesFor(5, "nightmare", 0, -1);
    t.eq([h.length, n.length], [1, 2]);
    t.ok([...h, ...n].every((z) => z >= 0 && z <= 3), `${h} ${n}`);
    const run = newRun(content, { seed: 5, heroId: "hero.verdedge", difficulty: "nightmare" });
    t.eq(run.hardBossZones, n);
    t.eq(isHardBossZone(run), n.includes(0));
    run.zoneIndex = 3; startLoop(content, run);
    t.eq(run.loopIndex, 1);
    t.ok(run.hardBossZones.length === 2 && run.hardBossZones.every((z) => z >= 4 && z <= 7), `${run.hardBossZones}`);
    // 遭遇的 scale.hardBoss 跟著區域走
    t.eq(difficultyScale("nightmare", 0, null, { hardBoss: false }).hardBoss, false);
    t.eq(difficultyScale("hard", 0).hardBoss, true, "沒有週目資料（圖鑑、舊測試）照舊");
  },

  "spawnOncePerLoop（迷憶石）：進過那個房間 → 本週目之後的區域不再放；下一週目清空"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    const id = "roommod.stray_memory", type = content.get(id).record.type;
    t.eq(content.get(id).record.spawnOncePerLoop, 1);
    banOncePerLoopMods(content, run, { mods: [id, "roommod.gold_everywhere"] });
    t.eq(run.loopBannedMods, [type], "只禁 spawnOncePerLoop 的");
    const zone = run.zonePlan[1];
    t.ok(roomModsFor(content, zone, 1).some((m) => m.id === id), "沒禁用時可以出現");
    t.ok(!roomModsFor(content, zone, 1, run.loopBannedMods).some((m) => m.id === id), "禁用後不出現");
    run.zoneIndex = 3; startLoop(content, run);
    t.eq(run.loopBannedMods, []);
  },

  "舊存檔（schema 2，沒有週目）讀得進來：loopIndex 0、補選困難首領區域"(t) {
    const run = newRun(content, { seed: 9, heroId: "hero.verdedge", difficulty: "hard" });
    delete run.loopIndex; delete run.hardBossZones;
    const storage = createMemoryStorage({ [SAVE_KEY]: JSON.stringify({ schemaVersion: 2, contentVersion: 1, saveIndex: 1, run }) });
    const r = createSaveStore(storage).load(content);
    t.ok(r.ok, r.error);
    t.eq([r.run.loopIndex, r.run.hardBossZones], [0, hardBossZonesFor(9, "hard", 0, -1)]);
  },

  "掉落成長（規格 LootManager）：區域 0 記憶等級 1、精華照舊範圍；區域越後面越高，週目後繼續加"(t) {
    t.eq(skillLevelRange("common", 0), [1, 1]);
    t.eq(skillLevelRange("legendary", 4).map((v) => +v.toFixed(3)), [5, 9.8]);
    t.eq(gemQualityRange("rare", 0), [35, 45]);
    t.eq(gemQualityRange("epic", 8), [122, 305]);
    const rng = createRng(7);
    for (let i = 0; i < 200; i++) {
      t.eq(rollSkillLevel(rng, "epic", 0), 1);
      const lv = rollSkillLevel(rng, "common", 4);
      t.ok(lv >= 5 && lv <= 7, `common zi 4 等級 ${lv}`);
      const q = rollGemQuality(rng, "legendary", 5);
      t.ok(q >= 120 && q <= 280 && q % 10 === 0, `legendary zi 5 品質 ${q}`);
      const c = rollGemQuality(rng, "common", 0);
      t.ok(c === 30 || c === 20, `常見精華 25–30 → 30（剛好 25 時 RoundToInt(2.5)＝2 → 20，規格同樣）：${c}`);
    }
    const run = newRun(content, { seed: 4, heroId: "hero.verdedge" });
    const loot = restoreRng(run.rng.loot);
    t.eq(rollSkill(content, run, loot).level, 1, "第一區的記憶 1 級");
    run.zoneIndex = 6;
    const sk = rollSkill(content, run, loot), [lo, hi] = skillLevelRange(content.get(sk.id).rarity ?? "common", 6);
    t.ok(sk.level >= Math.round(lo) && sk.level <= Math.round(hi), `zi 6 記憶 ${sk.level}（${lo}–${hi}）`);
    const g = rollEssence(content, run, loot), [glo, ghi] = gemQualityRange(content.get(g.id).rarity, 6);
    t.ok(g.quality >= Math.floor(glo / 10) * 10 && g.quality <= Math.ceil(ghi / 10) * 10, `zi 6 精華品質 ${g.quality}`);
  },

  "森林星座看區域本身（規格比對 Zone_Forest）：第 2 週目回到暮穗林（zi 4）也有效"(t) {
    const stars = [{ id: "star.nac_forest_start", level: 1 }];
    const run = newRun(content, { seed: 2, heroId: "hero.mosswhisper", stars });
    t.eq(run.stars.length, 1, "星座裝得上");
    const dust0 = run.dust;
    t.ok(dust0 >= 100, `開局在暮穗林拿到夢塵（${dust0}）`);
    while (run.loopIndex === 0) advanceZone(content, run);
    t.eq([run.zoneId, run.zoneIndex], ["zone.duskhusk", 4]);
    t.ok(run.dust >= dust0 + 100, `第 2 週目回到暮穗林又拿到（${run.dust}）`);
  },
};
