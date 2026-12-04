// 2026-12-05 使用者的一批：個人檔案的數字（src/ui/screen_profile.js profileSummary）、再按的等待（處理器的 recastWait，HUD 暗著倒數）、
// 冰拳架式拳衝冷卻 1 秒、測試控制台 scout（src/run/map_fog.js：run.devScout＝全部揭露）、冰霜穹頂半徑 4。
import { profileSummary, heroPortrait } from "../src/ui/screen_profile.js";
import { SKILL_HANDLERS } from "../src/sim/skills/index.js";
import { createContent } from "../src/content/index.js";
import { nodeRevealed, hiddenNodes } from "../src/run/map_fog.js";
import { match, idle, TICK } from "./net_harness.mjs";

const content = createContent();
const heroes = content.all("hero").filter((h) => !h.unavailable);

// 多人客端的「按住蓄力、放開放出」：照輸入層的規則（src/input/input.js：蓄力中而按鍵放開 → 送一次再按，還在蓄力就隔 1 秒再送）
// 在 300 毫秒單程延遲下模擬，房主那邊只揮出一次、不會因為客端看到的蓄力狀態晚到而多按出第二次施放。
const holdRelease = {
  "多人客端：按住 40 tick 再放開 → 房主揮出一次霜盾橫掃（延遲 300 毫秒也不會多按）"(t) {
    const m = match({ net: { latency: 300 }, players: [{ id: "host", heroId: "hero.verdedge" }, { id: "guest", heroId: "hero.rimeforge" }] });
    m.run(90, { hostCmd: idle, clientCmd: idle });
    const guest = () => m.session.world.heroes[m.client.seat];
    t.eq(guest().skills.r.def.id, "skill.frost_guard");
    let tick = 0, sent = 0, lastSent = -1e9, charges = 0, wasCharging = false;
    const HOLD = 40, RESEND = 1000;
    m.run(60 * 6, {
      hostCmd: idle,
      clientCmd: (view) => {
        tick++;
        const held = tick <= HOLD, a = view.hero?.action, charging = a?.kind === "charge" && a.slot === "r";
        let r = tick === 1;
        if (!r && charging && !held && tick * TICK - lastSent >= RESEND) { r = true; lastSent = tick * TICK; sent++; }
        return { ...idle, r };
      },
      until: () => { const g = guest(), c = g.action?.kind === "charge" && g.action.slot === "r"; if (c && !wasCharging) charges++; wasCharging = c; return false; },
    });
    t.eq(charges, 1, "房主那邊只開始蓄力一次");
    t.ok(sent >= 1 && sent <= 2, `放出的按鍵送了 ${sent} 次`);
    t.ok(guest().skills.r.cooldownUntil > m.session.world.tick, "已經揮出（冷卻中）");
  },
};

export default {
  ...holdRelease,
  "個人檔案：總覽加總、最常玩＝局數最多（同局數看勝場）、沒有紀錄時沒有最愛"(t) {
    const H = (runs, wins, kills, level) => ({ runs, wins, kills, gold: 10, dust: 2, bestLevel: 9, bestZone: 3, mastery: { level, current: 100, total: level * 9000 } });
    const profile = { runsStarted: 30, heroes: { "hero.rimeforge": H(5, 1, 300, 2), "hero.verdedge": H(5, 3, 200, 1), "hero.rivetshade": H(2, 0, 50, 0) }, history: [{ heroId: "hero.verdedge", outcome: "victory", seconds: 600 }, { heroId: "hero.rimeforge", outcome: "defeat", seconds: 300 }] };
    const s = profileSummary(profile, heroes);
    t.eq(s.runs, 12); t.eq(s.wins, 4); t.eq(s.kills, 550); t.eq(s.started, 30); t.eq(s.masteryLevels, 3); t.eq(s.recentSeconds, 900);
    t.eq(s.favorite.def.id, "hero.verdedge", "同 5 局，勝場多的是最愛");
    t.eq(s.rows.length, heroes.length, "每位可選的角色都列出來");
    const empty = profileSummary({}, heroes);
    t.eq(empty.favorite, null); t.eq(empty.runs, 0); t.eq(empty.winRate, 0);
  },

  "角色形象圖：八位有圖，伊芮沒有（用像素人形）"(t) {
    for (const id of ["hero.verdedge", "hero.rimeforge", "hero.cinderloom", "hero.flinttrail", "hero.leafstitch", "hero.emberanvil", "hero.mosswhisper", "hero.rivetshade"]) t.ok(heroPortrait(id)?.endsWith(".jpg"), id);
    t.eq(heroPortrait("hero.iren"), null);
  },

  "再按的等待：冰拳架式拳衝冷卻 1 秒；有 recastWait 的處理器都回傳 { at, total }（只讀，不改狀態）"(t) {
    const fist = content.get("skill.ice_fist");
    t.eq(fist.params.dashCooldown, 1);
    const sk = { def: fist, params: fist.params, state: { dashReady: 500 } };
    t.eq(SKILL_HANDLERS.iceFistStance.recastWait({ tick: 470 }, {}, sk), { at: 500, total: 60 });
    const withWait = Object.entries(SKILL_HANDLERS).filter(([, h]) => h.recastWait);
    t.ok(withWait.length >= 8, `有等待的再按 ${withWait.length} 個`);
    for (const [name, h] of withWait) {
      t.ok(typeof h.recast === "function", `${name} 有 recast`);
      const def = content.all("skill").find((d) => d.behavior === name);
      if (!def) continue;
      const state = {}, before = JSON.stringify(state);
      const r = h.recastWait({ tick: 100 }, { action: null }, { def, params: def.params, state });
      t.ok(r === null || (Number.isFinite(r.at) && Number.isFinite(r.total)), `${name} 回傳格式`);
      t.eq(JSON.stringify(state), before, `${name} 不改狀態`);
    }
  },

  "scout：地圖全部揭露，再下一次關掉；冰霜穹頂半徑 4"(t) {
    const nodes = [0, 1, 2, 3].map((i) => ({ index: i, type: "fight", edges: i < 3 ? [i + 1] : [] }));
    const run = { map: { nodes }, visited: [0], zoneIndex: 0 };
    t.eq(hiddenNodes(run), [2, 3]);
    run.devScout = true;
    t.ok(nodeRevealed(run, 3)); t.eq(hiddenNodes(run), []);
    t.eq(content.get("skill.frost_dome").params.radius, 4);
  },
};
