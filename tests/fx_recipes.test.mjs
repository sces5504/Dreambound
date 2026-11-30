// 統一特效管線的規約（docs/FX_PIPELINE.md）：所有配方表（src/content/fx_recipes.js、skill_fx_recipes.js）用到的特效都存在
// （vendor/pixelfx 或專案自製的 src/render/fx_custom/）、沒有遮擋視野的特效、畫面程式裡沒有手畫特效的舊 vfx 呼叫。
import fs from "node:fs";
import { allFxNames, EVENT_FX, PROJECTILE_FX, AREA_FX, ZONE_FX, ENEMY_FX, HERO_FX, MIRAGE_FX } from "../src/content/fx_recipes.js";
import { BANNED_PFX } from "../src/content/content_rules.js";
import { createContent } from "../src/content/index.js";

const vendor = new URL("../src/vendor/pixelfx/fx/", import.meta.url);
const custom = new URL("../src/render/fx_custom/", import.meta.url);
const render = new URL("../src/render/", import.meta.url);
const exists = (name) => (name.startsWith("custom/") ? fs.existsSync(new URL(`${name.slice(7)}.js`, custom)) : fs.existsSync(new URL(`${name}.js`, vendor)));
// 記憶的禁用表之外，場景事件可以用的：碎裂死亡（用敵人自己的精靈當身體，不會畫出假人）、收集光點（是爆散，不是道具）、
// 回復球上的愛心（回復球本身就是地上的道具，orb.drop 跟著球、球被撿就停，2026-11-30）
const WORLD_OK = ["spawn/shatter-death", "pickups/collect-burst", "pickups/heart-pickup"];
const walk = (v, fn) => { if (Array.isArray(v)) v.forEach((x) => walk(x, fn)); else if (v && typeof v === "object") { if (typeof v.fx === "string") fn(v); for (const [k, x] of Object.entries(v)) if (k !== "fx") walk(x, fn); } };
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? (d.name === "vendor" ? [] : files(new URL(`${d.name}/`, dir))) : d.name.endsWith(".js") ? [new URL(d.name, dir)] : []));

export default {
  "每個配方表的特效檔案都存在（vendor/pixelfx 或 render/fx_custom）"(t) {
    for (const name of allFxNames()) t.ok(exists(name), `${name} 不存在`);
  },
  "場景事件的配方沒有遮擋視野或側視人物動作的特效"(t) {
    walk([EVENT_FX, PROJECTILE_FX, AREA_FX, ZONE_FX, ENEMY_FX, HERO_FX, MIRAGE_FX], (it) => {
      if (WORLD_OK.includes(it.fx)) return;
      t.ok(!BANNED_PFX.some((b) => it.fx.startsWith(b)), `${it.fx} 被禁止（docs/FX_PIPELINE.md）`);
    });
  },
  "用 pixelfx 人物身體的死亡／閃現特效都指定敵人自己的精靈（不畫出假人）"(t) {
    const BODY = ["spawn/dissolve-burn", "spawn/shatter-death", "spawn/disintegrate", "spawn/soul-rise", "arcane/blink-in", "arcane/blink-out", "scifi/warp-in", "scifi/warp-out"];
    walk([EVENT_FX, PROJECTILE_FX, AREA_FX, ZONE_FX, ENEMY_FX, MIRAGE_FX], (it) => { if (BODY.includes(it.fx)) t.ok(it.actor === "required", `${it.fx} 要加 actor: "required"`); });
  },
  "內容的記憶與精華配方也都存在（含批次合併進來的）"(t) {
    const content = createContent();
    for (const def of [...content.all("skill"), ...content.all("essence")]) walk(def.fx ?? {}, (it) => t.ok(exists(it.fx), `${def.id}：${it.fx} 不存在`));
  },
  "畫面程式沒有手畫特效的舊呼叫（vfx.slash／thrust／beam／ring／impact／burst／decal、閃電鏈）"(t) {
    for (const f of files(render)) {
      const src = fs.readFileSync(f, "utf8");
      t.ok(!/vfx\.(slash|thrust|beam|ring|impact|burst|decal)\(/.test(src), `${f.pathname.split("/src/")[1]} 還在用 vfx 手畫特效`);
      t.ok(!/transientChains|drawLightning\(/.test(src), `${f.pathname.split("/src/")[1]} 還在手畫閃電鏈`);
    }
  },
};
