// 驗收 3：技能（記憶）與精華的獎勵流程（規格 docs/spec/SKILL_SYSTEM.md）：
//   祭壇佇列、祭壇只能用一次、掉落物品、撿取規則（空槽／手上／合併）、替換後舊技能掉地上、拆解夢塵、
//   每次變更＝一次提交並存檔、重新整理後保留；首領勝利與死亡都進結算；壞存檔與舊版存檔清楚拒絕。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage, SAVE_KEY, RESULT_KEY } from "../src/run/save.js";
import { newRun, onRoomCleared, pickUp, placeHeld } from "../src/run/run.js";
import { recordRun } from "./harness.mjs";
import { autopilot } from "../src/bot/autopilot.js";
import { nearestOpen, cellCenter } from "../src/sim/room_grid.js";

const content = createContent();
const idle = (extra = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra });
const saved = (storage) => JSON.parse(storage.getItem(SAVE_KEY)).run;

/** 用機器人玩到某個戰鬥房清完且出現祭壇（還沒使用）。 */
function playToFirstShrine(storage, seed = 16) {
  const s = createSession({ content, storage });
  s.newRun({ seed, heroId: "hero.verdedge" });
  for (let guard = 0; guard < 8; guard++) {
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
    for (let i = 0; i < 60 * 120 && s.view === "room"; i++) {
      s.step(autopilot(s.world));
      if (s.run.shrines[s.run.currentNode]) return s;
    }
  }
  throw new Error("找不到祭壇");
}

/** 房間裡一個可以站、離祭壇 ≥ 4 格的點（原版房間的 (10,10) 可能在牆裡；舊的矩形房照舊用 (10,10)）。 */
function freeSpot(s) {
  const room = s.world.room, a = room.altar;
  if (!room.grid) return { x: 10, y: 10 };
  return nearestOpen(room.grid, s.world.hero.x, s.world.hero.y, { minClear: 2, filter: (i) => { const c = cellCenter(room.grid, i); return Math.hypot(c.x - a.x, c.y - a.y) >= 4; } });
}

/** 把英雄放到某點並按一下按鍵，再走 n tick。 */
function pressAt(s, x, y, key, n = 1) {
  s.world.hero.x = x; s.world.hero.y = y;
  s.step(idle({ [key]: true, ax: x, ay: y - 2 }));
  for (let i = 1; i < n; i++) s.step(idle({ ax: x, ay: y - 2 }));
}

export default {
  "測試控制台：clear 直接通關目前房間（區段全清、出口打開）；nocd 讓記憶沒有冷卻"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    s.chooseNode(s.run.map.nodes[s.run.currentNode].edges.find((e) => s.run.map.nodes[e].type === "combat") ?? s.run.map.nodes[s.run.currentNode].edges[0]);
    t.ok(s.dev({ type: "clear" }).ok, "clear 成功");
    for (let i = 0; i < 200; i++) s.step(idle());
    t.ok(s.world.flags.cleared && s.world.flags.exitOpen, "房間通關、出口打開");
    t.ok(!s.world.entities.some((e) => e.alive && e.type === "enemy"), "沒有敵人");
    t.ok(s.run.cleared.includes(s.run.currentNode), "記為清過");
    t.ok(!s.dev({ type: "clear" }).ok, "已通關不能再 clear");
    s.dev({ type: "nocd", on: true });
    const q = s.world.hero.skills.q;
    s.step(idle({ q: true, ax: s.world.hero.x, ay: s.world.hero.y - 3 }));
    for (let i = 0; i < 3; i++) s.step(idle());
    t.ok(q.cooldownUntil <= s.world.tick, "放完馬上能再放");
  },

  "祭壇佇列：首次 [技能,技能,無,無]、之後 [技能,精華,無,無]（房間 RNG 洗牌）"(t) {
    const run = newRun(content, { seed: 5, heroId: "hero.verdedge" });
    const combat = run.map.nodes.filter((n) => n.type === "combat" && !n.mods.length); // 有修飾器的房間獎勵不同（艱難戰鬥、遍地黃金）
    const types = [];
    for (let i = 0; i < 8; i++) {
      const node = combat[i % combat.length];
      run.phase = "room"; run.currentNode = node.index; run.cleared = run.cleared.filter((c) => c !== node.index);
      run.roomEntry = { nodeIndex: node.index, roomSeed: 1000 + i, hp: run.hp };
      onRoomCleared(content, run, { heroHp: 250 }, { x: 10, y: 10 });
      types.push(run.shrines[node.index]?.type ?? "none");
      delete run.shrines[node.index];
    }
    t.eq(types.slice(0, 4).sort(), ["none", "none", "skill", "skill"], `第一輪 ${types.slice(0, 4)}`);
    t.eq(types.slice(4).sort(), ["essence", "none", "none", "skill"], `第二輪 ${types.slice(4)}`);
  },

  "祭壇：F 後 0.5 秒掉出一個物品、只能用一次；撿技能放進空的 W 槽並存檔"(t) {
    const storage = createMemoryStorage();
    const s = playToFirstShrine(storage);
    const shrine = s.run.shrines[s.run.currentNode];
    pressAt(s, shrine.x, shrine.y + 0.5, "interact", 20);
    t.eq(s.world.loot.items.length, 0, "0.5 秒前還沒掉");
    for (let i = 0; i < 15; i++) s.step(idle());
    const items = s.world.loot.items;
    t.eq(items.length, 1, "掉出一個物品");
    t.ok(shrine.used && saved(storage).shrines[s.run.currentNode].used, "祭壇已用並存檔");
    pressAt(s, shrine.x, shrine.y - 0.8, "interact", 60); // 再按一次祭壇（離物品夠遠）：沒有效果
    t.eq(s.run.items[s.run.currentNode].length, 1, "沒有第二個物品");
    const item = s.run.items[s.run.currentNode][0];
    t.eq(item.kind, shrine.type);
    pressAt(s, item.x, item.y, "interact", 2);
    if (item.kind === "skill") {
      t.eq(s.run.equipment.slots.w?.uid, item.uid, "放進第一個空槽 W");
      t.eq(s.world.hero.skills.w?.id, item.id, "英雄立刻能用");
      t.eq(saved(storage).equipment.slots.w.uid, item.uid, "存檔");
    }
    t.eq(s.run.items[s.run.currentNode].length, 0, "地上沒了");
    pressAt(s, item.x, item.y, "interact", 2); // 連按：沒有東西可撿
    t.eq(s.log.filter((l) => l.type === "pickup").length, 1, "只撿一次");
  },

  "精華：同種合併品質 max(a+b, max+1)，不同種拿在手上、按技能鍵放進該槽第一個空插槽"(t) {
    const run = newRun(content, { seed: 5, heroId: "hero.verdedge" });
    run.phase = "room";
    const pos = { x: 5, y: 5 };
    run.items[run.currentNode] = [
      { uid: 900, kind: "essence", id: "essence.near_bastion", quality: 30, x: 5, y: 5 },
      { uid: 901, kind: "essence", id: "essence.near_bastion", quality: 25, x: 5, y: 5 },
      { uid: 902, kind: "essence", id: "essence.near_bastion", quality: 120, x: 5, y: 5 },
    ];
    t.ok(pickUp(content, run, 900, pos).held, "第一個拿在手上");
    t.ok(placeHeld(content, run, "r", pos).ok);
    t.eq(run.equipment.gems.r[0].quality, 30);
    t.ok(pickUp(content, run, 901, pos).merged, "同種合併");
    t.eq(run.equipment.gems.r[0].quality, 55, "30+25");
    pickUp(content, run, 902, pos);
    t.eq(run.equipment.gems.r[0].quality, 175, "55+120");
    t.ok(!pickUp(content, run, 902, pos).ok, "同一 uid 不能再撿");
  },

  "手上拿技能（四槽全滿）：按 E 替換，舊技能掉地上；G 拆解成夢塵；重新整理後一致"(t) {
    const storage = createMemoryStorage();
    const s = playToFirstShrine(storage);
    const eq = s.run.equipment;
    eq.slots.w = { uid: 800, id: "skill.backstep", level: 1 };
    eq.slots.e = { uid: 801, id: "skill.ink_bolt", level: 1 };
    const node = s.run.currentNode;
    const spot = freeSpot(s);
    s.run.items[node] = [{ uid: 802, kind: "skill", id: "skill.swift_slash", level: 1, x: spot.x, y: spot.y }];
    s.step(idle()); // 同步
    s.world.loot.items = s.run.items[node];
    pressAt(s, spot.x, spot.y, "interact", 2);
    t.eq(s.run.held?.uid, 802, "全滿 → 拿在手上");
    pressAt(s, spot.x, spot.y, "e", 2);
    t.eq(s.run.equipment.slots.e.uid, 802, "按 E 放進槽 3");
    t.eq(s.world.hero.skills.e.id, "skill.swift_slash");
    const dropped = s.run.items[node].find((i) => i.uid === 801);
    t.ok(dropped, "舊技能掉在地上");
    t.ok(!s.log.some((l) => l.type === "cast" && l.slot === "e"), "放槽那一下沒有施放");
    const dustBefore = s.run.dust; // 清房時可能已有擊殺掉的夢塵（內建星座夢屑之星）
    pressAt(s, dropped.x, dropped.y, "dismantle", 2);
    t.eq(s.run.dust - dustBefore, Math.round((30 + 1.5) * 0.75), "常見技能等級 1：(30+1.5)×0.75");
    t.ok(!s.run.items[node].some((i) => i.uid === 801), "拆掉了");
    // 重新整理：配裝、夢塵、地上物品都保留，已清的房間不再刷怪
    const s2 = createSession({ content, storage });
    t.ok(s2.continueRun().ok);
    t.eq(s2.run.equipment, s.run.equipment, "配裝相同");
    t.eq(s2.run.dust, s.run.dust);
    t.eq(s2.world.hero.skills.e.id, "skill.swift_slash");
    t.ok(s2.world.flags.cleared && s2.world.flags.exitOpen, "已清房間直接開門");
  },

  "編輯模式：交換技能（精華留在原槽）、交換精華、卸下丟地上"(t) {
    const storage = createMemoryStorage();
    const s = playToFirstShrine(storage);
    const eq = s.run.equipment;
    eq.gems.q[0] = { uid: 700, id: "essence.cycle_mark", quality: 30 };
    t.ok(s.edit({ type: "swapSkills", a: "q", b: "r" }).ok);
    t.eq([eq.slots.q.id, eq.slots.r.id], ["skill.resolve", "skill.lunge"]);
    t.eq(eq.gems.q[0].uid, 700, "精華屬於槽，留在 Q");
    t.ok(s.edit({ type: "swapGems", from: { slot: "q", index: 0 }, to: { slot: "e", index: 2 } }).ok);
    t.eq(eq.gems.e[2].uid, 700);
    t.ok(s.edit({ type: "unequip", target: { kind: "essence", slot: "e", index: 2 } }).ok);
    t.ok(s.run.items[s.run.currentNode].some((i) => i.uid === 700), "精華掉在地上");
    t.eq(saved(storage).equipment.gems.e[2], null, "已存檔");
  },

  "編輯模式：拆解配裝中的精華與技能換夢塵；賣出只在商人房，換金幣"(t) {
    const storage = createMemoryStorage();
    const s = playToFirstShrine(storage);
    const eq = s.run.equipment;
    eq.gems.q[1] = { uid: 701, id: "essence.cycle_mark", quality: 30 };
    const dust0 = s.run.dust;
    const r = s.edit({ type: "dismantle", target: { kind: "essence", slot: "q", index: 1 } });
    t.ok(r.ok && r.gained > 0, "拆解成功");
    t.eq(s.run.dust, dust0 + r.gained);
    t.eq(eq.gems.q[1], null, "精華不見了（沒有掉到地上）");
    t.ok(!s.run.items[s.run.currentNode].some((i) => i.uid === 701));
    t.ok(s.edit({ type: "dismantle", target: { kind: "skill", slot: "w" } }).ok || !eq.slots.w, "拆解技能");
    t.eq(saved(storage).dust, s.run.dust, "已存檔");
    t.eq(s.edit({ type: "sell", target: { kind: "skill", slot: "q" } }).ok, false, "不在商人房不能賣");
    s.run.map.nodes[s.run.currentNode].type = "merchant"; // 模擬站在商人房
    const gold0 = s.run.gold ?? 0;
    const sold = s.edit({ type: "sell", target: { kind: "skill", slot: "q" } });
    t.ok(sold.ok && sold.gained > 0, "賣出成功");
    t.eq(s.run.gold, gold0 + sold.gained);
    t.eq(eq.slots.q, null);
  },

  "真的商人房：F 把手上的物品賣給商人、G 拆解地上的物品、編輯面板賣出配裝"(t) {
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 16, heroId: "hero.verdedge" });
    const map = s.run.map, m = map.nodes.find((n) => n.type === "merchant");
    if (!map.nodes[0].edges.includes(m.index)) { map.nodes[0].edges.push(m.index); m.edges.push(0); } // 測試：讓起點直通商人
    s.chooseNode(m.index);
    t.eq(s.world.nodeType, "merchant");
    const merchant = s.world.loot.merchant;
    t.ok(merchant, "商人房有商人");
    for (let i = 0; i < 30; i++) s.step(idle());
    // F：賣手上的
    s.run.held = { uid: 801, kind: "essence", id: "essence.cycle_mark", quality: 40 };
    const gold0 = s.run.gold ?? 0;
    pressAt(s, merchant.x, merchant.y + 1, "interact", 3);
    t.eq(s.run.held, null, "手上的物品賣掉了");
    t.ok(s.run.gold > gold0, `金幣增加（${gold0} → ${s.run.gold}）`);
    t.eq(saved(storage).gold, s.run.gold, "已存檔");
    // G：拆解地上的
    const h = s.world.hero;
    s.run.items[s.run.currentNode].push({ uid: 802, kind: "essence", id: "essence.cycle_mark", quality: 30, x: h.x + 0.5, y: h.y });
    s.world.loot.items = s.run.items[s.run.currentNode];
    const dust0 = s.run.dust;
    pressAt(s, h.x, h.y, "dismantle", 3);
    t.ok(s.run.dust > dust0, `夢塵增加（${dust0} → ${s.run.dust}）`);
    t.ok(!s.run.items[s.run.currentNode].some((i) => i.uid === 802), "地上的物品不見了");
    // 編輯面板：賣出配裝中的技能
    const gold1 = s.run.gold;
    t.ok(s.edit({ type: "sell", target: { kind: "skill", slot: "r" } }).ok, "商人房可以從編輯面板賣出");
    t.ok(s.run.gold > gold1 && s.run.equipment.slots.r === null);
  },

  "換槽不重置冷卻：放凜決後交換 Q↔R，冷卻跟著技能走"(t) {
    const s = playToFirstShrine(createMemoryStorage());
    for (let i = 0; i < 30; i++) s.step(idle());
    // 機器人清房時可能已用過凜決：先讓它可用（2026-11-30 A 組：凜決改成架式結束才開始冷卻）
    Object.assign(s.world.hero.skills.r, { cooldownUntil: 0 }); s.world.hero.skills.r.state.activeUntil = 0;
    s.step(idle({ r: true, ax: s.world.hero.x, ay: s.world.hero.y - 3 }));
    for (let i = 0; i < 90; i++) s.step(idle());
    t.ok(s.world.hero.skills.r.state.activeUntil > s.world.tick, "凜決架式中（規格：架式結束才開始冷卻）");
    for (let i = 0; i < 60 * 12; i++) s.step(idle());
    const until = s.world.hero.skills.r.cooldownUntil;
    t.ok(until > s.world.tick + 60 * 30, "凜決進入長冷卻");
    const heroId = s.world.hero.id;
    t.ok(s.edit({ type: "swapSkills", a: "q", b: "r" }).ok);
    t.eq(s.world.hero.skills.q.id, "skill.resolve");
    t.eq(s.world.hero.skills.q.cooldownUntil, until, "冷卻跟到 Q 槽");
    t.eq(s.world.hero.id, heroId, "英雄實體 id 不變（敵人目標、追蹤彈仍有效）");
    s.edit({ type: "swapSkills", a: "q", b: "r" });
    t.eq(s.world.hero.skills.r.cooldownUntil, until, "換回來也一樣");
  },

  "提交不會回滿迴避充能；配裝沒變就不重建英雄"(t) {
    const s = playToFirstShrine(createMemoryStorage());
    for (let i = 0; i < 30; i++) s.step(idle());
    s.step(idle({ dodge: true, mx: 1 }));
    for (let i = 0; i < 20; i++) s.step(idle());
    const charges = s.world.hero.skills.movement.charges;
    t.ok(charges < s.world.hero.skills.movement.maxCharges, `用掉一次迴避（剩 ${charges}）`);
    const hero = s.world.hero;
    const node = s.run.currentNode;
    s.run.items[node].push({ uid: 777, kind: "essence", id: "essence.cycle_mark", quality: 30, x: hero.x, y: hero.y });
    s.world.loot.items = s.run.items[node];
    s.step(idle({ dismantle: true }));
    t.ok(s.run.dust > 0, "拆解成功");
    t.ok(s.world.hero === hero, "配裝沒變 → 同一個英雄物件");
    s.run.items[node].push({ uid: 778, kind: "skill", id: "skill.backstep", level: 1, x: hero.x, y: hero.y });
    s.world.loot.items = s.run.items[node];
    s.step(idle({ interact: true }));
    t.eq(s.run.equipment.slots.w?.uid, 778, "撿技能放進 W");
    t.ok(s.world.hero !== hero, "配裝變了 → 重建");
    t.eq(s.world.hero.skills.movement.charges, charges, "迴避充能沒有回滿");
  },

  "戰鬥中換裝：交換技能後繼續打，被動、精華延遲效果與傷害都正常"(t) {
    for (const identity of ["skill.guardedge", "skill.vanguard"]) {
      const s = createSession({ content, storage: createMemoryStorage() });
      s.newRun({ seed: 16, heroId: "hero.verdedge", picks: { identity } });
      s.run.equipment.slots.w = { uid: 600, id: "skill.whirl_blade", level: 1 };
      s.run.equipment.gems.w[0] = { uid: 601, id: "essence.thorn_halo", quality: 40 }; // 施放後光環（延遲多段傷害）
      s.run.equipment.gems.q[0] = { uid: 602, id: "essence.echo_rivet", quality: 40 }; // 1.2 秒後回響
      s.chooseNode(s.run.map.nodes[s.run.currentNode].edges[0]);
      const w = s.world;
      w.eventLog = [];
      let i = 0;
      for (; i < 60 * 60 && w.entities.filter((e) => e.alive && e.type === "enemy" && !e.spawning).length < 2; i++) s.step(autopilot(w));
      for (let k = 0; k < 30; k++) s.step(autopilot(w));
      // 明確施放 W（迴刃＋荊環光環），讓光環與計時器在換裝前就在跑
      const foe = w.entities.find((e) => e.alive && e.type === "enemy" && !e.spawning);
      s.step({ mx: 0, my: 0, ax: foe.x, ay: foe.y, attack: false, q: false, w: true, e: false, r: false, dodge: false, interact: false, dismantle: false });
      for (let k = 0; k < 40; k++) s.step(autopilot(w));
      const before = w.eventLog.length;
      const heroId = w.hero.id;
      const whirlCd = w.hero.skills.w.cooldownUntil;
      t.ok(s.edit({ type: "swapSkills", a: "q", b: "w" }).ok, "戰鬥中交換");
      t.eq(w.hero.id, heroId);
      t.eq(w.hero.skills.q.cooldownUntil, whirlCd, "迴刃的冷卻跟到 Q");
      for (let k = 0; k < 60 * 20 && !w.flags.cleared && !w.flags.heroDead; k++) s.step(autopilot(w));
      const after = w.eventLog.slice(before);
      const dealt = after.filter((e) => e.kind === "hit" && e.targetTeam === "enemy");
      t.ok(dealt.length > 5, `${identity}：換裝後仍造成傷害（${dealt.length} 次）`);
      t.ok(dealt.some((e) => e.tag === "thornHalo") || after.some((e) => e.kind === "spin.tick"), "精華的延遲效果（荊環光環）在重建後仍打得到敵人");
      const passive = identity === "skill.guardedge" ? after.some((e) => e.kind === "hit" && e.tag === "guardedge") : after.some((e) => e.kind === "mark" || e.kind === "vanguard.finish");
      t.ok(passive, `${identity}：被動在重建後仍會觸發`);
      t.ok(after.some((e) => e.kind === "hit" && e.targetTeam === "enemy" && e.sourceId === w.hero.id), "傷害來源是現在的英雄");
    }
  },

  "首領勝利進入結算並清除續玩存檔"(t) {
    const storage = createMemoryStorage();
    // 路線固定為只有暮穗林：打倒最後一區的首領＝勝利（完整 4 區的機器人勝率見 docs/PROGRESS.md）
    const { session } = recordRun({ seed: 16, storage, zonePlan: ["zone.duskhusk"], difficulty: "easy" }); // 簡單難度：這裡驗證的是勝利流程，不是機器人的勝率（S18 人口曲線改了房間內容後，普通難度這個種子機器人會輸）
    t.eq(session.view, "results");
    t.eq(session.run.result.outcome, "victory");
    t.eq(storage.getItem(SAVE_KEY), null, "續玩存檔已清除");
    t.eq(JSON.parse(storage.getItem(RESULT_KEY)).outcome, "victory");
  },

  "英雄倒下進入結算"(t) {
    const storage = createMemoryStorage();
    const { session } = recordRun({ seed: 16, storage, botOptions: { passive: true } });
    t.eq(session.view, "results");
    t.eq(session.run.result.outcome, "defeat");
    t.ok(session.log.some((l) => l.type === "death"));
    t.eq(storage.getItem(SAVE_KEY), null);
  },

  "壞存檔讀取失敗且不覆蓋原檔；舊版（第一版）存檔清楚拒絕"(t) {
    const storage = createMemoryStorage({ [SAVE_KEY]: JSON.stringify({ schemaVersion: 2, run: { schema: 2, phase: "map", heroId: "hero.ghost" } }) });
    const before = storage.getItem(SAVE_KEY);
    const s = createSession({ content, storage });
    const r = s.continueRun();
    t.ok(!r.ok && /角色不存在/.test(r.error), r.error);
    t.eq(storage.getItem(SAVE_KEY), before, "原存檔保持不變");
    const old = createMemoryStorage({ [SAVE_KEY]: JSON.stringify({ schemaVersion: 1, run: { schema: 1, phase: "map", heroId: "hero.verdedge" } }) });
    const r2 = createSession({ content, storage: old }).continueRun();
    t.ok(!r2.ok && /舊版存檔/.test(r2.error), r2.error);
  },
};
