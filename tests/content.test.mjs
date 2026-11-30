// 內容登錄測試：穩定 ID、缺失引用、未登錄行為、在地化缺鍵、素材清單引用。
import { createContent, DEFAULT_DEFINITIONS } from "../src/content/index.js";
import { loadContent } from "../src/content/registry.js";
import { BEHAVIORS } from "../src/content/behaviors.js";
import { LOCALE } from "../src/content/locale.js";
import { ASSET_SETS } from "../src/content/assets_alt.js";
import { SKILL_HANDLERS } from "../src/sim/skills/index.js";
import { ENEMY_AI } from "../src/sim/enemies/index.js";
import { ESSENCE_HANDLERS } from "../src/sim/essences.js";
import { STAR_HANDLERS } from "../src/sim/stars.js";
import { ROOM_MOD_HANDLERS } from "../src/sim/room_mods.js";

const strings = LOCALE["zh-TW"];
const load = (defs) => loadContent({ definitions: defs, behaviors: BEHAVIORS, strings });

export default {
  "預設內容可載入且數量正確"(t) {
    const c = createContent();
    t.ok(c.size === DEFAULT_DEFINITIONS.length);
    t.ok(c.all("enemy").length >= 4, "至少四種敵人");
    t.ok(c.all("essence").length >= 15, "至少十五種精華");
    t.ok(c.all("skill").filter((d) => d.slot === "any").length >= 10, "至少十個常見技能");
  },
  "重複 ID 載入失敗"(t) {
    const dup = DEFAULT_DEFINITIONS.find((d) => d.id === "essence.cycle_mark");
    t.throws(() => load([...DEFAULT_DEFINITIONS, dup]), /ID 重複/);
  },
  "缺失引用在載入時報錯"(t) {
    const broken = { ...DEFAULT_DEFINITIONS.find((d) => d.id === "hero.verdedge"), id: "hero.broken", refs: { basicAttack: "skill.does_not_exist", movement: "skill.quickstep" } };
    t.throws(() => load([...DEFAULT_DEFINITIONS, broken]), /不存在的 skill\.does_not_exist/);
  },
  "未登錄的行為處理器報錯"(t) {
    const bad = { id: "essence.bad", kind: "essence", behavior: "noSuchHandler", params: {} };
    t.throws(() => load([...DEFAULT_DEFINITIONS, bad]), /行為處理器 "noSuchHandler" 未登錄/);
  },
  "參數驗證與在地化缺鍵報錯"(t) {
    const bad = { id: "enemy.bad", kind: "enemy", behavior: "hound", nameKey: "enemy.bad.name", params: { hp: "很多", radius: 1, speed: 1, moves: {} } };
    const err = t.throws(() => load([...DEFAULT_DEFINITIONS, bad]));
    t.ok(err.message.includes("參數 hp 必須是數字"));
    t.ok(err.message.includes("在地化缺少鍵"));
  },
  "每個登錄的行為都有模擬處理器"(t) {
    const roomBehaviors = new Set(["arena", "rest", "event", "merchant", "branchingMap", "duelist", "mirageSkin"]); // mirageSkin：src/sim/mirage_skin.js 依幻膚 id 處理
    for (const name of Object.keys(BEHAVIORS)) {
      t.ok(SKILL_HANDLERS[name] || ENEMY_AI[name] || ESSENCE_HANDLERS[name] || STAR_HANDLERS[name] || ROOM_MOD_HANDLERS[name] || roomBehaviors.has(name), `行為 ${name} 沒有處理器`);
    }
  },
  "所有素材清單只引用存在的內容"(t) {
    for (const [name, set] of Object.entries(ASSET_SETS)) {
      const c = createContent({ assets: set });
      t.ok(c.size > 0, `素材清單 ${name}`);
    }
    const bad = { ...ASSET_SETS.default, bindings: [...ASSET_SETS.default.bindings, { contentId: "enemy.ghost", event: "sprite", asset: { type: "sprite", painter: "x" } }] };
    t.throws(() => createContent({ assets: bad }), /素材綁定 enemy\.ghost/);
  },
};
