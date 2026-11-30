// 預設內容的入口：把各資料檔合在一起交給登錄器。
// 遊戲與測試都從這裡取得 content（extraDefinitions 讓測試能「只加資料」新增內容）。

import { HEROES } from "./heroes.js";
import { SKILLS } from "./skills.js";
import { FLINTTRAIL_SKILLS } from "./skills_flinttrail.js";
import { RIMEFORGE_SKILLS } from "./skills_rimeforge.js";
import { RIVETSHADE_SKILLS } from "./skills_rivetshade.js";
import { ENEMIES } from "./enemies.js";
import { INK_ENEMIES } from "./enemies_ink.js";
import { ROOMS } from "./rooms.js";
import { ZONES } from "./zones.js";
import { ESSENCES } from "./essences.js";
import { STARS } from "./stars.js";
import { ROOM_MODS } from "./room_mods.js";
import { MIRAGE_SKINS } from "./mirage_skins.js";
import { BEHAVIORS } from "./behaviors.js";
import { LOCALE } from "./locale.js";
import { loadContent } from "./registry.js";
import { SKILL_FX, ESSENCE_FX } from "./skill_fx_recipes.js";
import { BATCH_DEFINITIONS } from "./batches/index.js";

export const CONTENT_VERSION = 1;

/** 把特效配方（skill_fx_recipes.js）合併進技能／精華資料：技能 → fx.pfx；精華 → fx。 */
const withFx = (def) => (def.kind === "skill" && SKILL_FX[def.id] ? { ...def, fx: { ...def.fx, pfx: SKILL_FX[def.id] } }
  : def.kind === "essence" && ESSENCE_FX[def.id] ? { ...def, fx: ESSENCE_FX[def.id] } : def);

export const DEFAULT_DEFINITIONS = [...HEROES, ...SKILLS, ...FLINTTRAIL_SKILLS, ...RIMEFORGE_SKILLS, ...RIVETSHADE_SKILLS, ...ENEMIES, ...INK_ENEMIES, ...ROOMS, ...ZONES, ...ESSENCES, ...STARS, ...ROOM_MODS, ...MIRAGE_SKINS, ...BATCH_DEFINITIONS].map(withFx);

export function createContent({ extraDefinitions = [], assets = null } = {}) {
  return loadContent({
    definitions: [...DEFAULT_DEFINITIONS, ...extraDefinitions],
    behaviors: BEHAVIORS,
    strings: LOCALE["zh-TW"],
    assets,
  });
}
