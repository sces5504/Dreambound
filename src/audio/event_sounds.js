// 模擬事件 → 播哪個聲音（全遊戲唯一的對照表）。每一列：event＝模擬 emit 的事件名稱、keys＝可能播的音效鍵（sounds.json）、
// when＝條件與節流（給人看）、play(ev, q)＝回傳要播的聲音清單；silent＝刻意不發聲（附理由）。
// 規格：sodrecomp/deliverables/audio_spec/（SOUND_EVENTS.md、sound_event_map.json、MIXING_AND_MULTIPLAYER.md）。
// 事件是在哪個檔案哪一行發出的：src/audio/event_sites.js（tools/audio/event_sites.mjs 掃描產生）；人看的總表：docs/AUDIO.md。
// 純函式、只讀 world（不改模擬、不用遊戲亂數）；呼叫者：src/audio/sfx.js（handleEvents）、demos/audio_preview（事件對照）、tests/audio_events.test.mjs。

import { materialOf, propMaterialOf } from "./materials.js";
import { moveOf, impactSounds, BOSS_THEME, THEMES, BOSS_MOVE_KEYS } from "./boss_moves.js";
import { recipeFamily, familyOf, essenceForProc, STRIKE_KEY, CAST_KEY, PROC_KEY, ELEMENT_FAMILY } from "./fx_sounds.js";

/** 一個要播的聲音：key＝音效鍵；gain；prio（0–100，越大越不會被擠掉）；th＝[節流鍵, 毫秒]；at＝世界座標（null＝不分左右遠近）。 */
const P = (key, gain, prio, th = null, at = undefined) => ({ key, gain, prio, th, at });

// 英雄普攻的武器聲（依角色）
const SWING = { "hero.verdedge": "swing", "hero.rivetshade": "swing_rivet", "hero.iren": "swing_claw", "hero.emberanvil": "swing_heavy" };
const SHOT = { "hero.flinttrail": "shot_rifle", "hero.rimeforge": "shot_ice", "hero.leafstitch": "shot_page", "hero.mosswhisper": "shot_moss", "hero.cinderloom": "shot_star" };
// 元素 → 音效鍵的前綴（傷害元素 cold＝冰）
const ELEMENT = { fire: "fire", cold: "ice", ice: "ice", frost: "ice", light: "light", holy: "light", dark: "dark" };
// 用位移名稱判斷的英雄招式起手（"cast" 事件的 skill 欄位）
const THRUST = new Set(["lunge", "fleche", "swiftSlash"]);
const DASHY = new Set(["backstep", "twinBalance", "wallBreaker"]);

/** 查詢工具（每批事件建一次）。world 可能是 null（圖鑑預覽以外的 UI）。
 *  memo：sfx.js 跨批次的記憶（純顯示層）—— content：敵人 id → contentId（被打死的那一下敵人可能已經不在 world.entities，受擊聲仍照牠的肉質）；
 *  areaSource：範圍 id → 出手者 id（預警事件有寫出手者，範圍落下的事件沒有）。傳一個 Map 等於只有 content。 */
export function makeQuery(world, memo = null) {
  const remembered = memo instanceof Map ? memo : memo?.content ?? null;
  const areaSource = memo instanceof Map ? null : memo?.areaSource ?? null;
  const byId = new Map();
  for (const e of world?.entities ?? []) byId.set(e.id, e);
  const heroes = world?.heroes ?? (world?.hero ? [world.hero] : []);
  const selfId = world?.hero?.id ?? null; // 多人：main.js 用 asLocal 把 world.hero 指向本機玩家
  const q = {
    world,
    entity: (id) => (id == null ? null : byId.get(id) ?? null),
    contentOf: (id) => byId.get(id)?.contentId ?? remembered?.get(id) ?? null,
    /** 範圍（area）的出手者實體。 */
    areaOwner: (areaId) => { const sid = byId.get(areaId)?.sourceId ?? areaSource?.get(areaId); return sid == null ? null : byId.get(sid) ?? null; },
    /** 首領現在這一招的 { type, theme }（不是首領＝null）。 */
    bossMove: (e) => (e?.boss ? moveOf(e.contentId, e.action?.name) ?? { type: "magic", theme: BOSS_THEME[e.contentId] ?? "dark" } : null),
    /** 這件事是不是本機玩家的（單人永遠是）；沒有 heroId 的事件算「是」。 */
    mine: (ev) => heroes.length <= 1 || ev.heroId == null || ev.heroId === selfId,
    isSelf: (id) => heroes.length <= 1 ? id === selfId || selfId == null : id === selfId,
    heroContent: (ev) => q.entity(ev.heroId)?.contentId ?? world?.hero?.contentId ?? null,
    /** 技能的元素（技能資料的特效風格或傷害元素）。 */
    skillElement(skillId) {
      const def = skillId ? world?.content?.get?.(skillId) : null;
      if (!def) return null;
      const st = def.fx?.style;
      if (st === "frost") return "ice";
      if (st === "fire" || st === "ember") return "fire";
      for (const d of Object.values(def.params?.dmg ?? {})) if (d && ELEMENT[d.element]) return ELEMENT[d.element];
      if (st === "light") return "light";
      if (st === "dark" || st === "ink") return "dark";
      return null;
    },
    /** 事件發生的位置：事件自己的 x,y，沒有就查實體。 */
    at(ev) {
      if (Number.isFinite(ev.x) && Number.isFinite(ev.y)) return { x: ev.x, y: ev.y };
      const e = q.entity(ev.targetId ?? ev.entityId ?? ev.sourceId ?? ev.heroId);
      return e ? { x: e.x, y: e.y } : null;
    },
  };
  return q;
}

/** 「首領屬性版」的鍵（boss_intro → boss_intro_holy…）；不是首領或沒有屬性＝原本的通用鍵。 */
const themed = (base, contentId) => (BOSS_THEME[contentId] ? `${base}_${BOSS_THEME[contentId]}` : base);

/** 隊友的聲音小一點（多人）。 */
const mate = (q, ev, gain) => (q.mine(ev) ? gain : gain * 0.45);

export const EVENT_SOUNDS = [
  // ── 英雄：普攻、位移、技能 ──
  { event: "swing", keys: Object.values(SWING), when: "近戰普攻揮出（揮空也響）；依角色換武器聲；同一位 40ms 一次",
    play: (ev, q) => [P(SWING[q.heroContent(ev)] ?? "swing", mate(q, ev, ev.heavy ? 0.7 : 0.55), 55, [`swing${ev.heroId}`, 40])] },
  { event: "swing.resolve", silent: "揮擊判定：命中由 hit 事件發聲" },
  { event: "shot", keys: Object.values(SHOT), when: "遠程普攻射出；依角色換武器聲；同一位 35ms 一次",
    play: (ev, q) => [P(SHOT[q.heroContent(ev)] ?? "shot_star", mate(q, ev, ev.crit ? 0.7 : 0.5), 55, [`shot${ev.heroId}`, 35])] },
  { event: "dodge", keys: ["dodge"], when: "迴避開始（不代表躲掉傷害）",
    play: (ev, q) => [P("dodge", mate(q, ev, 0.55), 60, [`dodge${ev.heroId}`, 80])] },
  { event: "thrust", keys: ["thrust"], when: "突刺出手", play: (ev, q) => [P("thrust", mate(q, ev, 0.6), 55, [`thrust${ev.heroId}`, 60])] },
  { event: "cast", keys: ["thrust", "ice_cast", "dark_cast", "dodge", "buff", "magic_cast"], when: "技能起手（和 skill.fx 的 cast 共用節流，不會一招響兩次）",
    play(ev, q) {
      const th = [`cast${ev.heroId}`, 120];
      const g = mate(q, ev, 0.55);
      if (THRUST.has(ev.skill)) return [P("thrust", g, 55, th)];
      if (DASHY.has(ev.skill)) return [P("dodge", g, 55, th)];
      if (["frostFan", "frostFang", "glacierStomp"].includes(ev.skill)) return [P("ice_cast", g, 55, th)];
      if (["inkBolt", "duskStake", "crimsonMark"].includes(ev.skill)) return [P("dark_cast", g, 55, th)];
      if (ev.skill === "resolve" || ev.skill === "riposte") return [P("buff", g, 55, th)];
      return [P("magic_cast", g * 0.8, 50, th)];
    } },
  { event: "skill.fx", keys: [...new Set([...Object.values(CAST_KEY), ...Object.values(STRIKE_KEY), ...Object.values(PROC_KEY), "proc", "magic_cast", "magic_hit", "buff", "blink", "dodge"])],
    when: "所有技能的統一事件；聲音照技能的特效配方挑（src/audio/fx_sounds.js：斬波＝斬擊、砸地＝重擊、雷＝雷…，認不出來才看元素）。" +
      "cast／release＝施放聲；strike／hit＝命中聲（quiet 不響，同技能 60ms 一次，大範圍大聲一點）；buff＝增益；blink＝瞬移；dash＝衝刺；charge＝低量蓄力；proc＝記憶的被動觸發（小聲，150ms 一次）",
    play(ev, q) {
      const def = ev.skillId ? q.world?.content?.get?.(ev.skillId) : null;
      const el = q.skillElement(ev.skillId);
      const g = mate(q, ev, 1);
      const fam = (phase) => recipeFamily(def, phase) ?? ELEMENT_FAMILY[el] ?? null;
      if (ev.phase === "cast" || ev.phase === "release") return [P(CAST_KEY[fam(ev.phase) ?? fam("strike")] ?? "magic_cast", 0.55 * g, 55, [`cast${ev.heroId}`, 120])];
      if (ev.phase === "strike" || ev.phase === "hit") {
        if (ev.quiet) return [];
        const big = ev.shape?.kind === "circle" && ev.shape.r >= 2.5;
        return [P(STRIKE_KEY[fam(ev.phase) ?? fam("strike")] ?? "magic_hit", (big ? 0.75 : 0.58) * g, 55, [`strike${ev.skillId}`, 60])];
      }
      if (ev.phase === "buff") return [P("buff", 0.5 * g, 45, [`buff${ev.heroId}`, 200])];
      if (ev.phase === "blink") return [P("blink", 0.55 * g, 55, [`blink${ev.heroId}`, 80])];
      if (ev.phase === "dash") return [P("dodge", 0.5 * g, 50, [`cast${ev.heroId}`, 120])];
      if (ev.phase === "charge") return [P(CAST_KEY[fam("charge") ?? fam("strike")] ?? "magic_cast", 0.3 * g, 40, [`charge${ev.heroId}`, 300])];
      if (ev.phase === "proc") { const k = PROC_KEY[fam("proc")] ?? "proc"; return [P(k, 0.35 * g, 25, [`sproc${ev.skillId}`, 150])]; } // 記憶的被動觸發：小聲
      return [];
    } },
  { event: "chain", keys: ["chain"], when: "連鎖閃電", play: () => [P("chain", 0.55, 50, ["chain", 80])] },
  { event: "spin.tick", keys: ["spin"], when: "旋轉斬每一圈（150ms 一次）", play: (ev, q) => [P("spin", mate(q, ev, 0.4), 45, [`spin${ev.heroId}`, 150])] },
  { event: "spin.end", silent: "旋轉結束（沒有循環聲要停）" },
  { event: "bomb.throw", keys: ["magic_cast"], when: "丟出炸彈", play: (ev, q) => [P("magic_cast", mate(q, ev, 0.45), 45, ["bombThrow", 80])] },
  { event: "bomb.explode", keys: ["explosion"], when: "炸彈爆開（80ms 一次）", play: () => [P("explosion", 0.7, 55, ["bomb", 80])] },
  { event: "vanguard.finish", keys: ["magic_hit"], when: "前鋒終結", play: () => [P("magic_hit", 0.7, 55)] },
  { event: "wall.slam", keys: ["enemy_land"], when: "撞牆", play: () => [P("enemy_land", 0.6, 50, ["land", 120])] },
  { event: "mark", keys: ["proc"], when: "英雄被動標記敵人", play: () => [P("proc", 0.3, 20, ["mark", 150])] },
  { event: "marks.refill", keys: ["proc"], when: "標記補滿", play: () => [P("proc", 0.35, 20, ["marks", 300])] },
  { event: "pip", silent: "被動層數小變化（太頻繁）" },
  { event: "resolve.end", keys: ["buff"], when: "決意結束", play: () => [P("buff", 0.3, 30)] },
  { event: "essence.proc", keys: ["proc", ...new Set(Object.values(PROC_KEY))], when: "精華被動觸發：照精華的特效配方挑一個小聲的觸發聲（火、冰、聖、打擊、奧術、雷、暗、自然；認不出來＝通用）；同一種 150ms 一次",
    play(ev, q) {
      const def = essenceForProc(q.world?.content, ev.subKind);
      const key = PROC_KEY[familyOf(def?.fx?.proc)] ?? "proc";
      return [P(key, mate(q, ev, key === "proc" ? 0.28 : 0.4), 25, [`proc${key}`, 150])];
    } },
  { event: "summon.spawn", keys: ["summon"], when: "英雄召喚物出現（一群 600ms 只響一次）", play: (ev, q) => [P("summon", mate(q, ev, 0.5), 40, ["summon", 600])] },
  { event: "hero.pay", keys: ["pay_life"], when: "用生命支付（不是受傷警示）", play: (ev, q) => [P("pay_life", mate(q, ev, 0.5), 45, ["pay", 200])] },

  // ── 命中、死亡（依敵人的肉質 src/audio/materials.js）──
  { event: "hit", keys: ["hit_flesh", "hit_wood", "hit_shell", "hit_stone", "hit_crystal", "hit_spirit", "hit_metal", "hit_slime", "crit_accent", "hit_hero", "ice_hit", "fire_hit", "light_hit", "dark_hit"],
    when: "正式命中才響（揮空不響）。打到敵人＝依肉質的受擊聲，暴擊再疊一層重音（不疊兩個受擊）；持續傷害 200ms 一次且很小聲；" +
      "元素技能另疊一層小聲的元素命中。打礦石：夢塵石＝晶、金礦石＝石。打到自己的英雄＝受傷警示；打到隊友＝很小的提示；召喚物被打＝小聲肉質聲",
    play(ev, q) {
      if (ev.targetTeam === "hero") {
        if (ev.targetType === "summon") return [P("hit_flesh", 0.25, 25, ["summonHit", 120])];
        if (q.isSelf(ev.targetId)) return [P("hit_hero", 0.9, 85, ["hurt", 70], null)];
        return [P("hit_flesh", 0.2, 30, [`mateHurt${ev.targetId}`, 150])];
      }
      const mat = ev.targetType === "prop" ? propMaterialOf(q.entity(ev.targetId)?.kind) : materialOf(q.contentOf(ev.targetId)); // 礦石等場景物件依種類
      if (ev.dot) return [P(`hit_${mat}`, 0.22, 20, [`dot${ev.targetId}`, 220])];
      const out = [P(`hit_${mat}`, ev.heavy ? 0.85 : 0.62, 50, [`hit${ev.targetId}`, 45])];
      if (ev.crit) out.push(P("crit_accent", 0.6, 55, ["crit", 50]));
      const el = ELEMENT[ev.element];
      if (el && ev.tag !== "basic") out.push(P(`${el}_hit`, 0.3, 30, [`el${el}`, 120]));
      return out;
    } },
  { event: "inkStrike.hit", keys: ["hit_spirit"], when: "房間修飾器的墨擊命中", play: () => [P("hit_spirit", 0.5, 40, ["inkStrike", 80])] },
  { event: "smallSoul.hit", keys: ["hit_spirit"], when: "小魂命中", play: () => [P("hit_spirit", 0.45, 35, ["smallSoul", 80])] },
  { event: "death", keys: ["death_flesh", "death_wood", "death_shell", "death_stone", "death_crystal", "death_spirit", "death_metal", "death_slime", "boss_death", ...THEMES.map((t) => `boss_death_${t}`)],
    when: "敵人正式死亡一次；依肉質；首領＝首領倒下；英雄的死亡看 hero.death",
    play(ev) {
      if (ev.team === "hero") return [];
      if (ev.boss) return [P(themed("boss_death", ev.contentId), 1, 95, ["bossDeath", 1500])];
      return [P(`death_${materialOf(ev.contentId)}`, ev.miniBoss ? 0.85 : 0.6, 45, [`death${ev.contentId}`, 60])];
    } },
  { event: "hero.death", keys: ["hero_down", "party_notice"], when: "英雄倒下：自己＝倒地提示；隊友＝短通知（和 hero.down 合併，1 秒內同一位只響一次）",
    play: (ev, q) => {
      const id = ev.heroId ?? q.world?.hero?.id;
      return q.isSelf(id) ? [P("hero_down", 1, 95, [`down${id}`, 1000], null)] : [P("party_notice", 0.6, 70, [`down${id}`, 1000], null)];
    } },
  { event: "hero.down", keys: ["hero_down", "party_notice"], when: "多人倒地（同 hero.death）",
    play: (ev, q) => (q.isSelf(ev.heroId) ? [P("hero_down", 1, 95, [`down${ev.heroId}`, 1000], null)] : [P("party_notice", 0.6, 70, [`down${ev.heroId}`, 1000], null)]) },
  { event: "hero.revive", keys: ["hero_revive"], when: "被救起", play: (ev, q) => [P("hero_revive", q.isSelf(ev.heroId) ? 0.8 : 0.45, 80, null, null)] },

  // ── 防禦、狀態 ──
  { event: "parry", keys: ["parry"], when: "格擋反擊成功", play: (ev, q) => [P("parry", mate(q, ev, 0.9), 80, ["parry", 100])] },
  { event: "block", keys: ["block"], when: "擋下攻擊（80ms 一次）", play: (ev, q) => [P("block", mate(q, ev, 0.55), 60, ["block", 80])] },
  { event: "mirage.protectedHit", keys: ["block"], when: "幻膚庇護擋下", play: () => [P("block", 0.4, 40, ["block", 120])] },
  { event: "shield", silent: "得到護盾：使用者 2026-12-03 要求拿掉（太頻繁；護盾破碎仍有聲音）" },
  { event: "lava.shield", keys: ["shield_up"], when: "首領架起熔岩護盾", play: () => [P("shield_up", 0.7, 60)] },
  { event: "mirage.protect", silent: "幻膚庇護（給怪物護盾）：同「得到護盾」拿掉" },
  { event: "lava.shieldBreak", keys: ["shield_break"], when: "熔岩護盾破碎", play: () => [P("shield_break", 0.85, 70)] },
  { event: "mirage.shieldBreak", keys: ["shield_break"], when: "幻膚護盾破碎", play: () => [P("shield_break", 0.7, 60, ["mshield", 150])] },
  { event: "stagger", keys: ["stagger"], when: "失衡", play: () => [P("stagger", 0.7, 60, ["stagger", 150])] },
  { event: "enemy.interrupt", keys: ["stagger"], when: "敵人招式被打斷", play: () => [P("stagger", 0.6, 55, ["stagger", 150])] },
  { event: "mirage.heroStun", keys: ["stagger"], when: "被幻膚暈眩", play: () => [P("stagger", 0.6, 70, ["stagger", 150])] },
  { event: "mirage.silenced", keys: ["stagger"], when: "被封語", play: () => [P("stagger", 0.45, 60, ["silence", 300])] },
  { event: "heal", silent: "回血不出聲（使用者 2026-12-04：移除回血的音效）" },
  { event: "hero.oneShotSave", keys: ["shield_up"], when: "單次致命傷害保護救了一命（留 15% 生命，每房一次）", play: (ev, q) => [P("shield_up", q.isSelf(ev.heroId) ? 0.85 : 0.35, 85, [`oneShot${ev.heroId}`, 500], null)] },
  { event: "hero.bossHeal", silent: "打倒首領後回滿血也不出聲（使用者 2026-12-04：移除回血的音效）" },
  { event: "status", keys: ["status_stun", "status_root"], when: "敵人被暈眩／定身的那一下（狀態刷新也會發，所以同一隻 700ms 最多一次）；其他狀態安靜（太頻繁）",
    play(ev, q) {
      if (!ev.on || (ev.status !== "stun" && ev.status !== "root")) return [];
      const t = q.entity(ev.targetId);
      if (!t || t.team !== "enemy") return [];
      return [P(ev.status === "stun" ? "status_stun" : "status_root", t.boss ? 0.6 : 0.45, 45, [`st${ev.targetId}`, 700])];
    } },
  { event: "hero.levelUp", keys: ["levelup"], when: "自己升級（隊友不響）", play: (ev, q) => (q.mine(ev) ? [P("levelup", 0.7, 75, ["levelup", 500], null)] : []) },

  // ── 敵人 ──
  { event: "telegraph", keys: ["enemy_warn", "boss_warn"], when: "敵方預警出現：首領放的＝很輕的提示（起手聲由 boss_moves.js 播，不再疊重大預警；250ms 一次）；其他的首領／重擊風格＝重大預警（同一來源 300ms 一次）；一般＝很輕的預警（120ms 一次）；英雄自己的範圍不響",
    play(ev, q) {
      if (ev.style === "hero" || ev.team === "hero") return [];
      if (q.entity(ev.sourceId)?.boss) return [P("enemy_warn", 0.3, 50, [`bwarn${ev.sourceId}`, 250])];
      if (ev.style === "boss") return [P("boss_warn", 0.6, 85, [`bwarn${ev.sourceId ?? ""}`, 300])];
      if (ev.style === "heavy") return [P("boss_warn", 0.4, 70, [`hwarn${ev.sourceId ?? ""}`, 300])];
      return [P("enemy_warn", 0.35, 50, ["warn", 120])];
    } },
  { event: "telegraph.move", silent: "預警移動：只更新位置，不重播" },
  { event: "telegraph.cancel", silent: "預警取消：預警聲是短聲，沒有循環要收" },
  { event: "area.hit", keys: ["explosion", "boss_land", "magic_hit", ...BOSS_MOVE_KEYS.filter((k) => /impact|quake|land/.test(k))],
    when: "範圍判定落下：英雄的隕石／決意＝爆炸；首領放的＝照那一招（src/audio/boss_moves.js：斬擊落地、砸地／大範圍震地、屬性爆炸）；其他首領／重擊風格＝重撞擊（和 boss.land 共用節流）；其他敵方範圍＝小聲魔法命中",
    play(ev, q) {
      if (ev.team === "hero") return ev.tag === "meteor" || ev.tag === "resolve" ? [P("explosion", 0.75, 60, ["heroArea", 100])] : [];
      const owner = q.areaOwner(ev.areaId);
      if (owner?.boss) return impactSounds(q.bossMove(owner), owner.id, ev.shape?.kind === "circle" ? ev.shape.r : 0);
      if (ev.style === "boss" || ev.style === "heavy") {
        const big = ev.shape?.kind === "circle" && ev.shape.r >= 3;
        return [P("boss_land", big ? 0.85 : 0.5, 65, ["land", 150])];
      }
      return [P("magic_hit", 0.5, 45, ["enemyArea", 90])];
    } },
  { event: "projectile.spawn", keys: ["enemy_spit", "enemy_bolt", "enemy_arrow", "fire_cast", "ice_cast", "light_cast"], when: "敵人射出投射物（英雄的由技能事件發聲）；同一種 90ms 一次；旋箭等高頻的 300ms 一次、小聲",
    play(ev) {
      if (ev.team === "hero") return [];
      const st = ev.style;
      if (st === "spit") return [P("enemy_spit", 0.5, 40, ["spit", 90])];
      if (st === "mbArrow") return [P("enemy_arrow", 0.5, 45, ["mbArrow", 170])]; // 旋箭：原本 0.25＋距離衰減幾乎聽不到（使用者 2026-12-04：旋箭沒有音效）
      if (st === "blade" || st === "aim") return [P("enemy_arrow", 0.4, 40, [`proj${st}`, 90])];
      if (st === "fire" || st === "rain") return [P("fire_cast", 0.4, 40, [`proj${st}`, 120])];
      if (st === "frost" || st === "iceShard") return [P("ice_cast", 0.5, 45, [`proj${st}`, 120])];
      if (st === "holy" || st === "light" || st === "star") return [P("light_cast", 0.5, 45, [`proj${st}`, 120])];
      return [P("enemy_bolt", 0.4, 40, [`proj${st}`, 90])];
    } },
  { event: "ink.volley", keys: ["enemy_arrow"], when: "墨簷哨齊射", play: () => [P("enemy_arrow", 0.5, 45, ["volley", 150])] },
  { event: "ink.spear", keys: ["enemy_arrow"], when: "墨矛擲出", play: () => [P("enemy_arrow", 0.55, 50, ["spear", 150])] },
  { event: "rmm.ambushShot", keys: ["enemy_arrow"], when: "埋伏射擊", play: () => [P("enemy_arrow", 0.45, 45, ["ambush", 150])] },
  { event: "enemy.action", keys: ["enemy_warn"], when: "敵人出招提示", play: () => [P("enemy_warn", 0.3, 40, ["warn", 120])] },
  { event: "enemy.stalk", keys: ["enemy_warn"], when: "敵人潛行接近", play: () => [P("enemy_warn", 0.25, 30, ["stalk", 400])] },
  { event: "enemy.dash", keys: ["enemy_dash"], when: "敵人衝撞", play: () => [P("enemy_dash", 0.55, 50, ["dash", 120])] },
  { event: "enemy.rush", keys: ["enemy_dash"], when: "敵人突進", play: () => [P("enemy_dash", 0.55, 50, ["dash", 120])] },
  { event: "enemy.whirl", keys: ["enemy_dash"], when: "敵人開始旋轉", play: () => [P("enemy_dash", 0.5, 50, ["whirl", 300])] },
  { event: "enemy.whirlTick", keys: ["spin"], when: "敵人旋轉每圈（200ms 一次）", play: () => [P("spin", 0.5, 45, ["ewhirl", 200])] },
  { event: "beast.bite", keys: ["enemy_dash"], when: "野獸撲咬", play: () => [P("enemy_dash", 0.5, 50, ["bite", 150])] },
  { event: "beast.grab", keys: ["enemy_dash"], when: "野獸抓人", play: () => [P("enemy_dash", 0.55, 55, ["grab", 200])] },
  { event: "enemy.jump", keys: ["enemy_jump"], when: "敵人跳起", play: () => [P("enemy_jump", 0.45, 45, ["ejump", 150])] },
  { event: "boss.jump", keys: ["enemy_jump"], when: "首領跳起", play: () => [P("enemy_jump", 0.7, 60, ["bjump", 300])] },
  { event: "enemy.land", keys: ["enemy_land"], when: "敵人落地（和範圍命中共用節流）", play: () => [P("enemy_land", 0.55, 50, ["land", 150])] },
  { event: "boss.land", keys: ["boss_land"], when: "首領落地（和範圍命中共用節流，只留一個主撞擊）", play: () => [P("boss_land", 0.95, 75, ["land", 150])] },
  { event: "enemy.blink", keys: ["enemy_blink"], when: "敵人瞬移", play: () => [P("enemy_blink", 0.45, 40, ["eblink", 120])] },
  { event: "boss.blink", keys: ["enemy_blink"], when: "首領瞬移", play: () => [P("enemy_blink", 0.65, 55, ["bblink", 200])] },
  { event: "enemy.summon", keys: ["enemy_summon"], when: "敵人召喚（一群 1.2 秒只響一次）", play: () => [P("enemy_summon", 0.55, 50, ["esummon", 1200])] },
  { event: "spawn", keys: ["enemy_summon"], when: "敵人出現（一波 1.2 秒只響一次）", play: () => [P("enemy_summon", 0.4, 35, ["esummon", 1200])] },
  { event: "miniboss.spawn", keys: ["enemy_summon"], when: "小頭目出現", play: () => [P("enemy_summon", 0.7, 60, ["mbspawn", 1200])] },
  { event: "hunter.welcome", keys: ["enemy_summon"], when: "獵人迎接波", play: () => [P("enemy_summon", 0.7, 60, ["hunter", 1500])] },
  { event: "rmm.hunterArrive", keys: ["enemy_summon"], when: "獵人抵達", play: () => [P("enemy_summon", 0.7, 60, ["hunter", 1500])] },
  { event: "ink.phantom", keys: ["enemy_summon"], when: "墨影分身出現", play: () => [P("enemy_summon", 0.45, 45, ["phantom", 600])] },
  { event: "enemy.charge", keys: ["boss_charge"], when: "敵人蓄力（400ms 一次）", play: () => [P("boss_charge", 0.45, 55, ["charge", 400])] },
  { event: "mirage.charge", keys: ["boss_charge"], when: "幻膚怪蓄力", play: () => [P("boss_charge", 0.4, 50, ["charge", 400])] },
  { event: "lava.breath", keys: ["fire_cast"], when: "熔岩吐息", play: () => [P("fire_cast", 0.7, 60, ["breath", 300])] },
  { event: "lava.ground", keys: ["fire_cast"], when: "地面熔岩", play: () => [P("fire_cast", 0.5, 50, ["lground", 300])] },
  { event: "lava.chain", keys: ["chain"], when: "熔岩鎖鏈", play: () => [P("chain", 0.5, 45, ["lchain", 200])] },
  { event: "ink.zone", keys: ["magic_hit"], when: "墨池／持續區域落下", play: () => [P("magic_hit", 0.45, 45, ["izone", 200])] },
  { event: "boss.burst", keys: ["magic_hit"], when: "首領爆發", play: () => [P("magic_hit", 0.8, 65, ["bburst", 200])] },
  { event: "mirage.stomp", keys: ["magic_hit"], when: "幻膚踐踏", play: () => [P("magic_hit", 0.5, 50, ["mstomp", 200])] },
  { event: "rmm.dreamBurst", keys: ["magic_hit"], when: "夢爆", play: () => [P("magic_hit", 0.55, 50, ["dburst", 200])] },
  { event: "rmm.starfall", keys: ["light_hit"], when: "星落", play: () => [P("light_hit", 0.5, 45, ["starfall", 120])] },
  { event: "miniboss.cast", keys: ["boss_charge", "enemy_bolt", "ice_cast", "explosion", "enemy_arrow"], when: "小頭目特技：charge＝蓄力；release＝依特技（血棘、冰環、不穩爆裂、旋箭）",
    play(ev) {
      if (ev.phase === "charge") return [P("boss_charge", 0.55, 65, ["mbcharge", 400])];
      const k = { blood_thorn: "enemy_bolt", ice_aura: "ice_cast", unstable_explosive: "explosion", spinning_arrow: "enemy_arrow" }[ev.effect] ?? "enemy_bolt";
      return [P(k, 0.7, 65, ["mbrelease", 200])];
    } },
  { event: "miniboss.orb", keys: ["enemy_bolt"], when: "小頭目法球（每 0.35 秒一顆）：250ms 一次", play: () => [P("enemy_bolt", 0.5, 45, ["mborb", 250])] },
  { event: "miniboss.thornFly", keys: ["enemy_bolt"], when: "血棘飛出（200ms 一次）", play: () => [P("enemy_bolt", 0.5, 45, ["thorn", 200])] },
  { event: "miniboss.zone", keys: ["ice_hit"], when: "冰環區域", play: () => [P("ice_hit", 0.5, 50, ["mbzone", 300])] },
  { event: "miniboss.bleed", keys: ["proc"], when: "血棘流血", play: () => [P("proc", 0.3, 25, ["bleed", 300])] },

  // ── 首領 ──
  { event: "boss.intro", keys: ["boss_intro", ...THEMES.map((t) => `boss_intro_${t}`)], when: "首領登場（一次）：依首領屬性（聖、冰、火、星、暗、大地）",
    play: (ev, q) => [P(themed("boss_intro", ev.contentId ?? q.entity(ev.entityId)?.contentId), 1, 95, ["bintro", 5000], null)] },
  { event: "boss.phase", keys: ["boss_phase", ...THEMES.map((t) => `boss_phase_${t}`)], when: "首領轉階段（一次）：依首領屬性",
    play: (ev, q) => [P(themed("boss_phase", q.entity(ev.entityId)?.contentId), 1, 92, ["bphase", 1500], null)] },
  { event: "boss.partnerDown", keys: ["boss_phase", ...THEMES.map((t) => `boss_phase_${t}`)], when: "雙首領之一倒下（另一位狂暴）",
    play: (ev, q) => [P(themed("boss_phase", q.entity(ev.entityId)?.contentId ?? "enemy.flintseal"), 0.9, 90, ["bphase", 1500], null)] },
  { event: "enemy.rage", keys: ["boss_phase", ...THEMES.map((t) => `boss_phase_${t}`)], when: "敵人狂暴（首領＝依屬性）",
    play: (ev, q) => [P(themed("boss_phase", q.entity(ev.entityId)?.contentId), 0.8, 85, ["bphase", 1500])] },
  { event: "lampseer.stage", keys: ["boss_phase_dark"], when: "洞燈司祭換階段", play: () => [P("boss_phase_dark", 0.9, 90, ["bphase", 1500], null)] },
  { event: "boss.charge", keys: ["boss_charge"], when: "首領蓄力（400ms 一次）", play: () => [P("boss_charge", 0.6, 80, ["bcharge", 400])] },
  { event: "boss.mark", keys: ["boss_mark"], when: "首領點名", play: () => [P("boss_mark", 0.8, 88, ["bmark", 250])] },
  { event: "boss.ultimate", keys: THEMES.map((t) => `boss_ult_${t}`), when: "首領的大招／招式名稱橫幅（依首領屬性；事件沒寫是誰就找房裡的首領）；同一場 5 秒最多一次，不會每個橫幅都轟一次",
    play(ev, q) {
      const e = q.entity(ev.entityId) ?? (q.world?.entities ?? []).find((x) => x.boss && x.alive !== false);
      return [P(`boss_ult_${q.bossMove(e)?.theme ?? BOSS_THEME[e?.contentId] ?? "dark"}`, 0.85, 90, ["bult", 5000], null)];
    } },
  ...["boss.roar", "lava.roar"].map((event) => ({ event, keys: ["boss_roar"], when: "首領咆哮（和招式起手共用節流）",
    play: (ev) => [P("boss_roar", 0.9, 88, [`btell${ev.entityId ?? ""}`, 300])] })),
  { event: "enemy.roarPulse", keys: ["boss_roar"], when: "敵人咆哮震波", play: (ev) => [P("boss_roar", 0.6, 70, [`btell${ev.entityId ?? ""}`, 600])] },
  ...["boss.beam", "boss.sweep"].map((event) => ({ event, keys: ["boss_beam_fire"], when: "首領光束／掃射發射（和招式出手共用節流，不疊兩次）",
    play: (ev) => [P("boss_beam_fire", 0.85, 82, [`bstrike${ev.entityId ?? ""}`, 300])] })),
  { event: "boss.blades", keys: ["boss_volley"], when: "首領懸鋒（和招式出手共用節流）", play: (ev) => [P("boss_volley", 0.7, 75, [`bstrike${ev.entityId ?? ""}`, 300])] },
  { event: "boss.sealWave", keys: ["boss_cast_dark"], when: "封印崩解的波（起手）", play: (ev) => [P("boss_cast_dark", 0.7, 80, [`btell${ev.entityId ?? ""}`, 300])] },
  { event: "boss.sealStrike", keys: ["boss_impact_dark"], when: "封印崩解落下", play: () => [P("boss_impact_dark", 0.85, 80, ["bseal", 120])] },
  { event: "enemy.beamGrow", silent: "光束變長：只是更新" },
  { event: "enemy.camo", silent: "敵人隱身：刻意安靜（不洩露位置）" },

  // ── 房間、流程 ──
  { event: "door.seal", keys: ["door_seal"], when: "封門（進戰鬥）", play: () => [P("door_seal", 0.7, 70, ["seal", 800], null)] },
  { event: "door.open", keys: ["exit_open"], when: "門打開", play: () => [P("exit_open", 0.55, 60, ["open", 800], null)] },
  { event: "exit.open", keys: ["exit_open"], when: "出口打開", play: () => [P("exit_open", 0.6, 60, ["open", 800], null)] },
  { event: "room.clear", keys: ["room_clear"], when: "清房（一次）", play: () => [P("room_clear", 0.6, 75, ["clear", 1500], null)] },
  { event: "section.clear", silent: "區段清完：清房另有 room.clear" },
  { event: "link.warp", keys: ["warp"], when: "區段之間傳送", play: () => [P("warp", 0.55, 60, ["warp", 600], null)] },
  { event: "rmm.warp", keys: ["warp"], when: "房間修飾器傳送", play: () => [P("warp", 0.5, 55, ["warp", 600], null)] },
  { event: "travel.go", keys: ["warp"], when: "真的過房", play: () => [P("warp", 0.6, 70, ["warp", 600], null)] },
  { event: "travel.propose", keys: ["party_propose"], when: "多人：有人提議過房", play: () => [P("party_propose", 0.6, 70, ["propose", 800], null)] },
  { event: "travel.ready", keys: ["ui_click"], when: "多人：準備好", play: () => [P("ui_click", 0.4, 50, ["ready", 200], null)] },
  { event: "travel.cancel", keys: ["party_cancel"], when: "多人：過房取消", play: () => [P("party_cancel", 0.5, 60, ["tcancel", 500], null)] },
  { event: "trioath.ending", keys: ["warp"], when: "三誓斷界者的結局演出", play: () => [P("warp", 0.7, 70, ["ending", 2000], null)] },
  { event: "prop.break", keys: ["prop_break"], when: "打碎礦石／道具", play: () => [P("prop_break", 0.6, 45, ["prop", 80])] },
  { event: "rmm.stoneBroken", keys: ["prop_break"], when: "打碎石頭", play: () => [P("prop_break", 0.6, 45, ["prop", 80])] },
  { event: "rmm.spawnerBroken", keys: ["prop_break"], when: "打碎孵化器", play: () => [P("prop_break", 0.7, 55, ["prop", 80])] },
  { event: "cat.pet", keys: ["campfire"], when: "摸貓", play: () => [P("campfire", 0.4, 40, ["rest", 2000], null)] },
  { event: "primusDoor.knock", keys: ["shrine_use"], when: "敲樞光庭的門", play: () => [P("shrine_use", 0.6, 60, ["knock", 500])] },

  // ── 物品、獎勵 ──
  { event: "shrine.appear", keys: ["shrine_appear"], when: "祭壇出現", play: () => [P("shrine_appear", 0.5, 50, ["appear", 600], null)] },
  { event: "chaos.appear", keys: ["shrine_appear"], when: "混沌祭壇出現", play: () => [P("shrine_appear", 0.5, 50, ["appear", 600], null)] },
  { event: "dreamRift.appear", keys: ["shrine_appear"], when: "夢裂出現", play: () => [P("shrine_appear", 0.5, 50, ["appear", 600], null)] },
  { event: "shrine.use", keys: ["shrine_use"], when: "啟動祭壇（還沒領到獎勵）", play: () => [P("shrine_use", 0.6, 60, ["use", 400], null)] },
  { event: "anitya.pray", keys: ["shrine_use"], when: "祈禱", play: () => [P("shrine_use", 0.55, 55, ["use", 400], null)] },
  { event: "guidance.burst", keys: ["shrine_use"], when: "指引祭壇 1 秒後的回復圈", play: () => [P("shrine_use", 0.4, 50, ["guidanceBurst", 400], null)] },
  { event: "guidance.use", keys: ["shrine_use"], when: "指引祭壇", play: () => [P("shrine_use", 0.55, 55, ["use", 400], null)] },
  { event: "soul.appear", keys: ["soul"], when: "多人：倒下的隊友留下靈魂", play: () => [P("soul", 0.5, 60, ["soul", 500])] },
  { event: "soul.use", keys: ["soul"], when: "使用魂燈", play: () => [P("soul", 0.6, 60, ["soul", 500])] },
  { event: "bossSoul.burst", keys: ["ui_claim"], when: "首領之魂爆開", play: () => [P("ui_claim", 0.6, 65, ["bsoul", 800], null)] },
  { event: "bossSoul.take", keys: ["pickup"], when: "拿首領之魂", play: () => [P("pickup", 0.6, 60, ["pickup", 100], null)] },
  { event: "item.drop", keys: ["item_drop"], when: "物品掉到地上（100ms 一次）", play: () => [P("item_drop", 0.45, 35, ["drop", 100])] },
  { event: "item.pickup", keys: ["pickup"], when: "撿起物品（自己的才響）", play: (ev, q) => (q.mine(ev) ? [P("pickup", 0.6, 60, ["pickup", 100], null)] : []) },
  { event: "item.dismantle", keys: ["dismantle_break"], when: "分解成功（一次）", play: (ev, q) => [P("dismantle_break", mate(q, ev, 0.7), 60, ["dismantle", 150])] },
  { event: "item.buy", keys: ["sell"], when: "商店選單買到東西（自己的才響）", play: (ev, q) => (q.mine(ev) ? [P("sell", 0.6, 55, ["buy", 150], null)] : []) },
  { event: "item.sell", keys: ["sell"], when: "賣出成功", play: (ev, q) => (q.mine(ev) ? [P("sell", 0.6, 55, ["sell", 150], null)] : []) },
  { event: "shop.refresh", keys: ["shop_refresh"], when: "刷新商店", play: () => [P("shop_refresh", 0.55, 55, ["refresh", 200], null)] },
  { event: "gold.gain", keys: ["gold"], when: "得到金幣（自己的；90ms 內合併成一聲）", play: (ev, q) => (q.mine(ev) ? [P("gold", 0.4, 25, ["gold", 90], null)] : []) },
  { event: "dust.gain", keys: ["dust"], when: "得到夢塵（自己的；90ms 內合併）", play: (ev, q) => (q.mine(ev) ? [P("dust", 0.4, 25, ["dust", 90], null)] : []) },
  { event: "rmm.stardust", keys: ["dust"], when: "星塵", play: () => [P("dust", 0.35, 25, ["dust", 90], null)] },
  { event: "coop.give", keys: ["gold", "dust"], when: "多人：把金幣／夢塵給隊友（給的人和收的人聽得到）",
    play(ev, q) {
      const hs = q.world?.heroes ?? [];
      const me = [hs[ev.from]?.id, hs[ev.to]?.id].includes(q.world?.hero?.id);
      return me ? [P(ev.currency === "dust" ? "dust" : "gold", 0.55, 50, ["give", 200], null)] : [];
    } },
  { event: "orb.pickup", keys: ["orb"], when: "撿到回復球", play: (ev, q) => [P("orb", mate(q, ev, 0.5), 35, ["orb", 90])] },
  { event: "smallSoul.gain", keys: ["buff"], when: "得到小魂", play: () => [P("buff", 0.4, 35, ["smallSoulGain", 200], null)] },
  { event: "exp.gain", silent: "經驗：太頻繁，靠升級聲" },
  { event: "loadout.change", keys: ["ui_equip"], when: "配裝變更成功", play: (ev, q) => (q.mine(ev) ? [P("ui_equip", 0.55, 50, ["equip", 80], null)] : []) },
  { event: "loadout.denied", keys: ["ui_deny"], when: "配裝變更被拒", play: (ev, q) => (q.mine(ev) ? [P("ui_deny", 0.5, 50, ["deny", 120], null)] : []) },
  { event: "exit.confirm", keys: ["ui_click"], when: "確認出口", play: () => [P("ui_click", 0.45, 45, ["confirm", 150], null)] },
  { event: "dreamRift.confirm", keys: ["ui_click"], when: "確認夢裂", play: () => [P("ui_click", 0.45, 45, ["confirm", 150], null)] },
  { event: "cutscene.vote", keys: ["ui_click"], when: "多人：投票略過過場", play: () => [P("ui_click", 0.4, 40, ["vote", 150], null)] },
  { event: "rmm.curseLifted", keys: ["buff"], when: "詛咒解除", play: () => [P("buff", 0.55, 50, ["curseLift", 300], null)] },
  { event: "tutorial.lessonDone", keys: ["tutorial_done"], when: "教學：完成一課", play: () => [P("tutorial_done", 0.55, 50, ["tut", 300], null)] },
  { event: "tutorial.statue", keys: ["tutorial_done"], when: "教學：雕像", play: () => [P("tutorial_done", 0.5, 50, ["tut", 300], null)] },

  // ── 詛咒、清醒夢、幻膚 ──
  ...["curse.anchorDrop", "curse.anchorSnap", "curse.seal", "curse.silence", "curse.sleepwalk", "curse.smite", "curse.zap", "lucid.whispersAnger"].map((event) => (
    { event, keys: ["proc"], when: "詛咒／清醒夢的小觸發（200ms 一次）", play: () => [P("proc", 0.4, 30, [event, 200])] })),
  ...["lucid.levelUp", "lucid.lifeline", "lucid.scales", "mirage.apply", "mirage.break"].map((event) => (
    { event, keys: ["buff"], when: "清醒夢／幻膚的狀態變化", play: () => [P("buff", 0.4, 35, [event, 300])] })),

  // ── 刻意安靜（規格 sound_event_map 的 intentionally_silent）──
  ...[
    ["camera.cue", "鏡頭指令"], ["cutscene.start", "過場開始"], ["cutscene.end", "過場結束"], ["cutscene.skip", "略過過場"],
    ["encounter.start", "遭遇開始（封門另有聲音）"], ["wave.start", "下一波（出現另有聲音）"], ["spawn.done", "出現完成"], ["room.enter", "進房"],
    ["hero.spawn", "英雄出現"], ["hero.rebuild", "配裝重建"], ["hunter.buff", "獵人增益"], ["hunter.welcomeDone", "迎接波結束"],
    ["gold.lose", "失去金幣（付款不是獎勵）"], ["gold.spend", "花金幣"], ["orb.drop", "回復球掉落"], ["orb.expire", "回復球消失"],
    ["lucid.whispers", "低語"], ["mirage.delusionIgnored", "迷惘忽略"], ["mirage.delusional", "迷惘"], ["mirage.healReduced", "治療減少"], ["mirage.missile", "幻膚飛彈（命中另有聲音）"],
    ["tutorial.step", "教學步驟切換"], ["well.hint", "升級之井提示"], ["windTrail", "風痕（純畫面）"], ["projectile.end", "投射物結束（沒有循環聲）"],
  ].map(([event, why]) => ({ event, silent: why })),

  // ── 刻意安靜：之前就沒有聲音、也沒有人決定過（名稱是從資料算出來的，舊的掃描工具看不到）。架構整理第 3 輪只補列、不加聲音；要不要加聲音由專案擁有者決定 ──
  ...[
    "rmm.use", "rmm.open", "rmm.chaos", "rmm.pot", "rmm.stash", "rmm.gold", "rmm.dust", "rmm.hatredChoose", "rmm.identity", "rmm.strayMemory",
    "rmm.disintegrate", "rmm.artifact", "rmm.ascend", "rmm.destinyReroll", "rmm.mawUpgrade", "rmm.devoured", "lucid.marsh", "rmm.goldLoss", "rmm.dustLoss",
  ].map((event) => ({ event, silent: "之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音）" })),
];

const BY_EVENT = new Map(EVENT_SOUNDS.map((r) => [r.event, r]));

/** 一個事件要播的聲音（沒有對照的事件＝安靜；規格 unboundEventsPolicy）。 */
export function soundsFor(ev, q) {
  const row = BY_EVENT.get(ev.kind);
  if (!row || row.silent || !row.play) return [];
  const out = row.play(ev, q) ?? [];
  for (const p of out) if (p.at === undefined) p.at = q.at(ev);
  return out;
}

/** 對照表裡用到的全部音效鍵（測試檢查 sounds.json 都有）。 */
export const ALL_EVENT_KEYS = [...new Set(EVENT_SOUNDS.flatMap((r) => r.keys ?? []))];
