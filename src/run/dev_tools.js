// 測試用指令（使用者要求的控制台，介面在 src/ui/dev_console.js；session.dev(op) 呼叫這裡）。
// 這些操作會改變一局的狀態，不屬於正常遊戲流程（回放與平衡測試不使用）。
//   butcher          殺死場上所有敵人
//   clear            直接通關目前房間（所有區段、祭壇、出口照常出現）
//   nocd(on)         記憶沒有冷卻（world.devNoCd，hero.js 每 tick 清冷卻、補滿充能）
//   god(on)          無敵：生命最少鎖 1（world.devGod，combat.js 檢查）
//   tp(node)         直接前往地圖上任一節點（不必相鄰）；freeTravel(on) 讓地圖可以點任何節點
//   give(kind,id,n)  拿一個記憶（n＝等級）或精華（n＝品質）放到腳邊
//   gold(n)／dust(n) 加金幣／夢塵（可為負）
//   upgrade(slot, index?, delta)  記憶等級 ±delta（index 省略）；精華品質 ±delta（index 0–2）
//   zone(id?)        跳到下一個區域（給 id＝指定區域，例 zone.pivotlight）；boss()：前往首領房
//   fight(bossId)    直接打任何首領（含特殊首領）：用它的房間（params.specialBoss 或所屬區域的首領房）

import { killEntity } from "../sim/combat.js";
import { forceClearRoom } from "../sim/encounter.js";
import { ACTIVE_SLOTS, dropItem, advanceZone } from "./run.js";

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
    case "boss": {
      const i = run.map.nodes.findIndex((n) => n.type === "boss");
      return devOp(s, { type: "tp", node: i }, { commit, syncLoot, buildWorld });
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
