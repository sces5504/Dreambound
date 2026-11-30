// 難度與經濟的規格對照（docs/GAME_AUDIT.md S2 S3 S5 S6 S7 S15 S17 B4 B5 B7）：
//   拆解夢塵／價值的角色專屬與獨特倍率、首領之魂金幣夢塵與專屬掉落、擊殺金幣經濟倍率、難度表的治療／急速／護甲／人口、
//   全倒 4 秒後結算、戰鬥中不寫續玩存檔、結算房間數跨區累計、熟練度沒有小頭目項、伏擊召喚陣說明顯示縮放後生命。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, SAVE_KEY } from "../src/run/save.js";
import { newRun, useShrine, dustValue, itemValue, advanceZone, onHeroDied, heroSetupOf, roomSetup, enterNode } from "../src/run/run.js";
import { DIFFICULTIES, difficultyScale, cooldownMultByHaste } from "../src/run/difficulty.js";
import { skillLevelRange, gemQualityRange } from "../src/run/loot_scaling.js";
import { runMastery } from "../src/run/mastery.js";
import { createWorld } from "../src/sim/world.js";
import { createEnemy, setCooldown } from "../src/sim/enemies/common.js";
import { turnPopulation, generateEncounter } from "../src/run/encounters.js";
import { populationCap } from "../src/sim/encounter.js";
import { onEnemyKilled } from "../src/sim/progression.js";
import { heal } from "../src/sim/combat.js";
import { describe } from "../src/ui/describe.js";
import { t as tr } from "../src/content/locale.js";

const content = createContent();
const idle = (extra = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra });
const firstOf = (pred) => content.all("skill").find(pred) ?? content.all("essence").find(pred);

/** 只有英雄的房間（沒有遭遇）。 */
function arena(run, zoneIndex = 0) {
  return createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat",
    encounter: { kind: "none", scale: difficultyScale(run.difficulty, zoneIndex), zoneIndex },
    heroSetup: heroSetupOf(run, null),
  });
}

/** 走到第一個相鄰的戰鬥房。 */
function enterCombat(s) {
  const start = s.run.map.nodes[s.run.currentNode];
  s.chooseNode(start.edges.find((i) => s.run.map.nodes[i].type === "combat") ?? start.edges[0]);
}

export default {
  "S18：人口回合曲線從 70% 開始（使用者調整；規格 50%），每間 +8%，第 5 間起滿；同時在場上限 4.5／區段 3.75 × 環境等級 × 難度"(t) {
    t.eq([1, 2, 3, 4, 5, 9].map((n) => Math.round(turnPopulation(n) * 100)), [70, 78, 86, 94, 100, 100]);
    t.eq(turnPopulation(null), 1, "沒給回合＝不打折");
    const zone = content.get("zone.duskhusk");
    const cost = (e) => e.waves.reduce((s, w) => s + w.enemies.reduce((a, x) => a + content.get(x.id).params.cost, 0), 0);
    let first = 0, full = 0;
    for (let seed = 1; seed <= 40; seed++) {
      first += cost(generateEncounter(content, zone, { nodeType: "combat", roomSeed: seed, turnIndex: 1 }));
      full += cost(generateEncounter(content, zone, { nodeType: "combat", roomSeed: seed, turnIndex: 6 }));
    }
    t.ok(first < full * 0.85, `第 1 間的總人口比較少（${first.toFixed(1)} vs ${full.toFixed(1)}）`);
    const fake = (sections, zi, maxPop) => ({ room: { sections }, encounter: { zoneIndex: zi, scale: { maxPopulation: maxPop } } });
    t.eq(populationCap(fake(null, 0, 1)), 4.5);
    t.eq(Math.round(populationCap(fake([{}], 0, 1)) * 100) / 100, 3.75);
    t.eq(Math.round(populationCap(fake(null, 10, 1.2)) * 1000) / 1000, Math.round(4.5 * 1.15 * 1.2 * 1000) / 1000, "環境等級最多 ×1.15、夢魘 ×1.2");
  },

  "S2：角色專屬記憶拆解 ×1.25、獨特 ×2；價值照規格 160／225（精華獨特 200）"(t) {
    const charSkill = content.all("skill").find((d) => d.slot === "q");
    const uniqueSkill = content.all("skill").find((d) => d.rarity === "unique");
    const uniqueGem = content.all("essence").find((d) => d.rarity === "unique");
    t.eq(dustValue(content, { kind: "skill", id: charSkill.id, level: 1 }), Math.round(31.5 * 1.25), "角色專屬 (30+1.5)×1.25");
    t.eq(dustValue(content, { kind: "skill", id: uniqueSkill.id, level: 1 }), Math.round(31.5 * 2), "獨特記憶 ×2");
    t.eq(dustValue(content, { kind: "essence", id: uniqueGem.id, quality: 100 }), Math.round((30 + 7) * 2), "獨特精華 ×2");
    t.eq(itemValue(content, { kind: "skill", id: charSkill.id, level: 1 }), 160, "角色專屬記憶 160");
    t.eq(itemValue(content, { kind: "skill", id: uniqueSkill.id, level: 1 }), 225, "獨特記憶 225");
    t.eq(itemValue(content, { kind: "essence", id: uniqueGem.id, quality: 30 }), 200, "獨特精華 200（品質 30）");
  },

  "S3：首領之魂金幣 Range(20+20z, 30+20z)、夢塵 Range(30+15z, 40+15z) 隨機取整；專屬掉落用區域的等級／品質"(t) {
    const unique = content.all("skill").find((d) => d.rarity === "unique");
    const gem = content.all("essence").find((d) => d.rarity === "unique");
    for (const z of [0, 2, 5]) {
      for (let seed = 1; seed <= 12; seed++) {
        const run = newRun(content, { seed, heroId: "hero.verdedge" });
        run.zoneIndex = z;
        run.equipment.gems.q = [null, null, null];
        const drop = seed % 2 ? { id: unique.id, chance: 1 } : { id: gem.id, chance: 1, quality: 100 };
        run.shrines[run.currentNode] = { type: "bossSoul", x: 10, y: 10, used: false, bossDrop: drop };
        const g0 = run.gold, d0 = run.dust;
        const r = useShrine(content, run, run.currentNode);
        t.ok(r.ok && r.bossSoul, "用掉首領之魂");
        t.ok(r.gold >= 20 + 20 * z && r.gold <= 30 + 20 * z && Number.isInteger(r.gold), `金幣 ${r.gold}（區域 ${z}）`);
        t.ok(r.dust >= 30 + 15 * z && r.dust <= 40 + 15 * z && Number.isInteger(r.dust), `夢塵 ${r.dust}（區域 ${z}）`);
        t.eq([run.gold - g0, run.dust - d0], [r.gold, r.dust]);
        if (r.item.kind === "skill") {
          const [a, b] = skillLevelRange("unique", z);
          t.ok(r.item.level >= Math.round(a) && r.item.level <= Math.round(b), `專屬記憶等級 ${r.item.level} 在 ${a}–${b}`);
        } else {
          const [a, b] = gemQualityRange("unique", z);
          t.ok(r.item.quality >= Math.floor(a / 10) * 10 && r.item.quality <= Math.ceil(b / 10) * 10, `專屬精華品質 ${r.item.quality} 在 ${a}–${b}（不再固定 100）`);
        }
      }
    }
  },

  "S5：擊殺金幣多乘全域經濟倍率 1+0.15×區域"(t) {
    const run = newRun(content, { seed: 1, heroId: "hero.verdedge" });
    for (const z of [0, 3]) {
      const w = arena(run, z);
      const e = createEnemy(w, "enemy.buttonback", w.hero.x + 3, w.hero.y, { miniBoss: true, mirage: false });
      onEnemyKilled(w, e);
      const k = 30 * (1 + 0.4 * z) * (1 + 0.15 * z); // 小頭目 killGold 30
      t.ok(w.stats.goldGained >= Math.floor(k * 0.9) && w.stats.goldGained <= Math.ceil(k * 1.1), `區域 ${z}：${w.stats.goldGained} 在 ${k * 0.9}–${k * 1.1}`);
    }
  },

  "S6：難度表（夢魘治療 ×0.55、急速 −10/0/10/25、夢魘小頭目／首領護甲 +25、人口 1/1/1.1/1.2、分數倍率）"(t) {
    t.eq(["easy", "normal", "hard", "nightmare"].map((d) => DIFFICULTIES[d].abilityHaste), [-10, 0, 10, 25]);
    t.eq(["easy", "normal", "hard", "nightmare"].map((d) => DIFFICULTIES[d].maxPopulation), [1, 1, 1.1, 1.2]);
    t.eq(["easy", "normal", "hard", "nightmare"].map((d) => DIFFICULTIES[d].score), [1, 1.5, 2, 4]);
    t.eq(cooldownMultByHaste(-10), 1, "負急速被 Lerp 夾住：冷卻不變長");
    t.eq(difficultyScale("normal").cooldownMult, 1);
    t.ok(Math.abs(difficultyScale("nightmare").cooldownMult - 1 / 1.25) < 1e-9, "夢魘冷卻 ×0.8");
    // 敵人：護甲與冷卻
    const run = newRun(content, { seed: 1, heroId: "hero.verdedge", difficulty: "nightmare" });
    const w = arena(run);
    const scale = difficultyScale("nightmare");
    const boss = createEnemy(w, "enemy.riftcrown", 10, 10, { scale, mirage: false });
    const mini = createEnemy(w, "enemy.buttonback", 12, 10, { scale, miniBoss: true, mirage: false });
    const normal = createEnemy(w, "enemy.buttonback", 14, 10, { scale, mirage: false });
    t.eq([boss.armor, mini.armor, normal.armor], [25, 25, 0], "首領、小頭目護甲 25，一般怪 0");
    setCooldown(w, normal, "x", 10);
    t.eq(normal.cooldowns.x - w.enemyClock, Math.round(600 * 0.8), "10 秒冷卻 → 8 秒");
    const easyMini = createEnemy(w, "enemy.buttonback", 16, 10, { scale: difficultyScale("easy"), miniBoss: true, mirage: false });
    t.eq(easyMini.armor, 0, "簡單沒有護甲加成");
    // 英雄受治療：夢魘 ×0.55
    const gained = (difficulty) => {
      const r = newRun(content, { seed: 1, heroId: "hero.verdedge", difficulty });
      const ww = arena(r);
      ww.hero.hp = 1;
      return heal(ww, ww.hero, 100);
    };
    t.ok(Math.abs(gained("nightmare") / gained("normal") - 0.55) < 1e-9, "夢魘治療 ×0.55");
    t.eq(gained("hard"), gained("normal"), "困難不減治療");
    // 遭遇的 scale 帶著難度欄位（roomSetup → createEnemy）
    const nr = newRun(content, { seed: 4, heroId: "hero.verdedge", difficulty: "nightmare" });
    const idx = nr.map.nodes[0].edges.find((i) => nr.map.nodes[i].type === "combat");
    enterNode(content, nr, idx);
    const setup = roomSetup(content, nr);
    t.eq([setup.encounter.scale.bossArmor, setup.encounter.scale.miniBossArmor, setup.encounter.scale.maxPopulation], [25, 25, 1.2]);
    t.eq(setup.heroSetup.healRaw, 0.55);
  },

  "S7／B6：夢魘有說明文字，難度說明照實際數值（困難／夢魘每輪強化首領區數）"(t) {
    for (const d of ["easy", "normal", "hard", "nightmare"]) t.ok(tr("ui.difficulty." + d) !== "ui.difficulty." + d, `ui.difficulty.${d}`);
    t.ok(tr("ui.difficulty.hard").includes("{zones}") && tr("ui.difficulty.nightmare").includes("{zones}"), "強化首領區數由 hardBossZones 填入");
    t.eq([DIFFICULTIES.hard.hardBossZones, DIFFICULTIES.nightmare.hardBossZones], [1, 2]);
  },

  "S15：全倒後 4 秒才進結算"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    enterCombat(s);
    s.world.flags.heroDead = true;
    for (let i = 0; i < 60 * 3.5; i++) s.step(idle());
    t.eq(s.view, "room", "3.5 秒時還在房間");
    for (let i = 0; i < 60 && s.view !== "results"; i++) s.step(idle());
    t.eq(s.view, "results", "4 秒後結算");
  },

  "S17：戰鬥中（未清房）的編輯不寫續玩存檔；重新整理回到進房存檔；清房時連同編輯一起存"(t) {
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    enterCombat(s);
    for (let i = 0; i < 30; i++) s.step(idle());
    t.ok(!s.world.flags.cleared, "還沒清房");
    const entrySave = storage.getItem(SAVE_KEY);
    const [q0, r0] = [s.run.equipment.slots.q.id, s.run.equipment.slots.r.id];
    t.ok(s.edit({ type: "swapSkills", a: "q", b: "r" }).ok, "戰鬥中可以編輯");
    t.eq(s.world.hero.skills.q.id, r0, "英雄立刻換好");
    t.eq(storage.getItem(SAVE_KEY), entrySave, "存檔沒變（不寫戰鬥中的狀態）");
    const again = createSession({ content, storage });
    t.ok(again.continueRun().ok);
    t.eq([again.run.equipment.slots.q.id, again.run.equipment.slots.r.id], [q0, r0], "重新整理＝進房時的配裝，整間房重打");
    t.ok(!again.world.flags.cleared, "遭遇重來");
    t.ok(s.dev({ type: "clear" }).ok);
    for (let i = 0; i < 300 && !s.run.cleared.includes(s.run.currentNode); i++) s.step(idle());
    const saved = JSON.parse(storage.getItem(SAVE_KEY)).run;
    t.eq([saved.equipment.slots.q.id, saved.equipment.slots.r.id], [r0, q0], "清房時存進戰鬥中的編輯");
    // 清房後的提交照常立刻存
    t.ok(s.edit({ type: "swapSkills", a: "q", b: "r" }).ok);
    t.eq(JSON.parse(storage.getItem(SAVE_KEY)).run.equipment.slots.q.id, q0);
  },

  "B4：結算的「通過房間」跨區累計"(t) {
    const run = newRun(content, { seed: 16, heroId: "hero.verdedge" });
    run.cleared = [0, 3, 5, 7];
    t.ok(advanceZone(content, run));
    run.cleared = [0, 2];
    onHeroDied(content, run, null);
    t.eq(run.result.roomsCleared, 4, "第一區 3 間＋第二區 1 間");
    t.eq(run.result.scoreMultiplier, 1.5, "普通的分數倍率（規格 scoreMultiplier）");
  },

  "B5：熟練度沒有小頭目擊殺項（使用者：不用記錄）"(t) {
    t.eq(runMastery({ combatSeconds: 10, bossKills: 1, miniBossKills: 20 }), runMastery({ combatSeconds: 10, bossKills: 1 }));
  },

  "B7：伏擊說明顯示縮放後的召喚陣生命（地圖有區域）；圖鑑顯示基礎值＋隨區域成長"(t) {
    const def = content.get("roommod.ambush");
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 3, heroId: "hero.verdedge" });
    advanceZone(content, s.run); advanceZone(content, s.run);
    const idx = s.run.map.nodes[0].edges.find((i) => s.run.map.nodes[i].type === "combat");
    s.run.map.nodes[idx].mods = ["roommod.ambush"];
    s.chooseNode(idx);
    const hp = s.world.ambush.spawner.maxHp;
    const zoneHp = difficultyScale(s.run.difficulty, s.run.zoneIndex, content.get(s.run.zoneId)).hp;
    t.ok(hp > 1500, `區域 ${s.run.zoneIndex} 的召喚陣生命 ${hp}`);
    t.ok(describe(content, def, { zoneHp }).includes(`>${hp}<`), "地圖說明＝實際生命");
    const codex = describe(content, def);
    t.ok(codex.includes(">1500<") && codex.includes(tr("ui.desc.zoneScaled")), "圖鑑：1500（隨區域成長）");
  },
};
