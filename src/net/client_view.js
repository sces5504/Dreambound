// 客端的「觀看世界」：一個長得像 world 的物件，畫面（src/render）與介面（src/ui/hud.js）照平常的方式讀它。
// 房間幾何由客端用同一份內容自己建（原版房間的佈局是純資料，不用傳）；其餘欄位每收到一份狀態就更新。
// 同一個房間裡一直是同一個物件（畫面靠物件是否換了來判斷換房間）。呼叫者：src/net/client.js。

import { buildRoomLayout } from "../sim/room_build.js";
import { createRng } from "../sim/rng.js";
import { reviveState } from "./snapshot.js";

const OWN_KEYS = new Set(["content", "room", "entities", "heroes", "hero", "loot", "lootByPlayer", "seat", "isView", "events", "tick", "enemyClock", "roomId", "roomSeed", "nodeType"]);

/** 進房：建房間幾何與空的觀看世界。msg＝房主的 "room" 訊息。 */
export function createRoomView(content, msg) {
  const view = {
    isView: true, // 這不是模擬的 world：不能拿去 stepWorld
    content, roomId: msg.roomId, roomSeed: msg.roomSeed, nodeType: msg.nodeType,
    tick: msg.tick, enemyClock: msg.tick, seat: msg.seat,
    entities: [], heroes: [], events: [], flags: {}, loot: { items: [], shrine: null, held: null },
  };
  // 房間幾何：跟房主一樣的建法（原版房間不抽亂數；舊的矩形房會抽，用同一個種子）
  view.room = buildRoomLayout({ rng: createRng(msg.roomSeed), content, flags: view.flags, entities: [] }, content.get(msg.roomId));
  Object.defineProperty(view, "hero", { get: () => view.heroes[view.seat] ?? view.heroes[0] ?? null, enumerable: false }); // world.hero＝自己的英雄
  return view;
}

/** 收到新狀態：把純資料還原成畫面用的物件，更新觀看世界。位置之後由 client.js 每幀覆寫（平滑／預測）。 */
export function updateRoomView(view, state, refs, seat) {
  view.seat = seat;
  const live = reviveState(state, refs);
  for (const key of Object.keys(view)) if (!OWN_KEYS.has(key) && !(key in live)) delete view[key];
  for (const key of Object.keys(live)) if (!OWN_KEYS.has(key) && key !== "order") view[key] = live[key];
  view.entities = live.order.map((id) => live.entities[id]).filter(Boolean);
  view.heroes = live.heroes.map((id) => live.entities[id]).filter(Boolean);
  view.lootByPlayer = live.loot ?? [];
  view.loot = view.lootByPlayer[seat] ?? view.lootByPlayer[0] ?? view.loot;
  // 房間會變的部分：區段狀態、進行中的區段、關著的房門格
  const room = view.room, dyn = live.room;
  if (dyn) {
    (room.sections ?? []).forEach((s, i) => { if (dyn.sections[i] !== undefined && dyn.sections[i] !== null) s.state = dyn.sections[i]; });
    room.activeSection = dyn.active >= 0 ? room.sections[dyn.active] : null;
    if (room.grid?.closed) { room.grid.closed.fill(0); for (const i of dyn.closed) room.grid.closed[i] = 1; }
  }
}
