// 外觀翻新的驗收工具：用圖鑑的預覽世界（src/run/codex_preview.js）真的跑每個新風格的敵人／首領，
// 把畫面每一刻會用到的姿勢交給繪製器畫，檢查不丟錯、不碰畫布邊，並列出每招實際出現過的狀態與外觀旗標。只讀模擬，不改任何東西。
// 用法：node demos/visual_styles/real_poses.mjs [敵人 id,..]（不給＝全部 60 個，約 10 秒）。紀錄在 docs/VISUAL_UNITS.md 的「V4 驗收」。
import { PAINTERS, STYLED } from "../../src/render/sprite_registry.js";
import { enemyAnim } from "../../src/render/enemy_anim.js";
import { ASSETS_DEFAULT } from "../../src/content/assets.js";
import { createContent } from "../../src/content/index.js";
import { makeEnemyPreviewWorld, stepEnemyPreviewWorld, scenariosFor } from "../../src/run/codex_preview.js";

const content = createContent();
const painterOf = (id) => ASSETS_DEFAULT.bindings.find((b) => b.contentId === id && b.event === "sprite")?.asset?.painter;
const only = process.argv[2] ? process.argv[2].split(",") : null;
const ids = ASSETS_DEFAULT.bindings.filter((b) => b.event === "sprite" && b.contentId?.startsWith("enemy.") && STYLED[b.asset?.painter]).map((b) => b.contentId);
const painted = new Set(), report = {};
const entry = (id) => (report[id] ??= { moves: {}, phases: {}, flags: new Set(), bad: [] });

for (const id of ids) {
  if (only && !only.includes(id)) continue;
  const def = content.get(id), seconds = def.boss ? 60 : 30;
  for (const scenario of scenariosFor(def)) {
    const p = makeEnemyPreviewWorld(content, def, scenario);
    const ticks = Math.round((seconds + (scenario.kills ?? 0) * (scenario.wait ?? 12)) * 60);
    for (let i = 0; i < ticks; i++) {
      stepEnemyPreviewWorld(p);
      for (const e of p.world.entities) {
        const name = e.type === "enemy" && e.alive ? painterOf(e.contentId) : null, st = STYLED[name];
        if (!st) continue;
        const r = entry(e.contentId), anim = enemyAnim(e, p.world, p.world.tick / 60, st.moves, st.phases);
        const pose = { action: "idle", moving: !!e.moving, frame: 0, facingLeft: Math.cos(e.dir) < 0, armorBroken: !!e.armorBroken, flags: e.drawFlags ?? null, ...anim };
        if (e.action) { (r.moves[e.action.name] ??= new Set()).add(anim.state); (r.phases[e.action.name] ??= new Set()).add(e.action.phaseName); }
        if (e.drawFlags || e.armorBroken) r.flags.add(JSON.stringify(e.drawFlags ?? {}) + (e.armorBroken ? "＋破甲" : ""));
        const key = `${name}|${anim.state}:${anim.t}:${anim.cycle}:${anim.move}|${pose.facingLeft}|${pose.armorBroken}|${JSON.stringify(pose.flags)}`;
        if (painted.has(key)) continue;
        painted.add(key);
        try { if (PAINTERS[name](pose).clipped) r.bad.push("碰到畫布邊 " + key); } catch (err) { r.bad.push("丟錯 " + key + " " + err.message); }
      }
    }
  }
}

let bad = 0;
for (const [id, r] of Object.entries(report)) {
  const quiet = Object.entries(r.moves).filter(([, states]) => !states.has("windup") && !states.has("attack")).map(([m]) => `${m}（階段 ${[...r.phases[m]].join("→")}）`);
  console.log(`${id}\t招式 ${Object.keys(r.moves).length}\t旗標 ${r.flags.size}\t沒有蓄勢／出手姿勢的招式：${quiet.join("、") || "—"}`);
  for (const b of r.bad) console.log("  ✗ " + b);
  bad += r.bad.length;
}
console.log(`${Object.keys(report).length} 個單位、${painted.size} 張不同的圖、問題 ${bad} 個`);
process.exit(bad ? 1 : 0);
