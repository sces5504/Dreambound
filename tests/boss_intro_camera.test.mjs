// 首領登場鏡頭要對到首領（2026-12-03 使用者：幕星織者一開始鏡頭位置不對）。
// 首領改在原版房間的場地中心出生後，寫死房間座標的登場鏡頭全部對歪了；現在 params.intro.shots 的焦點只能寫 "hero" 或 { boss: true, dx?, dy? }
// （src/sim/encounter.js bossRelativeShot → { entityId, dx, dy }，src/render/camera_director.js 跟著首領再偏一點）。
import { createContent } from "../src/content/index.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const bosses = () => content.all("enemy").filter((e) => e.boss);

export default {
  "每位首領的登場鏡頭：焦點只有英雄或相對首領（不寫死房間座標），偏移不超過 10 格"(t) {
    const bad = [];
    for (const def of bosses()) {
      for (const s of def.params.intro?.shots ?? []) {
        const f = s.focus;
        if (f === "hero") continue;
        if (!f?.boss) { bad.push(`${def.id}：${JSON.stringify(f)}`); continue; }
        if (Math.hypot(f.dx ?? 0, f.dy ?? 0) > 10) bad.push(`${def.id}：偏太遠 ${JSON.stringify(f)}`);
      }
    }
    t.eq(bad, [], "寫死座標或偏太遠的登場鏡頭");
  },

  "幕星織者實戰：登場演出的鏡頭跟著首領本人"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 3, heroId: "hero.verdedge" });
    t.ok(s.dev({ type: "fight", id: "enemy.duskweaver" }).ok, "進首領房");
    let cut = null;
    for (let i = 0; i < 60 * 40 && !cut; i++) {
      s.step(autopilot(s.world, {}));
      cut = s.world.events.find((ev) => ev.kind === "cutscene.start" && ev.id === "boss.intro") ?? null;
      s.world.events.length = 0;
    }
    t.ok(cut, "有登場演出");
    const boss = s.world.entities.find((e) => e.boss);
    const away = cut.shots.filter((sh) => sh.focus !== "hero");
    t.ok(away.length > 0, "有看首領的鏡頭");
    for (const sh of away) t.eq(sh.focus.entityId, boss.id, "焦點是首領");
  },
};
