// HD-2D 的預警：敵人招式的範圍預警、持續區域的外框、蓄力記憶的放出範圍——什麼時候出現、什麼時候收掉（跟舊畫面同一套時機），
// 以及每一幀交給場景描述的純資料（形狀＝模擬真正的判定形狀，原樣照抄、不壓扁；進度、顏色、透明度）。
// 呼叫者：view.js（handleEvents、update、setWorld）、scene_desc.js（describe）。不碰 three.js；畫成網格在 telegraph_mesh.js。
// 存放用 vfx.js 的預警表（createVfx：加、收、跟著移動、後援收掉），事件的處理照 event_fx.js 與 1.10 renderer.js 的 update（docs/hd2d/S5_TELEGRAPHS.md）。

import { clockNow } from "../../sim/areas.js";
import { chargePreviewOf } from "../../sim/skills/charge_preview.js"; // 蓄力記憶的放出範圍（只讀模擬）
import { createVfx, TELEGRAPH_COLORS, ZONE_TELEGRAPH_STYLE } from "../vfx.js";

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** 預警的外觀（照舊畫面 vfx.js drawTelegraph 的數字）：底色、隨進度長大的內層、外框（粗細＝世界單位；舊畫面 1 像素＝1/16 格）、快命中時外框閃白。 */
function look(tele, p, time) {
  const zone = !!tele.zone, aim = tele.style === "aim";
  if (zone) p = 0.3; // 持續區域：固定淡底、不填滿、不閃白
  const col = TELEGRAPH_COLORS[tele.style] ?? TELEGRAPH_COLORS.danger;
  const pulse = 0.75 + 0.25 * Math.sin((time * 1000) / 60); // 舊畫面用真實時間的毫秒 ÷ 60；這裡用畫面時間（同一個狀態畫兩次一樣）
  const fillA = aim ? 0.18 : 0.16 + p * 0.22;
  const edgeA = (0.55 + p * 0.45) * pulse;
  return {
    p,
    fill: [...col.fill, fillA * 0.6],
    inner: zone ? null : [...col.fill, aim ? 0.1 : 0.32],
    edge: [...col.edge, edgeA * (aim ? 0.5 : 0.85)],
    edgeWidth: (tele.style === "boss" ? 2 : 1) / 16,
    flash: p > 0.82 && !aim && !zone ? (p - 0.82) * 4 : 0,
  };
}

export function createTelegraphs() {
  const store = createVfx(); // 只用它的預警表（telegraphs、addTelegraph、removeTelegraph、syncTelegraph、reconcile）
  const zones = new Map(); // 持續區域的外框：編號 → 到期的畫面時間
  let zoneSeq = 0, now = 0;

  return {
    /** 模擬事件 → 加、移動、收掉預警（同 event_fx.js）。 */
    handleEvents(events) {
      for (const ev of events) {
        switch (ev.kind) {
          case "telegraph": store.addTelegraph(ev); break;
          case "telegraph.move": { const tele = store.telegraphs.get(ev.areaId); if (tele) store.syncTelegraph(ev.areaId, { ...tele.shape, x: ev.x, y: ev.y }); break; }
          case "telegraph.cancel": case "area.hit": store.removeTelegraph(ev.areaId); break;
          case "ink.zone": {
            const style = ZONE_TELEGRAPH_STYLE[ev.style in ZONE_TELEGRAPH_STYLE ? ev.style : "ink"];
            if (!style) break;
            const id = `zone${++zoneSeq}`;
            store.addTelegraph({ areaId: id, shape: { kind: "circle", x: ev.x, y: ev.y, r: ev.r }, style, zone: true });
            zones.set(id, now + ev.seconds);
            break;
          }
        }
      }
    },
    /** 每幀的更新步驟（time＝畫面時間，秒）：後援收掉、持續區域到期、會移動的預警跟著模擬實體（同 renderer.js update 的順序）。 */
    update(world, time) {
      now = time;
      if (world) store.reconcile(world, time);
      for (const [id, until] of zones) if (time > until) { zones.delete(id); store.removeTelegraph(id); }
      if (!world) return;
      for (const tele of store.telegraphs.values()) {
        if (tele.zone) continue;
        const area = world.entities.find((e) => e.id === tele.areaId);
        if (area?.alive) tele.shape = area.shape;
      }
    },
    /** 換房間：全部收掉。 */
    clear() { store.telegraphs.clear(); zones.clear(); },

    /**
     * 這一幀的預警（純資料，畫的順序）：持續區域 → 一般預警 → 自己的蓄力範圍。
     * 每一筆 { id, source: "zone"|"area"|"charge", shape（模擬的判定形狀，原樣）, style, p（0..1）, fill, inner, edge（[r, g, b, a]，顏色 0–255）, edgeWidth（世界單位）, flash }。
     */
    describe(world, time) {
      const out = [];
      const add = (id, source, tele, p) => out.push({ id, source, shape: { ...tele.shape }, style: tele.style ?? "danger", ...look(tele, p, time) });
      for (const tele of store.telegraphs.values()) if (tele.zone) add(tele.areaId, "zone", tele, 0);
      for (const tele of store.telegraphs.values()) {
        if (tele.zone) continue;
        const span = Math.max(1, tele.hitTick - tele.startTick);
        add(tele.areaId, "area", tele, clamp01((clockNow(world, tele.clock) - tele.startTick) / span));
      }
      const charging = world.hero?.alive ? chargePreviewOf(world, world.hero) : null; // 只畫自己的英雄
      if (charging) charging.shapes.forEach((shape, i) => add(`charge${i}`, "charge", { shape, style: "hero" }, charging.range ? 0 : Math.max(0.04, Math.min(1, charging.k))));
      return out;
    },
  };
}
