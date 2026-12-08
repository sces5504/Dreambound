// 事件 → 特效對應：模擬發出的每個事件（命中、死亡、預警、格擋、首領招式…）在這裡查配方表
// （src/content/fx_recipes.js；記憶／精華在 skill_fx_recipes.js），經 fx_player.js 播 pixelfx，再加畫面回饋
// （震動、閃光、衝擊波、色差、暫時光源、文字標記、預警、傷害數字）。這裡不自己畫特效（docs/FX_PIPELINE.md）。
// rc 是 renderer.js 傳進來的共用畫面狀態。
import { PX } from "./ground.js";
import { t } from "../content/locale.js";
import { EVENT_FX, HERO_FX, ENEMY_FX } from "../content/fx_recipes.js";
import { hexToRgb } from "./fx_player.js";
import { createSkillFx } from "./skill_fx.js";
import { playAreaHit } from "./area_hit_fx.js";

// 持續區域（ink.zone 的 style）→ 外框顏色（vfx 的預警色；zone: true＝不填滿、不閃白，只標出範圍）
const ZONE_STYLE = { ink: "ink", rain: "ink", hole: null, light: "holy", fire: "heavy", frost: "frost" }; // null＝模擬自己有持續範圍（lasting 區域），不重複畫
let zoneSeq = 0;

// 女武神被動（守鋒的破綻追擊、先鋒權的進度與終結）造成的震動倍率。使用者指示（2026-11-30）：「女武神被動造成的震動，小一點（不要影響別的招式）」。
// 震動位移＝shake²（renderer.js shakeOffset），倍率 0.58 ≈ 位移的三分之一；暴擊／重擊附帶的畫面推近（zoomKick）與色差（aberration）是線性的，×1/3。
// 只看這幾個命中標籤，其他技能不變。
const PASSIVE_SHAKE = { guardedge: 0.58, vanguardStack: 0.58, vanguard: 0.58, beamOfLight: 0 }; // beamOfLight＝曙線：暴擊也不震、不推近（使用者 2026-12-04「曙線的震動要關掉」；技能事件那邊見 NO_SHAKE_SKILLS）
const PASSIVE_KICK = 1 / 3;

// 洞燈司祭的六色燈火（lampseer.stage 依階段換色）
const LAMP_COLORS = ["#ff6a50", "#7aff9a", "#ffe070", "#b890ff", "#70c8ff", "#ffffff"];

export function createEventFx(rc) {
  const { corpses, recoil, vfx, juice, markers, flashUntil, afterimages, looping, shake, flash, addLight, wave, entityById, sustains, fxp } = rc;
  const skillFx = createSkillFx(rc);
  const lastHeal = new Map(); // 持續回血不要每次都播

  /** 查 EVENT_FX 播出（col：重新上色的 [r,g,b]；沒有就用配方自己的顏色）。 */
  const run = (key, ev, world, col = null) => fxp.play(EVENT_FX[key], ev, world, col, key);
  const chargeFx = new Map(); // 敵人 id → 牠最近一次蓄力（enemy.charge／boss.charge）播出來的特效；被打斷時用來收掉
  /** 英雄配方：依角色覆寫，沒有就用通用。 */
  const heroFx = (world, key) => HERO_FX[world.hero?.contentId]?.[key] ?? HERO_FX["*"][key];
  const heroColor = (world) => hexToRgb(heroFx(world, "hit.color"));

  function handleEvents(events, world) {
    for (const ev of events) {
      switch (ev.kind) {
        case "swing": {
          // 英雄普攻：刀光（交替揮擊鏡像），重擊另加衝擊
          const h = world.hero;
          const shape = { kind: "arc", x: h.x, y: h.y - 0.3, dir: ev.dir, r: ev.range * 0.92, halfArc: ((ev.arcDeg ?? 90) * Math.PI) / 360 };
          fxp.play(heroFx(world, ev.heavy ? "swing.heavy" : "swing"), { shape, dir: ev.dir, mirror: ev.index % 2 === 1 }, world, heroColor(world), "swing");
          if (ev.heavy) shake(0.12);
          break;
        }
        case "hit": {
          const target = entityById(world, ev.targetId);
          flashUntil.set(ev.targetId, juice.time + (target?.boss ? 0.04 : 0.09));
          recoil.set(ev.targetId, { t: juice.time, dir: ev.dir, heavy: ev.heavy || ev.crit });
          if (ev.targetTeam === "enemy") {
            const heroHit = ev.sourceId === world.hero.id;
            const at = { x: ev.x, y: ev.y, dir: ev.dir, targetId: ev.targetId };
            const sk = PASSIVE_SHAKE[ev.tag] ?? 1, kk = !(ev.tag in PASSIVE_SHAKE) ? 1 : sk === 0 ? 0 : PASSIVE_KICK; // 0＝完全不震（曙線）：推近與色差也沒有
            if (ev.crit) {
              run("hit.enemy.crit", at, world);
              shake(0.28 * sk); juice.aberration = Math.max(juice.aberration, 0.8 * kk); juice.zoomKick = Math.max(juice.zoomKick, 0.035 * kk);
              addLight(ev.x, ev.y, 3.5, [1, 0.85, 0.5], 0.9, 0.18);
            } else if (ev.dmgType === "magic" && !ev.tag) {
              run("hit.enemy.magic", at, world);
              addLight(ev.x, ev.y, 2, [0.6, 0.9, 1], 0.5, 0.12);
            } else if (heroHit || ev.tag === "basic") {
              const hc = heroColor(world);
              fxp.play(heroFx(world, "hit"), at, world, hc, "hit");
              addLight(ev.x, ev.y, 2.2, hc.map((v) => 0.35 + (v / 255) * 0.65), 0.5, 0.12); // 命中的光跟著角色的顏色（原本一律青綠）
            } else {
              run("hit.enemy.other", at, world, ev.dmgType === "magic" ? [150, 230, 255] : null);
            }
            // 一般命中不震動鏡頭（避免畫面晃），只有重擊／暴擊才震
            if (ev.heavy) { run("hit.enemy.heavy", at, world); shake(0.22 * sk); juice.zoomKick = Math.max(juice.zoomKick, 0.025 * kk); }
            vfx.number(ev.x, ev.y, ev.amount, { crit: ev.crit, color: ev.dmgType === "magic" ? (ev.crit ? "#9ff4ff" : "#a8e8ff") : undefined });
          } else if (ev.targetType === "summon") {
            run("hit.summon", { x: ev.x, y: ev.y, dir: ev.dir }, world);
            vfx.number(ev.x, ev.y, ev.amount, { color: "#ffb0a0" });
          } else {
            // 英雄受傷：方向性的受擊特效＋紅閃、色差、震動
            fxp.play(heroFx(world, "hurt"), { x: ev.x, y: ev.y, dir: ev.dir }, world, null, "hurt");
            flash(0.22, [0.9, 0.12, 0.08]);
            shake(0.4); juice.aberration = Math.max(juice.aberration, 1.4);
            vfx.number(ev.x, ev.y, ev.amount, { color: "#ff6a5a" });
          }
          break;
        }
        case "death": death(ev, world); break;
        case "telegraph": vfx.addTelegraph(ev); break;
        case "telegraph.move": { const tele = vfx.telegraphs.get(ev.areaId); if (tele) vfx.syncTelegraph(ev.areaId, { ...tele.shape, x: ev.x, y: ev.y }); break; } // 會移動的預警（小頭目的血棘主刺、冰環的圈）
        case "telegraph.cancel": {
          // 只有預警的區域到期（傷害由出手者自己判定，例：衝鋒路線、首領自己結算的招式）：播輕量命中特效
          const tele = ev.expired ? vfx.telegraphs.get(ev.areaId) : null;
          if (tele && tele.team !== "hero" && tele.style !== "safe" && tele.style !== "aim" && !tele.zone) playAreaHit(rc, { shape: tele.shape, style: tele.style, element: tele.element, areaId: ev.areaId, sourceId: tele.sourceId }, { light: true, world });
          vfx.removeTelegraph(ev.areaId);
          break;
        }
        case "area.hit": {
          const tele = vfx.telegraphs.get(ev.areaId);
          vfx.removeTelegraph(ev.areaId);
          const s = ev.shape;
          const cx = s.kind === "rect" ? s.x + Math.cos(s.dir) * s.offset : s.x;
          const cy = s.kind === "rect" ? s.y + Math.sin(s.dir) * s.offset : s.y;
          if (ev.team === "hero") {
            const at = { shape: s, x: cx, y: cy, r: s.r };
            if (ev.tag === "resolve") { run("area.resolve", at, world); flash(0.25, [0.7, 1, 1]); wave(cx, cy, 1.4); shake(0.45); addLight(cx, cy, 8, [0.5, 1, 1], 1.2, 0.5); }
            else if (ev.tag === "resolveEcho") { run("area.resolveEcho", at, world); addLight(cx, cy, 2.5, [0.6, 1, 1], 0.6, 0.15); }
            else if (ev.tag === "meteor") { run("area.meteor", at, world); shake(0.35); addLight(cx, cy, 6, [1, 0.6, 0.3], 1.2, 0.4); }
            else if (ev.tag === "windTrail") run("area.windTrail", at, world);
            break;
          }
          if (ev.style === "mirage") { rc.mirage.areaHit(ev, world); break; } // 幻膚的特殊攻擊（src/render/mirage_fx.js）
          if (typeof ev.tag === "string" && ev.tag.startsWith("miniboss.") && rc.miniboss.areaHit(ev, world)) break; // 小頭目特技的命中（src/render/miniboss_fx.js）
          playAreaHit(rc, { ...ev, sourceId: tele?.sourceId }, { world }); // 敵人／招式 → 風格 → 形狀的命中特效（src/render/area_hit_fx.js）
          break;
        }
        case "thrust": {
          const at = { x: ev.x, y: ev.y - 0.3, dir: ev.dir, length: ev.length + 0.6 };
          run("thrust", at, world);
          if (ev.hits) { run("thrust.hit", at, world); shake(0.22); }
          addLight(ev.x + Math.cos(ev.dir) * 2, ev.y + Math.sin(ev.dir) * 2, 4, [1, 0.95, 0.8], 0.8, 0.2);
          break;
        }
        case "cast": {
          if (ev.skill === "lunge") { run("cast.lunge", ev, world); addAfterimages(0.25); }
          if (ev.skill === "resolve") {
            const until = () => !Object.values(world.hero.skills).some((sk) => sk.def.behavior === "resolve" && sk.state.activeUntil > world.tick);
            run("cast.resolve", { ...ev, until }, world);
          }
          // 迎刃：只有跟著英雄的弧形盾牆（skill_fx_recipes.js skill.riposte → custom/guard-wall）；以前另外在原地播一個 shield-block，會留在原地（使用者：不要）
          break;
        }
        case "resolve.end": break;
        case "dodge": fxp.play(heroFx(world, "dodge"), ev, world, null, "dodge"); addAfterimages(0.2); break;
        case "parry":
          run("parry", ev, world);
          flash(0.35, [1, 0.95, 0.8]); wave(ev.x, ev.y, 1.6); shake(0.5); juice.aberration = 1.6;
          addLight(ev.x, ev.y, 6, [1, 0.9, 0.6], 1.3, 0.35);
          markers.push({ kind: "text", text: t("fx.parry"), x: ev.x, y: ev.y, t: 0, life: 0.9, color: "#ffe2a0" });
          break;
        case "block": run("block", ev, world); break;
        case "stagger":
          run("stagger", ev, world);
          flash(0.2); shake(0.45); wave(ev.x, ev.y, 1);
          markers.push({ kind: "text", text: t("fx.stagger"), x: ev.x, y: ev.y - 1, t: 0, life: 1.0, color: "#ffd27a" });
          break;
        case "vanguard.finish": run("vanguard.finish", ev, world); wave(ev.x, ev.y, 1.3); shake(0.5 * PASSIVE_SHAKE.vanguard); flash(0.15, [1, 0.9, 0.6]); break;
        case "phantom": run("phantom", { ...ev, length: 3.4 }, world); break;
        case "windTrail": run("windTrail", ev, world); break;
        case "chain":
          for (let i = 0; i < ev.points.length - 1; i++) {
            const a = ev.points[i], b = ev.points[i + 1];
            run("chain", { x: a.x, y: a.y - 0.5, fromX: a.x, fromY: a.y - 0.5, toX: b.x, toY: b.y - 0.5, length: Math.hypot(b.x - a.x, b.y - a.y) }, world);
            addLight(b.x, b.y, 3, [0.6, 0.8, 1], 0.9, 0.2);
          }
          break;
        case "empower": run("empower", ev, world); flash(0.12, [1, 0.85, 0.5]); break;
        case "heal": {
          vfx.number(ev.x, ev.y, ev.amount, { color: "#8dff9a" });
          const noBloom = ev.reason === "starHealOnAttack"; // 汲取之星（普攻命中回血）：使用者指示不要花的特效，只留數字
          if (!noBloom && (lastHeal.get(ev.targetId) ?? -9) + 0.5 < juice.time) { lastHeal.set(ev.targetId, juice.time); run("heal", ev, world); }
          break;
        }
        case "shield": run("shield", ev, world); break;
        case "status": {
          const key = `${ev.status}${ev.targetId}`;
          if (ev.on && (ev.status === "burn" || ev.status === "stun")) {
            const target = entityById(world, ev.targetId);
            if (!target) break;
            const a = rc.asset(target.contentId, ev.status);
            if (!a?.effect) break;
            looping.get(key)?.fx.stop();
            const list = target.type === "hero" && ev.status === "burn" ? EVENT_FX.heroBurn // 英雄燃燒：不畫替身人形
              : [{ fx: a.effect, at: "target", follow: "target", hold: "alive", actor: "target", native: true, light: 0.35 }];
            const [inst] = fxp.play(list, { targetId: ev.targetId, entityId: ev.targetId, status: ev.status }, world, null, key);
            if (inst) looping.set(key, inst);
          }
          break;
        }
        case "spawn": {
          if (ev.boss) break;
          const born = entityById(world, ev.entityId);
          const list = (born && fxp.enemyRecipe(world, born.contentId, "spawn")) ?? [];
          // 出生特效持續到孵化完成（hold: "alive" 看 spawning）
          fxp.play(list.map((it) => (it.hold === "alive" ? { ...it, hold: "event" } : it)), { x: ev.x, y: ev.y + 0.2, entityId: ev.entityId, until: () => !born?.alive || !born.spawning }, world, null, `spawn${ev.entityId}`);
          addLight(ev.x, ev.y, 2.5, [1, 0.7, 0.4], 0.6, 0.6);
          break;
        }
        case "boss.intro": {
          const b = entityById(world, ev.entityId);
          fxp.play((b && fxp.enemyRecipe(world, b.contentId, "intro")) ?? EVENT_FX["boss.intro"], ev, world, null, "boss.intro");
          shake(0.3);
          addLight(ev.x, ev.y, 10, [1, 0.6, 0.3], 1.2, 2.4);
          break;
        }
        // ---- 靛痕庭（ink_enemies.js、ink_bosses.js）與共用的敵人動作 ----
        case "enemy.blink": run("enemy.blink", ev, world, ev.style === "ink" ? [154, 134, 224] : null); break;
        case "ink.phantom": {
          run("ink.phantom", ev, world);
          markers.push({ kind: "reticle", x: ev.x, y: ev.y, t: 0, life: ev.seconds ?? 1 });
          break;
        }
        case "ink.zone": {
          // 持續區域（箭雨、返矛印、天擊殘留、燃燒地面、冰地、黑洞）：依 style 選地面特效（依半徑縮放）＋整段時間的外框；
          // 墨色箭雨另有一陣陣落下的箭影
          const style = ev.style in ZONE_STYLE ? ev.style : "ink";
          run(EVENT_FX[`ink.zone.${style}`] ? `ink.zone.${style}` : "ink.zone", ev, world);
          const id = `zone${++zoneSeq}`;
          if (ZONE_STYLE[style]) vfx.addTelegraph({ areaId: id, shape: { kind: "circle", x: ev.x, y: ev.y, r: ev.r }, style: ZONE_STYLE[style], zone: true });
          const until = juice.time + ev.seconds, drops = style === "ink" || style === "rain";
          sustains.push({ until, acc: 0.5, end: () => vfx.removeTelegraph(id), fn(dt) { if (!drops) return; this.acc += dt; while (this.acc > 0.5) { this.acc -= 0.5; const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * ev.r * 0.7; run("ink.zone.drop", { x: ev.x + Math.cos(a) * r, y: ev.y + Math.sin(a) * r }, world); } } });
          break;
        }
        case "cat.pet":
          run("cat.pet", ev, world);
          markers.push({ kind: "text", text: ev.gained ? `♥ +${ev.gained}` : "♥", x: ev.x, y: ev.y - 1.4, t: 0, life: 1.2, color: "#ffb0c8" });
          break;
        case "bossSoul.take": // 多人：某位玩家用首領之魂升級了一件（祭壇上方的浮字；全員用過才有下面的爆發）
          if (ev.upgraded) markers.push({ kind: "text", text: t(`fx.bossSoul.${ev.upgraded.kind}`).replace("{name}", t(world.content.get(ev.upgraded.id).nameKey)), x: ev.x, y: ev.y - 2.2, t: 0, life: 2, color: "#ffc070" });
          break;
        case "bossSoul.burst": {
          run("bossSoul.burst", ev, world);
          flash(0.15, [1, 0.75, 0.45]); shake(0.4);
          if (ev.upgraded) markers.push({ kind: "banner", text: t(`fx.bossSoul.${ev.upgraded.kind}`).replace("{name}", t(world.content.get(ev.upgraded.id).nameKey)), t: 0, life: 2, color: "#ffc070" });
          markers.push({ kind: "text", text: `+${ev.gold}`, x: ev.x - 0.6, y: ev.y - 1.6, t: 0, life: 1.2, color: "#ffe08a" });
          markers.push({ kind: "text", text: `+${ev.dust}`, x: ev.x + 0.6, y: ev.y - 1.6, t: 0, life: 1.2, color: "#b8c8ff" });
          break;
        }
        case "anitya.pray":
          run("anitya.pray", ev, world);
          markers.push({ kind: "banner", text: ev.challenge ? t("fx.anityaChallenge") : `${t("roommod.anitya.name")} ${ev.count} / ${ev.need}`, t: 0, life: ev.challenge ? 2.4 : 1.2, color: "#c8b0ff" });
          break;
        case "smallSoul.gain":
          run("smallSoul.gain", ev, world);
          markers.push({ kind: "text", text: t("fx.smallSoul").replace("{n}", ev.stacks), x: ev.x, y: ev.y - 1.5, t: 0, life: 1.2, color: "#e2dcff" });
          break;
        case "smallSoul.hit": run("smallSoul.hit", ev, world); break;
        case "inkStrike.hit": run("inkStrike.hit", ev, world); shake(0.6); wave(ev.x, ev.y, 1.6); break;
        case "boss.partnerDown": markers.push({ kind: "banner", text: t("fx.inkRage"), t: 0, life: 1.6, color: "#ff9a9a" }); break;
        case "ink.volley": run("ink.volley", ev, world); break;
        case "ink.spear": run("ink.spear", ev, world); shake(0.25); break;
        case "beast.grab": run("beast.grab", ev, world); shake(0.4); break;
        case "beast.bite": run(ev.big ? "beast.bite.big" : "beast.bite", ev, world); shake(ev.big ? 0.35 : 0.15); break;
        case "boss.sweep": {
          // 刻輪光掃：從首領腳下伸出的白金長光束，依 EaseInOutQuad 旋轉（光束跟著角度轉）
          const t0 = juice.time;
          const b = entityById(world, ev.entityId);
          const angle = () => { const k = Math.min(1, (juice.time - t0) / ev.seconds), q = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; return ev.start + ev.sweep * q; };
          const follow = () => ({ x: (b?.x ?? ev.x) * PX, y: (b?.y ?? ev.y) * PX - 6, angle: angle() });
          run("boss.sweep", { x: ev.x, y: ev.y, dir: ev.start, length: ev.length, seconds: ev.seconds, follow }, world);
          sustains.push({ until: t0 + ev.seconds, fn() { const d = angle(), x = b?.x ?? ev.x, y = b?.y ?? ev.y; addLight(x + Math.cos(d) * ev.length * 0.5, y + Math.sin(d) * ev.length * 0.5, ev.length * 0.35, [1, 0.9, 0.6], 0.5, 0.05); } });
          shake(0.3);
          break;
        }
        case "boss.sealWave": markers.push({ kind: "banner", text: t("fx.sealWave"), t: 0, life: 1.2, color: "#9affc8" }); break;
        case "boss.sealStrike": run("boss.sealStrike", ev, world); flash(0.25, [1, 0.9, 0.7]); shake(0.7); wave(ev.x, ev.y, 2); break;
        case "boss.ultimate":
          markers.push({ kind: "banner", text: t(`fx.ult.${ev.subKind}`), t: 0, life: 1.8, color: "#ffd27a" });
          flash(0.2, [0.8, 0.7, 1]); juice.aberration = 1.2;
          break;
        case "boss.blades": markers.push({ kind: "banner", text: t("fx.hangingBlades"), t: 0, life: 1.0, color: "#c8c0ff" }); break;
        case "boss.jump": run("boss.jump", ev, world); break;
        case "boss.phase":
          run("boss.phase", ev, world);
          flash(0.5, [1, 0.6, 0.35]); shake(1); wave(ev.x, ev.y, 2.2); juice.aberration = 2;
          addLight(ev.x, ev.y, 14, [1, 0.5, 0.25], 1.4, 1.2);
          markers.push({ kind: "text", text: t(ev.rage === undefined ? "fx.bossRage" : ev.rage ? "fx.inkRage" : "fx.inkPhase"), x: ev.x, y: ev.y - 4, t: 0, life: 1.6, color: "#ffb070", big: true });
          break;
        case "boss.charge": {
          const b = entityById(world, ev.entityId);
          if (b) { markers.push({ kind: "charge", id: b.id, t: 0, life: ev.seconds }); chargeFx.set(b.id, run("boss.charge", ev, world)); }
          break;
        }
        case "boss.mark": markers.push({ kind: "reticle", id: ev.targetId, t: 0, life: ev.seconds }); run("boss.mark", ev, world); break;
        case "boss.beam": // 持續光束（ev.seconds，例：無晝引路者的凝視）亮完整段；有 laneId 時範圍被取消就一起收掉
          if (ev.seconds) { const lane = ev.laneId; fxp.play(EVENT_FX["boss.beam"].map((it) => ({ ...it, life: undefined, hold: "event" })), { ...ev, until: () => (lane ? !vfx.telegraphs.has(lane) : false) }, world, null, "boss.beam"); }
          else run("boss.beam", ev, world);
          shake(0.4); addLight(ev.x + Math.cos(ev.dir) * ev.length * 0.5, ev.y + Math.sin(ev.dir) * ev.length * 0.5, ev.length * 0.4, [1, 0.7, 0.35], 0.8, 0.5); break;
        case "boss.land": run("boss.land", { ...ev, r: 3.5 }, world); shake(0.6); wave(ev.x, ev.y, 1); break;
        case "boss.blink": run("boss.blink", { ...ev, x: ev.toX, y: ev.toY }, world); break;
        case "boss.burst": break;
        case "enemy.whirl": run("enemy.whirl", ev, world); break;
        case "enemy.rush": run("enemy.rush", ev, world); break;
        case "enemy.beamGrow": { // 會長出來的光束（聚光浮標）：長度 from → to（seconds 秒）
          const t0 = juice.time, len = () => (ev.from + (ev.to - ev.from) * Math.min(1, (juice.time - t0) / ev.seconds)) * PX;
          run("enemy.beamGrow", { ...ev, length: ev.from, follow: () => ({ x: ev.x * PX, y: ev.y * PX - 6, angle: ev.dir, opts: { length: Math.max(4, len()) } }) }, world);
          break;
        }
        case "enemy.roarPulse": run("enemy.roarPulse", ev, world); shake(0.3); juice.aberration = Math.max(juice.aberration, 0.6); break;
        case "enemy.whirlTick": run("enemy.whirlTick", ev, world); shake(0.05); break;
        case "boss.roar": run("boss.roar", ev, world); shake(0.6); wave(ev.x, ev.y, 1.8); juice.aberration = Math.max(juice.aberration, 1.2); break;
        case "enemy.charge": {
          const e = entityById(world, ev.entityId);
          if (e) { markers.push({ kind: "charge", id: e.id, t: 0, life: ev.seconds, breakable: ev.breakable }); chargeFx.set(e.id, run("enemy.charge", ev, world)); }
          break;
        }
        case "enemy.interrupt": { // 招式被打斷（暈眩、破幻膚…）：蓄力的光與蓄力記號馬上收掉，不然會播完整段（2026-12-03 稽核 D）
          for (const inst of chargeFx.get(ev.entityId) ?? []) inst?.fx.stop();
          chargeFx.delete(ev.entityId);
          for (let i = markers.length - 1; i >= 0; i--) if (markers[i].kind === "charge" && markers[i].id === ev.entityId) markers.splice(i, 1);
          break;
        }
        case "enemy.dash": {
          const e = entityById(world, ev.entityId);
          if (!e) break;
          run("enemy.dash", ev, world);
          if (ev.boss || e.boss) shake(0.2);
          break;
        }
        case "enemy.jump": {
          run("enemy.jump", ev, world);
          const until = juice.time + (ev.seconds ?? 0.5);
          let landed = false;
          sustains.push({ until: until + 0.05, fn() { if (!landed && juice.time >= until) { landed = true; run("enemy.jump.land", ev, world); } } });
          break;
        }
        case "enemy.land": run("enemy.land", ev, world); break;
        case "enemy.rage": {
          const e = entityById(world, ev.entityId);
          if (e) { run("enemy.rage", ev, world); markers.push({ kind: "text", text: t("fx.rage"), x: e.x, y: e.y - 1, t: 0, life: 1.0, color: "#ff8a6a" }); }
          break;
        }
        case "enemy.stalk": run("enemy.stalk", ev, world); break;
        case "enemy.camo": run(ev.on ? "enemy.camo.on" : "enemy.camo.off", ev, world); break;
        case "miniboss.spawn":
          run("miniboss.spawn", ev, world);
          // 使用者 2026-12-01：小頭目出現時不要有畫面上方的橫幅（規格沒有）；抽到哪個特技看牠頭上的名稱（src/render/miniboss_fx.js drawName）
          addLight(ev.x, ev.y, 5, [1, 0.75, 0.4], 0.9, 1.2);
          break;
        case "enemy.summon": run("enemy.summon", ev, world); break;
        case "room.clear":
          flash(0.12, [1, 0.95, 0.8]);
          markers.push({ kind: "banner", text: ev.boss ? "" : t("fx.cleared"), t: 0, life: 1.6 });
          break;
        // ---- 熔脊（區域包）----
        case "lava.roar": run("lava.roar", ev, world); shake(0.7); wave(ev.x, ev.y, 2); juice.aberration = Math.max(juice.aberration, 1.2); break;
        case "lava.breath": run("lava.breath", ev, world); break;
        case "lava.shield": {
          const key = `lavaShield${ev.entityId}`;
          looping.get(key)?.fx.stop();
          const b = entityById(world, ev.entityId);
          const [inst] = run("lava.shield", { ...ev, until: () => !b?.alive }, world);
          if (inst) looping.set(key, inst);
          break;
        }
        case "lava.shieldBreak": {
          looping.get(`lavaShield${ev.entityId}`)?.fx.stop();
          run("lava.shieldBreak", ev, world);
          flash(0.25, [1, 0.7, 0.4]); shake(0.6); wave(ev.x, ev.y, 1.6);
          break;
        }
        case "lava.ground": run("lava.ground", ev, world); addLight(ev.x, ev.y, (ev.r ?? 2) * 1.4, [1, 0.45, 0.15], 0.6, ev.seconds ?? 1); break;
        case "lava.chain": {
          const a = entityById(world, ev.fromId), b = entityById(world, ev.toId);
          if (a && b) run("lava.chain", { x: a.x, y: a.y - 0.6, fromX: a.x, fromY: a.y - 0.6, toX: b.x, toY: b.y - 0.6, targetId: b.id, length: Math.hypot(b.x - a.x, b.y - a.y) }, world);
          break;
        }
        // ---- 礦潮穴（區域包）----
        case "lampseer.stage": run("lampseer.stage", ev, world, hexToRgb(LAMP_COLORS[(ev.stage ?? 0) % LAMP_COLORS.length])); flash(0.12, [1, 0.9, 0.7]); break;
        // ---- 技能統一特效（skill_kit 發的 skill.fx；外觀由技能資料的 fx 決定）----
        case "skill.fx": skillFx.play(ev, world); break;
        case "shot": {
          const col = ev.style === "iceShard" ? [170, 230, 255] : [255, 200, 120];
          fxp.play(heroFx(world, `shot.${ev.style}`) ?? heroFx(world, "shot"), ev, world, col, "shot");
          if (ev.crit) { fxp.play(heroFx(world, "shot.crit"), ev, world, col, "shotCrit"); shake(0.15); }
          addLight(ev.x, ev.y, ev.crit ? 3 : 2, col.map((v) => v / 255), ev.crit ? 1.2 : 0.8, 0.08);
          break;
        }
        case "spin.end": run("spin.end", ev, world); break;
        case "wall.slam": run("wall.slam", ev, world); shake(0.35); break;
        case "summon.spawn": run("summon.spawn", ev, world); break;
        case "hero.spawn": run("hero.spawn", ev, world); break;

        // ---- 等級與回復球 ----
        case "exp.gain": run("exp.gain", ev, world); break;
        case "hero.levelUp":
          run("hero.levelUp", ev, world);
          addLight(ev.x, ev.y, 7, [1, 0.85, 0.5], 1.2, 0.9);
          flash(0.1, [1, 0.95, 0.8]);
          markers.push({ kind: "banner", text: `${t("fx.levelUp")} ${ev.level}`, t: 0, life: 1.6, color: "#ffd27a" });
          break;
        case "gold.gain": run("gold.gain", ev, world); break;
        case "dust.gain": run("dust.gain", ev, world); break;
        case "item.buy": markers.push({ kind: "text", text: `-${ev.price}`, x: ev.x, y: ev.y - 1.5, t: 0, life: 1.0, color: "#ffd070" }); break;
        case "item.sell": markers.push({ kind: "text", text: `+${ev.gained}`, x: ev.x, y: ev.y - 1.5, t: 0, life: 1.0, color: "#ffe08a" }); break;
        case "prop.break": {
          run(ev.subKind === "dreamStone" ? "prop.break.dust" : "prop.break", ev, world); // 道具種類在 subKind（emit 把資料裡的 kind 改放到這裡）
          if (ev.gold) markers.push({ kind: "text", text: `+${ev.gold}`, x: ev.x, y: ev.y - 1.4, t: 0, life: 1.0, color: "#ffe08a" });
          if (ev.dust) markers.push({ kind: "text", text: `+${ev.dust}`, x: ev.x, y: ev.y - (ev.gold ? 2.2 : 1.4), t: 0, life: 1.0, color: "#b8a8ff" });
          shake(0.2);
          break;
        }
        // ---- 房間修飾器（批次 roommods_more）----
        case "rmm.warp": run("rmm.warp", { x: ev.x, y: ev.y, dir: ev.dir, distance: ev.d }, world); break;
        case "rmm.stardust": run("rmm.stardust", ev, world); break;
        case "rmm.starfall": run("rmm.starfall", ev, world); addLight(ev.x, ev.y, 4, [1, 0.5, 0.7], 0.9, 0.3); break;
        case "rmm.dreamBurst": run(ev.big ? "rmm.dreamBurst.big" : "rmm.dreamBurst", ev, world); addLight(ev.x, ev.y, ev.big ? 4 : 2, [0.4, 0.8, 1], 0.8, 0.4); break;
        case "rmm.stoneBroken":
          run("rmm.stoneBroken", ev, world);
          flash(0.5, [1, 0.6, 0.55]); shake(0.8); wave(ev.x, ev.y, 2);
          markers.push({ kind: "banner", text: t("fx.rmm.stoneBroken"), t: 0, life: 1.6, color: "#ffb0a8" });
          break;
        case "rmm.spawnerBroken":
          run("rmm.spawnerBroken", ev, world);
          flash(0.5, [0.7, 0.75, 1]); shake(0.8); wave(ev.x, ev.y, 2.2);
          markers.push({ kind: "banner", text: t("fx.rmm.spawnerBroken"), t: 0, life: 1.6, color: "#b8c0ff" });
          break;
        case "rmm.ambushShot": run("rmm.ambushShot", ev, world); break;
        case "rmm.hunterArrive": run("rmm.hunterArrive", ev, world); break;
        case "hunter.welcome": markers.push({ kind: "banner", text: t("ui.toast.welcoming"), t: 0, life: 1.8, color: "#ff7a6a" }); break; // 獵人佔領的迎接波（src/sim/hunted.js）
        case "hunter.welcomeDone": markers.push({ kind: "banner", text: t("ui.toast.welcomingDone"), t: 0, life: 1.4, color: "#ffd0a0" }); break;
        case "rmm.pot": case "rmm.gold": case "rmm.disintegrate":
          run("rmm.coins", ev, world);
          if (ev.gold) markers.push({ kind: "text", text: `+${ev.gold}`, x: ev.x, y: ev.y - 1.6, t: 0, life: 1.2, color: "#ffd27a" });
          if (ev.hpCost) markers.push({ kind: "text", text: `-${ev.hpCost}`, x: ev.x, y: ev.y - 2.4, t: 0, life: 1.2, color: "#ff6a5a" });
          if (ev.kind === "rmm.pot") markers.push({ kind: "banner", text: t("fx.rmm.challenge"), t: 0, life: 1.8, color: "#ffb070" });
          break;
        case "rmm.dust": markers.push({ kind: "text", text: `+${ev.dust}`, x: ev.x, y: ev.y - 1.6, t: 0, life: 1.2, color: "#9adfff" }); run("rmm.dust", ev, world); break;
        case "rmm.stash":
          run("rmm.stash", ev, world);
          if (ev.jackpot) { markers.push({ kind: "banner", text: t("fx.rmm.jackpot"), t: 0, life: 1.8, color: "#ffe08a" }); flash(0.4, [1, 0.9, 0.6]); }
          break;
        case "rmm.open": case "rmm.strayMemory": case "rmm.hatredChoose": case "rmm.identity": case "rmm.chaos":
          run(ev.kind === "rmm.hatredChoose" && ev.strength > 0 ? "rmm.curse" : "rmm.rune", ev, world);
          if (ev.kind === "rmm.strayMemory") markers.push({ kind: "banner", text: t("fx.rmm.fallenStar"), t: 0, life: 1.8, color: "#d0dcff" });
          if (ev.curse) markers.push({ kind: "banner", text: t("fx.rmm.curse").replace("{name}", t(`rmm.curse.${ev.curse.id}`)), t: 0, life: 2, color: "#ff8a9a" });
          break;
        case "rmm.curseLifted": markers.push({ kind: "banner", text: t("fx.rmm.curseLifted").replace("{name}", t(`rmm.curse.${ev.id}`)), t: 0, life: 1.8, color: "#c8ffd0" }); break;
        case "rmm.mawUpgrade": case "rmm.ascend": case "rmm.destinyReroll":
          run(ev.kind === "rmm.ascend" ? "rmm.ascend" : "rmm.mana", ev, world);
          if (ev.kind === "rmm.ascend") markers.push({ kind: "banner", text: t("fx.rmm.ascended"), t: 0, life: 1.4, color: "#ffd27a" });
          if (ev.destroyed) markers.push({ kind: "banner", text: t("fx.rmm.devoured"), t: 0, life: 1.6, color: "#c890ff" });
          break;
        case "rmm.devoured":
          run("rmm.devoured", ev, world); shake(0.5);
          markers.push({ kind: "banner", text: t("fx.rmm.devoured"), t: 0, life: 1.6, color: "#c890ff" });
          break;
        case "rmm.goldLoss": case "rmm.dustLoss": markers.push({ kind: "text", text: `-${ev.amount}`, x: ev.x, y: ev.y - 2, t: 0, life: 1, color: ev.kind === "rmm.goldLoss" ? "#e0a040" : "#70b0e0" }); break;
        case "guidance.use": run("guidance.use", ev, world); addLight(ev.x, ev.y, 6, [0.6, 1, 0.7], 1.1, 0.6); break;
        case "guidance.burst": run("guidance.burst", ev, world); addLight(ev.x, ev.y, ev.r ?? 15, [0.6, 1, 0.7], 0.8, 0.8); break; // 指引祭壇 1 秒後的回復圈（半徑 15 格）
        case "orb.drop": addLight(ev.x, ev.y, 2, [1, 0.4, 0.4], 0.8, 0.3); if (ev.regen) run("orb.drop", ev, world); break; // 愛心＋治療光只給回復球
        case "orb.expire": run("orb.expire", ev, world); break;
        case "hero.bossHeal": run("hero.bossHeal", ev, world); break;
        case "hero.oneShotSave": run("hero.oneShotSave", ev, world); addLight(ev.x, ev.y, 3, [1, 0.95, 0.75], 1, 0.4); break; // 單次致命傷害保護
        case "orb.pickup": run("orb.pickup", ev, world); break;

        // ---- 常見技能與精華 ----
        case "skill.strike": {
          const sh = ev.shape;
          const cold = ["frostFan", "frostFang", "glacierStomp"].includes(ev.subKind);
          const color = cold ? [150, 220, 255] : ev.subKind === "duskStake" ? [190, 140, 255] : ev.subKind === "twinBalance" ? (ev.physical ? [255, 220, 150] : [200, 160, 255]) : [255, 210, 150];
          const variant = sh.kind === "circle" ? (sh.r >= 2.5 ? "circle" : "small") : sh.kind;
          run(`skill.strike.${variant}`, { shape: sh, stage: ev.stage }, world, color);
          if (cold) run("skill.strike.cold", { shape: sh }, world);
          if (sh.kind === "circle") { shake(0.3); wave(sh.x, sh.y, 0.8); } else if (ev.subKind === "wallBreaker") shake(0.35);
          addLight(sh.x, sh.y, 4, color.map((v) => v / 255), 0.8, 0.3);
          break;
        }
        case "bomb.throw": run("bomb.throw", ev, world); break;
        case "bomb.explode": run("bomb.explode", ev, world); addLight(ev.x, ev.y, 3.5, [1, 0.75, 0.4], 1, 0.25); shake(0.2); break;
        case "spin.tick": run("spin.tick", ev, world); addLight(ev.x, ev.y, 2.5, [0.7, 1, 0.95], 0.5, 0.15); break;
        case "essence.proc":
          if (skillFx.essenceProc(ev, world)) break; // 精華資料有特效配方（skill_fx_recipes.js 的 ESSENCE_FX）
          if (ev.subKind === "void") { run("essence.void", ev, world); addLight(ev.x, ev.y, 3, [0.7, 0.5, 1], 1, 0.3); }
          else if (ev.subKind === "aura") run("essence.aura", { ...ev, r: 3.5 }, world);
          else run("essence", ev, world);
          break;

        // ---- 祭壇與物品（技能＝記憶、精華）----
        case "shrine.appear": {
          const gold = ev.type === "skill" || ev.type === "bossSoul";
          run("shrine.appear", ev, world, gold ? [255, 210, 122] : [63, 183, 208]);
          addLight(ev.x, ev.y, 7, gold ? [1, 0.8, 0.45] : [0.45, 0.9, 1], 0.9, 1.6);
          markers.push({ kind: "banner", text: t(gold ? "fx.shrine.skill" : "fx.shrine.essence"), t: 0, life: 1.6, color: gold ? "#ffd27a" : "#8fe8ff" });
          break;
        }
        case "shrine.use":
          run("shrine.use", ev, world, ev.type === "skill" ? [255, 215, 130] : [150, 235, 255]);
          addLight(ev.x, ev.y, 6, [1, 0.9, 0.7], 1.1, 0.6);
          flash(0.08, [1, 0.95, 0.85]);
          break;
        case "item.drop": run("item.drop", ev, world); addLight(ev.x, ev.y, 3.5, [1, 0.95, 0.8], 0.9, 0.5); break;
        case "item.pickup":
          run("item.pickup", ev, world, ev.subKind === "skill" ? [255, 215, 130] : [150, 235, 255]);
          if (ev.merged) markers.push({ kind: "text", text: t("fx.merged"), x: ev.x, y: ev.y - 1.5, t: 0, life: 1.0, color: "#a8f0ff" });
          break;
        case "item.dismantle":
          run("item.dismantle", ev, world);
          markers.push({ kind: "text", text: `${t("ui.dust")} +${ev.gained}`, x: ev.x, y: ev.y - 1.5, t: 0, life: 1.2, color: "#d8c8ff" });
          break;
        case "loadout.denied": { // 依原因顯示（金幣／夢塵不夠、房間修飾器祭壇的拒絕原因；其他＝插槽已滿）
          const key = { gold: "ui.toast.noGold", dust: "ui.toast.noDust", hp: "ui.toast.rmm.hp", empty: "ui.toast.rmm.empty", invalid: "ui.toast.rmm.invalid", "no-pool": "ui.toast.rmm.noPool", used: "ui.toast.rmm.used" }[ev.reason] ?? "ui.toast.socketsFull";
          markers.push({ kind: "banner", text: t(key), t: 0, life: 1.2, color: "#ff9a7a" });
          break;
        }
        case "loadout.change": {
          const h = world.hero;
          run("loadout.change", ev, world);
          addLight(h.x, h.y, 3, [0.6, 1, 0.95], 0.8, 0.4);
          break;
        }
        case "campfire.rest":
          run("campfire.rest", ev, world);
          addLight(ev.x, ev.y, 8, [1, 0.7, 0.4], 1.2, 1.2);
          markers.push({ kind: "banner", text: t("fx.rest"), t: 0, life: 1.4, color: "#ffb070" });
          break;
        case "door.seal": shake(0.2); markers.push({ kind: "banner", text: t("fx.sealed"), t: 0, life: 1.0, color: "#ff9a7a" }); break;
        // 投射物：本體由 draw_world.drawProjectile 每幀交給 fx_player.ensureProjectile（跟著飛），這裡記來源與播命中
        case "projectile.spawn": fxp.projectileSpawn(ev, world); break;
        case "projectile.end": skillFx.projectileHit(ev, fxp.projectileEnd(ev, world)); break;
        case "hero.death":
          run("hero.death", ev, world);
          flash(0.6, [0.5, 0.05, 0.05]); shake(0.8); juice.desat = 0.01; wave(ev.x, ev.y, 1.5);
          break;
        case "pip": if (ev.pips < 3) run("pip", ev, world); break;
        default:
          if (ev.kind.startsWith("mirage.")) rc.mirage.handle(ev, world); // 幻膚（src/render/mirage_fx.js）
          else if (ev.kind.startsWith("miniboss.")) rc.miniboss.handle(ev, world); // 小頭目的隨機特技（src/render/miniboss_fx.js）
          else if (ev.kind.startsWith("curse.") || ev.kind.startsWith("lucid.")) rc.curseFx?.handle(ev, world); // 詛咒與清醒夢（src/render/curse_fx.js）
          break;
      }
    }
  }

  /** 敵人死亡：區域／個別敵人的死亡配方（用敵人自己的精靈當身體：燃盡、碎裂、飄散、魂升）；沒有精靈就留屍體淡出。 */
  function death(ev, world) {
    if (ev.team !== "enemy") return;
    const dead = world.entities.find((e) => e.id === ev.targetId);
    if (dead?.look) { run("death.prop", ev, world); return; } // 夢魘之石、伏擊召喚陣：特效在 rmm.* 事件
    const at = { x: dead?.x ?? ev.x, y: dead?.y ?? ev.y, dir: recoil.get(ev.targetId)?.dir ?? 0, entityId: ev.targetId };
    // 首領：個別首領的死亡配方或首領通用；菁英：碎裂；其他：個別敵人 → 區域預設
    const list = !dead ? [] : ev.boss || dead.boss ? ENEMY_FX[dead.contentId]?.death ?? EVENT_FX["death.boss"] : dead.elite ? EVENT_FX["death.elite"] : fxp.enemyRecipe(world, dead.contentId, "death") ?? EVENT_FX["death.elite"];
    const played = fxp.play(list, at, world, null, `death${ev.targetId}`);
    // 身體特效（敵人自己的精靈）沒播出來（精靈沒畫過／模組還在載入）：退回原本的屍體淡出
    const bodyPlayed = played.some((inst) => inst.fx.options.actor?.sprite);
    if (dead && !bodyPlayed) corpses.push({ contentId: dead.contentId, x: dead.x, y: dead.y, dir: dead.dir, elite: dead.elite, boss: dead.boss, flags: dead.drawFlags ?? null, scale: (dead.miniBoss ? 1.3 : 1) * (dead.renderScale ?? 1), born: juice.time, life: dead.boss ? 2.2 : 0.55, kickDir: recoil.get(dead.id)?.dir ?? 0 });
    if (ev.boss) {
      flash(0.8, [1, 0.95, 0.8]); shake(1.2); wave(ev.x, ev.y, 2.5); juice.aberration = 2;
      addLight(ev.x, ev.y, 18, [1, 0.8, 0.5], 1.6, 2.5);
    } else {
      addLight(ev.x, ev.y, 3.5, [1, 0.7, 0.4], 0.7, 0.4);
    }
  }

  function addAfterimages(seconds) {
    afterimages.push({ until: juice.time + seconds, last: 0 });
  }

  return { handleEvents };
}
