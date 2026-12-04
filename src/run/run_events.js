// 房內模擬留給 run 層處理的事件（批次內容寫在 world.flags，session 每 tick 呼叫 applyWorldFlags）：
//   consumedSkills      施放後銷毀的記憶（歸炬）→ 從配裝移除
//   crimsonLanceLodged  赤冥槍插在首領／小頭目身上 → 目標倒下時銷毀這個記憶，並掉一個高稀有度記憶（規格：首領的獨特記憶；本作用 High 表代替）
//   essenceEvents       精華的 run 層事件：break（贈禮花破碎變形）、
//                       consume（魂燈用完消失）、statGain（獵首牙：永久屬性 → run.permStats）、compassCurse（引路針：加上詛咒「惶惶」）
//                       事件帶 uid 時依 uid 找精華（沒有就依 id）。quiet:true＝不必在戰鬥中重建英雄（例：贈禮花破碎，處理器自己記得已破碎）。
//   cleanseCurses       淨域（規格 Ai_E_MassCleanse）：解除身上所有詛咒
//   destroySkills       星座「破碎重生」摧毀的記憶 [{ slot, uid, id, seat }]（slot 可以是 identity＝被動）→ 從那位玩家的配裝移除
// 多人：房裡的事件可能來自任何一位玩家——帶 uid 的依 uid 找是誰的配裝，永久屬性看事件的 seat（src/sim/heroes.js seatTag）。
// 回傳 true 表示 run 有變（session 要提交：存檔＋重建英雄）；out.quiet＝這次的變更全部是 quiet（session 只存檔、不重建）。
// 清房時才寫回的收穫（食材、品質變化）走 world.stats → src/run/gem_effects.js applyClearGains。呼叫者：src/run/session.js。

import { ACTIVE_SLOTS, dropItem, rollSkill } from "./run.js";
import { playerRuns } from "./players.js";
import { restoreRng, snapshotRng } from "../sim/rng.js";
import { ANXIETY } from "../sim/essences.js";
import { emit } from "../sim/world.js";

/** 找某個精華在配裝中的位置：有 uid 先依 uid，否則依 id。 */
function gemSlot(run, id, uid = 0) {
  const by = (fn) => {
    for (const slot of ACTIVE_SLOTS) {
      const i = run.equipment.gems[slot].findIndex((g) => g && fn(g));
      if (i >= 0) return { slot, i, gem: run.equipment.gems[slot][i] };
    }
    return null;
  };
  return (uid ? by((g) => g.uid === uid) : null) ?? by((g) => g.id === id);
}

export function applyWorldFlags(content, run, world, out = {}) {
  const f = world.flags;
  let changed = false, loud = false;
  const mark = (quiet = false) => { changed = true; if (!quiet) loud = true; };
  const parties = playerRuns(run); // 每位玩家的視角（單人：就是 [run]）
  /** 這個 uid 的記憶／精華裝在誰身上（找不到＝傳進來的那位）。 */
  const ownerOf = (uid) => parties.find((p) => ACTIVE_SLOTS.some((s) => p.equipment.slots[s]?.uid === uid || p.equipment.gems[s].some((g) => g?.uid === uid))) ?? run;
  // 歸炬等：施放後銷毀
  for (const c of f.consumedSkills?.splice(0) ?? []) {
    const who = ownerOf(c.uid), slot = ACTIVE_SLOTS.find((s) => who.equipment.slots[s]?.uid === c.uid);
    if (slot) { who.equipment.slots[slot] = null; mark(); }
  }
  // 赤曜長鋒（規格 skill.0039 Se_E_CrimsonLance_BossDrop）：命中首領時記憶已銷毀（consumedSkills）；首領倒下且英雄仍可活動 →
  // 掉首領專屬獎勵（敵人 death.uniqueReward，否則區域 bossDrop），沒有就退回赤曜長鋒本身（保留原等級）；位置在首領朝英雄方向 3 格。
  // 假設：規格的 0.4–0.8 秒隨機等待與三誓首領自動裝備未做（本作沒有三誓首領）。
  const lance = f.crimsonLanceLodged;
  if (lance) {
    const target = world.entities.find((e) => e.id === lance.bossId);
    if (!target || !target.alive) {
      f.crimsonLanceLodged = null;
      const who = ownerOf(lance.uid), slot = ACTIVE_SLOTS.find((s) => who.equipment.slots[s]?.uid === lance.uid);
      if (slot) who.equipment.slots[slot] = null; // 舊存檔／還沒處理到 consumedSkills 時保險
      const hero = world.hero;
      if (target && !target.alive && hero?.alive) {
        const unique = [content.has(target.contentId) ? content.get(target.contentId).params?.death?.uniqueReward : null, content.has(run.zoneId) ? content.get(run.zoneId).params?.bossDrop?.id : null]
          .find((id) => id && content.has(id));
        const z = run.zoneIndex ?? 0;
        const item = !unique ? { kind: "skill", id: lance.skillId, level: lance.level ?? 1 }
          : content.get(unique).kind === "essence" ? { kind: "essence", id: unique, quality: 100 } : { kind: "skill", id: unique, level: 1 + z };
        const d = Math.hypot(hero.x - target.x, hero.y - target.y) || 1;
        dropItem(run, item, target.x + ((hero.x - target.x) / d) * 3, target.y + ((hero.y - target.y) / d) * 3);
        mark();
      } else if (slot) mark();
    }
  }
  // 精華的 run 層事件
  for (const ev of f.essenceEvents?.splice(0) ?? []) {
    const who = ev.uid ? ownerOf(ev.uid) : parties[ev.seat ?? -1] ?? run; // 多人：這個事件是誰的
    const at = gemSlot(who, ev.id, ev.uid);
    if (ev.kind === "statGain") {
      who.permStats = who.permStats ?? {};
      who.permStats[ev.stat] = (who.permStats[ev.stat] ?? 0) + ev.amount;
      mark();
      continue;
    }
    if (ev.kind === "compassCurse") {
      // 引路針（規格 Se_Curse_GuidingCompass_CripplingAnxiety）：強度 3、走過 99 個房間才解除；身上沒有引路針時進房就解除（gem_effects.js）
      if (!(run.curses ?? []).some((c) => c.id === ANXIETY)) { run.curses = [...(run.curses ?? []), { id: ANXIETY, strength: 3, type: "travel", need: 99, progress: 0 }]; mark(); }
      continue;
    }
    if (!at) continue;
    if (ev.kind === "break") {
      // 規格 Gem_L_CamillasGift：毀掉，換成品質 10 的破損版（新的物品＝新的 uid）
      const into = content.all("essence").find((d) => d.sourceRef === ev.intoSourceRef);
      if (into) { who.equipment.gems[at.slot][at.i] = { uid: run.uidSeq++, id: into.id, quality: ev.quality ?? at.gem.quality }; mark(!!ev.quiet); }
    } else if (ev.kind === "consume") {
      who.equipment.gems[at.slot][at.i] = null;
      mark();
    }
  }
  // 破碎重生：摧毀一個記憶（Q/W/E/R 依 uid 找，找不到就照槽；被動直接清掉）
  for (const d of f.destroySkills?.splice(0) ?? []) {
    const who = (d.uid ? parties.find((p) => ACTIVE_SLOTS.some((s) => p.equipment.slots[s]?.uid === d.uid)) : null) ?? parties[d.seat ?? 0] ?? run;
    if (d.slot === "identity") {
      if (who.equipment.identity) { who.equipment.identity = null; delete who.equipment.identityLevel; mark(); }
      continue;
    }
    const slot = ACTIVE_SLOTS.find((s) => d.uid && who.equipment.slots[s]?.uid === d.uid) ?? (who.equipment.slots[d.slot]?.id === d.id ? d.slot : null);
    if (slot) { who.equipment.slots[slot] = null; mark(); }
  }
  // 淨域（規格 Ai_E_MassCleanse）：身上的詛咒全部解除
  if (f.cleanseCurses) {
    f.cleanseCurses = false;
    for (const c of run.curses ?? []) emit(world, "rmm.curseLifted", { x: world.hero.x, y: world.hero.y, id: c.id });
    if (run.curses?.length) { run.curses = []; mark(); }
  }
  out.quiet = changed && !loud;
  return changed;
}
