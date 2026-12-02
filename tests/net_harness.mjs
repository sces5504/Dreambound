// 多人連線測試的共用工具：一場「房主＋一位客端」透過假網路的對局（tests/net_core.test.mjs 與量測腳本用）。

import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";
import { chooseNextNode } from "../src/bot/route.js";
import { contentRefs } from "../src/net/snapshot.js";
import { createHub } from "../src/net/transport_memory.js";
import { createHost } from "../src/net/host.js";
import { createClient } from "../src/net/client.js";

export const content = createContent(), refs = contentRefs(content);
export const TICK = 1000 / 60;
export const PLAYERS = [{ id: "host", heroId: "hero.verdedge" }, { id: "guest", heroId: "hero.flinttrail" }];
export const idle = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
export const wire = (x) => JSON.parse(JSON.stringify(x));
export function deepEq(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => k in b && deepEq(a[k], b[k]));
}

/** 一場兩人連線：房主＋一位客端。net＝假網路設定。 */
export function match({ net = {}, seed = 21, players = PLAYERS } = {}) { // players：每個座位的角色（預設房主女武神、客端硝徑）
  const hub = createHub(net);
  const session = createSession({ content, storage: createMemoryStorage(), coop: true, onWorldCreated: (w) => { w.strictHero = true; } });
  session.newCoopRun({ seed, players });
  session.chooseNode(session.forPlayer(0, () => chooseNextNode(session.run, { targetRooms: 7 })));
  const host = createHost({ session, transport: hub.endpoint("host"), refs, maxSeats: players.length, names: ["房主", "朋友"], now: () => hub.now });
  const client = createClient({ transport: hub.endpoint("guest"), hostId: "host", content, refs, name: "朋友", playerId: "guest" });
  client.hello();
  const m = { hub, session, host, client, frame: null, maxError: 0, sumError: 0, frames: 0, clientCmd: null, hostCmd: null, eventsSeen: 0 };
  /** 推進 n 個 tick。hostCmd／clientCmd 可以是函式（每 tick 算）或固定命令；沒給＝機器人。 */
  m.run = (n, { hostCmd = null, clientCmd = null, until = null, hostSkip = null } = {}) => { // hostSkip(i)＝這一輪房主不跑（模擬房主的電腦跑不滿 60 次／秒）
    for (let i = 0; i < n; i++) {
      const w = session.world;
      if (session.view !== "room" || !w) break;
      const hc = hostCmd ? (typeof hostCmd === "function" ? hostCmd(w) : hostCmd) : session.forPlayer(0, () => (w.heroes[0].alive ? withLoot(w, 0, () => autopilot(w)) : null));
      if (m.client.ready && m.frame && !m.offline) { // m.offline：模擬客端斷線（不送任何東西）
        const view = m.frame.world;
        const cc = clientCmd ? (typeof clientCmd === "function" ? clientCmd(view) : clientCmd) : view.hero?.alive ? autopilot(view) : idle;
        m.client.sendInput(cc);
      }
      if (!hostSkip?.(i)) host.tick(hc);
      // 過房提案：機器人在出口按了 F → 被請去選目的地（房主直接選；客端看到 mapReq 變大就送一次性操作）
      if (!hostCmd && session.view === "room" && session.forPlayer(0, () => session.requestMap)) session.forPlayer(0, () => { session.requestMap = false; session.proposeNode(chooseNextNode(session.run, { targetRooms: 7 })); });
      const mreq = m.frame?.world.loot?.ui?.mapReq;
      if (!clientCmd && mreq !== undefined && m.client.run) { if (m.mapReq !== undefined && mreq > m.mapReq) m.client.act("travel", { node: chooseNextNode({ ...m.client.run, cleared: m.client.run.cleared ?? [] }, { targetRooms: 7 }) }); m.mapReq = mreq; }
      hub.advance(TICK);
      if (!m.offline) m.frame = m.client.frame(hub.now) ?? m.frame;
      if (m.frame) {
        m.eventsSeen += m.frame.events.length;
        m.frames++;
        const mine = m.frame.world.hero, real = session.world?.heroes[m.client.seat];
        if (mine && real && session.world === w) { const err = Math.hypot(mine.x - real.x, mine.y - real.y); m.maxError = Math.max(m.maxError, err); m.sumError += err; }
      }
      if (until?.(m)) break;
    }
    return m;
  };
  return m;
}
export const withLoot = (w, i, fn) => { const keep = w.loot; w.loot = w.lootByPlayer?.[i] ?? keep; try { return fn(); } finally { w.loot = keep; } };
/** 讓網路上還在飛的訊息都送到（不再推進模擬）。 */
export const settle = (m, ms = 600) => { for (let t = 0; t < ms; t += TICK) { m.hub.advance(TICK); m.client.frame(m.hub.now); } };

