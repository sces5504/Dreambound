# Star audit — generic stars star.0001–star.0063

Spec = supplement `data/stars.json` maxValues + `contracts/star.####.md` + `reference/star.####.cs` (paths relative to the supplement folder).
Ours = `src/content/stars.js` / `src/content/batches/stars_more.js` (data, all `values` last element match maxValues unless noted), handlers in `src/sim/stars.js` (BASE), `src/sim/batches/stars_more.js` (MORE), `stars_more_kit.js` (KIT), run layer `src/run/star_effects.js`, `src/run/run.js`.

Shared facts used below (spec engine, `game_spec_pack/behavior/csharp/EntityStatus.cs:1253-1300`):
- bonus stats: `stat = (base + Σflat) × (1 + Σpct/100)`; `attackSpeedMultiplier += Σpct/100` (additive); `critAmp += Σflat` (additive), crit dmg = ×2 × (1+critAmp) (`Actor.cs:1090-1104`).
- scaling-per-level stats always use `(level − 1)`.
- `EntityEvent_OnAttackHit` fires only from `Actor.DoBasicAttackHit` (basic attacks, main and sub targets), `strength` = that basic hit's damage multiplier (`MeleeAttackInstance.cs:156/164`, `AttackProjectile.cs:66`). Skill hits never fire it.
- Our hero is rebuilt on every room entry and on every loadout change (`session.js refreshHero` → `rebuildHero`), so closure state in a star handler (used flags, cooldowns, decay counters) resets on both.
- Our crit: `combat.js:118` `amount *= stats.critMultiplier` (base 2); our "pct" stats in KIT (`statDelta`, `KIT:45`) are % of the value accumulated *so far* in createHero (stars are applied before room mods/essences, `hero.js:96-98`, in the player's star-list order), not of the final (base+flat).

---

### star.0001 star.ability_power — OK
+8 AP flat (`stars.js:69`, `BASE:26`). Matches.

### star.0002 star.attack_damage — OK
+8 AD flat. Matches.

### star.0003 star.attack_speed — OK
+10.5 pct points → `stats.attackSpeed += 0.105` (`BASE:31`), additive as spec.

### star.0004 star.boss_damage — BEHAVIOR TEXT
- spec: dealtDamageProcessor; enemy/neutral target with `target.IsAnyBoss()` → ×(1+0.16) (`reference/star.0004.cs`). `IsAnyBoss` = BossMonster OR Monster.type Boss OR **MiniBoss** (`game_spec_pack/behavior/csharp/EntityCheck.cs:21-35`).
- ours: `BASE:32` `t.boss ? {amp:v}` — `boss` is false on minibosses (`enemies/common.js:42` sets `boss: !!def.boss, miniBoss`).
- fix: `BASE:32` → `(t.boss || t.miniBoss) ? { amp: v } : null`. Text `locale.js:236` "對首領的傷害" → "對首領與小頭目的傷害 +{spct.values}".

### star.0005 star.crit_chance — OK
+0.13 crit chance flat.

### star.0006 star.crit_damage — OK (minor shared note)
- spec: `critAmpFlat += 0.24` (additive with other critAmp sources). ours `BASE:33` `critMultiplier *= 1.24` → 2×1.24 = same alone. With other crit-amp sources (KIT `critAmp:` mods `KIT:107-111`, essences `essences_epic_legendary.js:143`) ours compounds multiplicatively instead of summing. Low priority shared-system issue; fix would be a `critAmp` sum field and `critMultiplier = 2*(1+critAmp)` in combat.js.

### star.0007 star.crit_decay — BEHAVIOR TEXT
- spec: +0.45 crit. On each damage taken whose `actor.firstEntity` is enemy/neutral and actor is **not the burn status (ref_00849)**, if ≥0.55 s since last counted hit: decay count +1 (clamp 0..45), crit = 0.45 − count×0.01. Count is **SaveVar → permanent for the run** (`reference/star.0007.cs`, contract rules).
- ours: `MORE:239-250` — closure `bonus` resets every room and every loadout rebuild; excludes **all** DoTs (`hit.tags.dot`), spec excludes only burn. Text (`stars_more.js:57`) says "同一個房間內累計，換房間重算".
- fix: persist the decay count in the run: keep it on the run.stars entry (like `entry.stacks`, passed to the handler as `ctx.stacks`, see `stars.js:106`) — handler starts at `bonus = max(0, v − stacks*0.01)`; on each counted hit write `world.flags.starCritDecay = (…)+1` and have `src/run/run_events.js` (world.flags → run) add it to the star entry's `stacks` (also on room clear / commit). Exclude only `hit.tags?.skill === "burn"` instead of all dots. Text → "暴擊率 +{spct.values}。受到敵人傷害時，這個加成永久減少 {pct.decay}（燃燒不算；同一下 0.55 秒內只算一次）。"

### star.0008 star.all_elemental — BEHAVIOR TEXT
- spec: only when target has **all four** at once (fireStack>0, hasCold, darkStack>0, lightStack>0) → **all** damage ×1.24 and set IsCrit (`reference/star.0008.cs`, contract).
- ours: `stars.js:74` `starElementAmp` element "any" → every elemental hit +24% on any target (`BASE:34`).
- fix: change data to `behavior: "starMods"`, `params: { values:[…], hitAmp: { amp: "values", allElements: true } }` (the `allElements` condition already exists, `MORE:48`, checks `el_fire/el_cold/el_light/el_dark`); also return `critFlag: true` for this star (extend `starMods` hitAmp at `MORE:80-83` with an optional `c.critFlag` → `{ amp, critFlag: true }`). Text `locale.js:239` → "對同時帶有火焰、寒冷、光、暗四種元素的敵人，造成的所有傷害 +{spct.values}（視為暴擊）。"

### star.0009 star.dark_amp — OK
+0.03 per dark stack added to the 0.05/stack (`BASE:35`, consumed `combat.js:105-108`) = spec `Se_Elm_Dark` `stack×(0.05+darkEffectAmp)`. ≥3 stacks crit already. Text shows 3% per stack (spec summary's "0.03%" is a spec typo).

### star.0010 star.fire_amp — BEHAVIOR TEXT
- spec: `fireEffectAmpFlat += 0.45` → only the **burn DoT** the hero applies: `Se_Elm_Fire.DoFireDamage` `ApplyAmplification(ampAmount)` where ampAmount = applier's fireEffectAmp (`game_spec_pack/.../Actor.cs:1369-1390`, `Se_Elm_Fire.cs:85-100`). Direct fire hits are not amplified.
- ours: `stars.js:75` `starElementAmp` element fire → every fire-element hit ×1.45; burn not affected. The burn hook already exists: `statuses.js:97` uses `source.fireAmp`.
- fix: handler → `hero.fireAmp = (hero.fireAmp ?? 0) + v` (e.g. new `starFireAmp` in BASE, or a `fireAmp` key in starStatFlat), drop the globalHitMod. Text `locale.js:240` → "你造成的燃燒傷害 +{spct.values}。"

### star.0011 star.light_amp — OK
Same as 0009 for light.

### star.0012 star.soul_bloom — VALUE TEXT
- spec: AD pct −35 (applies to base+all flat); AP flat = **(level−1)×2.5**, recomputed on level change.
- ours: `stars_more.js:20` mods `{pct:"-penalty"}` + `{perLevel:"values"}`; KIT `perLevel` = `v*lvl` (`KIT:62`) → +2.5 too much at every level (2.5 at level 1). The −35% is taken of AD accumulated so far (order-dependent; AD flats from stars later in the list, room mods, essences, chaos are not reduced).
- fix: KIT:62 and KIT:148 → `v * (lvl - 1)` (only users of KIT `perLevel` are 0012/0013/0018). For the pct: apply `pct` mods after all flats (e.g. collect pct mods during applyStars and apply after `applyEssences` in `hero.js:98`), or accept as minor. Text `stars_more.js:58` "每個英雄等級" → "每升一級法力 +{s.values}".

### star.0013 star.beast_form — VALUE TEXT
Same as 0012 (AP −40%, AD +(level−1)×2). Same fix; text "每升一級攻擊力 +{s.values}".

### star.0014 star.slow_strong — VALUE
- spec: `attackSpeedPercentage = −20` (additive into attackSpeedMultiplier) + AD +15.
- ours: `BASE:37` `stats.attackSpeed *= 0.8` (multiplicative, order-dependent: with 0003 gives 1.105×0.8=0.884 instead of 0.905).
- fix: `hero.stats.attackSpeed -= def.params.penalty / 100`.

### star.0015 star.rift_banner — BEHAVIOR TEXT
- spec: on each room load while traveling (re-arms only if not already armed), listens OnCastCompleteBeforePrepare; the **first SkillTrigger cast with skillType ≠ Movement** (Q/W/E/R/Identity; basic attack is not a SkillTrigger) consumes it even if it deals no damage, and **every damage of that cast instance** (no time limit) gets ×(1+1.5) and IsCrit (`reference/star.0015.cs:39-63`). Armed state is SaveVar (carries over rooms if unused).
- ours: `MORE:253-261` — the first **hit** tagged q/w/e/r arms a 1-second window; a non-damaging first cast doesn't consume it; no critFlag; identity casts excluded.
- fix: use `hero.hooks.onCast` (called from `skill_common.js:89-92` `castComplete(world, hero, skill)`): if not consumed and `skill.slot !== "movement" && skill.slot !== "basic"`, set `armedSlot = skill.slot`, `consumed = true`. In the globalHitMod return `{ amp: v, critFlag: true }` for hits with `hit.tags.slot === armedSlot` until that slot casts again (closest proxy for "that cast instance" since hits carry no cast id). Text `stars_more.js:60` → "每進入一個房間，第一個施放的記憶（迴避除外）那一次施放造成的傷害 +{spct.values}（視為暴擊）。"

### star.0016 star.scaling_ap — VALUE TEXT
- spec: count of thresholds level ≥5, ≥10, ≥15, ≥20 (**max 4**) × 3.5.
- ours: `BASE:40` `v*floor(lvl/5)`; MAX_LEVEL is 30 (`progression.js:22`) → levels 25/30 give a 5th/6th step.
- fix: `BASE:40` and `stars.js:138` (starMaxHp, same formula) → `v * Math.min(4, Math.floor(lvl / 5))`. Text `locale.js:246` → "在 5、10、15、20 級時，法力各 +{s.values}。"

### star.0017 star.scaling_ad — VALUE TEXT
Same as 0016 for AD. Text "在 5、10、15、20 級時，攻擊力各 +{s.values}。"

### star.0018 star.gathering_storm — VALUE TEXT
- spec: attackSpeedPercentage = −10 + 1.6×(level−1).
- ours: `stars_more.js:23` add −0.10 + KIT perLevel `0.016*lvl` → +1.6% too much.
- fix: the KIT `perLevel` → `(lvl−1)` change from 0012. Text `stars_more.js:61` "每個英雄等級" → "每升一級攻擊速度 +{s.values}%".

### star.0019 star.shield_breaker — BEHAVIOR TEXT
- spec: enemy/neutral target, no IgnoreShield attribute, target shield > 0.0001 → `ApplyDamageToShieldMultiplier(1.5)` (only the part that hits the shield is ×1.5; overflow to HP unchanged) and set IsCrit (`reference/star.0019.cs`).
- ours: `stars_more.js:24` hitAmp `{amp: 0.5, targetShielded}` → whole hit ×1.5 (incl. HP overflow), no critFlag, threshold shield > 0.5.
- fix: combat.js already supports a per-hit shield multiplier (`hit.shieldAmp`, `combat.js:131-142`). Add a mod return field: in the mod loop (`combat.js:97-104`) `if (r.shieldAmp) shieldMul *= r.shieldAmp;` and use `(hit.shieldAmp ?? 1) * shieldMul` at :134. Then data `hitAmp: { shieldAmp: 1.5 /*1+values*/, critFlag: true, targetShielded: true }` (new handling in `starMods` hitAmp, `MORE:80-83`). Text `stars_more.js:62` → "對護盾造成的傷害 +{spct.values}（視為暴擊）。"

### star.0020 star.temp_ap — OK
+20 AP while zoneIndex < 3 (`BASE:28`); zoneIndex keeps growing across loops (`run.zoneIndex`), so it never comes back. Matches `currentZoneIndex >= buffedZoneCount → destroy`.

### star.0021 star.temp_ad — OK
Same, AD.

### star.0022 star.ultimate_charge — OK
Charge ×(1+0.4) (`ultimate_charge.js:106`) ≡ spec cooldownMultiplier 1/(1+0.4).

### star.0023 star.dismantle_reroll — OK (minor)
3 per zone, reset on new run and each zone (`star_effects.js:43,194-197`), same rarity, excludes original id, skips hero skills, empty pool doesn't consume, replacement flagged `noReroll` (= dontTrigger), placed back where it was. Minor extra rule: ours also excludes ids the player already owns (`star_effects.js:208`), spec doesn't. Fine to keep.

### star.0024 star.chaos_extra — OK (TEXT minor)
- spec: on RoomRewards.DropChaosReward (miniboss death `RoomMonsters.cs:819`, ambush `Mon_Special_AmbushSpawner.cs:61`) and on CorruptedChaos AuraOfPain, roll ≤ 0.2 → one extra chaos.
- ours: miniboss (`run.js:454`) and ambush (`room_props.js:141`) both doubled ✓; hatred's own chaos not doubled ✓ (spec uses its local DropChaosReward). AuraOfPain mod is not in our game (only listed in `roommods_more.js:80`), nothing to hook.
- text `stars_more.js:72` says "（伏擊）" only → "得到混沌祭壇獎勵（小頭目、伏擊）時，有 {spct.values} 機率多一座。"

### star.0025 star.dismantle_bonus — OK
`round(base × (1+0.15))` (`star_effects.js:119,131`), matches dismantleDreamDustMultiplier.

### star.0026 star.reverse_thinking — OK (minor)
Gold = 30% of dust after other dismantle processors (`star_effects.js:131-134`); a reroll gives 0 dust → no gold, as spec. Minor: ours `Math.round`, spec `RandomRoundToInt` (random rounding of the fraction).

### star.0027 star.dust_on_kill — OK
builtIn kept (`stars.js:103`). 18% → +2 dust on enemy kill (`progression.js:67-70`). Minor: spec delays 0.7 s and uses `<=`; irrelevant (dust is written back at room clear).

### star.0028 star.ordered_chaos — OK
+1 choice on chaos and corrupted chaos (`room_props.js:171,180`), +25 gold to the user on pick (`room_props.js:196`).

### star.0029 star.first_boss_gem — BEHAVIOR TEXT
- spec: first BossMonster kill/assist → **3 Common essences, quality 10**, at the boss reward position, owner = player; then the star is gone (`contracts/star.0029.md`).
- ours: `stars_more.js:39` + `MORE:292` pushes 3 entries into `w.flags.miniBossDrops`, which `session.js:831-838` turns into `dropMiniBossReward` → **3 chaos vortices** (plus extra rolls for star.0024 doubleChaos, star.0031 miniboss gem, knowledge books, platinum). No essence is dropped at all. (The zoneIndex 0 restriction is equivalent to "first boss".)
- fix: don't use miniBossDrops. Add a run-layer hook when the boss of zoneIndex 0 dies (e.g. in `session.js` where `w.flags.bossDefeated` is handled, or in `star_effects.js` a new `starsOnFirstBoss(content, run, at)`), guarded by `run.firstBossGemDone`: for i<3 `dropItem(run, { ...rollEssence(content, run, rng, "common"), quality: 10 }, x+i, y)` using the loot rng (`run.rng.loot`). Text `stars_more.js:75` → "擊敗第一個首領時，額外掉落 {s.values} 顆品質 10 的普通精華。"

### star.0030 star.first_gem_upgrade — BEHAVIOR TEXT
- spec: on the hero's **first gem equip** (OnGemEquip; gems implementing IIgnoreFirstGemUpgrade don't consume), 0.5 s later that gem's quality +130 (`reference/star.0030.cs`, ref_00851 `gem.quality += upgradeAmount`).
- ours: `run.js:717-719` in **pickUp** (ground → hand / merge). Gems that reach a socket without a ground pickup (shop buy, start gems, dejavu) never trigger; a gem picked up and then dismantled/sold consumes it.
- fix: move to the equip point: `star_effects.js:223 starsOnGemEquip` (called `run.js:750` when a gem is put in a socket) — add `if (firstBonus>0 && !run.firstGemDone && !def.params.ignoreFirstUpgrade) { run.firstGemDone = true; gem.quality += firstBonus; }`; remove it from pickUp. Also cover the merge-into-existing path if that counts as equip in our UI. Text `locale.js:268` "撿到的第一顆精華" → "第一顆裝上的精華品質 +{s.values}。"

### star.0031 star.gem_on_miniboss — OK
100% → random essence on miniboss drop (`run.js:458-462`).

### star.0032 star.pickpocket — BEHAVIOR TEXT
- spec: `EntityEvent_OnAttackHit` (basic attack hits only, main+sub), crit, victim not damage-immune; once per victim per holder (victim persistentData); gold `RandomRoundToInt(1.3)` dropped at victim (`reference/star.0032.cs`).
- ours: `MORE:279-282` hooks `onCrit` → any crit incl. skill crits and crit flags (e.g. ≥3 light/dark stacks); fractional accumulation (EV equal, fine); `seen` Set resets on loadout rebuild.
- fix: `if (t.team !== "enemy" || !hit.tags?.basic || seen.has(t.id)) return;` (onCrit passes `hit` as 4th arg). Optionally store the flag on the target (`t.starPickpocket = true`) instead of a closure Set so rebuilds don't reset it. Text `stars_more.js:76` → "每個敵人第一次被你的普攻暴擊時，得到 {s.values} 金幣（小數累積）。"

### star.0033 star.glass_pocket — BEHAVIOR TEXT
- spec: kill gold ×(1+0.45 additive multiplier). On any damage taken whose actor's firstEntity is enemy/neutral, ≥1.5 s since last loss: lose `RoundToInt(player.gold × 0.02)` of the **player's total gold** (min 1 if gold>0) (`contracts/star.0033.md`).
- ours: `MORE:264-276` kill bonus OK; loss = `ceil(2% × this room's goldGained)` subtracted from room earnings (`MORE:271-273`), so it can never touch banked gold.
- fix: compute from run gold, which the sim can read as `w.loot.gold` (set `session.js:313`) plus this room's pending `w.stats.goldGained`; `lose = total>0 ? Math.max(1, Math.round(total*0.02)) : 0`; take it first from `w.stats.goldGained`, the rest via `w.flags.runGold -= rest` (session applies runGold every tick, `session.js:798`; verify negative values are OK and that w.loot.gold is refreshed after). Text `stars_more.js:77` → "…受到敵人傷害時失去持有金幣的 {pct.lossRatio}（至少 1；每 {p.lossCooldown} 秒最多一次）。"

### star.0034 star.hoarding — OK
+10% of the kill's gold (`MORE:265`, fractional accumulate) ≡ monsterKillGoldMultiplier +0.1.

### star.0035 star.maw_polish — OK
Price ×0.5 (`room_props.js:416`, HUD `hud.js:215` uses the same), reset to level 1 / quality 10 instead of destroying (`room_props.js:440`).

### star.0036 star.monster_charm — OK
100% → +2 goods (1 memory + 1 essence) (`star_effects.js:102-108`, `run.js:619`).

### star.0037 star.more_shrine_items — BEHAVIOR (design decision)
- spec: Retrospection / Enlightenment shrines (choose-one shrines) get **+1 choice** per player (100%) (`contracts/star.0037.md`). The player still takes one item.
- ours: `run.js:358-360` our shrines have no choice UI; 100% → drops a **second item** (player keeps both) — stronger than spec. Also the extra roll ignores `shrine.high` (high-quality shrine's extra item is rolled as normal quality).
- fix: needs a user decision (no choice UI exists). Minimal fix now: roll the extra with the same `!!shrine.high` / rarity as the main roll (`rollSkill(content, run, rng, !!shrine.high)` / `rollEssence(..., shrine.high ? "rare" : "common")`). Text OK for current behavior.

### star.0038 star.haggler — OK
Shop price −18% (`star_effects.js:88`). Minor: ours sums discounts with other price stars (spec multiplies buyPriceMultiplier); identical when only this star.

### star.0039 star.refresh_token — OK
+3 on run start and each zone, only up to 3, never removes excess (`star_effects.js:45-46` ≡ spec `if (<max) min(max, p+3)`).

### star.0040 star.start_gold — OK
+110 gold at run start (`star_effects.js:31`).

### star.0041 star.start_skill — BEHAVIOR TEXT
- spec: at run start, pick a random skill rarity (LootManager.SelectSkillRarity) and a random skill, create it **as a ground item at level 4** 2.5 units from the hero toward the rift; then the star is gone (`reference/star.0041.cs`). Starting loadout skills are unchanged.
- ours: `run.js:92-94` sets the starting Q and R skills to level 4; no extra memory.
- fix: in `newRun` keep `level: 1` for q/r; after setup, if `starValue(...,"startSkillLevel") > 0`, roll with the loot rng `rollSkill(content, run, rng)` (generic slot "any" pool, random rarity), set `level = 4`, and `dropItem(run, item, startX, startY)` at the start node (or `run.held` if no ground position is available before the first room — pick whichever the start room supports). Text `locale.js:263` → "開局時得到一個等級 {s.values} 的隨機記憶。"

### star.0042 star.armor — OK
+11 armor.

### star.0043 star.armor_on_travel — OK
+4 per zone reached incl. the first (`stars_more.js:26`, KIT `zoneMult` each = zoneIndex+1), zoneIndex not reset by loops.

### star.0044 star.chill_guard — OK
Damage from a source that has cold ×0.75 (`stars_more.js:27`, `MORE:84-92`).

### star.0045 star.dodge_cooldown — OK
Movement `rechargeTime ×0.78` (`BASE:57`).

### star.0046 star.dodge_low_health — BEHAVIOR
- spec: separate SkillBonus on the movement skill; every 0.33 s: HP ratio **< 0.5** → cooldownMultiplier 0.68, else 1; stacks multiplicatively with other movement CDR (0045 etc.).
- ours: `BASE:58-59` captures `base = mv.params.rechargeTime` **at apply time** and `lowHealthDodge()` returns `base` or `base*0.68`; dodge_dash/startDodge use it **instead of** `p.rechargeTime` (`dodge_dash.js:32`, `heroes_more_b_util.js:154`). Any recharge change applied after this star (star.0045 if listed later, KIT `dodgeCooldown`/`dodgeCooldownRatio` mods, essences) is silently discarded. `heroes_more_b_extra.js:58-59` (another movement skill) ignores lowHealthDodge entirely.
- fix: `hero.lowHealthDodge = () => mv.params.rechargeTime * (hpRatio(hero) < thr ? 1 - v : 1)` (read live params); also use it in `heroes_more_b_extra.js:58-59`.

### star.0047 star.element_resist — BEHAVIOR
- spec: on status added — cold/light/dark: that status's `decayTime *= 0.45` (persists for the instance, so refreshes also decay faster); burn: burn damage ×0.45 (`contracts/star.0047.md`).
- ours: `MORE:388-398` polls every 0.1 s and shortens `until` once per status object (`seen` WeakSet). `applyElement` reuses the same object and resets `cur.until` to full duration on every re-application (`statuses.js:53-60`) → after the first refresh the reduction is gone. Burn part OK.
- fix: add a hook in `statuses.js applyElement` (line 54): `const k = element !== "fire" ? (target.elementDecayMult ?? 1) : 1;` multiply the decay by `k`; handler sets `hero.elementDecayMult = (hero.elementDecayMult ?? 1) * (1 - v)` and drops the polling.

### star.0048 star.fatal_protection — BEHAVIOR TEXT
- spec: **once per run** (aux status ref_00852 stack 1, SaveActor; star destroys itself). On death: HP set to **25% max HP**, 2.5 s invulnerable (ref_00867), cancels displacement/channel, and since `doKnockbackAndStun = 1`: enemies in range get **stun 3 s** and knockback 1.5 (duration 0.5) from the hero (`reference/ref_00852.cs`, `ref_00867.cs`; values `data/dependency_parameters.json` ref_00867: dazeDuration 0, stunDuration 3.0, knockback.distance 1.5). Range collider is not resolved in the pack (`range: {}`) — unknown radius.
- ours: `BASE:63-73` `used` closure → once per room **and again after every loadout change** (rebuild); HP left at 1 (`combat.js:149`); no stun/knockback.
- fix: store `run.fatalProtectionUsed` (world.flags → run via `run_events.js`, read through setup so a rebuilt hero still knows); on trigger set `h.hp = Math.round(h.maxHp*0.25)` (combat.js:149 currently forces 1 → let onFatal set hp and skip the `=1` when it did), `invulnUntil = tick + ticks(2.5)`, `applyStatus(stun, 3)` + knockback 1.5 to enemies within a radius (radius not in pack — mark 假設 in code, e.g. reuse whatever husk_fatal / similar uses). Text `locale.js:259` → "受到致命傷時，改為保留 25% 生命並無敵 {s.values} 秒，周圍敵人暈眩 3 秒並被擊退（每局一次）。"

### star.0049 star.guidance_discount — OK
Cost ×(1−1)=0 (`star_effects.js:139`).

### star.0050 star.heal_on_attack — VALUE (minor)
- spec: OnAttackHit (basic main+sub only), victim not damage-immune: heal = maxHP × 0.007 × **strength** (the basic hit's damage multiplier; sub-targets < 1), crit ×(1+1.5) (`reference/star.0050.cs`).
- ours: `BASE:52-54` on any `hit.tags.basic` hit, full 0.7% regardless of main/sub multiplier; crit ×1.5 written as `* critAmp` → crit heal = ×1.5, spec `ApplyAmplification(1.5)` = ×2.5.
- fix: `heal(..., h.maxHp * v * (hit.tags?.effect ?? 1) * (result?.crit ? 1 + def.params.critAmp : 1))` — `hit.tags.effect` is our per-hit basic strength (1 on ranged/main, `ratio` on melee sub-targets: `melee_basic.js:83`, `ranged_basic.js:69`); skip if `t.invulnUntil > w.tick`. `ApplyAmplification(x)` = ×(1+x) (spec crit uses `ApplyAmplification(1)` for ×2, `Actor.cs:1090-1104`), so crit heal must be ×2.5, desc says "+150%". Text `locale.js:252` "（暴擊 ×{p.critAmp}）" → "（暴擊時回復量 +{pct.critAmp}）".

### star.0051 star.heal_on_kill — OK
2% max HP per kill (`BASE:51`). (Assist only matters in co-op.)

### star.0052 star.ignore_delusion — OK (minor)
Block a newly added delusion when ready; 0.55 s grace that also refreshes the cooldown timer; ready again after >10 s (`mirage_skin.js:383-393`) ≡ `reference/star.0052.cs`. Minor: `world.hero?.ignoreDelusion` carry-over only works inside one room (`MORE:463`), so it's ready again on every room entry; spec cooldown is continuous time across rooms.

### star.0053 star.guidance_growth — BEHAVIOR
- spec: each Shrine_Guidance use +35 max HP permanently; **Shrine_BlessedGuidance +80**; triggers on any successful use (no user check) (`contracts/star.0053.md`).
- ours: `star_effects.js:142-144` `entry.stacks += 1` for every guidance use, `starEntryStacks` × 35 (`MORE:372-375`). The `blessed: [50..80]` param is never read; blessed shrines (`room_props.js:90,105` `prop.blessed`) give only +35.
- fix: pass the prop: `run.js:518` `starsOnGuidance(content, run, prop)`; in `starsOnGuidance` add `entry.hp = (entry.hp ?? 0) + starParam(def, level, prop.blessed ? "blessed" : "values")`; change the star to a flat maxHp from `entry.hp` (or keep two counters `stacks`/`blessedStacks` and two mods). Update `STAR_MAXHP_STEPS.starEntryStacks` the same way. Text `stars_more.js:67` → add "受祝福的指引祭壇 +{s.blessed}".

### star.0054 star.max_health — OK
+120 max HP.

### star.0055 star.health_up_heal_down — OK (minor)
Max HP ×1.25, heals taken ×0.5 (`BASE:62`, `stars.js:139`). Minor shared ordering issue: ×1.25 only applies to HP accumulated before it in the star list (spec: (base+all flat)×1.25); flats from later stars (0054, 0062…), room mods and essences are not multiplied. Same fix idea as 0012 (apply pct after flats, in both createHero and `starMaxHp`).

### star.0056 star.periodic_armor — OK
`floor((zoneIndex+1)/3) × 16` (KIT `zoneMult`, `KIT:157`).

### star.0057 star.post_hit_immune — BEHAVIOR TEXT
- spec: when ready and the hero **takes** damage (OnTakeDamage = after the hit is applied), consume ready and give a **1 s damage-immunity status** (aux_0015 `protectedDuration=1`, DoProtected); ready again when >10 s since activation (`reference/star.0057.cs`, `contracts/star.0057.md`). The triggering hit is NOT blocked.
- ours: `BASE:74-83` zeroes the triggering hit itself, no immunity window after.
- fix: in the incomingMod: `if (w.tick < h.starProtectedUntil) return 0;` first; then `if (w.tick >= readyAt && amount > 0) { readyAt = w.tick + ticks(v); h.starProtectedUntil = w.tick + ticks(1); }` and **return amount** (hit goes through). Keep `readyAt` across rebuilds (e.g. carry from `world.hero` like `MORE:463`). Optionally emit a status event for the visual. Text `locale.js:262` → "受到傷害後，接下來 1 秒免疫傷害（每 {s.values} 秒一次）。"

### star.0058 star.potion_chance — VALUE (unsure, needs user decision)
- spec literal: `owner.potionDropChanceMultiplier *= GetValue(potionChanceIncrease)` and maxValue = **1.0** → ×1.0 = **no effect** at max level (lower levels would even reduce it: v0 = 0.25). The supplement explicitly says "乘法倍率欄位，不是加法". Description says "+100%". Looks like a bug in the source game.
- ours: `BASE:87` `regenChanceBonus += 1` → regen orb chance ×2 (`progression.js:73`), i.e. matches the description.
- fix: none recommended unilaterally; ask the user whether to follow the code (no-op) or the text (current). Leave as is if no answer.

### star.0059 star.potion_heal — OK
Regen orb heal ×(1+0.85) (`progression.js:149`).

### star.0060 star.potion_on_trade — BEHAVIOR TEXT
- spec: on the hero's buy-with-gold / sell events, per merchant (merchant persistentData, keyed by player guid) up to 3 total, spawn a regen orb at the merchant (`contracts/star.0060.md`).
- ours: `MORE:220-233` polls `w.loot.gold` in merchant rooms: **any** gold change counts (e.g. gold from hitting the merchant with Aurena's star `starMerchantHit` `MORE:183-203`, gold given by a co-op mate), and the count resets on every visit (`world.starTrade` is per world).
- fix: trigger from the run layer instead: in `run.js` `buyItem`/`sellHeld`/`sellEquipped` (success path) increment `run.roomProps[node]` merchant record `potionUses` (persists across visits) and, if < 3, set a flag the session turns into `dropRegenOrb(w, merchant.x, merchant.y + 1.2)`. Text `stars_more.js:70` "每次進商人房最多" → "每位商人最多 {s.values} 次".

### star.0061 star.heal_shield_bonus — OK
Heals and shields received ×1.18 (`BASE:61`, `combat.js:285`).

### star.0062 star.scaling_health — VALUE TEXT
- spec: maxHealthFlat = **(level−1)** × 24.
- ours: `BASE:40` `v*lvl` and `stars.js:138` `v*heroLevel` → +24 HP too much at every level.
- fix: both → `v * (lvl - 1)` for `perLevel` (note `starScalingStat perLevel` is also used by hero stars `star.cet_scaling_hp`, `star.ves_scaling_hp` — check their contracts; spec engine always uses level−1). Text `locale.js:256` → "每升一級，最大生命 +{s.values}。"

### star.0063 star.temp_armor — OK
+28 armor while zoneIndex < 2.
