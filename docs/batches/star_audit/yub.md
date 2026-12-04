# Star audit — Yubar (hero.0009 = hero.cinderloom), star.0277–star.0305

Spec root: `SUP` = /Users/roy/Documents/ChatGPT/sodrecomp/deliverables/star_spec_supplement_2026-12-04 2 ; `GSP` = .../game_spec_pack.
Our data: `src/content/batches/stars_more_heroes.js:264-292`. Skill data: `src/content/batches/heroes_more_b.js:141-205`.
Skill handlers: `src/sim/batches/heroes_more_b_yubar.js`. Star handlers: `src/sim/batches/stars_more.js`, `stars_more_kit.js`, `stars_more_skill.js`.

Player-visible skill names (heroes_more_b.js:308-316): 折光躍 (movement 0070), 星絲牽引 (0075), 碎穹耀 (0084), 崩星幕 (0094), 寂星定 (0125).
Several star descriptions still use spec-translation names (天災 / 以太之觸 / 超新星 / 寧靜) that the player never sees anywhere else — flagged TEXT below.

Cross-cutting findings (affect several stars):
- **X1 – ratio cooldown reduction uses the wrong formula.** Spec `ApplyCooldownReductionByRatio` = `GetMaxCooldownTime × ratio` (GSP behavior/csharp/AbilityTrigger.cs:720). Our `cdrPerHit` (stars_more_skill.js:161) calls `cutCooldownRatio` (skill_common.js:65, = *remaining* × ratio). The right helper already exists: `cutCooldownMaxRatio` (skill_common.js:77). Affects 0290, 0295.
- **X2 – "light skill" counting.** Spec counts Q/W/E/R/**Identity** whose `DescriptionTags` include Light (star.0279.cs:28-40, star.0288.cs:25-37). Our `countElementSkills` (stars_more_kit.js:26-31) counts only q/w/e/r and only skills whose `params.dmg` has element light. Spec tags (GSP catalogs/skills.json): ExoticMatter 異質核 (identity) = Light, Tranquility 寂星定 = Light (it has no damage, so we miss it), ConvergencePoint 匯星點 = not Light. Affects 0279, 0288. Fix: in `countElementSkills` also scan `hero.skills.identity`, and accept an explicit `def.tags` / `def.descTags` array on the skill def (add `descTags: ["light"]` to skill.still_breath in heroes_more_b.js:186). Note this helper is shared with `star.cet_cold_mind` (stars_more_heroes.js:88) — the Cetus auditor should confirm identity counting there too.
- **X3 – per-5-level scaling has no cap.** Spec counts thresholds 5/10/15/20 only (star.0283.cs:39-56 → max 4 steps). Ours `floor(level/5)` (src/sim/stars.js:40, also stars_more_kit.js:63 and modsMaxHp:150) with MAX_LEVEL 30 (progression.js:22) gives up to 6 steps. Shared fix: `Math.min(4, Math.floor(lvl / 5))` in `starScalingStat` (stars.js:40), `applyMods` per5 (kit.js:63), `modsMaxHp` per5 (kit.js:150) and `starMaxHp` (stars.js:138). (Other heroes' scaling stars should be checked against their own .cs for the same 4-threshold pattern.)

---

### star.0277 star.yub_dodge_ap — OK
- spec: on movement-skill use, create/refresh aux_0018: AP +16% (abilityPowerPercentage) for 2 s (star.0277.cs:17-29, aux_0018.cs:13-17; SUP data/auxiliary_parameters.json aux_0018 v2=16, duration 2).
- ours: `on: { event: "dodge", pct 16, duration 2 }` (stars_more_heroes.js:264) → installEventBuff (stars_more.js:97-110); onDodge fired by startDodge for 折光躍 (heroes_more_b_util.js:166). Refresh = remove+reapply. Only approximation: % is a snapshot of AP at trigger time (no AP% stat in our engine) — acceptable.

### star.0278 star.yub_glass_power — OK
- spec: AD +9, AP +13, maxHealthPercentage −15 (star.0278.cs:19-24). ours: values[2]=9, ap[2]=13, maxHp pct −15 (stars_more_heroes.js:265). Matches.

### star.0279 star.yub_light_mind — BEHAVIOR
- spec: AP flat += 3.5 × (number of Q/W/E/R/Identity skills tagged Light); refreshed on equip/unequip (star.0279.cs:24-41).
- ours: `perSkill: { element: "light" }` → `countElementSkills(hero,"light")` (stars_more.js:65-68, kit.js:26-31): q/w/e/r only, by damage element.
- diff: misses Identity 異質核 (Light — Yubar's default identity, so −3.5 AP for nearly every Yubar build) and 寂星定 (Light tag, no damage). Fix: see X2.

### star.0280 star.yub_ability_power — OK
- spec AP +11 (star.0280.cs:15-18); ours starStatFlat abilityPower 11.

### star.0281 star.yub_light_bane — BEHAVIOR (minor)
- spec: every damage the hero deals to an enemy with lightStack ≥ 5: ApplyAmplification(0.2) **and SetAttr(IsCrit)**, once per damage instance (star.0281.cs:19-27).
- ours: `hitAmp: { amp 0.2, targetStacks light ≥5 }` (stars_more_heroes.js:268) → globalHitMods returns `{ amp }` only (stars_more.js:77-80). Amp correct; crit attribute missing (matters for non-light damage — light damage already gets critFlag at ≥3 stacks in combat.js:109-111).
- fix: add `critFlag: true` to the hitAmp params and in stars_more.js:79 return `{ amp: …, critFlag: !!c.critFlag }` (combat.js:104 already treats critFlag as mark-only, no ×2).

### star.0282 star.yub_ad_to_ap — BEHAVIOR
- spec: final-stats processor, recomputed whenever stats recalc: `AP += finalAD × 0.45 × (1 + bonus AP% / 100)` (star.0282.cs:20-23). Dynamic: follows level-ups, temporary AD (匯星點 +10L AD after casts, 崩星幕 AD% with 0286), essences.
- ours: `mods: [{ stat: abilityPower, from: attackDamage, ratio }]` (stars_more_heroes.js:269) → one-time snapshot at applyStars time (kit.js:44-48, 68-71). applyStars runs before essences/room mods (hero.js:96-98), so AD from essences and from stars listed later is ignored; level-ups inside a room and all temporary AD are ignored; the AP% multiplier is ignored.
- fix: make it dynamic, like the cataclysm stat delta pattern (heroes_more_b_yubar.js:268-275): in starMods add a `dynamicFrom` mode that every tick (or `every(world, hero, 0.1, …)`) computes `want = (hero.stats.attackDamage) * ratio`, applies `want − had` to hero.stats.abilityPower and stores `had` on the hero (e.g. `hero.starAdToAp`). Order: it should read final AD (after essences/buffs). AP% multiplier can be skipped (we have no AP% stat) — note as approximation.

### star.0283 star.yub_scaling_ap — BEHAVIOR
- spec: AP += 6 × count(level ≥ 5, ≥10, ≥15, ≥20) → max +24 (star.0283.cs:37-58).
- ours: starScalingStat `6 × floor(level/5)` (src/sim/stars.js:38-50) → +30 at lv25, +36 at lv30.
- fix: X3 (cap steps at 4).

### star.0284 star.yub_skill_haste — OK
- spec abilityHasteFlat +15 (star.0284.cs:15-18); ability haste only hits configs that canReceiveCooldownReduction (AbilityTrigger.cs:506-509 — dodge doesn't). ours `haste: 15` on q/w/e/r (kit.js:87-92). Matches.

### star.0285 star.yub_meteor_burn — BEHAVIOR | TEXT
- spec: each Cataclysm meteor (ref_00926) gets `spawnBurnInstance`; at impact it spawns Ai_R_Cataclysm_Meteor_Burn at the meteor point (ref_00926.cs:49-58). Burn = ground TickDamageInstance (GSP assets/by_type/Ai_R_Cataclysm_Meteor_Burn.json): radius **3.5** (DewCollider -1150425530624963983), first tick at 0.25 s then every 0.25 s, **8 ticks** (ends ~2.0 s after impact), each tick **0.3125 AP** (skill-level scaled like the meteor), **Light** element (elemental 2 = Light, ElementalType.cs) applied every tick, procCoefficient 0.3, isDamageOverTime. Hits every enemy standing in the area (8×0.3125 = 2.5 AP = "100% of meteor damage").
- ours: `onHit: [{ type: "dot", ratio 1, seconds 2, element: "fire" }]` (stars_more_heroes.js:272) → stars_more_skill.js:143-147: only targets the meteor actually hit, 4 hits of (final post-armor, post-crit meteor amount) re-sent through dealDamage (armor applied twice, crits doubled), **fire** element, follows the target instead of a ground zone.
- fix: replace with a flag `flags: { burnField: true }` + params `burnAp: 0.3125, burnRadius: 3.5, burnTicks: 8, burnInterval: 0.25, burnProc: 0.3`. In `starCataclysm.recast` (heroes_more_b_yubar.js:241-259), when `p.star?.burnField`, at the first sub-strike time (`at = p.delay`, the spec impact time; once per reuse, not per sub-strike) schedule 8 ticks (`p.delay + 0.25*k`, k=1..8) each doing `strike(w, hero, skill, {kind:"circle", x:pt.x, y:pt.y, r:3.5}, { ap: 0.3125, element: "light", attackEffect: 0, proc: 0.3 }, { each: () => ({ tags: { dot: true } }), fx: { quiet: true } })` (no stun). Emit one zone fx for 2.25 s.
- text: desc "天災隕石落點燃燒…" → use 崩星幕, and it is a light burn field: e.g. "崩星幕的落星落地後留下灼場，{p.burnTime} 秒內對範圍內的敵人造成相當於落星傷害 100% 的光傷害。"

### star.0286 star.yub_meteor_ad — OK
- spec: Cataclysm status grants attackDamagePercentage instead of AP%, plus DoHaste(same %) = attack speed % for the status duration (star.0286.cs:20-33, ref_00927.cs:67-80; bonusApPercent 25+5/level, SUP dependency_parameters ref_00927).
- ours: `flags: { adInstead }` → starCataclysm.tick (heroes_more_b_yubar.js:268-276) adds AD% and attackSpeed raw/100 while active. Matches.

### star.0287 star.yub_meteor_long — TEXT
- spec duration ×1.5 at BeforePrepare (shield + buff + recast window all use it) (star.0287.cs:21-27). ours `scale: { duration: 0.5 }` → p.duration 18 used by lockCooldown, st.until, addShield (yubar.js:222-231). Behavior OK.
- text: "天災的持續時間" → "崩星幕的持續時間 +{spct.values}".

### star.0288 star.yub_meteor_more — BEHAVIOR | TEXT
- spec: reuseCount += 1 per Q/W/E/R/Identity skill that exists, is not this skill, and has the Light tag (star.0288.cs:19-37).
- ours: `perLightSkill: { reuses: 1 }` (stars_more_skill.js:58-62) counts q/w/e/r by damage element minus self. Misses Identity 異質核 (Light) → Yubar normally gets one fewer meteor than spec.
- fix: X2. text: "天災可落下的隕石" → "崩星幕可降下的落星".

### star.0289 star.yub_ether_auto — BEHAVIOR | TEXT
- spec: per cast, an `affected` list; when **path damage** (shuttle projectiles, or the dash in 0291 mode — classes implementing IEtherealPathDamage) hits a target with lightStack ≥ 2 (checked in the damage processor, i.e. before this hit's stack is added) and the target is not yet in the list → add it and call main instance `Explode(0.5)` (star.0289.cs:24-42). `Explode(ratio)` (ref_00928.cs:167-195) = a full explosion **at the shuttle's current position** (`_projectilePos`; caster position in dash mode), radius explodeRadius×scale, damage 1.8 AP × explosionDamageMultiplier × 0.5, Light, single-target +75% & crit, **applies the 3 s root** (unless 0292). It does not consume the recast.
- ours: `onHit: [{ type: "echoIfStacks", min 2, ratio 0.5, radius 2.5 }]` (stars_more_heroes.js:276) → stars_more_skill.js:142 + echoDamage:122-126: fires on **every** hit of the skill (forward path, return path, and the explosion itself), no per-target-per-cast dedupe, centered on the target, damage = 0.5 × that hit's final damage, magic **no element**, no root, no single-target amp, ignores 0290 radius / 0292 multiplier.
- fix: add flag `flags: { autoExplode: true, autoNeed: "need", autoRatio: "values" }` (drop the onHit entry). In heroes_more_b_yubar.js: refactor `explode()` into `blast(world, hero, skill, x, y, ratio)` (the shape/strike/root part, using `p.explodeRadius` and `p.dmg.explode` with `ap × ratio`) and keep `explode()` = clear orb + `blast(orb.x, orb.y, 1)`. Keep a per-cast id list in skill.state (plain array, reset in `use`) and, in the path skillProjectile/etherDash sweep, add `each: (t) => { if (p.star?.autoExplode && !st.autoHit.includes(t.id) && elementStacks(t,"light") >= need) { st.autoHit.push(t.id); queue blast at projectile pos (or hero pos in dash mode) with ratio 0.5 } }` (use `each`, which runs before the damage applies the new light stack; run the blast right after the hit, e.g. in `onHit`).
- text: "以太之觸" → "星絲牽引"; also say it is an explosion at the light-shuttle position with 50% explosion damage: "星絲牽引的光梭打中有 {p.need} 層以上光的敵人時（每個敵人一次），在光梭處引發 {spct.values} 傷害的爆炸。"

### star.0290 star.yub_ether_big — BEHAVIOR | TEXT
- spec: explosionScaleMultiplier = 1.15 (radius ×1.15); on every DealDamage whose **direct actor is the main instance** (= explosion damage, incl. 0289 auto-explosions; NOT path damage, which comes from child projectile actors) → `ApplyCooldownReductionByRatio(trigger, 0.07)` (star.0290.cs:24-38).
- ours: `scale: { explodeRadius: 0.15 }` OK; `onHit cdrPerHit 0.07` (stars_more_heroes.js:277) fires on all hits (path forward/back too) and uses remaining×ratio (X1).
- fix: give the cdr only for explosion hits: either tag explosion strikes (`each: () => ({ tags: { part: "explode" } })` in explode/blast — check skillDamage merges tags with `slot`) and add `part: "explode"` filter to the cdrPerHit effect in stars_more_skill.js:161, or move the CDR into `blast()` behind `p.star?.explodeCdr`. Use `cutCooldownMaxRatio` (X1).
- text: "以太之觸的爆炸範圍…" → "星絲牽引的爆炸範圍 +{pct.bigger}，爆炸每命中一個敵人冷卻 −最大冷卻的 {spct.values}。"

### star.0291 star.yub_ether_dash — BEHAVIOR (minor) | TEXT (minor)
- spec: no channel; main instance dashMode (no projectile); dash child aux_0007: 9 units, 0.4 s, linear, canGoOverTerrain, Unstoppable for dash duration, 1.6 AP Light, collider r 0.9 (SUP auxiliary_parameters aux_0007); 1.5 s recast window; recast **or** timeout explodes at the caster's **current** position (`OnUse`/expire set `_projectilePos = caster.position`, ref_00928.cs:99-108, 157-165).
- ours: etherDash (heroes_more_b_yubar.js:122-142) matches distance/time/unstoppable/damage/window/timeout. Recast path `recast → explode()` uses `orb.x/y`, which stops updating when the dash ends (tick(): yubar.js:76-78), so a recast after moving explodes at the dash end, not at the hero. Hit circle uses `p.radius + hero.r` (spec 0.9 around caster) — negligible.
- fix: in `etherLoop.recast`, `if (skill.state.orb?.phase === "dash") { orb.x = hero.x; orb.y = hero.y; }` before explode.
- text: "…在衝刺終點爆炸" → "…在角色所在處爆炸".

### star.0292 star.yub_ether_free — BEHAVIOR | TEXT
- spec: disableRoot = true and **explosionDamageMultiplier ×1.5** — explosion only (star.0292.cs:21-27, used at ref_00928.cs:176); with disableRoot the explosion neither removes nor applies root (ref_00928.cs:185-192).
- ours: `dmgAmp: 0.5` → skill.hitMods amp for **every** hit of the skill, incl. path damage (stars_more_skill.js:73); `set: { root: 0 }` but explode() still runs `t.statuses.root.until = world.tick` (yubar.js:113), ending other sources' roots.
- fix: replace `dmgAmp: "values"` with `dmgScale: { explode: "values" }` (scales dmg.explode.ap 1.8→2.7; supported at stars_more_skill.js:64-67; also carries into 0289 blasts if they read p.dmg.explode). In explode/blast, skip the whole root block when `!p.root`.
- text: "以太之觸" → "星絲牽引".

### star.0293 star.yub_nova_far — MISSING | TEXT
- spec: cast range ×1.3, preview radius ×1.2, instance scaleMultiplier ×1.2; **plus `addedCharge = floor((skillLevel − 1) / 3)`**, updated on skill level change (star.0293.cs:23-45; upgradesPerMaxCharge 3).
- ours: `scale: { range: 0.3, baseRadius: 0.2 }` (stars_more_heroes.js:280) — range/radius OK; extra charges missing.
- fix: data `perLevelsCharge: 3`; in starSkillMods add: `if (p.perLevelsCharge) { n = Math.floor((skill.level-1)/V(p.perLevelsCharge)); if (n>0) same as the p.charges block (stars_more_skill.js:47-52) }` (level change → rebuildHero, so static at build is fine). novaBurst uses `lockCooldown` (heroes_more_b_util.js:79-85), which ignores charges — needs charge support: when `skill.maxCharges > 1`, lock should consume a charge and delay `rechargeAt` instead of setting `cooldownUntil` past the lock; `releaseCooldownLock` → `startCooldown` already handles charges. Also `use` must not overwrite a live `st.star` (spec lockCastUntilKilled keeps the skill uncastable until the instance dies, so with charges the second cast is only possible after explode — enforce via canUse: `!skill.state.star`).
- text: "超新星" → "碎穹耀"; add "記憶每升 3 級多 1 次充能".

### star.0294 star.yub_nova_auto — BEHAVIOR (minor)
- spec: lockCastUntilKilled = false and **lockCooldownUntilKilled = false** (cooldown starts at cast); disableRecastAutoExplode: no recast, no self-slow, no attack/ability block, explode when charge > 0.99 (star.0294.cs:13-26, ref_00929.cs:177-191, 289-292).
- ours: autoBurst skips the charge action & recast and explodes at full charge (yubar.js:155-160, 181) — good — but still `lockCooldown(world, skill, p.maxChannel)` (yubar.js:152), so cooldown starts only at explode (~1.25 s late).
- fix: in novaBurst.use, `if (p.star?.autoBurst) startCooldown(world, skill, p.cooldown); else lockCooldown(...)` (releaseCooldownLock in explode is already a no-op without a lock).

### star.0295 star.yub_nova_chain — MISSING | BEHAVIOR | TEXT
- spec: each damage dealt by the nova instance (the burst): `ApplyCooldownReductionByRatio(trigger, 0.08)` **and** `_nextCastDamageAmp += 0.10`; at the next nova cast (CastCompleteBeforePrepare) `damage *= 1 + accumulated`, then reset to 0. The accumulator is a SaveVar (persists across rooms/saves); shown as a number on the star (star.0295.cs:29-55).
- ours: `onHit cdrPerHit 0.08` only (stars_more_heroes.js:282); `next: 0.1` is defined but never read; cdr uses remaining×ratio (X1).
- fix: (1) cdr → `cutCooldownMaxRatio` (X1). (2) new onHit type `nextCastAmp` in stars_more_skill.js skillHitEffect: `skill.state.starNextAmp = (skill.state.starNextAmp ?? 0) + V(e.amount)`. In novaBurst.use capture `st.star.amp = st.starNextAmp ?? 0; st.starNextAmp = 0;` and in explode multiply burst ap by `(1 + s.amp)`. Persist `starNextAmp` across rooms via the skill persistKeys mechanism (hero.js:83-87; add `persistKeys: ["starNextAmp"]` through the star, e.g. `set`/flag on skill.params.persistKeys). Optional: show stacks via gem_stacks/HUD.
- text: "超新星每命中一個敵人冷卻 −…" → "碎穹耀爆炸每命中一個敵人，冷卻 −最大冷卻的 {spct.values}，下一次碎穹耀傷害 +{spct.next}（可累積）。"

### star.0296 star.yub_nova_pull — MISSING | TEXT
- spec: nova slow (ref_00930, 45%) ×1.2 → 54% (star.0296.cs:33-39); **and** when the nova instance is created, spawn aux_0008 at the cast point: after **0.75 s**, every hostile target within **radius 4.0** of that point that is not CC-immune and not Unstoppable gets knocked up and displaced over **0.75 s** to `center + random point in a 0.5-radius circle` (closest walkable), not affected by move speed, can't cross terrain, not cancelled by CC; then the instance is destroyed (aux_0008.cs:16-52; SUP auxiliary_parameters aux_0008: delay 0.75, range r 4.0, ease 2).
- ours: `scale: { slow: 0.2 }` (0.45→0.54 OK); pull not implemented.
- fix: add `flags: { pull: true }` (+ params pullDelay 0.75, pullRadius 4, pullTime 0.75, pullJitter 0.5). In novaBurst.use after computing `pt`: `if (p.star?.pull) schedule(world, 0.75, (w) => { for (const t of enemiesOf(w, hero.team)) if (!t.unstoppable && dist(t.x,t.y,pt.x,pt.y) <= 4 + t.r) { const a = nextFloat(w.rng)*2*Math.PI, r = 0.5*Math.sqrt(nextFloat(w.rng)); pullTo(w, t, pt.x + Math.cos(a)*r, pt.y + Math.sin(a)*r, 0.75); } })`. `pullTo` exists in src/sim/enemies/ink_enemies.js:47 (uses `target.knock`, skips unstoppable) — import it or move it to a shared kit. Emit an fx event at 0.75 s. Uses the sim RNG (world.rng), not Math.random.
- text: desc says "（「拉近敵人」需要改技能處理器，尚未做）" — forbidden "尚未" in player text. After implementing: "碎穹耀的緩速 +{spct.values}；施放 {p.pullDelay} 秒後，把落點附近的敵人拉向中心。"

### star.0297 star.yub_calm_essence — BEHAVIOR | TEXT
- spec: skill cooldown +2 s (cooldownOffset); Tranquility status gets `enableEssenceReduction`: on each of its 4 ticks, besides cutting other skills by `(3+0.5L)/4` s, it also calls `ApplyCooldownReduction((3+0.5L)/4)` on **every equipped essence (gem)** (star.0297.cs:18-30, ref_00931.cs:94-121). Nothing else.
- ours: `cooldown +2` OK; `onCast: [{ type: "cutAll", ratio: 0.2 }]` (stars_more_heroes.js:284) — cuts other skills' remaining cooldown by 20% at cast. Not in spec; essence cooldowns untouched.
- fix: remove cutAll; add flag `flags: { cutEssences: true }`. In stillBreath.use (yubar.js:296-302), in each tick also call a new helper `cutEssenceCooldowns(w, h, total / p.ticks)`. Needs a new shared hook in src/sim/essences.js: essence handlers keep their cooldown in ad-hoc closure objects (`st.readyAt`, e.g. essences.js:95-96, 120-121, essences_epic_legendary.js, essences_common_rare_a/b.js) — add a per-hero registry (e.g. `hero.gemCooldowns = []` of those `st` objects, registered where each handler creates `st`) and `cutEssenceCooldowns(world, hero, seconds)` that does `st.readyAt = Math.max(world.tick, st.readyAt - ticks(seconds))`.
- text: "寧靜冷卻 +2 秒，但施放時其他記憶的剩餘冷卻 −20%" → "寂星定冷卻 +{s.values} 秒，但減少冷卻時也同樣減少所有精粹的冷卻。"

### star.0298 star.yub_calm_shield — BEHAVIOR | TEXT
- spec: cooldown −2 s; status `disableInvul` → **no invulnerability / no uncollidable, gets Unstoppable instead** (ref_00931.cs:54-62); at status Created: shield = maxHealth × 1.0 lasting the **status duration** (1 s; 0.6 s with 0299) (star.0298.cs:28-41).
- ours: `cooldown −2` OK; `onCast shieldMax ratio 1 duration 2` (stars_more_heroes.js:285) → 2 s shield; stillBreath still grants invuln + phasing (yubar.js:290-293).
- fix: add `flags: { noInvul: true }`; in stillBreath.use: when `p.star?.noInvul` skip `invulnUntil`/`dodgeInvuln`/`phasing` and call `grantUnstoppable(world, hero, p.duration)` (skill_kit.js); set shield duration to `p.duration` (change onCast `duration: 2` to read the skill duration, or do the shield inside stillBreath behind the flag: `addShield(world, hero, hero.maxHp * ratio, p.duration)`).
- text: "寧靜冷卻 −2 秒，施放時得到最大生命 100% 的護盾。" → "寂星定冷卻 −{s.values} 秒，期間不再無敵（改為不可阻擋），但得到最大生命 {pct.ratio} 的護盾。"

### star.0299 star.yub_calm_short — TEXT
- spec cooldown −4 s, status duration ×0.6 (star.0299.cs:20-32). ours `cooldown −4`, `scale: { duration: −0.4 }` → p.duration 0.6 drives invuln, speed buff, 4 ticks (total reduction unchanged) — matches.
- text: "寧靜" → "寂星定"; "無敵時間 −40%" is fine ("持續時間 −40%" is more exact).

### star.0300 star.yub_dismantle_shrine — OK
- spec: Disintegration shrine pays, in 5 chunks, `RandomRound(gold/5 × 1.5)` dream dust to the holder (star.0300.cs:19-24, GSP Shrine_Disintegration.cs:15-31). ours `disintegrateDust = round(gold × 1.5)` (star_effects.js:189, room_props.js:310). Equivalent (rounding only). Not verified: coop attribution (uses `run.stars`).

### star.0301 star.yub_dust_risk — BEHAVIOR | TEXT
- spec: maxHealthPercentage −10; **every dream-dust pickup this player receives (not given by another player)** grants extra `RandomRound(amount × 0.2)` (star.0301.cs:49-68) — all sources (kills, rewards, shrines, cookies, dismantle, …).
- ours: maxHp −10% OK; `effects: { dismantleBonus: 0.2 }` (stars_more_heroes.js:288) → only dismantle dust +20% (star_effects.js:111-114).
- fix: new run-layer effect `dustIncome` (star_effects.js) applied wherever this player's own dust income is credited: room summary `run.dust += summary.dustGained` (run.js:248, 252, 967), disintegration (room_props.js:311), other `run.dust +=` sites in src/run (≈18; exclude teammate transfers in players.js giveCurrency). Simplest: a helper `earnDust(content, run, amount, rng)` = `amount + randomRound(rng, amount × starValue(…,"dustIncome"))` and route those sites through it; then drop dismantleBonus from this star (dismantle dust is also income, so it would be counted once via the helper).
- text: "拆解得到的夢塵 +…" → "得到的所有夢塵 +{spct.values}".

### star.0302 star.yub_star_cookie — VALUE | BEHAVIOR | TEXT
- spec: on kill or assist: chance 1.4% (normal) / 100% (IsAnyBoss = boss **or mini-boss**, GSP EntityCheck.cs:21-29) to spawn a Star Cookie shrine at the victim (star.0302.cs:22-29). When Yubar picks it up: always good outcome, heal **50% max HP** (healRatio 0.25 ×2, one tick over 0.1 s), and dream dust **and** gold each `round(4 + 8 × zoneIndex)` (baseDreamDustAmount 2 ×2 + addedPerZoneIndex 8 × zoneIndex) (GSP Shrine_StarCookie.cs:35-60, assets/by_type/Shrine_StarCookie.json). A non-Yubar picker: 60% good (25% heal, 2+8z dust/gold), else bad (fire stacks or 2 s stun + 20% max HP pure damage).
- ours: starCookie (stars_more.js:378-385): instant on kill, `t.boss` only, heal 5%, 5 gold, 5 dust (code comment admits "數量為假設").
- fix (minimum): `if (nextFloat(w.rng) >= ((t.boss || t.miniBoss) ? bossChance : v)) return; heal(w, h, h.maxHp * 0.5, "star"); const n = Math.round(4 + 8 * (w.encounter?.zoneIndex ?? 0)); addGold(w, h, n, t); addDust(w, h, n, t);` (move 0.5/4/8 into params). Instant pickup instead of a dropped shrine is acceptable for solo; note for coop that spec lets teammates pick it up with the 60% rule.
- text: "回復 5% 最大生命、5 金幣、5 夢塵" → "回復 50% 最大生命，並得到金幣與夢塵（隨區域增加）"; "首領" → "首領與小頭目".

### star.0303 star.yub_dodge_charge — OK
- spec: movement +1 charge, cooldownOffset +1 s (ignores CDR flag) (star.0303.cs:19-24). ours `dodgeCharges 1` (params.charges → dodgeBase.init) + `dodgeCooldown 1` (rechargeTime 3.2→4.2) (kit.js:112-120). Matches.

### star.0304 star.yub_dodge_short — OK
- spec cooldown −0.8 s, range ×0.8 (star.0304.cs:21-27). ours dodgeCooldown −0.8, dodgeDistance −0.2 (distance ×0.8; dodgeAim uses p.distance). Matches.

### star.0305 star.yub_dodge_far — OK
- spec range ×1.33 (star.0305.cs:17). ours dodgeDistance +0.33. Matches.
