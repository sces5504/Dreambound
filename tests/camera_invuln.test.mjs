// 鏡頭被首領拉走時的英雄無敵（使用者指示 2026-11-30；src/sim/cutscene.js cameraCue／startCutscene，combat.js 檢查 hero.cameraInvulnUntil）：
// 推鏡看別處 → 無敵到 推鏡秒數＋鏡頭追回＋0.2 秒；看英雄的推鏡不給；中途迴避不會縮短；演出（含略過）結束後補鏡頭追回＋0.2 秒；
// 首領招式的推鏡都要經過 cameraCue（不能直接 emit "camera.cue"）。
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { dealDamage } from "../src/sim/combat.js";
import { cameraCue, startCutscene, CAMERA_RETURN, CAMERA_GRACE, CAMERA_LEAVE } from "../src/sim/cutscene.js";
import { applyStatus } from "../src/sim/statuses.js";

const content = createContent();
const here = dirname(fileURLToPath(import.meta.url));
const idle = (extra = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...extra });

function makeWorld() {
  const hero = content.get("hero.verdedge");
  const equipment = newRun(content, { seed: 1, heroId: hero.id }).equipment;
  const encounter = { kind: "waves", waves: [], scale: { hp: 1, damage: 1 }, difficulty: "normal" };
  const w = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 1234, nodeType: "combat", depth: 1, encounter, heroSetup: { heroId: hero.id, equipment, hp: null } });
  w.eventLog = [];
  const foe = createEnemy(w, "enemy.burlmaul", w.hero.x, w.hero.y - 6, { spawnTime: 0.02 });
  return { w, foe };
}
/** 敵人打英雄一下（無視受擊後的短暫無敵），回傳有沒有造成傷害。 */
const poke = (w, foe) => { w.hero.invulnUntil = 0; return !!dealDamage(w, { source: foe, target: w.hero, base: 5, type: "physical" }); };
/** 敵人對英雄上暈眩，回傳有沒有上到。 */
const applyStatusHits = (w, foe) => { delete w.hero.statuses.stun; applyStatus(w, w.hero, "stun", { duration: 0.5, source: foe }); return !!w.hero.statuses.stun; };
const steps = (w, n, cmd = idle()) => { for (let i = 0; i < n; i++) stepWorld(w, cmd); };

export default {
  "推鏡看遠處的首領：鏡頭離開（0.1 秒）後無敵到 推鏡秒數＋鏡頭追回＋0.2 秒，之後恢復"(t) {
    const { w, foe } = makeWorld();
    const start = w.tick;
    cameraCue(w, { focus: { entityId: foe.id }, zoom: 1.2, seconds: 1 });
    const until = start + Math.round((1 + CAMERA_RETURN + CAMERA_GRACE) * 60);
    t.eq(w.hero.cameraInvulnUntil, until, "結束時間");
    t.ok(w.eventLog.some((ev) => ev.kind === "camera.cue"), "照樣發推鏡事件給畫面");
    steps(w, Math.round(CAMERA_LEAVE * 60));
    t.ok(!poke(w, foe), "鏡頭離開後打不到");
    steps(w, until - w.tick - 2);
    t.ok(!poke(w, foe), "鏡頭回來＋0.2 秒前打不到");
    steps(w, 3);
    t.ok(poke(w, foe), "之後打得到");
  },
  "推鏡看英雄（拉遠看全場、結局跟拍）不給無敵；看座標點、看身邊的首領都算被拉走（0.1 秒後鏡頭離開才開始），敵方控場也擋"(t) {
    const { w, foe } = makeWorld();
    cameraCue(w, { focus: "hero", zoom: 0.8, seconds: 3 });
    cameraCue(w, { focus: { entityId: w.hero.id }, zoom: 1.2, seconds: 3 });
    t.ok(poke(w, foe), "看英雄：沒有無敵");
    cameraCue(w, { focus: { x: 1, y: 1 }, zoom: 0.9, seconds: 0.5 });
    t.ok(poke(w, foe), "推鏡同一刻落下的判定照常命中（鏡頭還沒離開）");
    steps(w, Math.round(CAMERA_LEAVE * 60));
    t.ok(!poke(w, foe), "看座標點：鏡頭離開後無敵");
    const { w: w2, foe: near } = makeWorld();
    near.x = w2.hero.x + 2; near.y = w2.hero.y;
    cameraCue(w2, { focus: { entityId: near.id }, zoom: 1.3, seconds: 1 });
    steps(w2, 10);
    t.ok(!poke(w2, near), "看身邊的首領也算（鏡頭每 tick 跟著首領，衝刺或閃現就會把鏡頭拖走）");
    t.ok(!applyStatusHits(w2, near), "敵方控場也擋");
  },
  "推鏡中途迴避不會縮短無敵；重疊的推鏡取較晚的結束時間"(t) {
    const { w, foe } = makeWorld();
    cameraCue(w, { focus: { entityId: foe.id }, zoom: 1.2, seconds: 2 });
    const until = w.hero.cameraInvulnUntil;
    cameraCue(w, { focus: { entityId: foe.id }, zoom: 1.2, seconds: 0.3 });
    t.eq(w.hero.cameraInvulnUntil, until, "短的推鏡不縮短");
    steps(w, 30);
    steps(w, 30, idle({ dodge: true, mx: 1 }));
    steps(w, 30);
    t.ok(w.tick < until && !poke(w, foe), "迴避結束後仍無敵");
    t.eq(w.hero.cameraInvulnUntil, until);
  },
  "演出：期間本來就無敵；結束（含略過）後補鏡頭追回＋0.2 秒；全程看英雄的演出不補"(t) {
    const { w, foe } = makeWorld();
    startCutscene(w, { id: "test.away", seconds: 1, shots: [{ t: 0, focus: { entityId: foe.id }, zoom: 1.3 }] });
    steps(w, 10, idle({ dodge: true })); // 按迴避＝略過（淡出 0.4 秒）
    while (w.cutscene) stepWorld(w, idle());
    const end = w.tick;
    t.ok(w.hero.cameraInvulnUntil >= end + Math.round((CAMERA_RETURN + CAMERA_GRACE) * 60) - 1, "略過後也補");
    t.ok(!poke(w, foe), "剛結束打不到");
    steps(w, Math.round((CAMERA_RETURN + CAMERA_GRACE) * 60) + 1);
    t.ok(poke(w, foe), "之後打得到");
    const { w: w2, foe: f2 } = makeWorld();
    startCutscene(w2, { id: "test.hero", seconds: 0.5, shots: [{ t: 0, focus: "hero", zoom: 0.8 }] });
    while (w2.cutscene) stepWorld(w2, idle());
    t.ok(poke(w2, f2), "看英雄的演出：結束就打得到");
  },
  async "所有模擬程式的推鏡都經過 cameraCue（不直接 emit camera.cue）"(t) {
    const bad = [];
    const walk = async (dir) => {
      for (const ent of await readdir(dir, { withFileTypes: true })) {
        const p = join(dir, ent.name);
        if (ent.isDirectory()) await walk(p);
        else if (ent.name.endsWith(".js") && !p.endsWith(join("sim", "cutscene.js")) && /emit\([^)]*"camera\.cue"/.test(await readFile(p, "utf8"))) bad.push(p);
      }
    };
    await walk(join(here, "..", "src", "sim"));
    await walk(join(here, "..", "src", "run"));
    t.eq(bad, [], "直接發 camera.cue 的檔案");
  },
};
