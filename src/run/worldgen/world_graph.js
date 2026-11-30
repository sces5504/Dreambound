// 規格包 portable/world_graph_reference.mjs 的移植（原樣保留演算法，世界生成 1:1 照規格；見 docs/spec 與 WORLD_GENERATION.md）。
// 不要直接改這個檔的演算法；要調整請在 src/run/mapgen.js 包一層。
import { WorldRandom } from './world_random.js';

const f = Math.fround;
const diff = (a, b) => [f(a[0] - b[0]), f(a[1] - b[1])];
const dot = (a, b) => f(f(a[0] * b[0]) + f(a[1] * b[1]));
const squared = a => dot(a, a);

function angle(a, b) {
  const denominator = f(Math.sqrt(f(squared(a) * squared(b))));
  if (denominator < f(1e-15)) return 0;
  const cosine = Math.min(1, Math.max(-1, f(dot(a, b) / denominator)));
  return f(f(Math.acos(cosine)) * f(57.29578));
}

export function adjacency(points, threshold) {
  const thresholdSquared = f(f(threshold) * f(threshold));
  const rows = points.map((a, i) => points.map((b, j) => i !== j && squared(diff(a, b)) < thresholdSquared));
  for (let from = 0; from < points.length; from++) {
    for (let to = 0; to < points.length; to++) {
      if (!rows[from][to]) continue;
      const long = diff(points[to], points[from]);
      for (let other = 0; other < points.length; other++) {
        if (to === other || !rows[from][other]) continue;
        const short = diff(points[other], points[from]);
        if (angle(long, short) < 20 && squared(long) > squared(short)) {
          rows[from][to] = false;
          rows[to][from] = false;
          break;
        }
      }
    }
  }
  return rows;
}

export function distanceRows(rows, exit = -1) {
  const distances = rows.map((row, i) => row.map((edge, j) => i === j ? 0 : i !== exit && edge ? 1 : 10000));
  for (let via = 0; via < rows.length; via++) {
    for (let from = 0; from < rows.length; from++) {
      for (let to = 0; to < rows.length; to++) {
        distances[from][to] = Math.min(distances[from][to], distances[from][via] + distances[via][to]);
      }
    }
  }
  return distances;
}

export function bestScoreIndex(scores, fuzziness, random) {
  let index = 0;
  let best = -Infinity;
  for (const [i, score] of scores.entries()) {
    const adjusted = f(f(score) * f(1 + random.rangeFloat(-fuzziness, fuzziness)));
    if (adjusted > best) {
      index = i;
      best = adjusted;
    }
  }
  return index;
}

export function assignVisitRooms(pool, visits, random) {
  const remaining = [];
  const assigned = new Map();
  const rooms = visits.map(node => {
    if (assigned.has(node)) return assigned.get(node);
    if (!remaining.length) remaining.push(...pool);
    if (!remaining.length) throw new RangeError('Empty zone room pool');
    const [room] = remaining.splice(random.rangeInt(0, remaining.length), 1);
    assigned.set(node, room);
    return room;
  });
  return { rooms, remaining };
}

function roundEven(value) {
  const floor = Math.floor(value);
  return value - floor === 0.5 ? floor + floor % 2 : Math.round(value);
}

export function gridCandidate(seed, iteration, nodeCount, width = 240, height = 120) {
  const random = new WorldRandom(seed + iteration * 1000);
  const scale = f(Math.sqrt(f(nodeCount / 2)));
  const columns = roundEven(f(scale * 2));
  const rows = roundEven(scale);
  if (columns < 1 || rows < 1) throw new RangeError('Empty zone grid');
  const cellWidth = f(width / columns);
  const cellHeight = f(height / rows);
  const threshold = f(f(cellWidth + cellHeight) * f(0.65));
  const minimum = f(Math.min(cellWidth, cellHeight) * f(0.55));
  const minimumSquared = f(minimum * minimum);
  const sample = (cell, index) => f(f(cell * index)
    + random.rangeFloat(f(cell * f(0.05)), f(cell * f(1 - f(0.05)))));
  const points = [];
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) points.push([sample(cellWidth, column), sample(cellHeight, row)]);
  }
  let removed = 0;
  for (let i = points.length - 1; i >= 0; i--) {
    if (points.some((point, j) => i !== j && squared(diff(points[i], point)) < minimumSquared)) {
      points.splice(i, 1);
      removed++;
    }
  }
  if (random.nextFloat() < 0.5) [points[0], points[points.length - 1]] = [points.at(-1), points[0]];
  return { points, removed, threshold, rows: adjacency(points, threshold), random };
}

const degreeScores = [-3200, -3200, -800, 1200, 1200, 0, -3200, -3200];

function isolationScore(rows, isolated) {
  isolated.fill(true, 0, rows.length);
  const explored = new Set();
  isolated[0] = false;
  function visit(index) {
    explored.add(index);
    for (const [neighbor, edge] of rows[index].entries()) {
      if (!edge) continue;
      isolated[neighbor] = false;
      if (!explored.has(neighbor)) visit(neighbor);
    }
  }
  visit(0);
  return isolated.reduce((score, value, i) => score - (value ? i < 3 ? 50000 : 500 : 0), 0);
}

function unreachableWithout(distances, excluded) {
  const pending = new Set(distances.map((_, index) => index).slice(1));
  pending.delete(excluded);
  const queue = [excluded === 0 ? 1 : 0];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const index of pending) {
      if (distances[queue[cursor]][index] === 1) {
        queue.push(index);
        pending.delete(index);
      }
    }
  }
  return pending.size;
}

function centerPoints(points, width, height) {
  const dimensions = [width, height];
  const center = dimensions.map((size, axis) => {
    let middle = 0;
    let extent = 0;
    for (const point of points) {
      const shifted = f(point[axis] - f(size * 0.5));
      const min = Math.min(f(middle - extent), shifted);
      const max = Math.max(f(middle + extent), shifted);
      extent = f(f(max - min) * 0.5);
      middle = f(min + extent);
    }
    return middle;
  });
  return points.map(point => diff(point, center));
}

export function generateZoneTopology(seed, zone, { nodeCountOffset = 0, iterations = 300, width = 240, height = 120 } = {}) {
  const nodeCount = new WorldRandom(seed + 123).rangeInt(zone.numOfNodes.x, zone.numOfNodes.y + 1)
    + nodeCountOffset;
  if (zone.useSpecialGeneration) {
    const points = Array.from({ length: zone.specialNodes }, () => [f(width * 0.5), f(height * 0.5)]);
    const exit = points.length - 1;
    const rows = adjacency(points, f(900 / points.length));
    return { points, rows, exit, distances: distanceRows(rows, exit) };
  }

  let isolated;
  let winner;
  for (let iteration = 0; iteration < iterations; iteration++) {
    const { points, removed, threshold, rows, random } = gridCandidate(seed, iteration, nodeCount, width, height);
    if (points.length < 2) throw new RangeError('Zone requires an exit candidate');
    isolated ??= Array(points.length + removed).fill(false);
    let score = -500 * removed;
    for (const row of rows) {
      const degree = row.filter(Boolean).length;
      score = f(score + degreeScores[Math.min(degree, degreeScores.length - 1)]);
    }

    score = f(score + isolationScore(rows, isolated));
    const original = distanceRows(rows);
    const withoutStart = unreachableWithout(original, 0);
    const exitScores = original[0].slice(1).map((distance, index) => {
      const exit = index + 1;
      const degree = original[exit].filter(steps => steps === 1).length;
      const degreeScore = degree === 2 || degree === 3 ? 100 : -50 * Math.abs(degree - 2.5);
      const distanceScore = distance === 6 ? 1000 : -500 * Math.abs(distance - 6);
      return distanceScore + degreeScore - 5000 * (unreachableWithout(original, exit) + withoutStart);
    });
    const exit = 1 + bestScoreIndex(exitScores, 0, random);
    const startScores = original[0].map((distance, index) => {
      if (index === 0) return 0;
      if (index !== exit && distance === 1 && original[index][exit] < original[0][exit]) return 100;
      return -Infinity;
    });
    const start = bestScoreIndex(startScores, 0.1, random);
    [points[0], points[start]] = [points[start], points[0]];
    const finalRows = adjacency(points, threshold);
    const distances = distanceRows(finalRows, exit);
    const toExit = distances[0][exit];
    for (let i = 1; i < points.length; i++) {
      const fromStart = distances[0][i];
      if (fromStart > toExit + 1) score = f(score - 1000);
    }
    for (let i = 1; i < points.length; i++) {
      const fromStart = distances[0][i];
      const extra = fromStart + distances[i][exit] - toExit;
      if (i !== exit && fromStart >= 2 && extra >= 0) score = f(score + f(-2000 * extra));
    }
    if (!winner || score > winner.score) {
      winner = { points, rows: finalRows, exit, distances, score, iteration, startSwap: start };
    }
  }
  if (!winner) throw new RangeError('No zone candidate iterations');
  return { ...winner, points: centerPoints(winner.points, width, height) };
}
