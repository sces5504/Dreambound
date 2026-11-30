// 圖鑑的敵人／首領預覽世界（不畫圖，只建世界與推進；main.js 負責畫）：
//   makeEnemyPreviewWorld：該區域的房間裡放這隻敵人（不會死）和一個無敵的英雄繞著牠走，讓牠出招。
//   stepEnemyPreviewWorld：推進一 tick（英雄依「情境」保持距離繞圈），回傳這 tick 的事件。
//   findEnemyMoves：在背景快速模擬幾種情境（一般、貼身、遠距、困難池、低血量相位），找出每個招式第一次出現的情境與 tick，
//                   讓圖鑑「點招式 → 直接看那一招」：用同一情境重建世界、快轉到出招前一點再播放（模擬是確定性的，所以一定重現）。
// 呼叫者：src/main.js（圖鑑小框預覽、點招式播放）。

import { createWorld, stepWorld, drainEvents } from "../sim/world.js";
import { newRun } from "./run.js";

/** 預覽情境：range＝英雄和敵人保持的距離；hard＝困難／夢魘招式池；hpFrac＝把生命鎖在這個比例（低血量才出的相位招式）。 */
export const PREVIEW_SCENARIOS = [
  { id: "normal" },
  { id: "near", range: 2.5 },
  { id: "far", range: 11 },
  { id: "hard", hard: true },
  { id: "low", hpFrac: 0.45 },
  { id: "lowest", hpFrac: 0.15 },
  { id: "hardLow", hard: true, hpFrac: 0.3 },
];

function previewRoomFor(content, def) {
  const special = content.all("room").find((r) => r.params?.specialBoss === def.id);
  if (special) return special.id;
  const zone = content.all("zone").find((z) => z.refs?.enemies?.includes(def.id)) ?? content.get("zone.duskhusk");
  const pools = zone.params.legacyRoomPools ?? zone.params.roomPools; // 舊的矩形房：英雄往北走就開戰（原版房間要走進區段，預覽腳本不適用）
  return def.boss ? pools.boss[0] : pools.combat[0];
}

export function makeEnemyPreviewWorld(content, def, scenario = PREVIEW_SCENARIOS[0]) {
  const roomId = previewRoomFor(content, def);
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const scale = { hp: 1, damage: 0, ...(scenario.hard ? { hardBoss: true } : {}) };
  const encounter = def.boss
    ? { kind: "boss", boss: def.id, scale, initialDelay: 0.1 }
    : { kind: "waves", scale, initialDelay: 0.1, waves: [{ enemies: [{ id: def.id }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] };
  const w = createWorld({ content, roomId, roomSeed: 5, nodeType: def.boss ? "boss" : "combat", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.hero.maxHp = w.hero.hp = 1e6;
  return { world: w, def, t: 0, enemy: true, scenario };
}

/** 預覽時英雄和敵人保持的距離：首領遠一點看全招式。 */
const keepRange = (p, e) => p.scenario?.range ?? (e.boss ? 6 : 3.5);

/** 推進一 tick，回傳事件（呼叫者決定要不要畫）。 */
export function stepEnemyPreviewWorld(p) {
  const w = p.world, h = w.hero;
  p.t++;
  const foe = w.entities.find((e) => e.alive && e.type === "enemy" && e.contentId === p.def.id) ?? w.entities.find((e) => e.alive && e.type === "enemy");
  const frac = p.scenario?.hpFrac ?? 1;
  for (const e of w.entities) if (e.alive && e.type === "enemy") e.hp = Math.max(1, Math.round(e.maxHp * (e.contentId === p.def.id ? frac : 1))); // 不會死（生命鎖在情境比例）
  let mx = 0, my = p.t < 40 ? -1 : 0;
  if (foe && p.t >= 40) {
    const dx = foe.x - h.x, dy = foe.y - h.y, d = Math.hypot(dx, dy) || 1;
    const want = keepRange(p, foe);
    const radial = d > want + 1 ? 1 : d < want - 1 ? -1 : 0; // 保持距離
    const side = Math.sin(p.t / 70) > 0 ? 1 : -1; // 左右繞
    mx = (dx / d) * radial + (-dy / d) * side * 0.6; my = (dy / d) * radial + (dx / d) * side * 0.6;
    const n = Math.hypot(mx, my) || 1; mx /= n; my /= n;
  }
  const cmd = { mx: Math.round(mx * 16) / 16, my: Math.round(my * 16) / 16, ax: foe?.x ?? h.x, ay: foe?.y ?? h.y - 3, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
  stepWorld(w, cmd);
  h.hp = h.maxHp;
  return drainEvents(w);
}

/**
 * 找出這隻敵人每個招式（enemy.action 的名稱）第一次出現的情境與 tick。
 * @returns {Array<{ key, scenario, tick }>} 依資料裡 params.moves 的順序，資料沒有的動作（例：登場吼叫、瞬移）排在後面。
 */
export function findEnemyMoves(content, def, { seconds = 75 } = {}) {
  const found = new Map();
  const limit = Math.round(seconds * 60);
  for (const scenario of PREVIEW_SCENARIOS) {
    if (!def.boss && (scenario.hard || scenario.hpFrac)) continue; // 一般敵人沒有困難池與相位
    let p;
    try { p = makeEnemyPreviewWorld(content, def, scenario); } catch { continue; }
    for (let i = 0; i < limit; i++) {
      for (const ev of stepEnemyPreviewWorld(p)) {
        if (ev.kind !== "enemy.action") continue;
        const who = p.world.entities.find((e) => e.id === ev.entityId);
        if (who?.contentId !== def.id || found.has(ev.action)) continue;
        found.set(ev.action, { key: ev.action, scenario: scenario.id, tick: p.world.tick });
      }
    }
  }
  const order = Object.keys(def.params?.moves ?? {});
  return [...found.values()].sort((a, b) => (order.indexOf(a.key) + 1 || 999) - (order.indexOf(b.key) + 1 || 999));
}
