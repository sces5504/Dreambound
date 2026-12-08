// 自動檢查（架構整理第 2 輪，票 #16）：特效大小要接近判定。每個記憶、每個精華用真的模擬事件量（tests/fx_size.mjs），
// 最大的特效 ÷ 判定要在容許範圍裡；這一輪沒修的既有項目列在豁免清單 tests/fx_size_exempt.json（帶量到的比例與原因），清單以外的一律嚴格。
// 新增或修改記憶／精華的特效後這裡變紅：把配方改成 fit: true（docs/CONTENT_RULES.md「特效大小跟著判定」），不要往豁免清單加。
import { measureSizes, outOfRange, readExempt, RANGE } from "./fx_size.mjs";

const sizes = await measureSizes(), off = outOfRange(sizes), exempt = readExempt();
const hd2dSizes = await measureSizes({ view: "hd2d" }), hd2dOff = outOfRange(hd2dSizes); // HD-2D 新畫面：只看貼地的特效（票 #34）

export default {
  "量得到東西：一百個以上帶判定形狀的階段，修過的招比例是 1"(t) {
    t.ok(sizes.size > 100, `量到 ${sizes.size} 個階段`);
    for (const k of ["skill.frost_fan|strike|arc", "skill.frost_guard|strike|arc", "skill.mercy_hammer|strike|arc", "skill.ice_block|strike|circle"]) t.eq([sizes.get(k)?.lo, sizes.get(k)?.hi], [1, 1], k);
  },
  "清單以外的階段：最大的特效 ÷ 判定在容許範圍裡（圓、扇形 0.6–1.6；長方形 0.4–1.6）"(t) {
    const bad = [...off].filter(([k]) => !exempt[k]).map(([k, v]) => `${k}：${v.lo}–${v.hi}（${v.fx}，${v.how}；容許 ${(RANGE[v.kind] ?? RANGE.circle).join("–")}）`);
    t.eq(bad, [], "特效大小對不上判定：配方改成 fit: true（跟著判定），或換一個能縮放的特效");
  },
  "豁免清單沒有過期的項目：已經對上的、已經不存在的要刪掉；每一項都有比例與原因"(t) {
    const stale = Object.keys(exempt).filter((k) => !off.has(k));
    t.eq(stale, [], "這些已經在容許範圍裡（或不再發生）：從 tests/fx_size_exempt.json 刪掉");
    for (const [k, v] of Object.entries(exempt)) t.ok(typeof v.ratio === "string" && v.ratio && typeof v.why === "string" && v.why.length > 5 && v.fx, `${k} 要有 ratio、fx、why`);
  },
  "新畫面（HD-2D）也跑：貼地的特效在地上的大小 ÷ 判定在容許範圍裡（豁免清單同一份）"(t) {
    t.ok(hd2dSizes.size > 60, `新畫面量到 ${hd2dSizes.size} 個有貼地特效的階段`);
    const bad = [...hd2dOff].filter(([k]) => !exempt[k]).map(([k, v]) => `${k}：${v.lo}–${v.hi}（${v.fx}，${v.how}；容許 ${(RANGE[v.kind] ?? RANGE.circle).join("–")}）`);
    t.eq(bad, [], "新畫面裡貼地的特效大小對不上判定（舊畫面的最大特效是立起來的、新畫面量到的是另一個貼地的特效時也會出現）");
  },
};
