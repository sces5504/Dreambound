// 規格包 portable/world_modifier_reference.mjs 的移植（原樣保留演算法；房間修飾器放置照規格）。不要直接改演算法。
import { monoComparisonSort } from './mono_list_sort.js';
import { randomRoundToInt, stableNameHash, WorldRandom } from './world_random.js';

const f32 = Math.fround;

export function countModifierPlacements(mode, chance, candidateCount, multiplier, random) {
  if (mode === 0) {
    let count = 0;
    for (let i = 0; i < candidateCount; i++) {
      if (random.nextFloat() < f32(chance * multiplier)) count++;
    }
    return count;
  }
  if (mode === 1) return randomRoundToInt(f32(f32(chance * candidateCount) * multiplier), random);
  if (mode === 2) return randomRoundToInt(f32(chance * multiplier), random);
  return 0;
}

export function placeModifier(candidates, count, incoming, getExisting, append) {
  const placed = [];
  for (let i = 0; i < count; i++) {
    const index = candidates.findIndex(node => !getExisting(node).some(existing =>
      existing.disallowOtherModifiers || incoming.disallowOtherModifiers
      || (existing.modifiesRewards && incoming.modifiesRewards)
      || (existing.isMain && incoming.isMain)));
    if (index < 0) break;
    const [node] = candidates.splice(index, 1);
    append(node);
    placed.push(node);
  }
  return placed;
}

export function generateWorldModifiers({
  seed, nodes, hunterStart, modifiers, resolveModifier, difficulty,
  nextId, sortCandidates = monoComparisonSort, booth = false, canSpawnAtNode = () => true,
}) {
  const visibilityGroup = index => Math.floor(nodes[index].modifiers
    .filter(item => resolveModifier(item.type).visibilityOnWorld === 0).length / 2);
  const placements = [];
  for (const modifier of modifiers) {
    const candidates = [];
    for (const [index, node] of nodes.entries()) {
      if (index !== hunterStart && canSpawnAtNode(modifier, index) && node.type === 'Combat') candidates.push(index);
    }
    sortCandidates(candidates, (a, b) => visibilityGroup(a) - visibilityGroup(b));
    const random = new WorldRandom(seed + stableNameHash(modifier.name));
    const boothMultiplier = !booth ? 1 : ['RoomMod_SpawnMiniBoss', 'RoomMod_HarderFightBetterReward']
      .includes(modifier.type) ? 1.5 : 2;
    const multiplier = [1, difficulty.beneficialNodeMultiplier, difficulty.harmfulNodeMultiplier][modifier.difficultyScaling];
    const chance = f32(modifier.chance * multiplier);
    const count = countModifierPlacements(modifier.spawnType, chance, candidates.length, boothMultiplier, random);
    const placed = placeModifier(candidates, count, modifier,
      index => nodes[index].modifiers.map(item => resolveModifier(item.type)),
      index => nodes[index].modifiers.push({ id: nextId++, type: modifier.name, clientData: '' }));
    placements.push({ type: modifier.name, count, placed });
  }
  return { nextId, placements };
}

export function filterWorldModifiers(records, {
  zone, zoneIndex, banned, isIncluded, isAvailable,
}) {
  if (zone.disableRoomModifiers) return [];
  return records.filter(record =>
    isIncluded(record.type)
    && !record.excludeFromPool
    && (!record.allowedZones?.length || record.allowedZones.includes(zone.name))
    && isAvailable(record)
    && zoneIndex >= record.zoneIndexRange.x
    && zoneIndex <= record.zoneIndexRange.y
    && !banned.has(record.type));
}
