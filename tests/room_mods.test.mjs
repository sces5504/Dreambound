// 房間修飾器（規格 world_modifier_inventory.json＋RoomMod_*.cs）：放置、敵人加成、獎勵、道具互動。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, dropRemovedContent } from "../src/run/save.js";
import { dropMiniBossReward } from "../src/run/run.js";
import { SPAWN_KINDS } from "../src/run/dev_tools.js";
import { rollStones } from "../src/run/room_stones.js";
import { ZONE_STONES } from "../src/content/room_stones.js";
import { createRng } from "../src/sim/rng.js";
import { newRun, onRoomCleared, useShrine, upgradeItem, upgradeCost, advanceZone, wellRefund, unequip, pickUp, dustValue, dismantleEquipped } from "../src/run/run.js";
import { useRoomProp, useEditShrine, onArrive, progressCurses, editShrineCost, EDIT_CONTEXT } from "../src/run/room_props.js";
import { generateEncounter } from "../src/run/encounters.js";
import { autopilot } from "../src/bot/autopilot.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { cooldownMultiplier } from "../src/sim/skills/skill_common.js";
import { applyRunEffects } from "../src/sim/batches/roommods_more.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

export default {
  "放置照規格：同種子結果固定；只放在戰鬥節點；升級之井、指引祭壇常見"(t) {
    let wells = 0, guid = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const a = newRun(content, { seed, heroId: "hero.verdedge" }), b = newRun(content, { seed, heroId: "hero.verdedge" });
      t.eq(a.map.nodes.map((n) => n.mods), b.map.nodes.map((n) => n.mods), "同種子同結果");
      for (const n of a.map.nodes) {
        if (n.mods.length) t.eq(n.type, "combat", "只在戰鬥節點");
        wells += n.mods.includes("roommod.spawn_well"); guid += n.mods.includes("roommod.spawn_guidance");
      }
    }
    t.ok(wells >= 20 && guid >= 20, `10 張地圖：井 ${wells}、指引 ${guid}（規格 0.2×候選數）`);
  },

  "艱難戰鬥：敵人生命 +50%、強度 +60%；必出高稀有度祭壇，記憶 +1 級"(t) {
    const run = newRun(content, { seed: 1, heroId: "hero.verdedge" });
    const node = run.map.nodes.find((n) => n.mods.includes("roommod.harder_fight"));
    t.ok(node, "有艱難戰鬥節點");
    run.phase = "room"; run.currentNode = node.index; node.roomId = "room.grove_crossing";
    run.roomEntry = { nodeIndex: node.index, roomSeed: 99, hp: 250 };
    onRoomCleared(content, run, { heroHp: 250 }, { x: 10, y: 10 });
    const shrine = run.shrines[node.index];
    t.ok(shrine?.high && shrine.bonusLevel === 1, "高稀有度祭壇");
    const r = useShrine(content, run, node.index);
    if (r.item.kind === "skill") t.eq(r.item.level, 2); else t.ok(r.item.quality >= 85, "精華品質加成");
  },

  "遍地黃金：金礦石打 3 下碎掉得 10 金幣（清房寫回）"(t) {
    const w = createWorld({
      content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } },
      heroSetup: { heroId: "hero.verdedge", equipment: newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment, hp: null },
      mods: ["roommod.gold_everywhere"], props: [{ kind: "goldStone", x: 20, y: 14, hits: 3, gold: 10, used: false }],
    });
    const stone = w.entities.find((e) => e.type === "prop");
    for (let i = 0; i < 3; i++) dealDamage(w, { source: w.hero, target: stone, base: 999, type: "physical" });
    t.ok(!stone.alive, "碎了");
    t.eq(w.stats.goldGained, 10);
    t.eq(w.flags.propsBroken, [0]);
    void stepWorld; void idle;
  },

  "指引祭壇付 30 金幣回復 50%；升級之井花夢塵升級"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 1, heroId: "hero.verdedge" });
    const run = s.run;
    const node = run.map.nodes.find((n) => n.mods.includes("roommod.spawn_guidance") && run.map.nodes[0].edges.includes(n.index)) ?? run.map.nodes.find((n) => n.mods.includes("roommod.spawn_guidance"));
    run.currentNode = node.edges[0];
    s.chooseNode(node.index);
    run.gold = 100;
    const guide = run.roomProps[node.index].find((p) => p.kind === "guidance");
    s.world.hero.hp = 50;
    s.world.hero.x = guide.x; s.world.hero.y = guide.y + 0.5;
    s.step(idle({ interact: true }));
    t.eq(run.gold, 70);
    t.eq(Math.round(s.world.hero.hp), 50, "回復圈 1 秒後才炸開");
    for (let i = 0; i < 70; i++) s.step(idle());
    t.eq(Math.round(s.world.hero.hp), 50 + 125);
    run.dust = 100;
    const before = run.equipment.slots.q.level;
    const cost = upgradeCost(content, { kind: "skill", ...run.equipment.slots.q });
    t.ok(upgradeItem(content, run, { kind: "skill", slot: "q" }).ok);
    t.eq([run.equipment.slots.q.level, run.dust], [before + 1, 100 - cost]);
  },

  "升級之井投入的夢塵：拆解時多退一半（卸下再撿回、精華合併都保留紀錄）"(t) {
    const run = newRun(content, { seed: 3, heroId: "hero.verdedge" });
    run.phase = "room"; run.dust = 1000;
    const c1 = upgradeCost(content, { kind: "skill", ...run.equipment.slots.q });
    upgradeItem(content, run, { kind: "skill", slot: "q" });
    const c2 = upgradeCost(content, { kind: "skill", ...run.equipment.slots.q });
    upgradeItem(content, run, { kind: "skill", slot: "q" });
    t.eq(run.equipment.slots.q.wellDust, c1 + c2, "記下投入");
    t.eq(wellRefund(run.equipment.slots.q), Math.floor((c1 + c2) / 2));
    // 卸下 → 撿回 → 拆解
    unequip(run, { kind: "skill", slot: "q" }, { x: 10, y: 10 });
    const ground = run.items[run.currentNode].find((i) => i.kind === "skill");
    t.eq(ground.wellDust, c1 + c2, "掉到地上還在");
    pickUp(content, run, ground.uid, { x: ground.x, y: ground.y });
    t.eq(run.equipment.slots.q.wellDust, c1 + c2, "撿回槽裡還在");
    const base = dustValue(content, { kind: "skill", ...run.equipment.slots.q });
    const dust0 = run.dust;
    const r = dismantleEquipped(content, run, { kind: "skill", slot: "q" });
    t.eq(r.refund, Math.floor((c1 + c2) / 2));
    t.eq(run.dust - dust0, base + r.refund, "一般拆解夢塵＋一半投入");
  },

  "預設礦石：照規格機率（金礦 35% 1–3、夢塵石 75% 1–2；寂鐘原固定）；進戰鬥房就有、打碎給夢塵並記為用過"(t) {
    let gold = 0, dust = 0, n = 4000;
    for (let i = 0; i < n; i++) { const k = rollStones(ZONE_STONES["zone.duskhusk"], createRng(i + 1)); gold += k.includes("goldStone"); dust += k.includes("dreamStone"); }
    t.ok(Math.abs(gold / n - 0.35) < 0.03 && Math.abs(dust / n - 0.75) < 0.03, `金礦 ${gold / n}、夢塵石 ${dust / n}`);
    const despair = rollStones(ZONE_STONES["zone.hushbell"], createRng(3));
    t.ok(despair.filter((k) => k === "goldStone").length === 2 && despair.filter((k) => k === "dreamStone").length >= 2, "寂鐘原固定 2–3 夢塵石＋2 金礦");
    // 實際進房：找一個有夢塵石的戰鬥房，打碎它
    for (let seed = 1; seed < 40; seed++) {
      const s = createSession({ content, storage: createMemoryStorage() });
      s.newRun({ seed, heroId: "hero.verdedge" });
      const first = s.run.map.nodes[s.run.currentNode].edges.find((e) => s.run.map.nodes[e].type === "combat");
      if (first === undefined) continue;
      s.chooseNode(first);
      const stone = s.world.entities.find((e) => e.alive && e.type === "prop" && e.kind === "dreamStone");
      if (!stone) continue;
      t.eq(stone.maxHp, 3, "夢塵石打 3 下");
      const dust0 = s.world.stats.dustGained ?? 0;
      for (let i = 0; i < 3; i++) { dealDamage(s.world, { source: s.world.hero, target: stone, base: 999, type: "physical" }); stone.invulnUntil = 0; s.step(idle()); }
      t.ok(!stone.alive, "打碎");
      t.eq((s.world.stats.dustGained ?? 0) - dust0, 16, "區域 0：16 夢塵");
      t.ok(s.world.flags.propsBroken.includes(stone.propIndex), "記為打碎");
      return;
    }
    t.ok(false, "40 個種子都沒有夢塵石");
  },

  "小頭目倒下：掉混沌漩渦（3 個選項珠，同一組），不是精華"(t) {
    const run = newRun(content, { seed: 4, heroId: "hero.verdedge" });
    run.phase = "room"; run.currentNode = run.map.nodes.find((n) => n.type === "combat").index; run.roomProps = {};
    const r = dropMiniBossReward(content, run, 10, 10);
    const choices = run.roomProps[run.currentNode].filter((p) => p.kind === "choice" && p.group === r.group);
    t.eq(choices.length, 3);
    t.ok(choices.every((c) => c.source === "chaos"), "混沌來源");
    t.eq((run.items[run.currentNode] ?? []).length, 0, "沒有掉精華");
  },

  "測試指令 spawn：每一種都放得出來"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 2, heroId: "hero.verdedge" });
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
    for (const kind of Object.keys(SPAWN_KINDS)) t.ok(s.dev({ type: "spawn", kind }).ok, kind);
    t.ok(!s.dev({ type: "spawn", kind: "nope" }).ok, "不認得的種類");
  },

  "使用者刪除的記憶／精華：內容裡沒有；舊存檔裡的會被拿掉"(t) {
    t.ok(!content.has("skill.dark_grenade") && !content.has("essence.blaze_sun_eye"));
    t.ok(!content.get("hero.rimeforge").slots.identity.includes("skill.ice_cold_presence"), "霜鑄被動候選拿掉凝域脈");
    const run = newRun(content, { seed: 1, heroId: "hero.rimeforge" });
    run.equipment.slots.w = { uid: 77, id: "skill.dark_grenade", level: 1 };
    run.equipment.gems.q[0] = { uid: 78, id: "essence.blaze_sun_eye", quality: 100 };
    run.equipment.identity = "skill.ice_cold_presence";
    dropRemovedContent(content, run);
    t.eq([run.equipment.slots.w, run.equipment.gems.q[0], run.equipment.identity], [null, null, "skill.frost_vein"]);
  },

  // ---------------- 批次 roommods_more ----------------
  "區域條件：伏擊、昇華祭壇只在靛痕庭（zoneIndexRange ≥ 1）；新修飾器會出現在地圖上"(t) {
    const fresh = ["roommod.pot_of_greed", "roommod.spawn_destiny", "roommod.spawn_disintegration", "roommod.spawn_hatred", "roommod.maw_of_doom", "roommod.blessed_guidance", "roommod.stray_memory"];
    let forest = 0, inkOnly = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const run = newRun(content, { seed, heroId: "hero.verdedge" });
      for (const n of run.map.nodes) {
        t.ok(!n.mods.includes("roommod.ambush") && !n.mods.includes("roommod.spawn_ascension"), "森林不出現伏擊／昇華");
        forest += n.mods.filter((m) => fresh.includes(m)).length;
      }
      advanceZone(content, run);
      for (const n of run.map.nodes) inkOnly += n.mods.filter((m) => m === "roommod.ambush" || m === "roommod.spawn_ascension").length;
    }
    t.ok(forest > 10, `森林 30 張地圖出現新祭壇 ${forest} 次`);
    t.ok(inkOnly > 0, `靛痕庭出現伏擊／昇華 ${inkOnly} 次`);
  },

  "結構房（遙憶、伏擊、純夢、憎恨、末日之口、星塵、扭曲、亂時、逆印）機器人都能清房走出去"(t) {
    for (const [mod, zone] of [["distant_memories", 0], ["ambush", 1], ["pure_dream", 0], ["spawn_hatred", 0], ["maw_of_doom", 0], ["stardust_everywhere", 0], ["warping_field", 0], ["unstable_veil", 1], ["inversion_sigil", 0]]) {
      const { s, idx } = forceRoom(`roommod.${mod}`, { zone });
      for (let i = 0; i < 60 * 240 && s.view === "room"; i++) s.step(autopilot(s.world));
      t.eq([mod, s.view, s.run.cleared.includes(idx)], [mod, "map", true]);
      if (["distant_memories", "ambush", "pure_dream", "spawn_hatred", "maw_of_doom"].includes(mod)) t.ok(!s.run.shrines[idx], `${mod}：沒有一般祭壇`);
      if (mod === "pure_dream") t.ok(s.run.dust > 0, "純夢：拿到夢塵");
      if (mod === "distant_memories" || mod === "ambush") t.eq(s.run.roomProps[idx].filter((p) => p.kind === "choice").length, 3, `${mod}：3 個混沌選項`);
    }
  },

  "遙憶：幻影打不到；打碎夢魘之石清房 → 腐化混沌選一個 → 屬性跨房保留、存檔讀檔後還在"(t) {
    const storage = createMemoryStorage();
    const { s, idx } = forceRoom("roommod.distant_memories", { storage });
    s.step(idle());
    const w = s.world;
    const phantoms = w.entities.filter((e) => e.kind === "phantom");
    t.ok(phantoms.length >= 2 && phantoms.every((e) => !e.hittable), "幻影不可被打");
    t.eq(dealDamage(w, { source: w.hero, target: phantoms[0], base: 999, type: "physical" }), null);
    const stone = w.entities.find((e) => e.look === "nightmareStone");
    for (let i = 0; i < 20 && stone.alive; i++) { stone.invulnUntil = 0; dealDamage(w, { source: w.hero, target: stone, base: 999, type: "physical" }); }
    t.ok(!stone.alive, "夢魘之石碎了");
    for (let i = 0; i < 200 && !s.run.cleared.includes(idx); i++) s.step(idle());
    t.ok(s.run.cleared.includes(idx), "清房");
    t.ok(phantoms.every((e) => !e.alive), "幻影消散");
    const choice = s.run.roomProps[idx].find((p) => p.kind === "choice");
    t.eq(choice.source, "corrupted");
    pressAt(s, choice.x, choice.y, "interact");
    t.ok(s.run.roomProps[idx].filter((p) => p.kind === "choice").every((p) => p.used), "整組用掉");
    t.ok(Object.keys(s.run.chaos ?? {}).length > 0 || s.run.level > 1, "拿到腐化混沌的效果");
    const again = createSession({ content, storage });
    t.ok(again.continueRun().ok, "讀檔成功");
    t.eq(again.run.chaos ?? {}, s.run.chaos ?? {});
  },

  "混沌祭壇的生命：建英雄時套用（跨房），run 的最大生命一致"(t) {
    const { s } = forceRoom("roommod.inversion_sigil");
    const before = s.world.hero.maxHp;
    s.run.chaos = { maxHp: 120, ad: 9 };
    s.edit({ type: "swapSkills", a: "q", b: "r" }); // 任一次提交 → 依新的局內效果重建英雄
    t.eq(s.world.hero.maxHp, before + 120);
    const fx = applyRunEffects(s.world, { ...s.world.hero, stats: { ...s.world.hero.stats }, skills: {}, hooks: { onCast: [] } }, { curses: [{ id: "brain_fog", strength: 3 }] });
    t.eq(fx.maxHp, Math.round(s.world.hero.stats.maxHp * 0.85), "腦霧（極）最大生命 −15%");
  },

  "逆印：火焰傷害變成寒冷；無元素的隨機帶元素"(t) {
    const w = arena(["roommod.inversion_sigil"]);
    const e = createEnemy(w, "enemy.buttonback", 15, 10); e.spawning = false;
    w.eventLog = [];
    dealDamage(w, { source: w.hero, target: e, base: 5, type: "magic", element: "fire" });
    dealDamage(w, { source: w.hero, target: e, base: 5, type: "physical" });
    const hits = w.eventLog.filter((ev) => ev.kind === "hit");
    t.eq(hits[0].element, "cold");
    t.ok(["fire", "cold", "light", "dark"].includes(hits[1].element), "隨機元素");
  },

  "亂時帷：一個技能冷卻 ×0.15、其他 ×5"(t) {
    const base = arena([]), veil = arena(["roommod.unstable_veil"]);
    const ratios = ["q", "r"].map((s) => cooldownMultiplier(veil.hero.skills[s]) / cooldownMultiplier(base.hero.skills[s]));
    t.eq(ratios.map((r) => Math.round(r * 100) / 100).sort(), [0.15, 5]);
  },

  "貪婪之壺：給金幣；下一個普通戰鬥房變成強敵試煉（最後一波 2 隻小頭目）"(t) {
    const { s, idx } = forceRoom("roommod.pot_of_greed");
    const pot = s.run.roomProps[idx].find((p) => p.kind === "pot");
    const gold = s.run.gold;
    pressAt(s, pot.x, pot.y, "interact");
    t.ok(s.run.gold > gold && s.run.potOfGreed, "倒出金幣");
    const node = s.run.map.nodes.find((n) => n.type === "combat" && !n.mods.length && n.index !== idx);
    onArrive(content, s.run, node, { firstVisit: true, hunted: false });
    t.ok(node.mods.includes("roommod.challenging_fight") && !s.run.potOfGreed, "加上強敵試煉");
    const enc = generateEncounter(content, content.get(s.run.zoneId), { nodeType: "combat", roomSeed: 7, mods: node.mods });
    t.eq(enc.waves.at(-1).enemies.filter((e) => e.miniBoss).length, 2);
  },

  "崩解祭壇：付 25% 生命換金幣，第二次 40%；重打此房不退回生命"(t) {
    const { s, idx } = forceRoom("roommod.spawn_disintegration");
    const prop = s.run.roomProps[idx].find((p) => p.kind === "disintegration");
    const h = s.world.hero, max = h.maxHp, gold = s.run.gold, entryHp = s.run.roomEntry.hp;
    pressAt(s, prop.x, prop.y, "interact", 70);
    t.ok(Math.abs(s.world.hero.hp - max * 0.75) < 1, `生命 ${s.world.hero.hp} ≈ 75%`);
    t.ok(s.run.gold > gold, "拿到金幣");
    t.ok(s.run.roomEntry.hp < entryHp, "進房生命也扣掉");
    const g1 = s.run.gold - gold;
    s.world.hero.hp = max;
    pressAt(s, prop.x, prop.y, "interact");
    t.ok(Math.abs(s.world.hero.hp - max * 0.6) < 1, "第二次 40%");
    t.ok(s.run.gold - gold - g1 > g1 * 0.9, "第二次給更多");
  },

  "末日之口：第一次免費必升級；之後收金幣、有機率吞掉"(t) {
    const { s, idx } = forceRoom("roommod.maw_of_doom");
    const run = s.run, i = run.roomProps[idx].findIndex((p) => p.kind === "maw");
    const lv = run.equipment.slots.q.level;
    t.eq(editShrineCost(content, run.roomProps[idx][i], { kind: "skill", ...run.equipment.slots.q }), 0);
    const r = useEditShrine(content, run, i, { kind: "skill", slot: "q" });
    t.ok(r.ok && !r.destroyed && run.equipment.slots.q.level === lv + 1, "升一級");
    run.gold = 99999;
    let destroyed = 0, upgraded = 0;
    for (let k = 0; k < 30; k++) {
      if (!run.equipment.slots.r) run.equipment.slots.r = { uid: 900 + k, id: "skill.ink_bolt", level: 1 };
      const x = useEditShrine(content, run, i, { kind: "skill", slot: "r" });
      if (x.destroyed) destroyed++; else upgraded++;
    }
    t.ok(destroyed > 0 && upgraded > 0, `吞掉 ${destroyed}、升級 ${upgraded}`);
    t.eq(editShrineCost(content, run.roomProps[idx][i], { kind: "skill", id: "skill.ink_bolt" }), 20 * 31);
  },

  "昇華祭壇：常見記憶換成稀有、扣金幣；角色專屬記憶不能昇華"(t) {
    const { s, idx } = forceRoom("roommod.spawn_ascension", { zone: 1 });
    const run = s.run, i = run.roomProps[idx].findIndex((p) => p.kind === "ascension");
    run.equipment.slots.w = { uid: 777, id: "skill.ink_bolt", level: 3 };
    run.gold = 100;
    const r = useEditShrine(content, run, i, { kind: "skill", slot: "w" });
    t.ok(r.ok, "昇華成功");
    t.eq([content.get(run.equipment.slots.w.id).rarity, run.equipment.slots.w.level, run.gold], ["rare", 3, 70]);
    t.eq(useEditShrine(content, run, i, { kind: "skill", slot: "q" }).ok, false, "專屬記憶不行");
  },

  "命運祭壇：F 領取展示的精華；獻祭扣品質並換一顆不同的精華"(t) {
    const { s, idx } = forceRoom("roommod.spawn_destiny");
    const run = s.run, i = run.roomProps[idx].findIndex((p) => p.kind === "destiny"), prop = run.roomProps[idx][i];
    s.world.flags.cleared = true; // 鎖到清房
    const offer = prop.offer;
    pressAt(s, prop.x, prop.y, "interact");
    t.ok(run.items[idx].some((it) => it.id === offer), "掉出展示的精華");
    run.equipment.gems.q[0] = { uid: 555, id: content.all("essence")[0].id, quality: 60 };
    const r = useEditShrine(content, run, i, { kind: "essence", slot: "q", index: 0 });
    t.ok(r.ok && run.equipment.gems.q[0].quality === 40, "扣 20 品質");
    t.ok(prop.offer !== null && content.has(prop.offer), "獻祭後又展示一顆新的精華");
  },

  "憎恨祭壇：選強度 → 詛咒＋獎賞；詛咒照條件解除"(t) {
    const { s, idx } = forceRoom("roommod.spawn_hatred");
    const run = s.run;
    const hi = run.roomProps[idx].findIndex((p) => p.kind === "hatred");
    t.eq(run.roomProps[idx][hi].choices.length, 3);
    t.ok(useRoomProp(content, run, hi, s.world.hero).ok, "打開憎恨祭壇");
    const orbs = run.roomProps[idx].map((p, k) => ({ p, k })).filter((o) => o.p.kind === "choice" && o.p.source === "hatred");
    t.eq(orbs.length, 3);
    const strongest = orbs.sort((a, b) => b.p.option.strength - a.p.option.strength)[0];
    const r = useRoomProp(content, run, strongest.k, s.world.hero);
    t.ok(r.ok, "選了強度");
    if (strongest.p.option.strength > 0) t.eq(run.curses.length, 1, "得到詛咒");
    const ri = run.roomProps[idx].findIndex((p) => p.kind === "hatredReward");
    t.ok(ri >= 0 && useRoomProp(content, run, ri, s.world.hero).ok, "領取獎賞");
    const lifted = [...progressCurses(run, "kills", 999), ...progressCurses(run, "travel", 99)];
    t.eq(run.curses.length, 0);
    t.eq(lifted.length, strongest.p.option.strength > 0 ? 1 : 0);
  },

  "迷憶石：觸碰 → 2–4 步外的戰鬥房加上墜星；墜星房敵人生命 +50%"(t) {
    const { s, idx } = forceRoom("roommod.stray_memory");
    const run = s.run, i = run.roomProps[idx].findIndex((p) => p.kind === "strayMemory");
    const r = useRoomProp(content, run, i, s.world.hero);
    t.ok(r.ok && r.node !== null, "找到墜星房");
    const n = run.map.nodes.length, d = run.map.distances[idx * n + r.node];
    t.ok(d >= 2 && d <= 4, `距離 ${d}`);
    t.ok(run.map.nodes[r.node].mods.includes("roommod.fallen_star"));
    const zone = content.get(run.zoneId);
    const plain = generateEncounter(content, zone, { nodeType: "combat", roomSeed: 3, mods: [] });
    const star = generateEncounter(content, zone, { nodeType: "combat", roomSeed: 3, mods: ["roommod.fallen_star"] });
    t.ok(Math.abs(star.scale.hp / plain.scale.hp - 1.5) < 1e-9, "生命 ×1.5");
  },

  "編輯面板「升級」：末日之口／昇華／命運祭壇鎖到清房；清房後經 session.edit 生效，換上的記憶照常施放"(t) {
    // 末日之口
    {
      const { s, idx } = forceRoom("roommod.maw_of_doom");
      const maw = s.run.roomProps[idx].find((p) => p.kind === "maw");
      s.world.hero.x = maw.x; s.world.hero.y = maw.y + 0.5;
      t.eq(s.nearWell(), false, "清房前鎖住");
      t.eq(s.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } }).ok, false);
      s.world.flags.cleared = true;
      t.eq(s.nearWell(), true);
      const lv = s.run.equipment.slots.q.level;
      t.ok(s.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } }).ok, "升級成功");
      t.eq(s.run.equipment.slots.q.level, lv + 1);
      for (let i = 0; i < 120; i++) s.step(idle({ q: i % 30 === 0, ax: maw.x, ay: maw.y - 3 }));
      t.ok(s.world.hero.alive);
    }
    // 昇華祭壇：換上的記憶有新的 uid、可以施放
    {
      const { s, idx } = forceRoom("roommod.spawn_ascension", { zone: 1 });
      const asc = s.run.roomProps[idx].find((p) => p.kind === "ascension");
      s.run.equipment.slots.w = { uid: 4242, id: "skill.ink_bolt", level: 2 };
      s.edit({ type: "swapSkills", a: "w", b: "w" });
      s.run.gold = 500;
      s.world.flags.cleared = true;
      s.world.hero.x = asc.x; s.world.hero.y = asc.y + 0.5;
      t.ok(s.edit({ type: "upgrade", target: { kind: "skill", slot: "w" } }).ok, "昇華成功");
      const w2 = s.run.equipment.slots.w;
      t.ok(w2.uid !== 4242 && content.get(w2.id).rarity === "rare", "新 uid、稀有");
      t.eq(s.world.hero.skills.w.def.id, w2.id, "英雄已重建成新記憶");
      for (let i = 0; i < 120; i++) s.step(idle({ w: i % 30 === 0, ax: asc.x, ay: asc.y - 3 }));
      t.ok(s.world.hero.alive);
    }
    // 命運祭壇：對精華按升級＝獻祭；對記憶不行
    {
      const { s, idx } = forceRoom("roommod.spawn_destiny");
      const de = s.run.roomProps[idx].find((p) => p.kind === "destiny");
      s.run.equipment.gems.q[0] = { uid: 5151, id: content.all("essence")[0].id, quality: 70 };
      s.world.flags.cleared = true;
      s.world.hero.x = de.x; s.world.hero.y = de.y + 0.5;
      t.eq(s.edit({ type: "upgrade", target: { kind: "skill", slot: "q" } }).ok, false, "記憶不能獻祭");
      t.ok(s.edit({ type: "upgrade", target: { kind: "essence", slot: "q", index: 0 } }).ok);
      t.eq(s.run.equipment.gems.q[0].quality, 50);
    }
  },

  "升級之井照自己的價格扣夢塵（不受編輯面板顯示用的祭壇影響）"(t) {
    const run = newRun(content, { seed: 1, heroId: "hero.verdedge" });
    run.dust = 500;
    EDIT_CONTEXT.prop = { kind: "maw", uses: 3 };
    const cost = upgradeCost(content, { kind: "skill", ...run.equipment.slots.q }, null);
    t.ok(upgradeItem(content, run, { kind: "skill", slot: "q" }).ok);
    t.eq(run.dust, 500 - cost);
    t.eq(upgradeCost(content, { kind: "skill", ...run.equipment.slots.q }), 60, "顯示用：末日之口 20×3 金幣");
    EDIT_CONTEXT.prop = null;
  },

  "星塵遍地：清房後撿的星塵也寫回 run（夢塵）"(t) {
    const { s, idx } = forceRoom("roommod.stardust_everywhere");
    for (let i = 0; i < 60 * 240 && !s.run.cleared.includes(idx); i++) s.step(autopilot(s.world));
    const dust = s.run.dust;
    const shards = s.world.entities.filter((e) => e.type === "pickup" && e.kind === "stardust" && e.alive);
    t.ok(shards.length > 0, "還有星塵");
    for (const p of shards.slice(0, 3)) { s.world.hero.x = p.x; s.world.hero.y = p.y; s.step(idle()); }
    t.eq(s.run.dust, dust + 6, "3 顆 × 2 夢塵");
  },
};

/** 新局並把一個修飾器硬放到起點旁的戰鬥房，然後走進去。 */
function forceRoom(mod, { zone = 0, seed = 3, storage = createMemoryStorage() } = {}) {
  const s = createSession({ content, storage });
  s.newRun({ seed, heroId: "hero.verdedge" });
  if (zone === 1) advanceZone(content, s.run);
  const start = s.run.map.nodes[s.run.currentNode];
  const idx = start.edges.find((i) => s.run.map.nodes[i].type === "combat");
  s.run.map.nodes[idx].mods = [mod];
  s.chooseNode(idx);
  return { s, idx };
}

/** 沒有遭遇的測試房間（只建英雄＋修飾器）。 */
function arena(mods) {
  return createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 1, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } },
    heroSetup: { heroId: "hero.verdedge", equipment: newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment, hp: null }, mods,
  });
}

/** 把英雄放到某點並按一下按鍵，再走 n tick。 */
function pressAt(s, x, y, key, n = 1) {
  s.world.hero.x = x; s.world.hero.y = y;
  s.step(idle({ [key]: true, ax: x, ay: y - 2 }));
  for (let i = 1; i < n; i++) s.step(idle({ ax: x, ay: y - 2 }));
}
