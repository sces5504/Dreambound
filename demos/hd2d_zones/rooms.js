// 區域場景對照頁的房間清單：哪些區有 HD-2D 場景（從區域包的登記 ZONE_SCENES 讀，之後合併進來的區自動出現）、每區有哪些房間（分起點／戰鬥／商人／首領前廳／首領房）、
// 英雄站哪裡（兩個畫面同一個點）、截圖要截哪幾間（起點、2 間戰鬥、商人、前廳、首領房；特殊首領房五間）、每區／每間房的說明（場景主題的 about，#62：不用另外手寫清單）。
// 呼叫者：page.js（選單、截圖）、frame.js（建房間、英雄的位置）。node 也能載入（tests/hd2d_zones_page.test.mjs）。

import { t } from "../../src/content/locale.js";
import { ZONE_SCENES } from "../../src/render/zone_packs/index.js";
import { nearestOpen, isWalkable } from "../../src/sim/room_grid.js";
import { shopFire } from "../../src/render/light_sources.js";

/** 房間的種類：pool＝區域 roomPools 的欄位；nodeType＝建房間用的節點種類（demos/perf/scenes.js buildWorld）。 */
export const GROUPS = [
  { key: "start", label: "起點", nodeType: "rest" },
  { key: "combat", label: "戰鬥", nodeType: "combat" },
  { key: "merchant", label: "商人", nodeType: "merchant" },
  { key: "antechamber", label: "首領前廳", nodeType: "antechamber" },
  { key: "boss", label: "首領房", nodeType: "boss" },
];

const themeOfZone = (content, z) => {
  const pools = z.params.roomPools ?? {};
  const first = [...(pools.start ?? []), ...(pools.combat ?? []), ...(pools.boss ?? [])].find((id) => content.has(id));
  return first ? content.get(first).params.theme : null;
};

/**
 * 特殊首領房（params.specialBoss；不在任何區域的房間池）：清單最後一組，五間都列、都截。建房間借 SPECIAL_BUILD_ZONE 的遭遇與難度（假設：最後一區），首領照 buildWorld 換成那位特殊首領。
 */
export const SPECIAL_ID = "special", SPECIAL_BUILD_ZONE = "zone.hushbell";
function specialZone(content) {
  const rooms = content.all("room").filter((d) => d.params.specialBoss && ZONE_SCENES[d.params.theme])
    .map((d) => ({ id: d.id, name: t(d.nameKey), group: "boss", groupLabel: "首領房", nodeType: "boss", zone: SPECIAL_BUILD_ZONE }));
  const about = { title: "特殊首領房", text: "五位特殊首領的手做房間（不在任何區域的房間池裡）：每間的說明照它自己的場景主題。", notes: [] };
  return rooms.length ? { id: SPECIAL_ID, name: "特殊首領房", theme: null, scene: {}, about, rooms, special: true } : null;
}

/** 有 HD-2D 場景的區（照 tier、order 排；樞光庭 tier −1 排最後；最後一組＝特殊首領房）：[{ id, name, theme, scene, rooms: [{ id, name, group, nodeType, zone? }] }]。all＝還沒有場景的區也列（測試看之後的區建得起來）。 */
export function sceneZones(content, { all = false } = {}) {
  const zones = content.all("zone").filter((z) => all || ZONE_SCENES[themeOfZone(content, z)]);
  const rank = (z) => (z.params.tier < 0 ? 99 : z.params.tier) * 100 + (z.params.order ?? 0);
  return zones.sort((a, b) => rank(a) - rank(b)).map((z) => {
    const theme = themeOfZone(content, z), pools = z.params.roomPools;
    const lists = { ...pools, antechamber: (pools.boss ?? []).map((id) => content.get(id).params.antechamber).filter((id) => id && content.has(id)) };
    const rooms = GROUPS.flatMap((g) => (lists[g.key] ?? []).filter((id) => content.has(id)).map((id) => ({ id, name: t(content.get(id).nameKey), group: g.key, groupLabel: g.label, nodeType: g.nodeType })));
    return { id: z.id, name: t(z.nameKey), theme, scene: ZONE_SCENES[theme] ?? {}, about: aboutOfTheme(theme), rooms };
  }).concat(specialZone(content) ?? []);
}

/** 建這間房要用哪一區（buildWorld 的 zone）：特殊首領房借 SPECIAL_BUILD_ZONE，其他＝它所在的區。 */
export const buildZoneOf = (zone, room) => room.zone ?? zone.id;

/** 場景主題給人看的說明（主題的 about：{ title, text, notes }；沒有場景＝提示）。 */
export const aboutOfTheme = (theme) => ZONE_SCENES[theme]?.about ?? { title: theme ?? "（沒有主題）", text: `這個地面主題（${theme}）還沒有 HD-2D 場景主題：照 docs/hd2d/D1_ZONE_RECIPE.md 做，主題寫 about 就會出現在這裡。`, notes: [] };
/** 一間房的說明：照它自己的地面主題（特殊首領房用自己的）。theme＝測試用，蓋掉房間的主題。 */
export const aboutOf = (content, roomId, { theme = content.get(roomId).params.theme ?? "forest" } = {}) => aboutOfTheme(theme);

/** 截圖要截的房間：起點、2 間戰鬥（第一間＝場景快照的那一間）、商人、首領前廳、首領房（那一區沒有的種類就跳過）。 */
export function captureRooms(zone) {
  if (zone.special) return zone.rooms; // 特殊首領房：五間都截
  const of = (g) => zone.rooms.filter((r) => r.group === g);
  const combat = of("combat"), snap = zone.scene.snapshot?.room;
  const first = combat.find((r) => r.id === snap) ?? combat[0];
  const second = combat.filter((r) => r !== first)[Math.floor((combat.length - 1) / 2)];
  return [of("start")[0], first, second, of("merchant")[0], of("antechamber")[0], of("boss")[0]].filter(Boolean);
}

/**
 * 英雄一開始站哪裡（都對齊到最近的可走格）：首領房＝場地北邊邊緣往南 6 單位（看得到外圍那一圈地標；出生點在場地南邊很遠的走道）、
 * 商人房＝攤位中間的營火往東 2.5、往南 1.5 單位（不站在火上；沒有攤位＝商人往南 3）、戰鬥房＝第一個戰鬥區段的中心、其他＝出生點。
 */
export function heroSpot(world, group) {
  const p = world.room.def?.params ?? world.content.get(world.roomId).params;
  let x = world.hero.x, y = world.hero.y;
  if (group === "boss" && p.arena?.center) ({ x, y } = { x: p.arena.center.x, y: Math.min(p.arena.center.y + 3, northEdge(world, p.arena.center) + 6) });
  else if (group === "merchant" && world.room.altar) {
    const fire = shopFire({ room: world.room, roomId: world.roomId, content: world.content, loot: { merchant: world.room.altar } }); // 商人站在祭壇（同 src/run/session.js 的 loot.merchant）
    ({ x, y } = fire ? { x: fire.x + 2.5, y: fire.y + 1.5 } : { x: world.room.altar.x, y: world.room.altar.y + 3 });
  }
  else if (group === "combat") { const sec = world.room.sections?.find((s) => s.combat); if (sec?.pivot) ({ x, y } = sec.pivot); }
  return snapWalkable(world, x, y) ?? { x: world.hero.x, y: world.hero.y };
}

/** 從場地中心往北走，最北的可走格的 y（中間被包住的小島跳過：連續 6 單位不能走才算到邊）。 */
function northEdge(world, c) {
  const grid = world.room.grid;
  if (!grid) return c.y;
  let edge = c.y;
  for (let y = c.y, gap = 0; y > 0 && gap < 6; y -= 0.5) {
    if (isWalkable(grid, c.x, y)) { edge = y; gap = 0; } else gap += 0.5;
  }
  return edge;
}

/** 對齊到最近的可走格中心（找不到＝null）；沒有可走格的手做房間就原樣。 */
export function snapWalkable(world, x, y) {
  const grid = world.room.grid;
  if (!grid) return { x, y };
  return nearestOpen(grid, x, y, { maxRing: 12 });
}
