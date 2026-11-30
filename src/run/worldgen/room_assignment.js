// 規格包 portable/world_room_assignment.mjs 的移植（原樣保留演算法，世界生成 1:1 照規格；見 docs/spec 與 WORLD_GENERATION.md）。
// 不要直接改這個檔的演算法；要調整請在 src/run/mapgen.js 包一層。
import { WorldRandom } from './world_random.js';
import { bestScoreIndex } from './world_graph.js';

const chooseRoom = (rooms, random) => rooms?.length ? rooms[random.rangeInt(0, rooms.length)] : null;

export function assignZoneNodes(seed, topology, zone, { zoneIndex = 0, booth = false } = {}) {
  const rotationRandom = new WorldRandom(seed + 16161);
  const nodes = topology.points.map(position => ({
    position: [...position], status: 'Unexplored', modifiers: [], roomRotValue: rotationRandom.nextFloat(),
    type: 'Combat', room: null,
  }));
  const exit = topology.exit;
  nodes[0].type = 'Start';
  nodes[0].room = chooseRoom(zone.startRooms, new WorldRandom(seed + 315));
  nodes[exit].type = 'ExitBoss';
  nodes[exit].room = chooseRoom(zone.bossRooms, new WorldRandom(seed + 912));
  nodes[exit].status = 'Revealed';
  const hunterStart = bestScoreIndex(topology.distances.map(row => row[exit]), 0.01, new WorldRandom(seed + 513));
  const available = nodes.map((_, i) => i).filter(i => i !== 0 && i !== exit && i !== hunterStart);

  if (!zone.useSpecialGeneration) {
    const random = new WorldRandom(seed + 234);
    const merchantCount = booth ? 1 : random.rangeInt(zone.numOfMerchants.x, zone.numOfMerchants.y + 1);
    for (let i = 0; i < merchantCount; i++) {
      if (available.length === 0) throw new RangeError('No remaining merchant node');
      const index = zoneIndex <= 0
        ? bestScoreIndex(available.map(node => Math.min(topology.distances[0][node], 3)), 0.4, random)
        : random.rangeInt(0, available.length);
      const [node] = available.splice(index, 1);
      nodes[node].type = 'Merchant';
    }
    const eventCount = random.rangeInt(zone.numOfEvents.x, zone.numOfEvents.y + 1);
    for (let i = 0; i < eventCount; i++) {
      if (available.length === 0) throw new RangeError('No remaining event node');
      const [node] = available.splice(random.rangeInt(0, available.length), 1);
      nodes[node].type = 'Event';
      nodes[node].room = chooseRoom(zone.eventRooms, random);
    }
  }
  return { nodes, hunterStart, hunterSkippedTurns: 2, turn: 0 };
}

export function assignRoomOnArrival(node, zone, pools, streams) {
  const shopRandom = streams.get(-84737);
  const combatRandom = streams.get(-84725);
  streams.get(-84711);
  if (node.room != null) return node.room;
  const isShop = node.type === 'Merchant';
  const remaining = isShop ? pools.shop : pools.combat;
  const original = isShop ? zone.shopRooms : zone.combatRooms;
  const random = isShop ? shopRandom : combatRandom;
  if (!remaining.length) remaining.push(...original);
  if (!remaining.length) throw new RangeError('Empty arrival room pool for ' + node.type);
  const index = random.rangeInt(0, remaining.length);
  [node.room] = remaining.splice(index, 1);
  return node.room;
}

export function defaultMinibossChance(visitCount) {
  return Math.min(1, Math.max(0, Math.fround(0.2 * (Math.fround(visitCount) - 2))));
}

export function applyArrivalMiniboss({
  node, zone, isTravelingRoom, visitedRoomSave, run, streams,
  resolveModifier, addMiniboss, evaluateChance = defaultMinibossChance,
}) {
  if (!isTravelingRoom || zone.disableRoomModifiers || node.type !== 'Combat'
    || node.modifiers.some(modifier => modifier.type === 'RoomMod_SpawnMiniBoss')
    || visitedRoomSave != null) return 'skipped';

  const chance = evaluateChance(run.visitedCombatNodesWithoutMiniBoss);
  const hasMain = node.modifiers.some(modifier => resolveModifier(modifier.type)?.isMain);
  if (!hasMain && streams.get(-84711).nextFloat() < chance) {
    run.visitedCombatNodesWithoutMiniBoss = 0;
    addMiniboss(node);
    return 'added';
  }
  run.visitedCombatNodesWithoutMiniBoss++;
  return 'counted';
}
