// 原版房間佈局總表：各區域檔（tools/import_spec_rooms.mjs 自動產生）合併成 { "room.0156": 佈局, ... }。
// 誰用：content/batches/spec_rooms.js（建房間定義）、sim/room_build.js（建碰撞格）。格式見 docs/ROOM_LAYOUTS.md。
import duskhusk from "./duskhusk.js";
import darkcave from "./darkcave.js";
import kilnridge from "./kilnridge.js";
import frostflint from "./frostflint.js";
import windmast from "./windmast.js";
import inkcourt from "./inkcourt.js";
import hushbell from "./hushbell.js";
import pivotlight from "./pivotlight.js";
import extra from "./extra.js"; // 首領前廳（"room.<首領房號>a"）與教學房（room.0147）：tools/import_spec_rooms.mjs --extra

/** 本作區域 → 該區的規格房間佈局。 */
export const LAYOUTS_BY_ZONE = {
  "zone.duskhusk": duskhusk, "zone.darkcave": darkcave, "zone.kilnridge": kilnridge, "zone.frostflint": frostflint,
  "zone.windmast": windmast, "zone.inkcourt": inkcourt, "zone.hushbell": hushbell,
  "zone.pivotlight": pivotlight, // 樞光庭（終局區）：起點、門廊、首領房（含平移過來的終局區島）
};

/** 不屬於任何區域房間池的佈局：首領前廳（role antechamber）、教學房（role tutorial）。content/batches/spec_rooms.js 另外建房間定義。 */
export const EXTRA_LAYOUTS = extra;

export const ROOM_LAYOUTS = Object.assign({}, ...Object.values(LAYOUTS_BY_ZONE), extra);

/** 房間定義的 params.layout（規格房號 "0156"）→ 佈局資料。 */
export const layoutOf = (specNumber) => ROOM_LAYOUTS[`room.${specNumber}`] ?? null;
