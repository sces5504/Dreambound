// 遭遇流程（模擬裁決）：英雄走進房間 → 封門 → 分波刷怪 → 全滅 → 清房（開門、出口充能、祭壇出現）。
// 首領房：一波（首領＋登場演出），首領倒下 → 清房並標記勝利。
// 遭遇設定（哪幾波、哪些敵人、難度倍率）由 src/run/encounters.js 依種子產生後傳進 world。

// 多人（docs/PLAN.md M4）：這個檔案目前只照顧第一位英雄（primaryHero）；要改成「每位英雄」。
import { emit, ticks } from "./world.js";
import { pointInPoly } from "./room_grid.js";
import { primaryHero, withEnemy, activeHeroes } from "./heroes.js";
import { coopFactor, COOP_SCALING } from "./coop_scaling.js";
import { pickSpawnPoint } from "./room_build.js";
import { createEnemy } from "./enemies/common.js";
import { killEntity } from "./combat.js";
import { startCutscene } from "./cutscene.js";
import { ENEMY_AI } from "./enemies/index.js";
import { startSectionIfEntered, finishSection } from "./room_sections.js";
import { startBossHeal } from "./boss_heal.js";
import { rollHunter } from "./hunted.js";

const aliveEnemies = (world) => world.entities.filter((e) => e.alive && e.type === "enemy" && !e.welcome); // welcome：獵人的迎接波（不屬於區段，src/sim/hunted.js）
/** 場上剩餘人口（規格以人口而非隻數判斷下一波）。 */
const population = (world) => aliveEnemies(world).reduce((sum, e) => sum + (e.params.cost ?? 1), 0);

export function startEncounterIfReady(world) {
  const enc = world.encounter;
  if (enc.state !== "idle" || !["combat", "boss"].includes(world.nodeType)) return;
  if (world.room.sections) { startSectionIfEntered(world); return; } // 原版房間：走進區段才開戰（room_sections.js）
  if (primaryHero(world).y > world.room.sealLine) return;
  world.flags.sealed = true;
  enc.state = "active";
  enc.timer = 0;
  enc.waveDelay = Math.max(1, ticks(enc.initialDelay ?? 0.5));
  emit(world, "door.seal", {});
  emit(world, "encounter.start", { kind: enc.kind, waves: enc.waves?.length ?? 1 });
}

/**
 * 同時在場的人口上限（規格 maxSpawnedPopulation）：全域 4.5（原版房間的區段 3.75）×環境等級倍率 Clamp(1+0.03×區域索引, 1, 1.15)×難度 maxPopulation。
 * 人口＝場上敵人的 cost 總和；嚴格小於上限才生成下一隻（小頭目不受限）。
 */
const POPULATION = { global: 4.5, section: 3.75 };
export function populationCap(world) {
  const enc = world.encounter, zi = enc.zoneIndex ?? 0;
  const base = world.room.sections ? POPULATION.section : POPULATION.global;
  const cap = base * Math.min(1.15, 1 + 0.03 * zi) * (enc.scale?.maxPopulation ?? 1) * (world.lucidFx?.popMultiplier ?? 1); // 清醒夢「繁殖過盛」×1.5（規格 maxAndSpawnedPopulationMultiplier）
  if (!(world.heroes?.length > 1)) return cap; // 單人（或測試用的簡化 world）
  // 多人：全場上限用 F；區段上限用「區段裡的英雄數 − 1」（規格：讀區段裡的人數，不套倒地貢獻）
  const extra = world.room.sections ? Math.max(heroesInActiveSection(world) - 1, 0) : coopFactor(world);
  return cap * (1 + COOP_SCALING.populationPerF * extra);
}

/** 目前在打的區段裡有幾位能作戰的英雄（至少算 1）。 */
function heroesInActiveSection(world) {
  const s = world.room.activeSection;
  if (!s?.poly) return Math.max(1, activeHeroes(world).length);
  return Math.max(1, activeHeroes(world).filter((h) => pointInPoly(h.x, h.y, s.poly)).length);
}

function startWave(world, index) {
  const enc = world.encounter;
  enc.waveIndex = index;
  enc.timer = 0;
  const wave = enc.waves[index];
  const gap = (wave.spawnInterval ?? 0.22) * (world.heroes?.length > 1 ? COOP_SCALING.spawnDelay(coopFactor(world, 0)) : 1); // 多人：人越多刷得越快（最快一半）
  enc.spawnQueue.push(...wave.enemies.map((spec, i) => ({ ...spec, at: world.tick + Math.round(ticks(gap) * i) })));
  emit(world, "wave.start", { index, total: enc.waves.length, count: wave.enemies.length });
}

export function updateEncounter(world, dt) {
  const enc = world.encounter;
  if (enc.state === "idle" || enc.state === "done") return;

  if (enc.state === "active") {
    if (enc.waveDelay > 0) {
      if (--enc.waveDelay === 0) {
        if (enc.kind === "boss") spawnBoss(world);
        else if (!enc.waves?.length) beginClearing(world, 0.5); // 沒有波次（測試或空房）
        else startWave(world, 0);
      }
      return;
    }
    // 依序生成（每隻間隔一點時間，避免同時冒出）；場上人口到上限就先等（規格 GameManager.isSpawnOverPopulation）
    const cap = populationCap(world);
    while (enc.spawnQueue.length && enc.spawnQueue[0].at <= world.tick && (enc.spawnQueue[0].miniBoss || population(world) < cap)) {
      const spec = enc.spawnQueue.shift();
      const def = world.content.get(spec.id);
      // 規格：一般生成距離 3–10；小頭目距玩家 6–9
      const pos = pickSpawnPoint(world, def.params.radius * (spec.miniBoss ? 1.3 : 1), spec.miniBoss ? 6 : 3, spec.miniBoss ? 9 : 10);
      const enemy = createEnemy(world, spec.id, pos.x, pos.y, { scale: enc.scale, miniBoss: !!spec.miniBoss, spec });
      if (!spec.miniBoss) rollHunter(world, enemy, enc.hunterChance, enc.hunterLevel); // 被獵人佔領的房間：獵人增益（src/sim/hunted.js；機率 0 不擲）
      if (spec.miniBoss) emit(world, "miniboss.spawn", { entityId: enemy.id, contentId: spec.id, x: pos.x, y: pos.y, effect: enemy.mbEffect?.id ?? null }); // effect：抽到的特技（畫面沒有用到：出現時不顯示橫幅；留給音效等用）
    }
    enc.timer += dt;
    // 原版房間：房間修飾器擺的不會動的東西（夢之雕像等）可能在別的區段、被房門隔開，不擋這個區段的清除
    const alive = world.room.sections ? aliveEnemies(world).filter((e) => e.behavior !== "modInert").length : aliveEnemies(world).length;

    if (enc.kind === "boss") {
      if (world.flags.bossDefeated) {
        for (const e of aliveEnemies(world)) killEntity(world, e, null);
        startBossHeal(world); // 使用者指示：打倒首領後一朵花在 3 秒內把生命補滿（假設，boss_heal.js）
        beginClearing(world, 2.2);
      }
      return;
    }
    const lastWave = enc.waveIndex >= enc.waves.length - 1;
    const wave = enc.waves[enc.waveIndex];
    if (!lastWave && !enc.spawnQueue.length) {
      if (population(world) <= wave.nextAtPopulation || enc.timer >= wave.timeout) startWave(world, enc.waveIndex + 1);
    } else if (lastWave && !enc.spawnQueue.length && population(world) <= 0.05 && alive === 0) {
      beginClearing(world, 0.9);
    }
    return;
  }

  if (enc.state === "clearing") {
    if (--enc.clearDelay <= 0) clearRoom(world);
    return;
  }

  if (enc.state === "cleared" && enc.exitCharge > 0) {
    if (--enc.exitCharge === 0) {
      world.flags.exitOpen = true;
      emit(world, "exit.open", world.room.exitAt ?? { x: world.room.w / 2, y: 0 });
      enc.state = "done";
    }
  }
}

/**
 * 首領登場的鏡頭可以寫「相對首領」的焦點：focus: { boss: true, dx, dy }＝跟著首領、再偏 (dx, dy) 格（camera_director.js 解讀）。
 * 首領現在在原版房間的場地中心出生，房間大小各不相同，所以登場鏡頭不要寫死房間座標（2026-12-03：幕星織者等八位的鏡頭對錯位置）。
 */
function bossRelativeShot(shot, boss) {
  if (!shot?.focus?.boss) return shot;
  return { ...shot, focus: { entityId: boss.id, dx: shot.focus.dx ?? 0, dy: shot.focus.dy ?? 0 } }; // 跟著首領（登場掛點可能把牠移到場地中心）
}

function spawnBoss(world) {
  const enc = world.encounter;
  const room = world.room;
  const at = room.def?.params?.arena?.center ?? world.content.get(world.roomId).params.arena?.center ?? { x: room.w / 2, y: room.h * 0.35 }; // 特殊首領房的場地中心
  const boss = createEnemy(world, enc.boss, at.x, at.y, { scale: enc.scale, spawnTime: 2.4 });
  enc.waveIndex = 0;
  enc.bossId = boss.id;
  emit(world, "boss.intro", { entityId: boss.id, contentId: enc.boss, x: boss.x, y: boss.y });
  // 首領登場演出（規格：首領房入場演出可略過、停用 AI，結束後約 0.7 秒恢復 AI）。鏡頭：推近首領 → 停留看出生 → 拉回英雄。
  // 長度 3.2 秒（規格時間軸長度未提取，假設；首領出生動畫 2.4 秒落在演出內）。首領資料 params.intro 可覆寫（seconds、shots）。
  const def = world.content.get(enc.boss);
  const intro = def.params.intro ?? {};
  startCutscene(world, {
    id: "boss.intro", seconds: intro.seconds ?? 3.2,
    shots: intro.shots?.map((s) => bossRelativeShot(s, boss)) ?? [
      { t: 0, focus: { entityId: boss.id }, zoom: 1.32, ease: 0.9 },
      { t: 1.9, focus: { entityId: boss.id }, zoom: 1.45, ease: 0.5 },
      { t: 2.75, focus: "hero", zoom: 1, ease: 0.45 },
    ],
    title: { nameKey: def.nameKey, subKey: def.titleKey ?? `${def.id}.title` }, // 字卡副標＝首領稱號（locale 沒有就不顯示）
  });
  withEnemy(world, boss, () => ENEMY_AI[def.behavior]?.onBossSpawn?.(world, boss)); // 首領 AI 的登場掛點（例：凜冬獵王在演出中吼叫）
}

/**
 * 測試控制台 clear：整間房直接通關——取消待生成、殺光敵人、其餘區段標記清除，然後照常清房（祭壇、開門、出口）。
 * 首領房：首領要已經出現（殺死首領走一般的首領死亡流程與獎勵）。回傳 { ok, reason? }。
 */
export function forceClearRoom(world) {
  const enc = world.encounter;
  if (!enc || !["combat", "boss"].includes(world.nodeType) || enc.kind === "none") return { ok: false, reason: "這個房間沒有戰鬥" };
  if (world.flags.cleared || ["clearing", "cleared", "done"].includes(enc.state)) return { ok: false, reason: "已經通關" };
  if (enc.kind === "boss") {
    if (enc.state !== "active" || enc.waveDelay > 0) return { ok: false, reason: "首領還沒出現（先走進首領房）" };
    for (const e of aliveEnemies(world)) { e.invulnUntil = 0; e.hp = 0; killEntity(world, e, primaryHero(world)); }
    world.flags.bossDefeated = true; // 有死亡攔截的首領（轉階）也算打倒
    return { ok: true };
  }
  enc.spawnQueue = [];
  for (const e of aliveEnemies(world)) { e.invulnUntil = 0; e.hp = 0; killEntity(world, e, primaryHero(world)); }
  if (world.room.sections) for (const s of world.room.sections) if (s.state === "idle" && s !== world.room.activeSection) s.state = "cleared";
  clearRoom(world);
  return { ok: true };
}

function beginClearing(world, seconds) {
  const enc = world.encounter;
  enc.state = "clearing";
  enc.clearDelay = ticks(seconds);
}

function clearRoom(world) {
  const enc = world.encounter;
  if (world.room.sections && finishSection(world)) return; // 原版房間：還有沒打的區段 → 只開這區的門
  world.flags.cleared = true;
  world.flags.sealed = false;
  enc.state = "cleared";
  enc.exitCharge = ticks(1.2);
  const boss = world.nodeType === "boss";
  emit(world, "room.clear", { altar: false, x: world.room.altar.x, y: world.room.altar.y, boss });
  emit(world, "door.open", {});
}
