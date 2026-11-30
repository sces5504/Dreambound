// 規格包 portable/world_random.mjs 的移植（原樣保留演算法，世界生成 1:1 照規格；見 docs/spec 與 WORLD_GENERATION.md）。
// 不要直接改這個檔的演算法；要調整請在 src/run/mapgen.js 包一層。
// Portable integer and scalar world RNG. State words are unsigned 32-bit integers.
const u32 = value => value >>> 0;
const rotl = (value, bits) => u32((value << bits) | (value >>> (32 - bits)));

export class WorldRandom {
  constructor(seed) {
    this.initialSeed = u32(seed);
    let cursor = this.initialSeed;
    this.state = Array.from({ length: 4 }, () => {
      cursor = u32(cursor + 2654435769);
      let mixed = Math.imul(cursor ^ (cursor >>> 16), -2048144789);
      mixed = Math.imul(mixed ^ (mixed >>> 13), -1028477387);
      return u32(mixed ^ (mixed >>> 16));
    });
  }

  nextUint32() {
    const [a, b, c, d] = this.state;
    const result = u32(Math.imul(rotl(Math.imul(b, 5), 7), 9));
    const third = c ^ a;
    const fourth = d ^ b;
    this.state = [u32(a ^ fourth), u32(b ^ third), u32(third ^ (b << 9)), rotl(fourth, 11)];
    return result;
  }

  nextFloat() {
    return (this.nextUint32() >>> 8) / 16777216;
  }

  nextDouble() {
    const high = this.nextUint32() >>> 5;
    const low = this.nextUint32() >>> 6;
    return (high * 67108864 + low) / 9007199254740992;
  }

  rangeFloat(min, max) {
    const f = Math.fround;
    return f(f(min) + f(f(f(max) - f(min)) * this.nextFloat()));
  }

  rangeInt(min, max) {
    if (min >= max) return min;
    const span = max - min;
    if (span <= 2147483647) {
      const limit = 4294967295 - (4294967295 % span);
      let draw;
      do {
        draw = this.nextUint32();
      } while (draw >= limit);
      return (min + draw % span) | 0;
    }
    const pair = (BigInt(this.nextUint32()) << 32n) | BigInt(this.nextUint32());
    const product = BigInt.asUintN(64, pair * BigInt(span));
    return (min + Number(product >> 32n)) | 0;
  }
}

export class WorldRandomStreams {
  constructor(seed) {
    this.setSeed(seed);
  }

  setSeed(seed) {
    this.seed = u32(seed);
    this.streams = new Map();
  }

  get(offset) {
    const key = u32(this.seed + offset);
    if (!this.streams.has(key)) this.streams.set(key, new WorldRandom(key));
    return this.streams.get(key);
  }

  snapshot() {
    return {
      seed: this.seed,
      streams: Array.from(this.streams, ([key, rng]) => ({
        key,
        initialSeed: rng.initialSeed,
        state: [...rng.state]
      }))
    };
  }

  static fromSnapshot(snapshot) {
    const result = new WorldRandomStreams(snapshot.seed);
    for (const { key, initialSeed, state } of snapshot.streams) {
      if (u32(key) !== key || u32(initialSeed) !== initialSeed ||
          state.length !== 4 || state.some(word => u32(word) !== word) ||
          result.streams.has(key)) {
        throw new TypeError('Invalid world RNG stream snapshot');
      }
      const random = new WorldRandom(initialSeed);
      random.state = [...state];
      result.streams.set(key, random);
    }
    return result;
  }
}

export function stableNameHash(name) {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(name)) {
    hash = Math.imul(hash ^ byte, 16777619);
  }
  return u32(hash);
}

export function randomRoundToInt(value, random) {
  value = Math.fround(value);
  if (value === Infinity) return 2147483647;
  if (value === -Infinity) return -2147483648;
  const floor = Math.floor(value);
  return floor + Number(random.nextFloat() < Math.fround(value - Math.fround(floor)));
}
