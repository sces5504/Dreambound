// 事件的消費者對上事件目錄（src/sim/event_catalog.js；架構整理第 3 輪 #25）：
// 畫面（事件特效與它轉交的幻膚／小頭目／詛咒、鏡頭導演、隊友回饋、renderer）、介面（HUD）、主程式的過濾、連線（預演名單、本機先播、房主的贈送訊息）、
// 聲音（引擎與對照表）、圖鑑預覽、模擬自己讀事件的那一處（星座的擊殺金幣）——提到的每個事件名稱都要在目錄；
// 目錄的每個事件在音效對照表都有一列（有聲音或刻意安靜）；畫面的事件特效配方表（EVENT_FX）每個鍵都有人用。
// 掃描在 tools/event_scan.mjs（scanConsumerRefs、CONSUMER_FILES）。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { allEvents } from "../src/sim/event_catalog.js";
import { EVENT_SOUNDS } from "../src/audio/event_sounds.js";
import { EVENT_FX } from "../src/content/fx_recipes.js";
import { scanConsumerRefs, CONSUMER_FILES } from "../tools/event_scan.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const refs = scanConsumerRefs();
const names = new Set(allEvents().map((e) => e.name));

/** 寫成 e.kind === "…" 但 e 是實體（或道具）的地方：那是實體的種類，不是事件。只在這些檔案算。 */
const NOT_EVENTS = {
  leafHound: "英雄召喚物的種類（src/sim/batches/stars_more.js 判斷犬類）",
  fenrir: "英雄召喚物的種類（同上）",
  merchantBody: "商人身體道具（renderer.js 不畫、stars_more.js 找它）",
  goldStone: "金礦石道具（畫面的提示、星座的礦石加成）",
  dreamStone: "夢塵石道具（同上）",
  phantom: "遙憶的幻影實體（src/render/draw_world.js）",
  soul: "多人倒下留下的靈魂道具（src/net/host.js）",
};

/**
 * 沒人用的特效配方鍵：#25 刪掉找不到發出處的畫面分支之後，同名的配方沒人播了。
 * 配方沒有刪：刪了會讓特效解析快照（tests/fx_snapshot/resolved.json）少這幾筆，這一輪的規則是快照不能變——等專案擁有者決定。
 */
const UNUSED_RECIPES = {
  phantom: "舊的幻影突刺事件（沒有發出處）",
  empower: "舊的強化事件（沒有發出處）",
  "campfire.rest": "舊的營火休息事件（沒有發出處；文字 fx.rest 也一起沒人用）",
  "skill.strike.arc": "舊技能的範圍命中（skill.strike 沒有發出處；現在都走 skill.fx 的 strike）",
  "skill.strike.rect": "同上",
  "skill.strike.circle": "同上",
  "skill.strike.small": "同上",
  "skill.strike.cold": "同上",
};

export default {
  "消費者提到的每個事件名稱都在目錄（實體種類另列在 NOT_EVENTS）"(t) {
    const bad = [];
    for (const r of refs) {
      if (r.how === "prefix") continue;
      if (names.has(r.name)) continue;
      if (r.how === "compare" && NOT_EVENTS[r.name]) continue;
      bad.push(`${r.at}：「${r.name}」（${r.how}）`);
    }
    t.ok(!bad.length, `消費者提到了目錄沒有的事件名稱（打錯字、舊事件，或要先到 src/sim/event_catalog.js 登記）：\n    ${bad.join("\n    ")}`);
  },

  "消費者用前綴認事件（startsWith）：每個前綴至少對到目錄的一個事件"(t) {
    for (const r of refs.filter((x) => x.how === "prefix")) t.ok([...names].some((n) => n.startsWith(r.name)), `${r.at}：前綴「${r.name}」對不到任何事件`);
  },

  "NOT_EVENTS 沒有過期：每一個都真的被比對、而且不是事件名稱"(t) {
    for (const k of Object.keys(NOT_EVENTS)) {
      t.ok(!names.has(k), `${k} 是事件名稱，不該列在 NOT_EVENTS`);
      t.ok(refs.some((r) => r.how === "compare" && r.name === k), `${k} 已經沒有人比對了：從 NOT_EVENTS 拿掉`);
    }
  },

  "每個消費者都掃得到（掃描壞掉時不會安靜地通過）"(t) {
    const files = new Set(refs.map((r) => r.at.split(":")[0]));
    for (const f of ["src/render/event_fx.js", "src/render/mirage_fx.js", "src/render/miniboss_fx.js", "src/render/curse_fx.js", "src/render/camera_director.js", "src/render/mate_feedback.js",
      "src/render/renderer.js", "src/ui/hud.js", "src/main.js", "src/net/predict_sandbox.js", "src/net/client_predict.js", "src/net/host.js", "src/run/codex_preview.js", "src/audio/sfx.js", "src/sim/batches/stars_more.js"]) {
      t.ok(files.has(f), `${f} 沒有掃到任何事件名稱（改了寫法？更新 tools/event_scan.mjs 的 scanConsumerRefs）`);
    }
    t.ok(refs.filter((r) => r.at.startsWith("src/render/event_fx.js") && r.how === "case").length >= 100, "事件特效的大分派要掃到上百個 case");
    for (const p of CONSUMER_FILES) statSync(join(ROOT, p)); // 路徑都還在
  },

  "音效對照表：每一列都是目錄裡的事件；目錄的每個事件都有一列（有聲音，或刻意安靜並寫理由）"(t) {
    const rows = new Set(EVENT_SOUNDS.map((r) => r.event));
    const strangers = [...rows].filter((n) => !names.has(n));
    const missing = [...names].filter((n) => !rows.has(n));
    t.ok(!strangers.length, `src/audio/event_sounds.js 有目錄沒有的事件（舊事件就刪掉那一列）：${strangers.join(", ")}`);
    t.ok(!missing.length, `目錄的這些事件在 src/audio/event_sounds.js 沒有列（加聲音，或加刻意安靜的一列並寫理由）：${missing.join(", ")}`);
    for (const r of EVENT_SOUNDS) if (r.silent) t.ok(typeof r.silent === "string" && r.silent.length > 1, `${r.event} 的刻意安靜要寫理由`);
  },

  "畫面的事件特效配方表（EVENT_FX）每個鍵都有人用：字面引用、EVENT_FX.鍵、樣板字串組出來（前綴）、或同名事件的預設查表"(t) {
    const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : []; });
    const src = [...walk(join(ROOT, "src/render")), ...walk(join(ROOT, "src/ui"))].map((f) => readFileSync(f, "utf8")).join("\n")
      .replace(/\.kind\s*[!=]==?\s*"[\w.]+"/g, ""); // 比對種類的字串不算「用到配方」（例：draw_world.js 的實體 phantom）
    const literal = new Set([...src.matchAll(/["'`]([\w.]+)["'`]/g)].map((m) => m[1]));
    const prop = new Set([...src.matchAll(/\bEVENT_FX\.(\w+)/g)].map((m) => m[1]));
    const prefixes = [...new Set([...src.matchAll(/`([\w.]+\.)\$\{/g)].map((m) => m[1]))];
    // 預設查表（src/render/event_fx.js 的 default）：事件名稱的配方、事件沒有專屬分支、不是先交給子模組的前綴 → 發出時就播
    const branches = new Set(refs.filter((r) => r.how === "case" && r.at.startsWith("src/render/event_fx.js")).map((r) => r.name));
    const byDefault = (k) => names.has(k) && !branches.has(k) && !["mirage.", "miniboss.", "curse.", "lucid."].some((p) => k.startsWith(p));
    const used = (k) => literal.has(k) || prop.has(k) || prefixes.some((p) => k.startsWith(p)) || byDefault(k);
    const unused = Object.keys(EVENT_FX).filter((k) => !used(k) && !UNUSED_RECIPES[k]);
    t.ok(!unused.length, `這些 EVENT_FX 的鍵沒有人用（刪掉，或確認是從事件組出來的）：${unused.join(", ")}`);
    for (const k of Object.keys(UNUSED_RECIPES)) {
      t.ok(EVENT_FX[k], `UNUSED_RECIPES 的 ${k} 已經不在 EVENT_FX：從清單拿掉`);
      t.ok(!used(k), `${k} 又有人用了：從 UNUSED_RECIPES 拿掉`);
    }
  },
};
