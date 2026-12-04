// 測試用指令（使用者要求的控制台，介面在 src/ui/dev_console.js；session.dev(op) 呼叫這裡）。
// 這些操作會改變一局的狀態，不屬於正常遊戲流程（回放與平衡測試不使用）。
//   butcher          殺死場上所有敵人
//   clear            直接通關目前房間（所有區段、祭壇、出口照常出現）
//   spawn(kind)      在英雄前方放一個互動要素測試（SPAWN_KINDS：混沌漩渦、各種祭壇、井、礦石…）
//   miniboss(effect?, enemyId?)  在英雄前方放一隻小頭目（effect＝指定特技：blood_thorn／ice_aura／orb_spitter／spinning_arrow／unstable_explosive；不給＝隨機）
//   nocd(on)         記憶沒有冷卻（world.devNoCd，hero.js 每 tick 清冷卻、補滿充能）
//   god(on)          無敵：生命最少鎖 1（world.devGod，combat.js 檢查）
//   tp(node)         直接前往地圖上任一節點（不必相鄰）；freeTravel(on) 讓地圖可以點任何節點
//   scout(on)        揭露地圖上所有節點的類型與修飾器（run.devScout，src/run/map_fog.js nodeRevealed 讀；之後的區域也一樣，再下一次關掉）
//   give(kind,id,n)  拿一個記憶（n＝等級）或精華（n＝品質）放到腳邊
//   gold(n)／dust(n) 加金幣／夢塵（可為負）
//   upgrade(slot, index?, delta)  記憶等級 ±delta（index 省略）；精華品質 ±delta（index 0–2）
//   zone(id?)        跳到下一個區域（給 id＝指定區域，例 zone.pivotlight）；boss()：前往首領房
//   fight(bossId)    直接打任何首領（含特殊首領）：用它的房間（params.specialBoss 或所屬區域的首領房）

import { finishAntechamber } from "./boss_antechamber.js";
import { killEntity } from "../sim/combat.js";
import { forceClearRoom } from "../sim/encounter.js";
import { ACTIVE_SLOTS, dropItem, advanceZone } from "./run.js";
import { addChaosChoices, addCorruptedChoices, placeMoreProps } from "./room_props.js";
import { STONE_KINDS } from "../content/room_stones.js";
import { addEntity, emit } from "../sim/world.js";
import { createRng, hashSeed } from "../sim/rng.js";
import { createEnemy } from "../sim/enemies/common.js";
import { MINIBOSS_EFFECT_IDS } from "../content/miniboss_effects.js";

/** spawn 指令可以放的東西 → 怎麼放。mod：用房間修飾器的擺放函式（placeMoreProps）產生，欄位跟正常遊戲一樣。 */
export const SPAWN_KINDS = {
  chaos: "混沌漩渦（3 選 1）", chaosHigh: "高品質混沌漩渦", corrupted: "腐化的混沌漩渦",
  skill: "記憶祭壇", essence: "精華祭壇", bossSoul: "首領之魂",
  well: "升級之井", guidance: "指引祭壇", blessed: "祝福指引", ascension: "昇華祭壇", destiny: "命運祭壇", maw: "末日之口",
  disintegration: "崩解祭壇", pot: "貪婪之壺", stash: "秘藏", hatred: "憎恨祭壇", strayMemory: "迷憶石", fallenStar: "墜星殘片",
  anitya: "祈願祠", smallSoul: "小魂祠", cat: "商人的貓", goldStone: "金礦石", dreamStone: "夢塵石",
};
const MOD_OF = { blessed: "blessed_guidance", pot: "pot_of_greed", disintegration: "spawn_disintegration", stash: "hidden_stash", destiny: "spawn_destiny", maw: "maw_of_doom", ascension: "spawn_ascension", hatred: "spawn_hatred", strayMemory: "stray_memory", fallenStar: "fallen_star" };

export function devOp(s, op, { commit, syncLoot, buildWorld }) {
  const run = s.run, w = s.world, content = s.content;
  if (!run) return { ok: false, reason: "沒有進行中的一局" };
  switch (op.type) {
    case "butcher": {
      if (!w) return { ok: false, reason: "不在房間裡" };
      const foes = w.entities.filter((e) => e.alive && e.type === "enemy");
      for (const e of foes) { e.invulnUntil = 0; e.hp = 0; killEntity(w, e, w.hero); }
      return { ok: true, count: foes.length };
    }
    case "clear": {
      if (!w) return { ok: false, reason: "不在房間裡" };
      return forceClearRoom(w);
    }
    case "miniboss": {
      if (!w) return { ok: false, reason: "不在房間裡" };
      if (op.effect && !MINIBOSS_EFFECT_IDS.includes(op.effect)) return { ok: false, reason: `沒有這個特技（${MINIBOSS_EFFECT_IDS.join("、")}）` };
      const zone = content.get(run.zoneId), id = op.enemyId ?? zone.params.encounters?.combat?.miniBossCandidates?.[0] ?? "enemy.bristlefoot";
      if (!content.has(id) || content.get(id).kind !== "enemy") return { ok: false, reason: `沒有這個敵人：${id}` };
      const h = w.hero, x = h.x + Math.cos(h.dir ?? 0) * 6, y = h.y + Math.sin(h.dir ?? 0) * 6;
      const e = createEnemy(w, id, x, y, { scale: w.encounter?.scale, miniBoss: true, spec: { miniBossEffect: op.effect ?? null } });
      emit(w, "miniboss.spawn", { entityId: e.id, contentId: id, x: e.x, y: e.y, effect: e.mbEffect?.id ?? null });
      return { ok: true, name: content.get(id).nameKey, effect: e.mbEffect?.id };
    }
    case "spawn": {
      if (!w) return { ok: false, reason: "不在房間裡" };
      const kind = op.kind;
      if (!SPAWN_KINDS[kind]) return { ok: false, reason: `沒有「${kind}」；可以放：${Object.keys(SPAWN_KINDS).join("、")}` };
      const h = w.hero, q = (v) => Math.round(v * 16) / 16;
      const at = { x: q(h.x + Math.cos(h.dir) * 3), y: q(h.y + Math.sin(h.dir) * 3) };
      const node = run.currentNode;
      run.roomProps = run.roomProps ?? {};
      const props = (run.roomProps[node] = run.roomProps[node] ?? []);
      if (kind === "chaos" || kind === "chaosHigh") addChaosChoices(content, run, node, at, { high: kind === "chaosHigh" });
      else if (kind === "corrupted") addCorruptedChoices(content, run, node, at);
      else if (kind === "skill" || kind === "essence" || kind === "bossSoul") {
        run.shrines[node] = { type: kind, x: at.x, y: at.y, used: false, ...(kind === "bossSoul" ? { bossDrop: content.get(run.zoneId).params.bossDrop ?? null } : {}) };
      } else if (kind === "goldStone" || kind === "dreamStone") {
        const k = STONE_KINDS[kind], z = run.zoneIndex ?? 0;
        const p = { kind, ...at, hits: k.hits, gold: k.gold ? k.gold[0] + k.gold[1] * z : 0, dust: k.dust ? k.dust[0] + k.dust[1] * z : 0, used: false };
        props.push(p);
        addEntity(w, { type: "prop", kind, team: "enemy", hittable: true, body: true, mass: 999, x: p.x, y: p.y, r: 0.55, hp: p.hits, maxHp: p.hits, armor: 0, oneDamage: true, statuses: {}, shields: [], propIndex: props.length - 1, gold: p.gold, dust: p.dust, unstoppable: true });
      } else if (MOD_OF[kind]) {
        const made = [];
        placeMoreProps(content, run, { mods: [`roommod.${MOD_OF[kind]}`] }, createRng(hashSeed(`${run.seed}:dev:${props.length}`)), () => at, made);
        for (const p of made) props.push({ ...p, locked: false }); // 測試：不用先清房
      } else {
        const g = content.has("roommod.spawn_guidance") ? content.get("roommod.spawn_guidance").params : { cost: 30, healRatio: 0.5 };
        props.push({ kind, ...at, ...(kind === "guidance" ? { cost: g.cost, healRatio: g.healRatio } : {}), used: false });
      }
      syncLoot();
      return commit("dev.spawn", { ok: true, name: SPAWN_KINDS[kind] }, { kind });
    }
    case "nocd":
      s.devNoCd = op.on ?? !s.devNoCd;
      if (w) w.devNoCd = s.devNoCd;
      return { ok: true, on: s.devNoCd };
    case "god":
      s.devGod = op.on ?? !s.devGod;
      if (w) w.devGod = s.devGod;
      return { ok: true, on: s.devGod };
    case "freeTravel":
      run.devFreeTravel = op.on ?? !run.devFreeTravel; // 地圖畫面讀這個旗標，讓任何節點都能點
      if (!run.devFreeTravel) delete run.devFreeTravel;
      return { ok: true, on: !!run.devFreeTravel };
    case "scout":
      run.devScout = op.on ?? !run.devScout;
      if (!run.devScout) delete run.devScout;
      return { ok: true, on: !!run.devScout };
    case "tp": {
      const n = run.map.nodes[op.node];
      if (!n) return { ok: false, reason: `沒有節點 ${op.node}（0–${run.map.nodes.length - 1}）` };
      if (run.phase === "room") { // 在房間裡：視為離開房間回到地圖
        run.phase = "map";
        s.world = null;
        s.view = "map";
      }
      // 規格的鄰接限制只在 enterNode 檢查：把目標暫時標成相鄰
      run.devTeleport = op.node;
      s.chooseNode(op.node);
      return { ok: true, node: op.node, type: n.type };
    }
    case "give": {
      const def = content.get(op.id);
      if (!def || (def.kind !== "skill" && def.kind !== "essence")) return { ok: false, reason: `找不到 ${op.id}` };
      if (!w) return { ok: false, reason: "進房間後才能拿（物品放在腳邊）" };
      const item = def.kind === "skill" ? { kind: "skill", id: def.id, level: Math.max(1, op.amount ?? 1) } : { kind: "essence", id: def.id, quality: Math.max(10, op.amount ?? 100) };
      const a = (run.uidSeq * 2.399) % (Math.PI * 2);
      dropItem(run, item, w.hero.x + Math.cos(a) * 1.2, w.hero.y + Math.sin(a) * 1.2);
      syncLoot();
      return commit("dev.give", { ok: true }, { id: def.id });
    }
    case "gold": run.gold = Math.max(0, (run.gold ?? 0) + op.amount); syncLoot(); return commit("dev.gold", { ok: true }, { amount: op.amount });
    case "dust": run.dust = Math.max(0, (run.dust ?? 0) + op.amount); syncLoot(); return commit("dev.dust", { ok: true }, { amount: op.amount });
    case "upgrade": {
      if (!ACTIVE_SLOTS.includes(op.slot)) return { ok: false, reason: "槽位要是 q／w／e／r" };
      if (op.index === undefined || op.index === null) {
        const sk = run.equipment.slots[op.slot];
        if (!sk) return { ok: false, reason: "這個槽沒有記憶" };
        sk.level = Math.max(1, (sk.level ?? 1) + op.delta);
        return commit("dev.upgrade", { ok: true, level: sk.level }, { slot: op.slot });
      }
      const g = run.equipment.gems[op.slot][op.index];
      if (!g) return { ok: false, reason: "這個插槽沒有精華" };
      g.quality = Math.max(10, g.quality + op.delta);
      return commit("dev.upgrade", { ok: true, quality: g.quality }, { slot: op.slot, index: op.index });
    }
    case "zone": {
      if (op.id) {
        if (!content.has(op.id) || content.get(op.id).kind !== "zone") return { ok: false, reason: `沒有區域 ${op.id}` };
        const plan = [...(run.zonePlan ?? [run.zoneId])];
        plan.splice(plan.indexOf(run.zoneId) + 1, 0, op.id); // 把指定區域插在目前區域後面
        run.zonePlan = plan;
      }
      if (!advanceZone(content, run)) return { ok: false, reason: "已經是最後一區" };
      s.world = null; s.view = "map";
      s.store.save(run);
      return { ok: true, zoneId: run.zoneId };
    }
    case "boss": { // 直接進首領房（略過首領前廳，src/run/boss_antechamber.js）
      const i = run.map.nodes.findIndex((n) => n.type === "boss");
      const r = devOp(s, { type: "tp", node: i }, { commit, syncLoot, buildWorld });
      if (r.ok && s.world?.nodeType === "antechamber") { finishAntechamber(s.run); buildWorld(); }
      return r;
    }
    case "fight": {
      const def = content.has(op.id) ? content.get(op.id) : null;
      if (!def?.boss) return { ok: false, reason: `${op.id} 不是首領` };
      const room = content.all("room").find((r) => r.params.specialBoss === def.id)
        ?? content.all("room").find((r) => r.params.type === "boss" && content.all("zone").some((z) => z.params.roomPools?.boss?.includes(r.id) && JSON.stringify(z.params.encounters?.boss ?? {}).includes(def.id)));
      if (!room) return { ok: false, reason: `找不到 ${op.id} 的房間` };
      run.devFight = { roomId: room.id, boss: def.id };
      const i = run.map.nodes.findIndex((n) => n.type === "boss");
      return devOp(s, { type: "tp", node: i }, { commit, syncLoot, buildWorld });
    }
    case "heal":
      if (w) { w.hero.hp = w.hero.maxHp; }
      return { ok: true };
    default:
      return { ok: false, reason: `不認得的操作 ${op.type}` };
  }
}
