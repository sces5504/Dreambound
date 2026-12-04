# Star audit: star.0173–star.0221 (Lacerta = hero.flinttrail, Mist = hero.verdedge)

Sources: supplement `data/stars.json` maxValues + `reference/star.####.cs` (+ `ref_00888/889/890/891/892/893/894/896`, `aux_0006`, `aux_0016`), base pack `portable/LACERTA_Q.md`, `LACERTA_R.md`, `MIST_LUNGE_PARRY.md`, `FLECHE_SYSTEM.md`.
Ours: data `src/content/batches/stars_more_heroes.js` (Lacerta lines 62–84, Mist lines 33–60), handlers `src/sim/batches/stars_more.js`, `stars_more_skill.js`, `stars_more_kit.js`, `src/sim/stars.js`, run layer `src/run/star_effects.js`, `src/run/run.js`; skill handlers `src/sim/skills/hero_flinttrail.js`, `lunge.js`, `fleche.js`, `riposte.js`, `resolve.js`.
default_value_traps.json entries for this range (0179, 0206, 0209, 0212, 0213, 0215, 0219): our data already uses the configured values, not the code defaults.

Cross-cutting text issue (TEXT): the star descriptions use names that differ from the skill names in locale.js. The skill names are 燼口砲 (skill.ember_muzzle), 火芯裝填 (fire_load), 逐隙射 (gap_shot), 定星射 (fix_star), 躍刺 (lunge), 斷風進 (fleche), 迎刃 (riposte), 凜決 (resolve). The star descs say 手炮, 燃彈, 速射, 突刺, 格擋, 不屈意志 instead. Each affected star is tagged TEXT below. None of the 49 descs contain 尚未／本作／規格／假設.

Shared-code note: the fixes below that touch shared handlers (`hitCondition`, `starBossReward`, `starScalingStat`, `shopPriceMultiplier`, `echoDamage`, `starPotion`) must be gated by a new param so that other groups' stars keep their current behavior.

---

## Lacerta (hero.flinttrail)

### star.0173 star.lac_ability_power — OK
AP +10 (`abilityPowerFlat`). Ours: `starStatFlat` abilityPower, values[-1]=10 (stars_more_heroes.js:62).

### star.0174 star.lac_attack_damage — OK
AD +10. Ours: starStatFlat attackDamage 10 (line 63).

### star.0175 star.lac_attack_range — OK
- spec: basic attack configs[0] and [1] castMethod range +1.5 (star.0175.cs:16-17).
- ours: `mods:[{attackRange:"values"}]`, which adds 1.5 to `basic.params.range` (stars_more_kit.js:134-137). Normal and crit shots share that param.
- note: the effective projectile reach becomes +1.5×1.75 = 2.6 because of the project-wide `BASIC_SHOT_REACH` (ranged_basic.js:20). That multiplier is a user-directed project exception (2026-12-03), not a star bug.

### star.0176 star.lac_attack_speed — OK
attackSpeedPercentage 14 → ours `stats.attackSpeed += 0.14` (stars.js:31).

### star.0177 star.lac_cannon_slow — TEXT
- spec: at BeforePrepare, scales the near and far colliders and the start fx ×1.25. Every damage the cannon instance deals applies Slow strength 75 for 3 s (star.0177.cs:50-70).
- ours: scales nearLength/nearHalfWidth/farLength/farHalfWidth ×1.25, and onHit slow amount 0.75 for 3 s (statuses slow amount is the reduced fraction, statuses.js:78). Both near and far strikes go through `skill.onSkillHit` (combat.js:210). Behavior matches.
- fix: desc only. Replace 手炮 with 燼口砲.

### star.0178 star.lac_cannon_push — BEHAVIOR | MISSING | TEXT
- spec: `knockback.distance *= 1.4` for enemy knockback (4 → 5.6) and `alwaysKnockback = true`, so the far zone also knocks back (star.0178.cs:39-40, ref_00888.cs far loop `if (alwaysKnockback) knockback.ApplyWithDirection`). Recoil (`recoilDistance` 2.75) is not touched. The stars.json summary says the hero is also pushed 40% farther, but the code branch does not do that. I follow the code; this conflict should be confirmed.
- ours: `scale:{recoil:"values", knockback:"values"}` (line 67). It also scales the hero's recoil, and the far strike has no knockback (hero_flinttrail.js:118-120).
- fix: data `scale:{knockback:"values"}, flags:{alwaysKnockback:true}`. In `emberMuzzle.use`, the far `strike(...)` options get `each: () => (p.star?.alwaysKnockback ? { knockback: { dist: p.knockback, dir, time: p.knockbackTime } } : {})`. Desc: "燼口砲對敵人的擊退距離 +{spct.values}，遠區命中的敵人也會被擊退。"

### star.0179 star.lac_cannon_instant — BEHAVIOR (minor)
- spec: +1 max charge; channel 0; addedCharges 999 (refill all); endAnim removed; recoil disabled at BeforePrepare; cannon damage ×(1−0.4), deduped per damage (star.0179.cs).
- ours: charges +1, refillAll, `set:{recoil:0, channel:0.01}`, dmgAmp −0.4 (multiplicative in combat.js:102). Numbers match.
- diff: with recoil 0, `emberMuzzle` still calls `hooks.onDisplace` with kind "recoil" (hero_flinttrail.js:113), so on-displacement effects still fire although no displacement happens.
- fix: in emberMuzzle, only set `hero.knock` and fire onDisplace when `p.recoil > 0`.

### star.0180 star.lac_cannon_reset — OK, TEXT
- spec: cooldownOffset +2.5. On any Movement-slot skill use, ResetCooldown(cannon) (star.0180.cs).
- ours: cooldown +2.5; `resetOnDodge` pushes into `hooks.onDodge` (stars_more_skill.js:88), and Lacerta's dodge emits onDodge (dodge_dash.js:44).
- fix: desc 手炮 → 燼口砲.

### star.0181 star.lac_rounds_blast — VALUE | BEHAVIOR | TEXT
- spec: maxValues is empty; the star only sets `doAreaOfEffectDamage`. On each fire-core hit, the primary takes the normal 1 AP fire damage. Then every other harmful target inside aoeRange (radius 2, per LACERTA_Q) around the victim takes the same full `damage` (1 AP fire). The primary is excluded and the damage is immediate (ref_00889.cs ActorEventOnAttackHit).
- ours: onHit `echo` deals 0.5 × the dealt amount (post-mitigation) as magic fire to all enemies within 2 + r, primary included, after 0.05 s (stars_more_skill.js:141, echoDamage :122-126). The 0.5 is invented.
- fix: add a flag `aoe: 2` and drop the onHit echo. In `fireLoad` onBasicHit (hero_flinttrail.js:144-147), after the primary strike: `if (p.star?.aoe) strike(w, h, skill, {kind:"circle", x:t.x, y:t.y, r:p.star.aoe}, p.dmg.load, {filter:(x)=>x!==t});`. This uses full `dmg.load` and is attributed to the skill, so star.0183's −50% and stack override also apply to it, as in spec (both run on the ref_00889 instance).
- desc: "火芯裝填的追加火焰命中時爆炸，對周圍 2 格內的其他敵人造成同樣的火焰傷害。"

### star.0182 star.lac_rounds_more — OK, TEXT
cooldownOffset +2, numOfAttacks +2 → ours cooldown +2, `add:{shots:2}`, and fireLoad reads `p.shots` (hero_flinttrail.js:142). Desc: 燃彈 → 火芯裝填.

### star.0183 star.lac_rounds_burn — MISSING | TEXT
- spec, per fire-core instance (ref_00889):
  - damage ×(1−0.5) and element stacks overridden to 1+1 = 2.
  - On the bound basic attack's first hit: if the victim ≠ the star's `_lastHitVictim`, record it, and if the IncendiaryRounds status still exists, `numOfAttacks += 1` (one more empowered shot). The record is updated even when the load has ended, and it persists across casts (star.0183.cs:30-50).
- ours: dmgAmp −0.5 and onHit `element fire` (+1 stack → 2 total). The different-target refill is missing.
- fix: add a flag `retargetRefill: 1`. In fireLoad onBasicHit, when `info.mods.fireLoad && p.star?.retargetRefill`: if `t.id !== skill.state.starLastVictim`, set `skill.state.starLastVictim = t.id`, and if `skill.state.until > w.tick`, do `skill.state.bonusShots = (bonusShots ?? 0) + 1`. The end check (`st.shots >= p.shots`, line 142) becomes `st.shots >= p.shots + (st.bonusShots ?? 0)`, and `endFireLoad` and `use()` reset bonusShots to 0. `starLastVictim` must not be reset in endFireLoad or use.
- The 4th shot's own hit cannot refill, because the load is destroyed at fire. Our endFireLoad at fire time already gives this.
- desc: "火芯裝填的追加傷害 −{spct.values}，但多疊 1 層火焰；命中與上一個不同的敵人時，裝填多 1 發。"

### star.0184 star.lac_precision_fast — VALUE (trivial)
- spec: `chargeFullDuration /= 1.33` = ×0.7519. Only the full-charge time changes; the timeout does not (star.0184.cs).
- ours: `cut: 0.25`, chargeTime ×0.75.
- fix: `cut: 0.2481` (= 1 − 1/1.33). Desc OK.

### star.0185 star.lac_precision_reset — BEHAVIOR (minor)
- spec: warning width and projectile radius ×0.4. Per projectile, a kill tracker: any target this projectile damaged that dies within 0.75 s of its last damage from it resets the cooldown, once per projectile. The killer is not checked (star.0185.cs).
- ours: radius ×0.4. onHit `cdrRatioOnKill ratio 1` only counts the hit that itself kills (stars_more_skill.js:160). Targets dying within 0.75 s from other sources (DoT, a burn from another skill, an ally) do not count.
- fix: replace the onHit with a flag `killReset: 0.75`. In `fixStar.recast`, keep `const hitAt = new Map()`; onHit does `hitAt.set(t, world.tick)`. Then schedule a 1/60 poll for (projectile lifetime + 0.75 s): the first `t` with `!t.alive && world.tick - hitAt.get(t) <= ticks(0.75)` sets `skill.cooldownUntil = world.tick` and stops.

### star.0186 star.lac_precision_heavy — VALUE | TEXT
- spec: `chargeFullDuration /= (1−0.4)` = ×1.667 charge time. Width and collisionRadius ×1.3. AP factors ×1.5 at both ends (1.5→2.25, 8→12). `isBiggerShot` is visual only (star.0186.cs; ref_00892.cs:128-170).
- ours: `slower: 0.4` gives chargeTime ×1.4 (wrong); radius ×1.3 OK; dmgAmp +0.5 is equivalent to ×1.5.
- fix: `slower: 0.6667`. Desc: "定星射的蓄力速度 −40%（蓄力時間 +67%），但傷害 +{spct.values}、寬度 +{pct.wider}。"

### star.0187 star.lac_quick_refill — OK, TEXT
cooldownOffset +3 and addedCharges 999 → cooldown +3, refillAll (tickCharges, skill_common.js:48). Desc: 速射 → 逐隙射.

### star.0188 star.lac_quick_effect — VALUE | TEXT
- spec: `doAttackEffect = true` → `DoAttackEffect(AttackEffectType.Others)`, whose default strength is 1 (DamageInstance.cs `float strength = 1f`; ref_00893.cs:27-29). maxValues is empty.
- ours: `dmgField:{shot:{attackEffect:0.15}}`, i.e. strength 0.15 (invented).
- fix: `values:[1]`, `dmgField:{shot:{attackEffect:1}}`. Desc: "逐隙射的每發子彈命中時會觸發攻擊效果。"

### star.0189 star.lac_quick_rapid — BEHAVIOR | TEXT
- spec: max charges −1 (plus ignoreReceiveCooldownReductionFlag; its exact effect is unclear to me). `fireCount = 6` with the same 3 deviate angles {2,0,−2}: the bag is refilled when empty, so each angle is used twice in random order. Interval unchanged; channel computed for 6 shots (star.0189.cs; ref_00894.cs:41-55).
- ours: charges −1, and `set:{angles:[3,1.8,0.6,-0.6,-1.8,-3]}`, which gives 6 distinct angles and a ±3° fan.
- fix: `set:{shotCount:6}` and drop `angles`. gapShot already uses `count = max(shotCount, angles.length)`, and `draw()` refills the bag (hero_flinttrail.js:181-183).
- desc: 速射 → 逐隙射.

### star.0190 star.lac_stone_bonus — OK (minor multiplayer note)
- spec: on the death of any gold or dream-dust stone while the holder is alive, drop 12 gold and 12 dust (star.0190.cs).
- ours: polls dead stones and pays 12 + 12 with `flat` (stars_more.js:204-214).
- note: `e.starStonePaid` is per entity, so only the first holder in co-op is paid. The poll uses `every()`, which stops permanently once the hero dies (stars_more_kit.js:177), so it does not resume after a co-op revive. Use a per-hero `WeakSet` instead of the entity flag if this matters.

### star.0191 star.lac_boss_bounty — BEHAVIOR
- spec: OnKillOrAssist with `victim.IsAnyBoss()` gives +75 gold. IsAnyBoss = BossMonster OR monster.type Boss OR MiniBoss, so minibosses count (star.0191.cs; base pack Extensions IsAnyBoss).
- ours: `starBossReward` onKill only when `t.boss` (stars_more.js:288). Minibosses (`e.miniBoss`, enemies/common.js:42) do not count, and neither do assists.
- fix: add a param `anyBoss: true` to this star. In starBossReward: `if (!(t.boss || (p.anyBoss && t.miniBoss))) return;`. Gating keeps other starBossReward stars unchanged. Desc: "每擊敗一個首領或小頭目，另得 {s.values} 金幣。"

### star.0192 star.lac_shop_discount — VALUE (only when combined)
- spec: `buyPriceMultiplier *= (1 − 0.25)`, multiplicative (star.0192 rules).
- ours: `shopPriceMultiplier` adds: `k = 1 − discount + markup` (star_effects.js:88). Alone this gives 0.75 (OK). Combined with 0193 (both are Lacerta I stars), spec gives 0.75×1.3 = 0.975 and ours gives 1.05.
- fix (shared): compute per star, `k = Π(1−shopDiscount_i) × Π(1+shopMarkup_i)`, iterating `run.stars` instead of summing with `starValue`. Keep the other additive terms (zone, element, intimidate) as they are unless their own audits say otherwise.

### star.0193 star.lac_shop_more — OK (multiplicative caveat as 0192)
- spec: price ×1.3; `shopAddedItems++`, which the merchant doubles into +1 memory and +1 essence (PropEnt_Merchant_Jonas.cs:128).
- ours: shopMarkup 0.3; shopExtraItems 2 → `floor(2/2)` = +1 each (run.js:619).

### star.0194 star.lac_dodge_charges — OK
cooldownOffset +0.5 and charge +1 → `dodgeCooldown +0.5`, `dodgeCharges +1` (stars_more_kit.js:114-121). ignoreReceiveCooldownReductionFlag is not modelled; its effect is unclear.

### star.0195 star.lac_dodge_speed — OK
On Movement use, Speed 30 for 1.5 s, destroying the previous one → `on:{event:"dodge", moveSpeed pct 30, duration 1.5}`, maxStacks 1 refresh (stars_more.js:97-110).

---

## Mist (hero.verdedge)

### star.0196 star.mist_lunge_chain — BEHAVIOR | TEXT
- spec (star.0196.cs, aux_0006, MIST_LUNGE_PARRY.md):
  - Cooldown +1.5. A Movement-slot use opens a window `now + 3` (strictly before the deadline).
  - The window is consumed when a lunge instance is prepared (cast), whether or not it hits.
  - On that lunge's first damage event, collect up to 3 living harmful targets within radius 4 of the victim, sorted by distance (the victim is included). If fewer than 3, pad with the first; if none, do nothing.
  - Stabs run in order. Each deals `PureDamage(0.35 × originDamage.amount)` (true damage) with an Others attack effect at strength 1.
  - Interval 0.15 s (aux data `stabInterval` 0.15; the .cs initializer 0.12 is not the value), first stab immediately.
  - A dead target is replaced by the nearest living enemy within 4 of the last stab position, and later references to it are replaced too; if none is found, skip.
  - The UI fill shows the remaining window.
- ours `afterDodgeMulti` (stars_more_skill.js:148-153):
  - window measured from dodge start and checked at hit time (a lunge cast at 2.9 s that hits at 3.1 s fails), and only consumed when a hit happens;
  - all 3 stabs hit the same target t;
  - damage `amount × 0.35` with `type: hit.type` (physical, so armor is applied a second time) — should be `type:"true"`;
  - 0.08 s spacing starting at 0.08;
  - no retargeting; no window indicator.
- fix:
  1. In `lunge.use`, if `skill.params.star?.chain` and `world.tick < (hero.starChainUntil ?? -1)`, set `skill.state.chainArmed = true` and `hero.starChainUntil = -1`.
  2. Set `hero.starChainUntil = tick + ticks(3)` from an onDodge hook in the star handler.
  3. In `thrust`, on the first victim damaged while chainArmed, clear it, then build the target list as spec and schedule stabs at 0, 0.15, 0.30 s: `dealDamage({source:h, target, base: r.amount*0.35, type:"true", proc:1, tags:{effect:1, starExtra:true}})`, with the retarget rule.
  4. Express this as a new onHit type `phantomStabs` or a lunge flag, rather than reusing afterDodgeMulti (other stars may use it).
- desc: "躍刺冷卻 +{p.cdAdd} 秒。迴避後 {p.window} 秒內施放的躍刺，第一次命中時會再刺目標附近最多 {s.values} 個敵人（不足時重複刺第一個），每刺造成該次傷害 {pct.ratio} 的純傷害並觸發攻擊效果。"

### star.0197 star.mist_camilla_gift — OK
- spec: create essence_0047 at quality 300, sellGoldOverride 150, +300 per new world; breaks when an enemy hit drops HP to ≤ 50% (star.0197.cs; essence threshold 0.5).
- ours: startGem quality 300, sellGold 150, sellPerWorld 300 (star_effects.js:149-167, gem_effects.js:156); elGift breaks at `(hp−amount)/maxHp <= 0.5` (essences_epic_legendary.js:602-612).
- Slotting the gem instead of dropping it at the feet is a documented project design.

### star.0198 star.mist_potion_shield — BEHAVIOR | TEXT
- spec: on every heal tick from the health potion, `(amount + discardedAmount) × 1.5` is added to a single persistent shield status aux_0016 (`DoShield(0)`, no timer, `[SaveActor]`, so it carries over rooms and saves) (star.0198.cs:20-36).
- ours: polls regenTicks, sums the nominal amounts (includes overheal; OK) and calls `addShield(total×1.5, 6)`, a separate 6 s shield each time (stars_more.js:330-339, marked as an assumption).
- fix: keep one keyed shield `{key:"starPotionShield", amount, until: Infinity}` on `hero.shields` and add to it (pattern in essences_common_rare_kit.js:75). Carry the remaining amount across rooms through the existing hero-carryover path; I did not verify which path persists hero shields between rooms, so that part is unsure. Desc: drop "（6 秒）" and say the shield lasts until broken.

### star.0199 star.mist_attack_damage — OK
AD +12.

### star.0200 star.mist_dash_edge — BEHAVIOR
- spec: on `ClientEvent_OnTeleport` or `OnDisplacementStarted` with isFriendly, +11 AD and +20% crit for 2.5 s, restarting the timer (star.0200.cs:43-67).
- ours: `on:{event:"displace", ...}` with refresh (stars_more.js:113). Values match.
- diff: Mist's own displacement skills never call `hooks.onDisplace`. `lunge.js` (friendly DispByDestination in spec) and `fleche.js` (DispByTarget/DispByDestination, isFriendly) have no onDisplace call. Only the dodge (dodge_dash.js:45) triggers.
- fix: add `for (const fn of hero.hooks.onDisplace) fn(world, hero, {kind:"dash", friendly:true});` in `lunge.use` after the action is set, and in `fleche.startDash` (and in the teleport branch of 0205 when added).

### star.0201 star.mist_boss_high_hp — BEHAVIOR | VALUE (threshold edge)
- spec: `target.IsAnyBoss() && !(normalizedHealth < 0.9)`, i.e. HP ≥ 0.9, then amp +0.35, deduped per damage (star.0201 rules). Minibosses count.
- ours: hitAmp `{boss:true, selfHpAbove:0.9}`: only `t.boss`, and strictly `> 0.9` (stars_more.js:41,44).
- fix: add hitCondition keys `anyBoss` (`t.boss || t.miniBoss`) and `selfHpAtLeast` (`>=`). Use `hitAmp:{amp:"values", anyBoss:true, selfHpAtLeast:"threshold"}`. Leave the existing `boss`/`selfHpAbove` keys untouched for other stars. Desc: "生命不低於 90% 時，對首領與小頭目的傷害 +{spct.values}。"

### star.0202 star.mist_hunter_bane — BEHAVIOR | TEXT
- spec: amp +0.3 when `target is Monster { isHunter: true }` (star.0202 rules).
- ours: `c.hunter` checks `world.encounter?.hunted`, so every enemy in a hunted room counts (stars_more.js:43). Hunter monsters are now flagged individually: `e.hunter = true` (hunted.js:26), also for ambush hunters outside hunted rooms.
- fix: change the `hunter` condition to `target.hunter`. Other stars using `hunter` should get the same fix; `bossOrHunter` (line 42) has the same problem and belongs to another group's range. Desc: "對獵人（帶獵人增益的敵人）的傷害 +{spct.values}。"

### star.0203 star.mist_scaling_ad — VALUE
- spec: +5 AD per threshold reached among levels 5, 10, 15, 20, capped at 4 steps (+20) (star.0203.cs:29-50).
- ours: `starScalingStat` gives `v × floor(level/5)` with no cap (stars.js:40). MAX_LEVEL is 30 (progression.js:22), so ours gives +25 at level 25 and +30 at level 30.
- fix: data `maxSteps: 4`. Handler: `v * Math.min(def.params.maxSteps ?? Infinity, Math.floor(lvl/5))`, and mirror it in `starMaxHp` (stars.js:138) for consistency. Desc: "等級達到 5／10／15／20 時，攻擊力各 +{s.values}。"

### star.0204 star.mist_fleche_quick — OK
charges −2 (3→1) and cooldown −6 (12→6) → `charges:-2`, `cooldown:-6` (stars_more_skill.js:43,47-52).

### star.0205 star.mist_fleche_light — MISSING | TEXT
- spec (ref_00896.cs:142,153,193-210; FLECHE_SYSTEM.md:28):
  - damage element is Light;
  - the far-target windup is halved (0.2 → 0.1 s);
  - instead of the chase displacement, a 0.02 s Everything-channel, then a teleport to `target + normalize(caster−target) × (goalDist + both outer radii)` (closest valid point), then Finish. A Teleport event fires.
- ours: only `element:"light"` → `skill.convertElement`; still chases at speed 50 and keeps the 0.2 s windup.
- fix: add a flag `lightning: true`. In `fleche.use`, use `windup = far ? ticks(p.windupIfFar * (p.star?.lightning ? 0.5 : 1)) : 0`. In `startDash`/`step`, when lightning, after 1 tick (0.02 s) set the hero position to the spec point (validate with room grid `reachableSpot`), fire onDisplace with kind teleport (feeds 0200), then run the hit/finish code path immediately.
- desc: "斷風進的傷害轉為光屬性，並改為瞬間移動到目標身旁（遠距起手減半）。"

### star.0206 star.mist_fleche_burst — BEHAVIOR | VALUE | TEXT
- spec (ref_00896.cs:158-159, 278-312; FLECHE_SYSTEM.md:6,41-43):
  - Trigger condition: explode if caster→target distance at cast > 0.75 × 9 = 6.75, or the distance from start position to the hit position > 6.75.
  - When it triggers, the main hit gets the IsCrit attribute and amp +0.8 (×1.8).
  - Then every other harmful target within radius 4.5 of the target position takes a fresh 1.4 AD hit with the same crit flag and ×1.8. The main target is not hit again.
  - At shorter range there is no amp and no explosion.
- ours: onHit `echo` with ratio 0.8 of the dealt amount, radius 2.5, physical, 0.05 s delay, primary included, on every fleche hit regardless of range (line 59; echoDamage).
- fix: drop the onHit and add a flag `explodeIfMaxRange: "values"`.
  - In `fleche.use`, record `skill.state.startX/Y` and `force = dist(hero,target) > p.range*0.75`.
  - At the hit in `step`, `force ||= dist(start, target) > p.range*0.75`.
  - If force: `skillDamage(..., {...p.dmg.strike, critFlag:true, amp:0.8})`, then for each other enemy within 4.5 + e.r of the target, the same call.
  - Check that `skillDamage` accepts `amp`/`critFlag` the way `strike`'s `each` does; I did not verify this.
- desc: "斷風進從 {6.75} 格外命中時必定暴擊、傷害 +{spct.values}，並在目標處爆炸，對周圍 4.5 格內其他敵人造成同樣的傷害。"

### star.0207 star.mist_lunge_mastery — OK, TEXT
- spec: `reducedCooldownByMeister *= 2` (the lunge cooldown cut used by both passives) and lunge direct damage ×0.5, deduped (star.0207.cs).
- ours: `identityScale:{lungeCooldownCut:1}` (both Mist identities have lungeCooldownCut 0.5, skills.js:60,66; read in passives.js:50,94) and dmgAmp −0.5. Equivalent.
- desc: 突刺 → 躍刺; "角色被動（守鋒）" → "角色被動（守鋒／先鋒權）".

### star.0208 star.mist_lunge_reach — BEHAVIOR | TEXT
- spec: only configs[0] click range ×1.33; dash speed still 25; the thrust rectangle is unchanged (MIST_LUNGE_PARRY.md star.0208).
- ours: `scale:{maxDistance, thrustLength}`, which also lengthens the stab hitbox from 4.5 to 6.0.
- fix: `scale:{maxDistance:"values"}`. Desc: "躍刺的施放距離 +{spct.values}。"

### star.0209 star.mist_lunge_single — BEHAVIOR | MISSING | TEXT
- spec: cooldown −1.5. `singleTargetOnly`: aim scoring still uses all candidates, but only the first sorted victim is processed. Direct damage amp +1. The same processor knocks the target back 1.25 from the hero position over 0.25 s (MIST_LUNGE_PARRY.md star.0209).
- ours: cooldown −1.5, dmgAmp +1, and `singleTarget` gives a −0.99 amp on other targets (stars_more_skill.js:75-81). Those targets are still hit for 1% and still trigger on-hit, attack-effect and proc hooks. There is no knockback.
- fix: replace `singleTarget:true` with `flags:{singleTargetOnly:true}`. In `lunge.thrust`, after sorting: `const hits = p.star?.singleTargetOnly ? victims.slice(0,1) : victims;`. When the flag is set, add `knockback:{dist:1.25, time:0.25, dir: angleTo(hero, target)}` to the `skillDamage` options.
- desc: "躍刺只刺第一個目標並擊退它，但冷卻 −{p.cdCut} 秒、傷害 +{spct.values}。"

### star.0210 star.mist_parry_all — OK, TEXT
cooldownOffset +1.5 and allowAnyDirection → cooldown +1.5, `arcDeg:360` (halfArc π, combat.js:75). The unblockable exception is kept. Desc: 格擋 → 迎刃.

### star.0211 star.mist_parry_perfect — OK, TEXT
cooldown −4 and guard duration ×0.6 → `cooldown:-4`, `scale:{guardTime:-0.4}`. invulnerableAfter unchanged. Desc: 格擋 → 迎刃.

### star.0212 star.mist_parry_shield — BEHAVIOR | TEXT
- spec, when the Parry_End status is created (a real counter only; element-status damage does not create it, see riposte flow) (star.0212.cs):
  - if `blockedDamage > 1`: shield = blocked × 2.5, decaying over `4 + 0.5×(skillLevel−1)` s. If this star's shield already exists, add to it and reset its timer.
  - always: a forced basic-attack crit effect lasting 10 s ("ParryCrit"; if present, the existing one is reused), consumed when used.
- ours `parryBonus` (stars_more_skill.js:217-228):
  - `first = !g.succeeded` is computed before calling `orig`. `orig` returns early for DoT hits without setting `succeeded` (riposte.js:47-48), so a DoT block grants the crit and shield although no counter happened.
  - No `>1` gate.
  - The shield is a flat shield for the duration, not decaying (the addShield engine has no decay), and a new shield each time instead of merging.
  - `forcedCrits` never expires.
  - Shield base is `hit.base` (raw pre-armor base); whether spec `blockedDamage` is the pre- or post-mitigation amount is unsure.
- fix:
  - Compute `first` after `orig`: `const before = g.succeeded; orig(...); if (before || !g.succeeded) return;`.
  - Gate `if (blocked > 1)`.
  - Use a keyed shield `{key:"starParryShield"}` that merges and resets `until`.
  - Add `decayFrom/decayTicks` to the shield and let the shield tick reduce `amount` linearly. This needs a small hook in combat.js or the world step; alternatively accept the approximation and document it.
  - Store `hh.starParryCritUntil = tick + ticks(10)` and have the forcedCrits consumer ignore the crit after expiry.
- desc: 格擋 → 迎刃; mention the shield decays.

### star.0213 star.mist_resolve_blast — OK, TEXT
duration ×0.7 and opening AP +200% (4→12) → `scale:{duration:-0.3}`, `dmgScale:{opening:2}` (ap ×3 = 12). Desc: 不屈意志 → 凜決.

### star.0214 star.mist_resolve_mend — BEHAVIOR (minor), TEXT
- spec: when the status is created, total = 35% of current missing HP, delivered as a 6-tick HoT at 0.1 s intervals, first tick immediately (MIST_DETERMINATION star.0214).
- ours: instant `heal(missing×0.35)` on cast (castEffect healMissing). The total is the same.
- fix (optional): new castEffect type `healMissingHot {ratio, ticks:6, interval:0.1}` that computes the total once and schedules 6 heals of total/6 at 0, 0.1 … 0.5 s. Desc: 不屈意志 → 凜決.

### star.0215 star.mist_resolve_common — BEHAVIOR | TEXT
- spec: type Normal, base cooldown 14. Initial duration and sub-explosion damage ×(1−0.66). It also disables (MIST_DETERMINATION star.0215; star.0215 rules):
  - the opening explosion (`skipExplosion`);
  - invulnerability (`invulnerableDuration = 0`);
  - uncollidable;
  - the speed effect;
  - the two opening channels.
- ours: setCooldown 14, `skillType:"normal"`, duration ×0.34, echo ×0.34 (all OK). But:
  - `dmgScale opening:-1` only zeroes the AP, so `resolve.use` still schedules the opening `strike` at 0 damage (hitstop, on-hit hooks, fx) (resolve.js:75-78);
  - the 0.63 s invulnerability (line 68), the +150% opening speed (line 70) and the 0.5 s cast action (line 71) all remain.
- fix: data `set:{invulnerable:0, openingSpeed:0, channel:0}` and `flags:{skipOpening:true}`; in resolve.use, wrap the opening schedule in `if (!p.star?.skipOpening)`. Desc: 不屈意志 → 凜決; the text is otherwise fine.

### star.0216 star.mist_cat_friend — BEHAVIOR (project design to confirm)
- spec: +1200 gold and +1200 dust each time a Shrine_LoopCat is successfully used (star.0216.cs). The cat is single-use and destroyed after petting (Shrine_LoopCat.cs:48-58). It spawns only from Forest_LoopCat_Spawner: loopIndex ≥ 1, not on revisit, 50% chance.
- ours: a cat next to every merchant; `cat.used` is reset on every visit (run.js:150-156). Revisiting a merchant gives another 1200/1200, so it is farmable. This was Claude's own decision (PROGRESS "收尾決策" 2026-11-27), not user-confirmed.
- fix (minimum): do not reset `used` on revisit (create the cat only on first visit), so it is one pet per merchant node. Spec-exact would also need the loop ≥ 1 and 50% spawn rule. Ask the user before changing. Update the desc if changed.

### star.0217 star.mist_start_gold — OK (multiplicative caveat as 0192)
+240 gold at start and buy price ×1.1 → startGold 240, shopMarkup 0.1 (star_effects.js:31,88).

### star.0218 star.mist_dodge_extra — OK
Taken damage amp +0.05 from enemy or neutral sources, plus 1 dodge charge → `taken 0.05` (applied only when `hit.source.team === "enemy"`, stars_more_kit.js:167) and `dodgeCharges +1`. Neutral sources are ignored; negligible.

### star.0219 star.mist_armor_fragile — OK (minor)
- spec: armor +45. Any damage taken sets the boost to 0 for 8 s, and the timer restarts on each hit (star.0219.cs; disableDuration 8 from maxValues, not the .cs initializer 3).
- ours: `while calm(8)` (no damage taken for 8 s, via hurtTick set on all hero damage, combat.js:173), polled every 0.25 s. So the armor drops up to 0.25 s late, meaning the hit right after a hit can still be armored.
- fix (optional): drop the bonus synchronously in an `incomingMods`/onHurt hook instead of polling.

### star.0220 star.mist_dodge_quick — OK
Charges −1 and cooldown −2 → `dodgeCharges -1`, `dodgeCooldown -2` (3.25 → 1.25).

### star.0221 star.mist_swift — VALUE (minor)
- spec: `movementSpeedPercentage = 12`, or `12 × 1.5 = 18` when HP > 0.9 (strict), as one additive percentage (star.0221.cs:23-31).
- ours: pct 12, plus a `while` pct 6. `statDelta` pct multiplies the current stat (stars_more_kit.js:45), so the total is 1.12 × 1.06 = +18.72% (it also compounds with other pct buffs).
- fix: give mods a `pctBase` option that uses the base move speed, or compute bonus = `values×0.5` of the base. A general starMods question; low priority.

---

## Counts
Some stars carry several tags.

| Tag | Count |
|---|---|
| OK (no fix needed, text aside) | 22: 0173, 0174, 0175, 0176, 0180, 0182, 0187, 0190, 0193, 0194, 0195, 0197, 0199, 0204, 0207, 0210, 0211, 0213, 0217, 0218, 0219, 0220 |
| VALUE | 0181, 0184, 0186, 0188, 0192 (combined only), 0201, 0203, 0206, 0221 |
| BEHAVIOR | 0178, 0179, 0181, 0185, 0189, 0191, 0196, 0198, 0200, 0201, 0202, 0206, 0208, 0209, 0212, 0214, 0215, 0216 |
| MISSING | 0178, 0183, 0205, 0209 |
| TEXT (wrong skill name or wrong description) | 0177, 0178, 0180, 0181, 0182, 0183, 0186, 0187, 0188, 0189, 0191, 0196, 0198, 0201, 0202, 0203, 0205, 0206, 0207, 0208, 0209, 0210, 0211, 0212, 0213, 0214, 0215 |
