// 多人：隊友造成的畫面回饋（鏡頭震動等）調輕的規則（src/render/mate_feedback.js），以及預警的後援清理（src/render/vfx.js reconcile）。

import { feedbackScale, MATE_FEEDBACK, dispatchWithMates } from "../src/render/mate_feedback.js";
import { createVfx } from "../src/render/vfx.js";

const world = {
  entities: [{ id: 1, type: "hero", x: 5, y: 5 }, { id: 2, type: "hero", x: 9, y: 5 }, { id: 10, type: "enemy" }, { id: 11, type: "enemy", boss: true }, { id: 20, type: "area", alive: true }],
  heroes: [{ id: 1, x: 5, y: 5 }, { id: 2, x: 9, y: 5 }],
};
const mine = { localId: 1, mate: false }, mates = { localId: 1, mate: true };

export default {
  "照規則交出事件（兩套畫面共用）：單人整批照常；隊友的事件跑完只留增加量的一小部分，閃光顏色、波紋、褪色還原"(t) {
    const fresh = () => ({ cam: { shake: 0.1 }, juice: { flash: 0.2, flashColor: [1, 1, 1], aberration: 0, zoomKick: 0, wave: "舊的波紋", desat: 0 } });
    // 假的事件處理：每個事件都震 0.5、閃 0.6 紅、色差 1、推近 0.03、新波紋、褪色
    const hitAll = (state, seen) => (list) => { for (const ev of list) { seen.push(list.length); state.cam.shake += 0.5; Object.assign(state.juice, { flash: 0.6, flashColor: [1, 0, 0], aberration: 1, zoomKick: 0.03, wave: "新的", desat: 0.01 }); } };
    const solo = fresh(), seenSolo = [];
    dispatchWithMates([{ kind: "a" }, { kind: "b" }], world, null, { run: hitAll(solo, seenSolo), juice: solo.juice, cam: solo.cam });
    t.eq(seenSolo, [2, 2], "單人：整批一次交出去");
    t.ok(Math.abs(solo.cam.shake - 1.1) < 1e-9 && solo.juice.wave === "新的", "單人：照常");
    const mate = fresh(), seen = [];
    dispatchWithMates([{ kind: "skill.fx", skillId: "x" }], world, mates, { run: hitAll(mate, seen), juice: mate.juice, cam: mate.cam });
    const k = MATE_FEEDBACK, near = (a, b) => Math.abs(a - b) < 1e-9;
    t.ok(near(mate.cam.shake, 0.1 + 0.5 * k), `震動只留 ${k}：${mate.cam.shake}`);
    t.ok(near(mate.juice.flash, 0.2 + 0.4 * k), `閃光只留增加量的 ${k}：${mate.juice.flash}`);
    t.eq(mate.juice.flashColor, [1, 1, 1], "原本就在閃：顏色還原");
    t.ok(near(mate.juice.aberration, k) && near(mate.juice.zoomKick, 0.03 * k), "色差、推近只留一點點");
    t.eq([mate.juice.wave, mate.juice.desat], ["舊的波紋", 0], "波紋、褪色還原");
    const boss = fresh();
    dispatchWithMates([{ kind: "boss.roar", entityId: 11 }], world, mates, { run: hitAll(boss, []), juice: boss.juice, cam: boss.cam });
    t.ok(near(boss.cam.shake, 0.6) && boss.juice.wave === "新的", "首領的招式：照常");
  },
  "隊友的事件只留一點點畫面回饋；自己的、打到自己的、首領的招式照常"(t) {
    t.ok(MATE_FEEDBACK > 0 && MATE_FEEDBACK <= 0.15, "隊友的比例很低");
    t.eq(feedbackScale({ kind: "hit", targetType: "enemy", targetId: 10, sourceId: 1 }, world, mine), 1, "自己打到怪");
    t.eq(feedbackScale({ kind: "hit", targetType: "enemy", targetId: 10, sourceId: 2 }, world, mates), MATE_FEEDBACK, "隊友打到怪");
    t.eq(feedbackScale({ kind: "skill.fx", skillId: "x" }, world, mates), MATE_FEEDBACK, "隊友放技能");
    t.eq(feedbackScale({ kind: "skill.fx", skillId: "x" }, world, mine), 1, "自己放技能");
    t.eq(feedbackScale({ kind: "death", targetId: 10, contentId: "enemy.x", boss: false, miniBoss: false }, world, mates), MATE_FEEDBACK, "隊友殺掉小怪（事件形狀同 combat.js）");
    t.eq(feedbackScale({ kind: "death", targetId: 11, contentId: "enemy.boss", boss: true }, world, mates), 1, "隊友補了首領最後一刀：首領倒下的演出照常");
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
  "預警的後援清理：範圍曾經在、現在不在了超過 0.6 秒還沒被收掉 → 收掉；還在的、不是範圍實體發的（自訂編號、畫面自己加的）不動"(t) {
    const vfx = createVfx();
    const shape = { kind: "circle", x: 0, y: 0, r: 1 };
    const w = { entities: [{ id: 20, type: "area", alive: true }, { id: 21, type: "area", alive: true }], heroes: [] };
    vfx.addTelegraph({ areaId: 20, shape, style: "danger" }); // 範圍一直在
    vfx.addTelegraph({ areaId: 21, shape, style: "danger" }); // 等一下範圍沒了，但「收掉」的事件沒送到
    vfx.addTelegraph({ areaId: -300, shape, style: "ink" }); // 房間修飾器的落雷：自訂編號，沒有範圍實體
    vfx.addTelegraph({ areaId: 0, shape, style: "hero" }); // 記憶自己發的預警
    vfx.addTelegraph({ areaId: "zone1", shape, style: "frost", zone: true }); // 畫面自己管的持續區域
    vfx.reconcile(w, 10);
    w.entities[1].alive = false;
    vfx.reconcile(w, 10.1);
    t.eq(vfx.telegraphs.size, 5, "剛發現不見：先等一下（事件可能晚幾個 tick 到）");
    vfx.reconcile(w, 10.6);
    t.ok(vfx.telegraphs.has(21), "0.5 秒：還在等");
    vfx.reconcile(w, 10.8);
    t.eq([...vfx.telegraphs.keys()], [20, -300, 0, "zone1"], "超過 0.6 秒：只收掉那一個；沒有範圍實體的預警放 5 秒也不動");
    vfx.reconcile(w, 15.8);
    t.eq([...vfx.telegraphs.keys()], [20, -300, 0, "zone1"]);
    // 中途又出現（客端的狀態晚一點才到）→ 重新計時
    w.entities[0].alive = false;
    vfx.reconcile(w, 16);
    w.entities[0].alive = true;
    vfx.reconcile(w, 16.5);
    w.entities[0].alive = false;
    vfx.reconcile(w, 16.8);
    t.ok(vfx.telegraphs.has(20), "重新計時後還沒到 0.6 秒");
  },
};
