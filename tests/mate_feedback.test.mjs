// 多人：隊友造成的畫面回饋（鏡頭震動等）調輕的規則（src/render/mate_feedback.js），以及預警的後援清理（src/render/vfx.js reconcile）。

import { feedbackScale, MATE_FEEDBACK } from "../src/render/mate_feedback.js";
import { createVfx } from "../src/render/vfx.js";

const world = {
  entities: [{ id: 1, type: "hero", x: 5, y: 5 }, { id: 2, type: "hero", x: 9, y: 5 }, { id: 10, type: "enemy" }, { id: 11, type: "enemy", boss: true }, { id: 20, type: "area", alive: true }],
  heroes: [{ id: 1, x: 5, y: 5 }, { id: 2, x: 9, y: 5 }],
};
const mine = { localId: 1, mate: false }, mates = { localId: 1, mate: true };

export default {
  "隊友的事件只留一點點畫面回饋；自己的、打到自己的、首領的招式照常"(t) {
    t.ok(MATE_FEEDBACK > 0 && MATE_FEEDBACK <= 0.15, "隊友的比例很低");
    t.eq(feedbackScale({ kind: "hit", targetType: "enemy", targetId: 10, sourceId: 1 }, world, mine), 1, "自己打到怪");
    t.eq(feedbackScale({ kind: "hit", targetType: "enemy", targetId: 10, sourceId: 2 }, world, mates), MATE_FEEDBACK, "隊友打到怪");
    t.eq(feedbackScale({ kind: "skill.fx", skillId: "x" }, world, mates), MATE_FEEDBACK, "隊友放技能");
    t.eq(feedbackScale({ kind: "skill.fx", skillId: "x" }, world, mine), 1, "自己放技能");
    t.eq(feedbackScale({ kind: "death", entityId: 10 }, world, mates), MATE_FEEDBACK, "隊友殺掉小怪");
  },
  "英雄受傷：只有自己被打才有紅閃與大震動（不管這個事件算在誰頭上）"(t) {
    t.eq(feedbackScale({ kind: "hit", targetType: "hero", targetId: 1, sourceId: 10 }, world, mates), 1, "隊友那一段事件裡打到我");
    t.eq(feedbackScale({ kind: "hit", targetType: "hero", targetId: 2, sourceId: 10 }, world, mine), MATE_FEEDBACK, "我這一段事件裡打到隊友");
    t.eq(feedbackScale({ kind: "hero.death", x: 5, y: 5 }, world, mates), 1, "倒下的是我");
    t.eq(feedbackScale({ kind: "hero.death", x: 9, y: 5 }, world, mine), MATE_FEEDBACK, "倒下的是隊友");
  },
  "首領的招式不算隊友造成的：照常（事件名稱 boss…、出手者是首領、首領的範圍攻擊）"(t) {
    t.eq(feedbackScale({ kind: "boss.roar", entityId: 11 }, world, mates), 1);
    t.eq(feedbackScale({ kind: "enemy.dash", entityId: 11 }, world, mates), 1, "出手者是首領");
    t.eq(feedbackScale({ kind: "enemy.dash", entityId: 10 }, world, mates), MATE_FEEDBACK, "小怪衝向隊友");
    t.eq(feedbackScale({ kind: "area.hit", areaId: 20 }, world, mates, () => 11), 1, "首領的範圍攻擊（出手者從預警表查）");
    t.eq(feedbackScale({ kind: "area.hit", areaId: 20 }, world, mates, () => 10), MATE_FEEDBACK, "小怪打隊友的範圍攻擊");
  },
  "預警的後援清理：範圍已經不在世界裡超過 0.6 秒還沒被收掉 → 收掉；還在的、畫面自己加的持續區域不動"(t) {
    const vfx = createVfx();
    const shape = { kind: "circle", x: 0, y: 0, r: 1 };
    vfx.addTelegraph({ areaId: 20, shape, style: "danger" }); // 範圍還在
    vfx.addTelegraph({ areaId: 21, shape, style: "danger" }); // 範圍已經沒了（收掉的事件沒送到）
    vfx.addTelegraph({ areaId: "zone1", shape, style: "frost", zone: true }); // 畫面自己管的
    vfx.reconcile(world, 10);
    t.eq([...vfx.telegraphs.keys()], [20, 21, "zone1"], "剛發現不見：先等一下（事件可能晚幾個 tick 到）");
    vfx.reconcile(world, 10.5);
    t.ok(vfx.telegraphs.has(21), "0.5 秒：還在等");
    vfx.reconcile(world, 10.7);
    t.eq([...vfx.telegraphs.keys()], [20, "zone1"], "超過 0.6 秒：收掉");
    // 中途又出現（客端的狀態晚一點才到）→ 重新計時
    vfx.addTelegraph({ areaId: 22, shape, style: "danger" });
    vfx.reconcile(world, 11);
    world.entities.push({ id: 22, type: "area", alive: true });
    vfx.reconcile(world, 11.5);
    world.entities.pop();
    vfx.reconcile(world, 11.8);
    t.ok(vfx.telegraphs.has(22), "重新計時後還沒到 0.6 秒");
  },
};
