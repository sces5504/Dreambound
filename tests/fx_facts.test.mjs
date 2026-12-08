// 特效事實（src/content/fx_facts.js）：每個被用到的特效都查得到、量測資料跟檔案對得上、登記的縮放選項真的存在、
// 聲音家族／禁用／畫身體／手的位置的查法。背景：docs/arch/R2_FX_FACTS.md（架構整理第 2 輪）。
import { createContent } from "../src/content/index.js";
import { allFxNames } from "../src/content/fx_recipes.js";
import { SKILL_FX, ESSENCE_FX } from "../src/content/skill_fx_recipes.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { fxNamesIn } from "../src/render/skill_fx.js";
import { fxNamesOf } from "../src/render/fx_player.js";
import { checkContentRules, fitRuleProblem } from "../src/content/content_rules.js";
import { listFx } from "../tools/fx_measure.mjs";
import * as RECIPES from "../src/content/fx_recipes.js";
import { fxFromExt, fxFile, fxFacts, fxKnown, unknownFx, fxMeasured, allKnownFx, fxFamily, fxBanned, drawsDummy, directFx, handShift, hitSize, fxFit, fxFittable, fxGround } from "../src/content/fx_facts.js";

const content = createContent();
const PX = 16; // 一格幾像素（同 src/render/ground.js）
const bound = ASSETS_DEFAULT.bindings.map((b) => b.asset?.effect).filter((n) => typeof n === "string");
/** 全遊戲會用到的特效名稱：配方表（含已移除內容留下的配方）、內容、素材清單、直接用的。 */
const usedNames = () => [...new Set([...allFxNames(), ...fxNamesOf(SKILL_FX), ...fxNamesOf(ESSENCE_FX), ...fxNamesIn(content), ...bound, ...directFx()])];
/** 磁碟上的特效檔案（三個來源；"_" 開頭的是共用函式檔，不是特效）。擴充特效庫只算原本沒有的名稱。 */
const onDisk = () => listFx().filter((n) => !n.split("/").pop().startsWith("_")).sort();

export default {
  "每個被用到的特效都查得到事實（配方表、內容、素材清單、直接用的）"(t) {
    const names = usedNames();
    t.ok(names.length > 120, `用到 ${names.length} 個特效`);
    t.eq(unknownFx(names), [], "有不存在的特效名稱");
    for (const name of names) t.ok(fxFacts(name) && typeof fxFacts(name) === "object", `${name} 查不到事實`);
  },
  "不存在的名稱：unknownFx 會列出來，內容規約載入時報錯"(t) {
    t.eq(unknownFx(["ice/frost-nova", "ice/frost-nvoa", "custom/not-yet"]), ["ice/frost-nvoa", "custom/not-yet"]);
    t.ok(!fxKnown("ice") && !fxKnown(undefined) && !fxKnown("constructor"), "不是特效名稱的東西不算");
    const def = content.get("skill.ice_block");
    const broken = { ...def, fx: { ...def.fx, pfx: { strike: [{ fx: "ice/frost-nvoa" }] } } };
    t.ok(checkContentRules(broken, {}).some((p) => p.includes("沒有 ice/frost-nvoa 這個特效")), "內容規約要擋下打錯的特效名稱");
  },
  "量測資料（fx_measured.js）跟特效檔案對得上：多了少了都要重跑 node tools/fx_measure.mjs"(t) {
    t.eq(allKnownFx().slice().sort(), onDisk());
    for (const name of allKnownFx()) { const m = fxMeasured(name); t.ok(Array.isArray(m.box) && m.box.length === 4 && m.box.every(Number.isFinite), `${name} 沒量到範圍`); }
    t.eq(fxMeasured("ice/frost-nova").opts, { reach: 104 }, "有大小選項的讀得到預設值");
    t.eq(fxMeasured("nope/x"), null);
  },
  "三個來源：名稱 → 檔案只有一份對應（fxFile）；擴充特效庫的名稱開頭 ext/，同名的以原本的特效庫為準"(t) {
    t.eq(fxFile("ice/frost-nova"), "vendor/pixelfx/fx/ice/frost-nova.js");
    t.eq(fxFile("custom/guard-arc"), "render/fx_custom/guard-arc.js");
    t.eq(fxFile("ext/lightning/storm-sigil"), "vendor/pixelfx_ext/fx/lightning/storm-sigil.js");
    t.ok(fxFromExt("ext/lightning/storm-sigil") && !fxFromExt("lightning/thunderclap") && !fxFromExt("custom/guard-arc") && !fxFromExt(undefined));
    const ext = allKnownFx().filter(fxFromExt);
    t.ok(ext.length >= 170, `擴充特效庫登記了 ${ext.length} 個`);
    for (const name of ext) t.ok(!fxKnown(name.slice(4)), `${name} 跟原本的特效庫同名：不該登記（同名的用原本的）`);
    t.ok(fxKnown("fire/fireball") && !fxKnown("ext/fire/fireball"), "兩邊都有的特效只有原本的名稱");
  },
  "擴充特效庫照同一套分類規則：聲音家族、禁用（先去掉 ext/ 再看分類）"(t) {
    t.eq(fxFamily("ext/lightning/storm-sigil"), "lightning", "跟原本的分類同名＝同一個家族");
    t.eq(fxFamily("ext/konosuba/explosion-chant"), "explosion", "新分類有自己的家族");
    t.eq(fxFamily("ext/ninjutsu/water-dragon"), "water", "個別寫的優先");
    t.eq(fxFamily("ext/weapons/katana"), null);
    t.ok(fxBanned("ext/ui/toast") && fxBanned("ext/pickups/gold-ingot"), "原本就禁用的分類，擴充的也禁用");
    t.ok(fxBanned("ext/weapons/katana") && fxBanned("ext/world/mossy-ruins") && fxBanned("ext/mobs/goblin-giant") && fxBanned("ext/dnf/hell-cannon"), "物件、地圖、小怪本體");
    t.ok(!fxBanned("ext/lightning/storm-sigil") && !fxBanned("ext/melee/katana-draw") && !fxBanned("ext/konosuba/explosion-chant"), "一般的特效可以用");
    const cats = new Set(allKnownFx().filter(fxFromExt).map((n) => n.split("/")[1]));
    for (const c of cats) t.ok(fxFamily(`ext/${c}/x`) || fxBanned(`ext/${c}/x`), `擴充的分類 ${c} 沒有家族也沒有禁用：到 fx_facts.js 登記`);
  },
  "腳下的圓環前後拉開（fxGround）：登記 flat 的特效才有；貼地那一層的厚度跟著大小選項走"(t) {
    t.eq(fxGround("holy/heal-aoe"), null, "沒登記 flat 的不動");
    const d = fxGround("impacts/ground-slam");
    t.ok(Math.abs(d.ky - 0.3 / 0.16) < 1e-9 && Math.abs(d.band - 104 * 0.16 * 1.2) < 1e-9, "沒設大小＝用特效的預設 reach");
    const s = fxGround("impacts/ground-slam", { reach: 52 });
    t.ok(Math.abs(s.band - d.band / 2) < 1e-9 && s.ky === d.ky, "判定小一半，貼地那一層也薄一半；拉開的比例不變");
    t.ok(fxGround("lightning/thunderclap").ky > 1);
  },
  "登記的縮放選項（size）是那個特效真的有的選項；原始半徑（raw）是正數"(t) {
    for (const name of allKnownFx()) {
      const f = fxFacts(name);
      if (f.size) t.ok(typeof fxMeasured(name).opts?.[f.size] === "number", `${name} 沒有 ${f.size} 這個大小選項`);
      if (f.width) t.ok(typeof fxMeasured(name).opts?.[f.width] === "number", `${name} 沒有 ${f.width} 這個寬度選項`);
      if (f.raw !== undefined) t.ok(f.raw > 0, `${name} 的 raw`);
    }
  },
  "判定多大（hitSize）：圓、扇形、橢圓＝半徑；長方形＝長＋寬；沒有形狀看事件；fitTo 看指定的欄位"(t) {
    t.eq(hitSize({}, { shape: { kind: "circle", r: 3.5 } }), { reach: 3.5, width: undefined });
    t.eq(hitSize({}, { shape: { kind: "arc", r: 5, halfArc: 1 } }).reach, 5);
    t.eq(hitSize({}, { shape: { kind: "ellipse", r: 4, rx: 4, ry: 2 } }).reach, 4, "橢圓＝橫向的半徑");
    t.eq(hitSize({}, { shape: { kind: "rect", length: 6, width: 2, r: 9 } }), { reach: 6, width: 2 });
    t.eq(hitSize({}, { r: 2 }).reach, 2);
    t.eq(hitSize({}, { length: 7 }).reach, 7);
    t.eq(hitSize({ size: 3 }, {}).reach, 3);
    t.eq(hitSize({}, {}).reach, 1);
    t.eq(hitSize({ fitTo: "distance" }, { distance: 4.5, shape: { kind: "circle", r: 1 } }).reach, 4.5);
  },
  "特效該畫多大（fxFit）：有大小選項的設選項、沒有的整體縮放；倍率先看配方再看事實；有下限與上下限"(t) {
    const PX = 16, circle = { reach: 3.5 };
    t.eq(fxFit({ fx: "ice/frost-nova" }, circle, PX), null, "沒寫 fit 就不縮放");
    t.eq(fxFit({ fx: "ice/frost-nova", fit: true }, circle, PX), { opts: { reach: 56 } }, "圓：半徑 3.5 格 → reach 56 像素");
    t.eq(fxFit({ fx: "melee/spin-slash", fit: true }, circle, PX).opts.radius, 56 * 0.9, "事實的預設倍率");
    t.eq(fxFit({ fx: "melee/spin-slash", fit: true, k: 1.2 }, circle, PX).opts.radius, 56 * 1.2, "配方的倍率優先");
    t.eq(fxFit({ fx: "custom/crescent-slash", fit: true }, { reach: 5 }, PX), { opts: { radius: 80 } }, "沒有張角的判定：只設半徑");
    t.eq(fxFit({ fx: "custom/claw-rake", fit: true }, { reach: 6, width: 2 }, PX), { opts: { length: 96, width: 32 } }, "長方形：長與寬都交給特效");
    t.eq(fxFit({ fx: "melee/thrust", fit: true }, { reach: 6, width: 2 }, PX), { opts: { reach: 96 } }, "沒有寬度選項的特效只對長");
    t.eq(fxFit({ fx: "ice/frost-nova", fit: true }, { reach: 0.1 }, PX).opts.reach, 4, "選項下限 4 像素");
    t.eq(fxFit({ fx: "water/water-orb", fit: true }, { reach: 0.05 }, PX, 2).opts.radius, 2, "投射物本體的下限是 2 像素");
    t.eq(fxFit({ fx: "shadow/dark-explosion", fit: true }, { reach: 4.5 }, PX), { opts: {}, scale: 72 / 105 }, "沒有大小選項：整體倍率＝判定 ÷ 原始半徑");
    t.eq(fxFit({ fx: "shadow/dark-explosion", fit: true }, { reach: 40 }, PX).scale, 2.5, "倍率上限");
    t.eq(fxFit({ fx: "shadow/dark-explosion", fit: true }, { reach: 0.2 }, PX).scale, 0.25, "倍率下限");
    t.eq(fxFit({ fx: "impacts/ground-slam", fit: "scale", k: 0.35 }, { reach: 6 }, PX), { opts: {}, scale: (96 * 0.35) / 60 }, 'fit: "scale"＝有大小選項也用整體縮放');
    t.eq(fxFit({ fx: "melee/heavy-cleave", fit: true }, circle, PX), null, "不能縮放的特效");
    const sigil = fxFit({ fx: "shadow/hex-sigil", fit: true }, { reach: 1 }, PX);
    t.ok(Math.abs(sigil.scale - 16 / 28) < 1e-9 && Math.abs(sigil.dy - 50 * (16 / 28)) < 1e-9, "浮在原點上方的圖樣：縮放後往下補，圓心落在判定中心");
    t.eq(fxFit({ fx: "shadow/hex-sigil", fit: true }, { reach: 2 }, PX).dy, 50 * (32 / 28), "判定變大，補的距離跟著變");
  },
  "扇形的張角跟著判定（fxFit）：登記了張角選項的特效自動帶半角；配方 opts 寫死的優先；事件自己帶的先於形狀"(t) {
    t.eq(hitSize({}, { shape: { kind: "arc", r: 5, halfArc: 1 } }).halfArc, 1);
    t.eq(hitSize({}, { halfArc: 0.8 }).halfArc, 0.8, "沒有形狀：看事件自己帶的（格擋範圍）");
    t.eq(hitSize({}, { halfArc: 0.8, shape: { kind: "arc", r: 5, halfArc: 1 } }).halfArc, 0.8, "兩邊都有：事件的優先");
    t.eq(hitSize({}, { shape: { kind: "circle", r: 3 } }).halfArc, undefined);
    const fan = hitSize({}, { shape: { kind: "arc", r: 5, halfArc: 1.2 } });
    for (const fx of ["custom/crescent-slash", "custom/frost-cone", "custom/fire-cone", "custom/cone-wave", "custom/arc-sweep"]) t.eq(fxFit({ fx, fit: true }, fan, PX).opts, { radius: 80, halfArc: 1.2 }, fx);
    t.eq(fxFit({ fx: "custom/crescent-slash", fit: true, opts: { halfArc: 0.5 } }, fan, PX).opts, { radius: 80 }, "配方寫死的張角不被蓋掉");
    t.eq(fxFit({ fx: "custom/crescent-slash", fit: true }, hitSize({}, { shape: { kind: "circle", r: 5 } }), PX).opts, { radius: 80 }, "不是扇形就不帶");
    t.eq(fxFit({ fx: "melee/spin-slash", fit: true }, fan, PX).opts.halfArc, undefined, "沒有張角選項的特效不帶");
  },
  "稽核 A1、A3 的十項（票 #14）：交給特效的半徑／張角／長／寬等於判定；蓄力的最小與滿蓄都對"(t) {
    const item = (id, phase, fx) => content.get(id).fx.pfx[phase].find((it) => it.fx === fx) ?? t.fail(`${id} ${phase} 沒有 ${fx}`);
    const sized = (id, phase, fx, shape) => { const it = item(id, phase, fx); return { ...fxFit(it, hitSize(it, { shape }), PX).opts, ...(it.opts ?? {}) }; };
    const near = (a, b, msg) => t.ok(Math.abs(a - b) < 1e-6, `${msg}：${a} ≠ ${b}`);
    // 扇形：半徑與半角
    const fans = [
      ["skill.frost_fan", "strike", "custom/frost-cone", 6.5, 0.698, 1],
      ["skill.ember_muzzle", "strike", "custom/fire-cone", 2.9, 0.53, 1],
      ["skill.ember_muzzle", "strike.secondary", "custom/fire-cone", 6.35, 0.528, 1],
      ["skill.searing_charge", "strike", "custom/crescent-slash", 2, Math.PI / 2, 1],
      ["skill.mercy_hammer", "strike", "custom/crescent-slash", 5.818, 1.771, 1],
      ["skill.flaming_whip", "strike", "custom/crescent-slash", 5, 1.047, 0.95],
      ["skill.frost_guard", "strike", "custom/frost-cone", 2.5, Math.PI / 3, 1], // 霜盾橫掃：最小蓄力
      ["skill.frost_guard", "strike", "custom/frost-cone", 5, Math.PI * 0.6, 1], // 滿蓄
    ];
    for (const [id, phase, fx, r, halfArc, k] of fans) {
      const o = sized(id, phase, fx, { kind: "arc", r, halfArc });
      near(o.radius, r * PX * k, `${id} ${phase} 半徑`);
      near(o.halfArc, halfArc, `${id} ${phase} 半角`);
    }
    // 長方形：長與寬（烈陽重錘＝最小蓄力與滿蓄）
    for (const [length, width] of [[4.018, 1.857], [9.141, 3.375]]) {
      const o = sized("skill.scorch_slam", "strike", "custom/cleave-crack", { kind: "rect", length, width, offset: length * 0.3 });
      near(o.length, length * PX, "烈陽重錘 長"); near(o.width, width * PX, "烈陽重錘 寬");
    }
    near(sized("skill.wall_breaker", "strike", "impacts/ground-slam", { kind: "rect", length: 6, width: 5, offset: 4.5 }).reach, 3 * PX, "破牆重掌：砸地的半徑＝判定長的一半");
    const fist = { kind: "rect", length: 9.5, width: 4.5, offset: 3.5 };
    near(sized("skill.burning_fist", "strike", "melee/thrust", fist).reach, 9.5 * PX, "燃燒之拳：拳勁的長");
    const blast = sized("skill.burning_fist", "strike", "custom/fire-cone", fist);
    near(blast.radius, 9.5 * PX, "燃燒之拳：火的長");
    t.ok(Math.abs(Math.tan(blast.halfArc) * 9.5 - 4.5 / 2) < 0.7, "燃燒之拳：火在遠端的半寬接近判定的半寬");
    // 審判巨劍：圓形判定，巨劍從近緣砍到遠緣（長＝直徑，起點往後退一個半徑）
    const r = content.get("skill.justice_guillotine").params.radius, chop = item("skill.justice_guillotine", "strike", "custom/cleave-crack");
    near(sized("skill.justice_guillotine", "strike", "custom/cleave-crack", { kind: "circle", r }).length, 2 * r * PX, "審判巨劍：刀痕的長＝直徑");
    t.eq(chop.ahead, -r, "審判巨劍：起點＝判定的近緣（資料的半徑改了這裡要跟著改）");
    t.eq(content.get("skill.steadfast_anvil").fx.pfx.strike, [], "鐵砧之心：不加特效（使用者 2026-12-05 拿掉盾牌）");
  },
  "不能縮放的特效寫了 fit、寫特效庫的選項名稱、舊寫法：內容規約擋下來並說明"(t) {
    t.ok(fxFittable({ fx: "ice/frost-nova", fit: true }) && fxFittable({ fx: "shadow/dark-explosion", fit: true }) && fxFittable({ fx: "impacts/ground-slam", fit: "scale" }));
    t.ok(!fxFittable({ fx: "melee/heavy-cleave", fit: true }) && !fxFittable({ fx: "ice/frost-nova", fit: "scale" }), "側視的大斬不能縮放；冰環沒有登記原始半徑");
    t.eq(fitRuleProblem({ fx: "ice/frost-nova", fit: true }), null);
    t.eq(fitRuleProblem({ fx: "ice/frost-nova" }), null);
    t.ok(fitRuleProblem({ fx: "ice/frost-nova", fit: "radius" }).includes("不要寫特效庫的選項名稱"));
    t.ok(fitRuleProblem({ fx: "melee/heavy-cleave", fit: true }).includes("不能照判定縮放"));
    t.ok(fitRuleProblem({ fx: "shadow/dark-explosion", fitScale: 105 }).includes("舊寫法"));
    t.ok(fitRuleProblem({ fx: "custom/claw-rake", fit: true, fitWidth: "width" }).includes("舊寫法"));
    const def = content.get("skill.ice_block");
    const broken = { ...def, fx: { ...def.fx, pfx: { strike: [{ fx: "ice/frost-nova", fit: "radius" }] } } };
    t.ok(checkContentRules(broken, {}).some((p) => p.includes("不要寫特效庫的選項名稱")), "記憶的配方在載入時就擋");
  },
  "所有配方表（記憶、精華、事件、英雄、投射物、敵人範圍、區域、敵人、幻膚、通用表）的 fit 寫法都合規"(t) {
    let n = 0;
    const seen = new Set();
    const walk = (v, where) => {
      if (!v || typeof v !== "object" || seen.has(v)) return;
      seen.add(v);
      if (typeof v.fx === "string") { if (v.fit !== undefined) n++; const p = fitRuleProblem(v); t.ok(!p, `${where}：${p}`); }
      for (const [k, x] of Object.entries(v)) walk(x, Array.isArray(v) ? where : `${where}/${k}`);
    };
    for (const [name, table] of Object.entries(RECIPES)) if (name.endsWith("_FX")) walk(table, name);
    walk(SKILL_FX, "SKILL_FX"); walk(ESSENCE_FX, "ESSENCE_FX");
    for (const def of [...content.all("skill"), ...content.all("essence")]) walk(def.fx ?? {}, def.id);
    t.ok(n >= 170, `檢查了 ${n} 筆寫 fit 的項目`);
    if (process.env.FX_FACTS_COUNT) console.log(`寫 fit 的項目：${n} 筆`);
  },
  "聲音家族：先看個別登記，再看分類；身上的光與狀態圖示沒有家族"(t) {
    t.eq(fxFamily("nature/quake"), "slam");
    t.eq(fxFamily("melee/sword-slash"), "blade");
    t.eq(fxFamily("melee/uppercut"), "blunt");
    t.eq(fxFamily("custom/crescent-slash"), "blade");
    t.eq(fxFamily("scifi/emp-blast"), "lightning");
    t.eq(fxFamily("scifi/force-field"), "beam");
    t.eq(fxFamily("custom/buff-aura"), null);
    t.eq(fxFamily("status/rage"), null);
    t.eq(fxFamily("status/bleeding"), "blunt");
    t.eq(fxFamily("projectiles/arrow"), null);
    t.eq(fxFamily(undefined), null);
  },
  "禁用、畫身體、直接用的"(t) {
    t.ok(fxBanned("holy/holy-pillar") && fxBanned("moves/anything") && fxBanned("pickups/coin") && !fxBanned("ice/frost-nova") && !fxBanned(undefined));
    t.ok(drawsDummy({ fx: "status/rage" }) && !drawsDummy({ fx: "status/rage", actor: "hero" }) && !drawsDummy({ fx: "ice/frost-nova" }) && !drawsDummy(null));
    t.eq(directFx().sort(), ["fire/brazier", "fire/campfire", "pickups/loot-beam", "status/burning", "status/confused", "status/cursed", "status/stunned"]);
  },
  "手的位置補正：沒有手的特效不動；有的照角度與鏡像轉；turnOnly 的不旋轉就不補"(t) {
    t.eq(handShift("ice/frost-nova", 1), { x: 0, y: 0 });
    t.eq(handShift("melee/thrust", 0), { x: -9, y: 20 });
    t.eq(handShift("melee/thrust", 0, true), { x: 9, y: 20 });
    const up = handShift("melee/thrust", Math.PI / 2);
    t.ok(Math.abs(up.x - -20) < 1e-9 && Math.abs(up.y - -9) < 1e-9, "轉 90 度");
    t.eq(handShift("melee/claw-swipe", 0, false, false), { x: 0, y: 0 });
    t.eq(handShift("melee/claw-swipe", 0, false, true), { x: -0, y: 21 });
  },
};
