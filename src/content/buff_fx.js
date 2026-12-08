// 持續型增益「身上特效」的配方零件（使用者指示 2026-12-03：持續型增益期間身上要有特效）。
// 每個函式回傳配方項目（陣列），攤開放進技能的 buff 階段或精華的 proc：跟著英雄、撐到增益結束、小、不蓋住角色。
// 呼叫者：src/content/skill_fx_recipes.js 與 src/content/batches/*.js 的配方表。畫法在 src/render/fx_custom/buff-aura.js。
//
// 第一個參數 hold＝增益什麼時候結束（播放器 src/render/fx_player.js 的 heroBuffActive）：
//   onState("until")        這個技能的 skill.state.until 還是未來的 tick 就持續（用掉、提早結束、被刷新都跟著對）
//   onBuff("key 開頭")       英雄身上還有這個 key 開頭的限時加成就持續（hero.buffs、精華的 ecrTimed／elArmor／elStats）
//   ON_OVERRIDE             普攻還被換成別的（hero.basicOverride，例：風痕的前衝斬）就持續
//   ON_SECONDS              照事件的秒數（只會照時間結束、事件秒數就是增益長度的增益）
//   selfOnly(上面任何一個)   事件指明受益者不是這位英雄就不播（蛇紋祝禱可能祝福召喚物）
// 第二個參數 o：{ color（預設用技能顏色）、count、speed、radius、height、light }。
// 挑選原則：同一位角色的招式用同一種樣子；不同主題用不同的零件與顏色；冰雪類特效只給寒冷技能（這裡的零件都不是雪花）。

export const onState = (state, grace) => ({ hold: "state", state, ...(grace !== undefined ? { grace } : {}) });
export const onBuff = (buff, grace) => ({ hold: "buff", buff, ...(grace !== undefined ? { grace } : {}) });
/** 精華的加成 key 常是「名字＋槽位」（galeq、galew…）：名字太短時用這個列出四個槽的完整 key，不會誤中別的加成。 */
export const slotKeys = (head) => ["q", "w", "e", "r"].map((slot) => head + slot);
export const ON_OVERRIDE = { hold: "override" };
/** 包在 onBuff／onState 外面：事件指明受益者（targetId）不是這位英雄就不播（增益可能給了召喚物的招式）。 */
export const selfOnly = (hold) => ({ ...hold, self: true });
export const ON_SECONDS = { hold: "seconds" };
/** 一閃而過（不是持續增益）：零件只播這幾秒。觸發的那一下要在英雄身上給個提示時用，取代會畫出替身人形的 status/rage、status/haste。 */
export const brief = (seconds) => ({ life: seconds });

const part = (hold, o, kind, extra = {}) => {
  const { color, light = 0.3, ...opts } = o;
  return { fx: "custom/buff-aura", at: "hero", follow: true, ...hold, light, ...(color ? { color } : {}), ...extra, opts: { kind, ...opts, ...(extra.opts ?? {}) } };
};

/** 繞著身體轉的光點（攻速、急速、強化）：身後半圈＋身前半圈兩項，光點真的繞過身體。speed 越大轉越快。 */
export const orbitAura = (hold, o = {}) => [part(hold, o, "orbit", { layer: "back", opts: { half: "back" } }), part(hold, o, "orbit", { opts: { half: "front" } })];

/** 從腳邊往上飄的小光點（傷害、法力、火星）。 */
export const riseAura = (hold, o = {}) => [part(hold, o, "rise")];

/** 腳下一圈往前爬的虛線光環（架式、護甲、站穩）。HD-2D 的新畫面貼在地上（place；其他零件跟特效事實一樣立起來）。 */
export const ringAura = (hold, o = {}) => [part(hold, { light: 0.25, ...o }, "ring", { layer: "back", place: "ground" })];

/** 頭上一顆一閃一閃的小十字星（「下一擊已強化」這類等著被用掉的增益）。 */
export const glintAura = (hold, o = {}) => [part(hold, { light: 0.4, ...o }, "glint")];

/** 血性狂亂（心跳紅光、血色熱氣、甩出的血滴、怒紋）：狂亂失序這類狂暴型增益。 */
export const frenzyAura = (hold, o = {}) => [part(hold, { light: 0.35, ...o }, "frenzy")];

/** 用 pixelfx 現成的循環特效當身上的增益（只能挑不畫「替身人形」身體的：holy/halo、shadow/shadow-flames、fire/spirit-flame、water/ripples…）。 */
export const heldFx = (fx, hold, o = {}) => [{ fx, at: "hero", follow: true, ...hold, light: 0.25, ...o }];
