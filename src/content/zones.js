// 區域資料：暮穗林（tier 0）與靛痕庭（tier 2）的地圖、房間池與遭遇表；其他區域在區域包 src/content/batches/zone_*.js。
// layers：每一層可能出現的節點類型與數量（地圖生成見 src/run/mapgen.js）。
// encounters：依節點類型決定波次預算與敵人權重（波次生成見 src/run/encounters.js）。

import { specRoomPools } from "./batches/spec_rooms.js";

export const ZONES = [
  {
    id: "zone.duskhusk",
    kind: "zone",
    behavior: "branchingMap",
    nameKey: "zone.duskhusk.name",
    sourceRef: "zone.0005",
    params: {
      tier: 0, order: 0, specName: "Zone_Forest", // tier：規格區域層級（每局每層抽一區，run.js planZones）；order：舊存檔的區域順序；specName：房間修飾器的 allowedZones
      bossDrop: { id: "skill.hysteria", chance: 0.1 }, // 首領靈魂祭壇的專屬掉落（規格 skill.0130＝狂爪，一般首領機率約 0.1）
      // 世界生成照規格 catalogs/zones.json 的 Zone_Forest：22 個節點、商人 1–2、事件 0（演算法見 src/run/mapgen.js）
      world: { numOfNodes: { x: 22, y: 22 }, numOfMerchants: { x: 1, y: 2 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 0 },
      roomPools: specRoomPools("zone.duskhusk"), // 原版房間（規格佈局，2026-11-30）；舊的手做房間留在 legacyRoomPools（舊存檔、圖鑑敵人預覽）
      legacyRoomPools: {
        start: ["room.ember_camp"],
        combat: ["room.grove_crossing", "room.ruined_hall", "room.mossy_hollow", "room.thorn_court"],
        merchant: ["room.merchant_glade"],
        boss: ["room.riftcrown_clearing"],
      },
      // 刷怪規則（spawn_Forest_Default，見 docs/spec/ENEMIES.md）
      encounters: {
        combat: {
          waves: [2, 3], budget: [2, 3.5], nextWaveAtPopulation: [1, 2], nextWaveTimeout: [6, 10],
          initialDelay: [0, 0.5], spawnInterval: [0.1, 0.5],
          pool: [
            { enemy: "enemy.buttonback", chance: 0.5, count: [2, 5], minCleared: 0 },
            { enemy: "enemy.mossbladder", chance: 0.75, count: [1, 2], minCleared: 0 },
            { enemy: "enemy.slatepincer", chance: 0.75, count: [1, 1], minCleared: 2 },
            { enemy: "enemy.bristlefoot", chance: 0.75, count: [1, 3], minCleared: 3 },
            { enemy: "enemy.burlmaul", chance: 0.25, count: [1, 1], minCleared: 4 },
          ],
          miniBossCandidates: ["enemy.bristlefoot", "enemy.mossbladder", "enemy.slatepincer"],
        },
        boss: { boss: "enemy.riftcrown", initialDelay: 1 },
      },
    },
    refs: {
      rooms: [
        "room.ember_camp", "room.grove_crossing", "room.ruined_hall", "room.mossy_hollow",
        "room.thorn_court", "room.merchant_glade", "room.riftcrown_clearing",
      ],
      enemies: ["enemy.buttonback", "enemy.bristlefoot", "enemy.mossbladder", "enemy.slatepincer", "enemy.burlmaul", "enemy.riftcrown"],
    },
  },
  {
    // 靛痕庭（規格 Zone_Ink，docs/spec/INK_ZONE.md）：tier 2（與風桅群島二選一）。怪物縮放照區域索引公式（src/run/difficulty.js zoneScaling）。
    id: "zone.inkcourt",
    kind: "zone",
    behavior: "branchingMap",
    nameKey: "zone.inkcourt.name",
    sourceRef: "zone.0006",
    params: {
      tier: 2, order: 1, specName: "Zone_Ink",
      world: { numOfNodes: { x: 28, y: 28 }, numOfMerchants: { x: 2, y: 2 }, numOfEvents: { x: 0, y: 0 }, specialNodes: 0 },
      roomPools: specRoomPools("zone.inkcourt"), // 原版房間（規格佈局，2026-11-30）；舊的手做房間留在 legacyRoomPools（舊存檔、圖鑑敵人預覽）
      legacyRoomPools: {
        start: ["room.ink_gate"],
        combat: ["room.ink_cloister", "room.ink_pond", "room.ink_terrace", "room.ink_stelae"],
        merchant: ["room.ink_market"],
        boss: ["room.ink_throne"],
      },
      // 刷怪規則（spawn_Ink_Default）
      encounters: {
        combat: {
          waves: [2, 3], budget: [3, 3.5], nextWaveAtPopulation: [2, 3], nextWaveTimeout: [6, 10],
          initialDelay: [0, 0.5], spawnInterval: [0.1, 0.5],
          pool: [
            { enemy: "enemy.hangblade", chance: 0.5, count: [2, 4], minCleared: 0 },
            { enemy: "enemy.rentsleeve", chance: 0.75, count: [1, 2], minCleared: 0 },
            { enemy: "enemy.hookspear", chance: 0.75, count: [1, 2], minCleared: 2 },
            { enemy: "enemy.inkeave", chance: 0.75, count: [1, 2], minCleared: 3 },
            { enemy: "enemy.emberhorn", chance: 0.25, count: [1, 1], minCleared: 4 },
          ],
          miniBossCandidates: ["enemy.inkeave", "enemy.rentsleeve", "enemy.hookspear", "enemy.emberhorn"],
        },
        // 首領選擇器：50% 燧紋守者、50% 折鋒游衛（雙首領隱藏挑戰需祈願祠，尚未實作）
        boss: { bosses: ["enemy.flintseal", "enemy.foldedge"], initialDelay: 1 },
      },
    },
    refs: {
      rooms: ["room.ink_gate", "room.ink_cloister", "room.ink_pond", "room.ink_terrace", "room.ink_stelae", "room.ink_market", "room.ink_throne"],
      enemies: ["enemy.hangblade", "enemy.rentsleeve", "enemy.hookspear", "enemy.inkeave", "enemy.emberhorn", "enemy.flintseal", "enemy.foldedge"],
    },
  },
];
