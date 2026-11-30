// 房間樣板（暮穗林）。牆、門、出生點與出口都由這裡的資料配置。
// 座標單位：格。房間左上為 (0,0)。入口在南牆中央，出口在北牆。
// landmarks 是固定地標（有碰撞）；scatter 讓模擬依房間種子再撒一些樹與石頭（也有碰撞，可重現）。
// clearZones 內不會撒障礙（保留戰鬥空間與通道）。

export const ROOMS = [
  {
    id: "room.grove_crossing", kind: "room", behavior: "arena", nameKey: "room.grove_crossing.name",
    params: {
      type: "combat", w: 40, h: 28,
      landmarks: [
        { type: "ruinPillar", x: 13, y: 10, w: 1.6, h: 1.6 },
        { type: "ruinPillar", x: 26, y: 10, w: 1.6, h: 1.6 },
        { type: "ruinPillar", x: 13, y: 18, w: 1.6, h: 1.6 },
        { type: "bigTree", x: 7, y: 14, r: 1.3 },
        { type: "bigTree", x: 33, y: 15, r: 1.3 },
      ],
      scatter: { trees: 7, rocks: 5 },
      clearZones: [{ x: 12, y: 8, w: 16, h: 13 }],
      spawnZones: [{ x: 8, y: 4, w: 24, h: 9 }, { x: 4, y: 10, w: 6, h: 10 }, { x: 30, y: 10, w: 6, h: 10 }],
      altar: { x: 20, y: 14 },
    },
  },
  {
    id: "room.ruined_hall", kind: "room", behavior: "arena", nameKey: "room.ruined_hall.name",
    params: {
      type: "combat", w: 36, h: 32,
      landmarks: [
        { type: "ruinWall", x: 8, y: 9, w: 6, h: 1.2 },
        { type: "ruinWall", x: 22, y: 9, w: 6, h: 1.2 },
        { type: "ruinWall", x: 8, y: 22, w: 6, h: 1.2 },
        { type: "ruinWall", x: 22, y: 22, w: 6, h: 1.2 },
        { type: "ruinPillar", x: 17.2, y: 15.2, w: 1.6, h: 1.6 },
        { type: "bigTree", x: 5, y: 16, r: 1.2 },
      ],
      scatter: { trees: 6, rocks: 4 },
      clearZones: [{ x: 10, y: 11, w: 16, h: 10 }],
      spawnZones: [{ x: 6, y: 3, w: 24, h: 6 }, { x: 4, y: 12, w: 6, h: 8 }, { x: 26, y: 12, w: 6, h: 8 }],
      altar: { x: 18, y: 19 },
    },
  },
  {
    id: "room.mossy_hollow", kind: "room", behavior: "arena", nameKey: "room.mossy_hollow.name",
    params: {
      type: "combat", w: 44, h: 26,
      landmarks: [
        { type: "bigTree", x: 15, y: 9, r: 1.4 },
        { type: "bigTree", x: 29, y: 17, r: 1.4 },
        { type: "rock", x: 22, y: 7, r: 1.0 },
        { type: "ruinPillar", x: 9, y: 17, w: 1.6, h: 1.6 },
        { type: "ruinPillar", x: 34, y: 8, w: 1.6, h: 1.6 },
      ],
      scatter: { trees: 8, rocks: 6 },
      clearZones: [{ x: 17, y: 10, w: 10, h: 8 }],
      spawnZones: [{ x: 6, y: 3, w: 32, h: 6 }, { x: 34, y: 12, w: 6, h: 8 }, { x: 4, y: 8, w: 6, h: 8 }],
      altar: { x: 22, y: 13 },
    },
  },
  {
    id: "room.thorn_court", kind: "room", behavior: "arena", nameKey: "room.thorn_court.name",
    params: {
      type: "combat", w: 40, h: 30,
      landmarks: [
        { type: "ruinPillar", x: 10, y: 8, w: 1.8, h: 1.8 },
        { type: "ruinPillar", x: 28, y: 8, w: 1.8, h: 1.8 },
        { type: "ruinPillar", x: 10, y: 20, w: 1.8, h: 1.8 },
        { type: "ruinPillar", x: 28, y: 20, w: 1.8, h: 1.8 },
        { type: "brazier", x: 19.5, y: 6, r: 0.6 },
      ],
      scatter: { trees: 6, rocks: 3 },
      clearZones: [{ x: 12, y: 9, w: 16, h: 12 }],
      spawnZones: [{ x: 12, y: 4, w: 16, h: 6 }, { x: 4, y: 10, w: 6, h: 10 }, { x: 30, y: 10, w: 6, h: 10 }],
      altar: { x: 20, y: 15 },
    },
  },
  {
    id: "room.ember_camp", kind: "room", behavior: "rest", nameKey: "room.ember_camp.name",
    params: {
      type: "rest", w: 30, h: 22,
      landmarks: [
        { type: "campfire", x: 15, y: 11, r: 0.8 },
        { type: "bigTree", x: 6, y: 7, r: 1.2 },
        { type: "bigTree", x: 24, y: 8, r: 1.2 },
        { type: "rock", x: 9, y: 15, r: 0.8 },
      ],
      scatter: { trees: 5, rocks: 2 },
      clearZones: [{ x: 10, y: 7, w: 10, h: 9 }],
      spawnZones: [],
      altar: { x: 15, y: 11 },
    },
  },
  {
    // 商人房（規格：森林 1–2 間商人節點）。攤位擺在 shopStands，商人站在 altar 位置（賣出手上的物品）。
    id: "room.merchant_glade", kind: "room", behavior: "merchant", nameKey: "room.merchant_glade.name",
    params: {
      type: "merchant", w: 30, h: 22,
      landmarks: [
        { type: "brazier", x: 9.5, y: 8, r: 0.5 },
        { type: "brazier", x: 20.5, y: 8, r: 0.5 },
      ],
      scatter: { trees: 6, rocks: 3 },
      clearZones: [{ x: 7, y: 5, w: 16, h: 12 }],
      spawnZones: [],
      altar: { x: 15, y: 8.5 },
      shopStands: [{ x: 10.5, y: 12 }, { x: 13.5, y: 12.6 }, { x: 16.5, y: 12.6 }, { x: 19.5, y: 12 }],
    },
  },
  {
    id: "room.riftcrown_clearing", kind: "room", behavior: "arena", nameKey: "room.riftcrown_clearing.name",
    params: {
      type: "boss", w: 46, h: 36,
      landmarks: [
        { type: "brokenBough", x: 6, y: 6, r: 1.5 },
        { type: "brokenBough", x: 40, y: 6, r: 1.5 },
        { type: "brokenBough", x: 5, y: 28, r: 1.5 },
        { type: "brokenBough", x: 41, y: 29, r: 1.5 },
      ],
      scatter: { trees: 4, rocks: 2 },
      clearZones: [{ x: 8, y: 5, w: 30, h: 26 }],
      spawnZones: [{ x: 21, y: 9, w: 4, h: 4 }],
      altar: { x: 23, y: 16 },
    },
  },
  // ---------------------------------------------------------------- 靛痕庭（theme "ink"：靛色石庭、墨痕地面，見 render/ground.js）
  {
    id: "room.ink_gate", kind: "room", behavior: "rest", nameKey: "room.ink_gate.name",
    params: {
      type: "rest", theme: "ink", w: 30, h: 22,
      landmarks: [
        { type: "brazier", x: 15, y: 10, r: 0.6 },
        { type: "ruinPillar", x: 8, y: 7, w: 1.6, h: 1.6 },
        { type: "ruinPillar", x: 21, y: 7, w: 1.6, h: 1.6 },
      ],
      scatter: { trees: 2, rocks: 4 },
      clearZones: [{ x: 10, y: 6, w: 10, h: 10 }],
      spawnZones: [],
      altar: { x: 15, y: 11 },
    },
  },
  {
    id: "room.ink_cloister", kind: "room", behavior: "arena", nameKey: "room.ink_cloister.name",
    params: {
      type: "combat", theme: "ink", w: 42, h: 28,
      landmarks: [
        { type: "ruinWall", x: 8, y: 8, w: 7, h: 1.2 }, { type: "ruinWall", x: 27, y: 8, w: 7, h: 1.2 },
        { type: "ruinWall", x: 8, y: 19, w: 7, h: 1.2 }, { type: "ruinWall", x: 27, y: 19, w: 7, h: 1.2 },
        { type: "ruinPillar", x: 20.2, y: 13.2, w: 1.6, h: 1.6 },
      ],
      scatter: { trees: 3, rocks: 6 },
      clearZones: [{ x: 13, y: 9, w: 16, h: 10 }],
      spawnZones: [{ x: 8, y: 3, w: 26, h: 5 }, { x: 3, y: 10, w: 5, h: 8 }, { x: 34, y: 10, w: 5, h: 8 }],
      altar: { x: 21, y: 16 },
    },
  },
  {
    id: "room.ink_pond", kind: "room", behavior: "arena", nameKey: "room.ink_pond.name",
    params: {
      type: "combat", theme: "ink", w: 44, h: 30,
      landmarks: [
        { type: "rock", x: 14, y: 10, r: 1.2 }, { type: "rock", x: 30, y: 19, r: 1.2 },
        { type: "ruinPillar", x: 10, y: 20, w: 1.6, h: 1.6 }, { type: "ruinPillar", x: 33, y: 8, w: 1.6, h: 1.6 },
        { type: "brazier", x: 22, y: 6, r: 0.6 },
      ],
      scatter: { trees: 4, rocks: 6 },
      clearZones: [{ x: 15, y: 10, w: 14, h: 10 }],
      spawnZones: [{ x: 6, y: 3, w: 32, h: 6 }, { x: 36, y: 12, w: 5, h: 8 }, { x: 3, y: 9, w: 5, h: 8 }],
      altar: { x: 22, y: 15 },
    },
  },
  {
    id: "room.ink_terrace", kind: "room", behavior: "arena", nameKey: "room.ink_terrace.name",
    params: {
      type: "combat", theme: "ink", w: 40, h: 32,
      landmarks: [
        { type: "ruinPillar", x: 9, y: 9, w: 1.8, h: 1.8 }, { type: "ruinPillar", x: 29, y: 9, w: 1.8, h: 1.8 },
        { type: "ruinPillar", x: 9, y: 22, w: 1.8, h: 1.8 }, { type: "ruinPillar", x: 29, y: 22, w: 1.8, h: 1.8 },
        { type: "brazier", x: 13, y: 6, r: 0.6 }, { type: "brazier", x: 26, y: 6, r: 0.6 },
      ],
      scatter: { trees: 3, rocks: 4 },
      clearZones: [{ x: 11, y: 10, w: 18, h: 12 }],
      spawnZones: [{ x: 11, y: 3, w: 18, h: 6 }, { x: 3, y: 12, w: 5, h: 8 }, { x: 32, y: 12, w: 5, h: 8 }],
      altar: { x: 20, y: 16 },
    },
  },
  {
    id: "room.ink_stelae", kind: "room", behavior: "arena", nameKey: "room.ink_stelae.name",
    params: {
      type: "combat", theme: "ink", w: 46, h: 28,
      landmarks: [
        { type: "ruinPillar", x: 12, y: 8, w: 1.4, h: 2.2 }, { type: "ruinPillar", x: 17, y: 18, w: 1.4, h: 2.2 },
        { type: "ruinPillar", x: 28, y: 9, w: 1.4, h: 2.2 }, { type: "ruinPillar", x: 34, y: 18, w: 1.4, h: 2.2 },
        { type: "rock", x: 23, y: 13, r: 0.9 },
      ],
      scatter: { trees: 3, rocks: 5 },
      clearZones: [{ x: 15, y: 9, w: 16, h: 9 }],
      spawnZones: [{ x: 8, y: 3, w: 30, h: 5 }, { x: 3, y: 10, w: 6, h: 8 }, { x: 37, y: 10, w: 6, h: 8 }],
      altar: { x: 23, y: 16 },
    },
  },
  {
    id: "room.ink_market", kind: "room", behavior: "merchant", nameKey: "room.ink_market.name",
    params: {
      type: "merchant", theme: "ink", w: 30, h: 22,
      landmarks: [{ type: "brazier", x: 9.5, y: 8, r: 0.5 }, { type: "brazier", x: 20.5, y: 8, r: 0.5 }],
      scatter: { trees: 2, rocks: 4 },
      clearZones: [{ x: 7, y: 5, w: 16, h: 12 }],
      spawnZones: [],
      altar: { x: 15, y: 8.5 },
      shopStands: [{ x: 10.5, y: 12 }, { x: 13.5, y: 12.6 }, { x: 16.5, y: 12.6 }, { x: 19.5, y: 12 }],
    },
  },
  {
    id: "room.ink_throne", kind: "room", behavior: "arena", nameKey: "room.ink_throne.name",
    params: {
      type: "boss", theme: "ink", w: 46, h: 36,
      landmarks: [
        { type: "ruinPillar", x: 6, y: 6, w: 1.8, h: 1.8 }, { type: "ruinPillar", x: 38, y: 6, w: 1.8, h: 1.8 },
        { type: "ruinPillar", x: 6, y: 28, w: 1.8, h: 1.8 }, { type: "ruinPillar", x: 38, y: 28, w: 1.8, h: 1.8 },
      ],
      scatter: { trees: 2, rocks: 2 },
      clearZones: [{ x: 8, y: 5, w: 30, h: 26 }],
      spawnZones: [{ x: 21, y: 9, w: 4, h: 4 }],
      altar: { x: 23, y: 16 },
    },
  },
];
