// HD-2D 覆蓋層：模擬事件 → 傷害數字、浮空字、準星、橫幅（只放進覆蓋層的狀態，不畫）。
// 呼叫者：hd2d/overlay.js（handleEvents）。數字與標記的格式、顏色、文字、壽命照舊畫面 src/render/event_fx.js 的同一個分支（逐項對照）。
// 這一份只接覆蓋層需要、而且跟首領或戰鬥直接有關的事件（命中、治療、格擋、破防、首領標記與轉階、幻象現身點、清房）；
// #38 加上：幻膚（mirage_fx.js handle）、詛咒與清醒夢（curse_fx.js handle）的浮空字與橫幅；它們的 pixelfx 特效等 #34 的通用特效路徑。
// event_fx.js 其他會加浮空字或橫幅的分支（首領之魂、商店、升級…）還沒接。
// 之後如果新畫面直接跑 event_fx.js（特效那一套），把 overlay.store 當成它的 markers 與 vfx.number 交給它，這一份就可以刪掉（docs/hd2d/S7_OVERLAY.md）。

import { t } from "../../content/locale.js";
import { mirageColor } from "../mirage_fx.js";

/** events＝這一幀的事件；world＝房間（只讀）；store＝覆蓋層的狀態 { number(x, y, amount, opts), markers }。 */
export function overlayEvents(events, world, store) {
  const { markers } = store;
  const mirageText = (key, x, y, color) => markers.push({ kind: "text", text: t(key), x, y: y - 1, t: 0, life: 0.9, color }); // 同 mirage_fx.js text
  const curseText = (str, x, y, color, life = 1) => markers.push({ kind: "text", text: str, x, y: y - 1.6, t: 0, life, color }); // 同 curse_fx.js text
  const banner = (str, color) => markers.push({ kind: "banner", text: str, t: 0, life: 1.8, color }); // 同 curse_fx.js banner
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
      // 幻膚（mirage_fx.js handle 的浮空字）
      case "mirage.break": mirageText("fx.mirage.break", ev.x, ev.y, mirageColor(world, ev.skin)); break;
      case "mirage.delusional": if (ev.first) mirageText("fx.mirage.delusional", ev.x, ev.y, "#ff8ac4"); break;
      case "mirage.healReduced": mirageText("fx.mirage.healReduced", ev.x, ev.y - 0.6, "#ff7a5a"); break;
      case "mirage.delusionIgnored": mirageText("fx.mirage.ignored", ev.x, ev.y, "#d8ccff"); break;
      case "mirage.silenced": // 1.10：封語的咒印特效沒在播才出字；這裡看同一句字還在不在（假設：咒印特效等 #34）
        if (!markers.some((m) => m.kind === "text" && m.text === t("fx.mirage.silenced"))) mirageText("fx.mirage.silenced", ev.x, ev.y, "#b8a8ff");
        break;
      case "mirage.shieldBreak": mirageText("fx.mirage.shieldBreak", ev.x, ev.y, "#ffc090"); break;
      // 詛咒與清醒夢（curse_fx.js handle 的浮空字與橫幅）
      case "curse.anchorSnap": curseText(t("fx.curse.anchorSnap"), ev.x, ev.y, "#ff8ad0"); break;
      case "curse.seal": {
        const name = t(`ui.slot.${ev.slot}`) === `ui.slot.${ev.slot}` ? ev.slot.toUpperCase() : t(`ui.slot.${ev.slot}`);
        curseText(t("fx.curse.sealed").replace("{name}", name), ev.x, ev.y, "#c4b8ff");
        break;
      }
      case "curse.sleepwalk": curseText(t("fx.curse.sleepwalk"), ev.x, ev.y, "#b8c8ff", 0.8); break;
      case "lucid.levelUp": curseText(`Lv ${ev.level + 1}`, ev.x, ev.y, "#ffb0a0", 0.8); break;
      case "lucid.marsh":
        banner(t("fx.lucid.marshChosen"), "#ffa59e");
        if (ev.curse) banner(t("fx.rmm.curse").replace("{name}", t(`rmm.curse.${ev.curse.id}`)), "#ff8a9a");
        if (ev.gold) curseText(`+${ev.gold}`, ev.x, ev.y, "#ffd36a");
        if (ev.dust) curseText(`+${ev.dust}`, ev.x, ev.y, "#9adfff");
        break;
    }
  }
}
