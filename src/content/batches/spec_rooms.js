// 原版房間（規格包 190 間裡 7 個一般區域＋樞光庭的起點／戰鬥／商人／首領房）→ 本作房間定義，id 為 room.spec_<規格房號>。
// 佈局（可走格、出生點、區段、房門、出口）在 src/content/room_layouts/；這裡只放房間定義需要的欄位與名稱。
// specRoomPools(zoneId) 給各區域定義的 roomPools 用（zones.js 與 batches/zone_*.js）。舊的手做房間保留（舊存檔還會引用）。
import { LAYOUTS_BY_ZONE, EXTRA_LAYOUTS } from "../room_layouts/index.js";

// 區域 → 地面主題（render/ground.js、zone_packs）與顯示名稱
const ZONE_INFO = {
  "zone.duskhusk": { theme: "forest", name: "暮穗林" },
  "zone.darkcave": { theme: "darkcave", name: "礦潮穴" },
  "zone.kilnridge": { theme: "lavaland", name: "熔脊" },
  "zone.frostflint": { theme: "snowmountain", name: "霜燧峰" },
  "zone.windmast": { theme: "sky", name: "風桅群島" },
  "zone.inkcourt": { theme: "ink", name: "靛痕庭" },
  "zone.hushbell": { theme: "despair", name: "寂鐘原" },
  // 樞光庭（終局區）：三間房用原本手做房間的名稱（本作命名，依 zone_briefs 地標描述）
  "zone.pivotlight": { theme: "pivotlight", name: "樞光庭", names: { start: "刻度柱前庭", combat: "折面門廊", boss: "開口環" } },
};
const ROLE = {
  start: { type: "rest", behavior: "rest", name: "起點" },
  combat: { type: "combat", behavior: "arena", name: "戰鬥" },
  merchant: { type: "merchant", behavior: "merchant", name: "商人" },
  boss: { type: "boss", behavior: "arena", name: "首領" },
};
const pt = (p) => ({ x: p[0], y: p[1] });

const definitions = [];
// 圖鑑「房間」分頁用的文字（src/ui/screen_codex.js、room_minimap.js）
const locale = {
  "ui.codex.legacyRooms": "手做房間（舊版，舊存檔用）",
  "ui.codex.sections": "區段", "ui.codex.combatSections": "戰鬥區段", "ui.codex.specRoom": "規格房號",
  "ui.codex.roomHint": "依規格包的原版房間佈局（導航網格）。走進戰鬥區段才開戰，房門關上；全部區段清完、出口開啟後按 F 離開。",
  "ui.codex.map.hero": "英雄出生", "ui.codex.map.exit": "出口", "ui.codex.map.section": "戰鬥區段", "ui.codex.map.door": "房門",
  "ui.codex.map.altar": "祭壇／商人", "ui.codex.map.link": "傳送祭壇",
  "ui.exitPrompt": "離開",
};
const pools = {};
for (const [zoneId, rooms] of Object.entries(LAYOUTS_BY_ZONE)) {
  const info = ZONE_INFO[zoneId];
  const pool = (pools[zoneId] = { start: [], combat: [], merchant: [], boss: [] });
  for (const [specId, l] of Object.entries(rooms)) {
    const num = specId.slice(5); // "room.0156" → "0156"
    const id = `room.spec_${num}`;
    const role = ROLE[l.role];
    pool[l.role].push(id);
    locale[`${id}.name`] = info.names?.[l.role] ?? `${info.name}・${role.name} ${pool[l.role].length}`;
    definitions.push({
      id, kind: "room", behavior: role.behavior, nameKey: `${id}.name`, sourceRef: specId,
      params: {
        type: role.type, theme: info.theme, w: l.w, h: l.h,
        layout: num, // 佈局資料（room_layouts/index.js layoutOf）
        combatSections: l.sections.filter((s) => s.combat).length, // 戰鬥區段數（run 層每區產生一組波次）
        zone: zoneId.slice(5), // 圖鑑分組用（"duskhusk"；不寫成 zone.xxx，避免被當成引用檢查）
        altar: pt(l.altar),
        // 起點房的營火（暮穗林）／火盆（其他區域，各主題都有畫法）：放在英雄出生點往房間中心 4 格（假設）
        // 樞光庭起點房：沒有火盆，改擺規格的刻度柱（場景 Pillar，佈局 pillars）
        landmarks: l.pillars ? l.pillars.map((q) => ({ type: "pivotPillar", x: q[0] - 0.8, y: q[1] - 0.8, w: 1.6, h: 1.6 }))
          : l.campfire ? [info.theme === "forest" ? { type: "campfire", x: l.campfire[0], y: l.campfire[1], r: 0.8 } : { type: "brazier", x: l.campfire[0], y: l.campfire[1], r: 0.5 }] : [],
        scatter: {}, clearZones: [], spawnZones: [],
        ...(l.shopStands ? { shopStands: l.shopStands.map(pt) } : {}),
        ...(l.arena ? { arena: { center: pt(l.arena.at), ...(l.arena.r ? { radius: l.arena.r } : {}), ...(l.arena.slices ? { sliceOffsetDeg: l.arena.slices.offsetDeg } : {}) } } : {}),
        // 樞光庭首領房的終局區（門檻、光柱；zone_special_primus_ending.js 優先讀這裡）
        ...(l.ending ? { ending: { threshold: { ...pt(l.ending.threshold), dir: l.ending.dir }, pillar: pt(l.ending.pillar) } } : {}),
        // 房間固定的設施（樞光庭起點房：無人商店、升級之井、祝福指引、昇華祭壇、神器給予者；src/run/room_props.js placeFixedProps）
        ...(l.props ? { fixedProps: l.props.map(({ at, ...rest }) => ({ ...rest, x: at[0], y: at[1] })) } : {}),
        ...(l.disableRewards ? { disableRewards: true } : {}), // 規格 disableRewards：清房不出祭壇（樞光庭門廊）
      },
    });
  }
}

// 首領前廳（規格首領房場景裡的入口區；佈局 "room.<首領房號>a"）：房間定義 room.spec_<房號>a，首領房 params.antechamber 指向它（src/run/boss_antechamber.js）。
// 教學房（規格 room.0147，PlayTutorial_Tutorial_Intro）：room.spec_0147，params.tutorial＝腳本錨點（src/sim/tutorial.js；入口 session.startTutorial）。
locale["room.type.antechamber"] = "前廳";
locale["room.type.tutorial"] = "教學";
locale["ui.codex.antechamber"] = "首領前廳";
for (const [specId, l] of Object.entries(EXTRA_LAYOUTS)) {
  const num = specId.slice(5), id = `room.spec_${num}`;
  const bossSpec = l.role === "antechamber" ? specId.slice(0, -1) : null;
  const zoneId = bossSpec ? Object.keys(LAYOUTS_BY_ZONE).find((z) => LAYOUTS_BY_ZONE[z][bossSpec]) : "zone.duskhusk"; // 教學房是森林場景（level6）
  const info = ZONE_INFO[zoneId];
  if (!info) continue;
  if (bossSpec) {
    const boss = definitions.find((d) => d.id === `room.spec_${bossSpec.slice(5)}`);
    if (boss) boss.params.antechamber = id;
    locale[`${id}.name`] = `${info.name}・首領前廳`;
  } else locale[`${id}.name`] = "幻夢深境教學・甦醒之林";
  definitions.push({
    id, kind: "room", behavior: "rest", nameKey: `${id}.name`, sourceRef: specId,
    params: {
      type: l.role, theme: info.theme, w: l.w, h: l.h, layout: num, combatSections: 0, zone: zoneId.slice(5), altar: pt(l.altar),
      landmarks: [], scatter: {}, clearZones: [], spawnZones: [],
      ...(l.tutorial ? { tutorial: { statue: pt(l.tutorial.statue), firstSpiders: l.tutorial.firstSpiders.map(pt), secondSpiders: l.tutorial.secondSpiders.map(pt), firstDoor: l.tutorial.firstDoor, secondDoor: l.tutorial.secondDoor, sections: l.tutorial.sections } } : {}),
    },
  });
}

/** 某區域的原版房間池（區域定義的 roomPools）。 */
export function specRoomPools(zoneId) {
  return pools[zoneId];
}

export default { definitions, locale };
