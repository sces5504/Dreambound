// HD-2D 覆蓋層：模擬事件 → 傷害數字、浮空字、準星、橫幅（只放進覆蓋層的狀態，不畫）。
// 呼叫者：hd2d/overlay.js（handleEvents）。數字與標記的格式、顏色、文字、壽命照舊畫面 src/render/event_fx.js 的同一個分支（逐項對照）。
// 這一份只接覆蓋層需要、而且跟首領或戰鬥直接有關的事件（命中、治療、格擋、破防、首領標記與轉階、幻象現身點、清房）；
// event_fx.js 其他會加浮空字或橫幅的分支（詛咒、首領之魂、商店、升級…）還沒接。
// 之後如果新畫面直接跑 event_fx.js（特效那一套），把 overlay.store 當成它的 markers 與 vfx.number 交給它，這一份就可以刪掉（docs/hd2d/S7_OVERLAY.md）。

import { t } from "../../content/locale.js";

/** events＝這一幀的事件；world＝房間（只讀）；store＝覆蓋層的狀態 { number(x, y, amount, opts), markers }。 */
export function overlayEvents(events, world, store) {
  const { markers } = store;
  for (const ev of events) {
    switch (ev.kind) {
      case "hit":
        if (ev.targetTeam === "enemy") store.number(ev.x, ev.y, ev.amount, { crit: ev.crit, color: ev.dmgType === "magic" ? (ev.crit ? "#9ff4ff" : "#a8e8ff") : undefined });
        else if (ev.targetType === "summon") store.number(ev.x, ev.y, ev.amount, { color: "#ffb0a0" });
        else store.number(ev.x, ev.y, ev.amount, { color: "#ff6a5a" });
        break;
      case "heal": store.number(ev.x, ev.y, ev.amount, { color: "#8dff9a" }); break;
      case "parry": markers.push({ kind: "text", text: t("fx.parry"), x: ev.x, y: ev.y, t: 0, life: 0.9, color: "#ffe2a0" }); break;
      case "stagger": markers.push({ kind: "text", text: t("fx.stagger"), x: ev.x, y: ev.y - 1, t: 0, life: 1.0, color: "#ffd27a" }); break;
      case "ink.phantom": markers.push({ kind: "reticle", x: ev.x, y: ev.y, t: 0, life: ev.seconds ?? 1 }); break;
      case "boss.phase":
        markers.push({ kind: "text", text: t(ev.rage === undefined ? "fx.bossRage" : ev.rage ? "fx.inkRage" : "fx.inkPhase"), x: ev.x, y: ev.y - 4, t: 0, life: 1.6, color: "#ffb070", big: true });
        break;
      case "boss.mark": markers.push({ kind: "reticle", id: ev.targetId, t: 0, life: ev.seconds }); break;
      case "room.clear": markers.push({ kind: "banner", text: ev.boss ? "" : t("fx.cleared"), t: 0, life: 1.6 }); break;
    }
  }
}
