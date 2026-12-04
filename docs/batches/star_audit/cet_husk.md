# Star audit: cet_husk (star.0119–star.0172)

Range: hero.0003 Cetus = hero.rimeforge (star.cet_*), hero.0004 Husk = hero.rivetshade (star.husk_*).
Sources: supplement `data/stars.json` maxValues, `contracts/star.####.md` (incl. the "沿用既有技能規格" row), `reference/star.####.cs` (line numbers below are raw file lines), `validation/default_value_traps.json`, `data/auxiliary_parameters.json`; named originals in `game_spec_pack/behavior/csharp/` where the neutral refs were ambiguous.
Ours: data `src/content/batches/stars_more_heroes.js:87-142`; handlers `src/sim/batches/stars_more.js`, `stars_more_kit.js`, `stars_more_skill.js`, `src/sim/stars.js`, `src/run/star_effects.js`; skill hooks in `src/sim/skills/hero_rimeforge.js` / `hero_rivetshade.js`.

## Cross-cutting issues (read first; several stars below point here)

**X1. "Ratio" cooldown cuts use remaining time instead of max cooldown.**
Spec `ApplyCooldownReductionByRatio` (game_spec_pack `AbilityTrigger.cs:702-745`) cuts `GetMaxCooldownTime(unscaled) × ratio`, and the leftover carries into the next charge (loop at lines 721-740). For ultimates our `cutCooldownMaxRatio` already does `ultReq × ratio`.
Ours: `cutCooldownRatio` (`src/sim/skills/skill_common.js:65`) cuts `remaining × ratio`. `cutDodge({ratio})` (`stars_more_kit.js:205`) cuts the remaining recharge of the current charge only.
Affected in this range: 0132 (`onHurt cdrRatio`, `stars_more_skill.js:91`), 0141 (`starHurtDodge`), 0166 (`singleCdr`, `stars_more_skill.js:166`), 0170 and 0171 (`starKillDodge`), and 0163's `releaseBlue` (`hero_rivetshade.js:190`).
Fix:
- For skill stars, switch these call sites to `cutCooldownMaxRatio`.
- For dodge, add a max-ratio mode to `cutDodge`: `n = ticks(mv.params.rechargeTime(scaled) × ratio)`. Subtract `n` from `rechargeAt`. If that overshoots, add a charge, start the next recharge at full, and subtract the leftover; stop at `maxCharges`.
- Shared code: other heroes' stars that call `cutDodge({ratio})` or `cdrRatio`/`singleCdr` change too. Either check them or add a new `ratioOfMax: true` option and opt in per star.
`ResetCooldown` = ByRatio(1). That restores exactly one charge's worth with carry-over, not all charges (relevant to 0164).

**X2. `IsAnyBoss` includes mini-bosses** (game_spec_pack `EntityCheck.cs:21`). Ours checks `t.boss` only, and mini-bosses have `boss:false, miniBoss:true` (`src/sim/enemies/common.js:42`).
Affected: 0138 (`starBossReward`, `stars_more.js:288`), 0170 (`bossBasic`, `stars_more.js:316`), and 0155 when implemented. 0167 already counts mini-bosses (`run.js:455`).
`starBossReward` is shared with other heroes' boss stars. Add an `anyBoss: true` param, or check whether the other stars' specs also use IsAnyBoss.

**X3. `basicElement` is a no-op.** `stars_more_kit.js:133` sets `hero.skills.basic.convertElement`. But `combat.js:95` reads `convertElement` from `source.skills[hit.tags.slot]`, and basic hits carry no `tags.slot` (`src/sim/skills/melee_basic.js:83`). Affects 0151.
Fix: implement `basicElement` as a global hit mod instead: `hero.globalHitMods.unshift((w,h,t,hit) => hit.tags?.basic ? { element: mod.basicElement } : null)`. `combat.js` honours `r.element`; spec priority is −2000, so put it first.

**X4. Additive stacking of `starDealt` / shop multipliers.**
`ensureAmpHooks` (`stars_more_kit.js:160`) sums all `dealt` mods into one amp. Spec applies each star's `ApplyReduction` separately (multiplicative): 0140+0145 = 0.85×0.9 = 0.765, ours 0.75.
`shopPriceMultiplier` (`star_effects.js:86`) adds 0135/0168 terms. Spec multiplies each star's factor into the price: cold + intimidate success = 0.4×0.3 = 0.12, ours clamps to 0.1.
Low priority. Fix: push one hit mod per star, and use `k *= …` per star in the shop. Shared code, so other heroes' dealt/shop stars change too.

---

### star.0119 star.cet_hp_power — BEHAVIOR | TEXT
- spec: Final-stats processor (priority 101), live. `bonus = max(0, maxHealth − maxHealthWithoutBonus) × 0.02` (`star.0119.cs:31`). AP += bonus×(1+AP%/100) and AD += bonus×(1+AD%/100) (lines 32-33). It recomputes whenever stats change.
- ours: `mods [{stat, from:"bonusHp", ratio}]` (`stars_more_heroes.js:87`). It is a one-time snapshot at star-apply time (`stars_more_kit.js:46,74`), so max-HP gained later is missed: level-ups, essences and stars applied afterwards, in-room buffs. No AD%/AP% multiplier. The player text discloses the snapshot ("以套用這顆星時的額外生命計算").
- fix: In `starMods` (or a small `starHpToPower` handler), keep an undoable delta. Recompute with `every(world, hero, 0.25, …)` from `max(0, hero.maxHp − hero.baseMaxHp) × v` (`baseMaxHp` is set at `src/sim/hero.js:55`). Multiply by `(1 + hero.bonusAdPct/100)` for AD if a percent-AD stat exists. If it doesn't, document that.
  Also run once at the end of createHero, after all stars and essences. Drop the parenthetical from the desc.

### star.0120 star.cet_cold_mind — BEHAVIOR
- spec: AP flat = 7 + 2.5 × (number of Cold-tagged skills among Q, W, E, R **and Identity**) (`star.0120.cs:36-45`, Refresh). Refreshes on equip and unequip.
- ours: `perSkill {element:"cold"}` → `countElementSkills` checks q/w/e/r only, by `params.dmg` element (`stars_more_kit.js:26`). Rimeforge's identity `skill.frost_vein` (`skills_rimeforge.js:18`, cold burst) is the cold-tagged `St_D_IcyVeins` (tags 130 = Cold|Shield in game_spec_pack `catalogs/skills.json`), so ours undercounts by 2.5 AP. Values 7 / 2.5 OK.
- fix: Add an option to count identity, e.g. `perSkill: { element, slots: ["q","w","e","r","identity"] }`, and pass the slot list into `countElementSkills`. `essences_common_rare_a.js:300` already counts identity this way.

### star.0121 star.cet_hurt_power — BEHAVIOR
- spec: On any damage taken (`EntityEvent_OnTakeDamage`, which includes DoT and non-monster sources), throttled to 0.1 s: stacks+1 up to 15. **One shared expiry**: `_expireTime = now + 5` on every hit (`star.0121.cs:53`). All stacks drop to 0 together once 5 s pass with no hit (line 65). AP and haste = stacks × 1.
- ours: `on {event:"hurt", maxStacks, duration 5, cooldown 0.1}` (`stars_more_heroes.js:89`). Each stack has its own 5 s timer (`stars_more.js:109`), so with sparse hits it never builds past about 5. DoT is excluded (`stars_more.js:118`), and only enemy sources count (`onHurt`, `stars_more_kit.js:199`).
- fix: Add `sharedTimer: true` to `installEventBuff`. Keep one `expireAt`; on each trigger set `expireAt = now + duration` and add a stack if below max. Poll with `every(0.1)`: if `now > expireAt`, clear all stacks. Remove the `!hit.tags?.dot` filter for this star (e.g. `includeDot: true`).

### star.0122 star.cet_shield_power — OK
AP +8 / haste +12 while shield > 0. Polled every 0.25 s; `hasShield` uses > 0.5. Fine.

### star.0123 star.cet_guard_kill — BEHAVIOR | TEXT
- spec: Every guard-cone damage event records `victim → time`. When a tracked victim dies **from any cause** within 3 s of its last guard hit, the guard's cooldown is cut by 0.7 s, flat and scaled (`star.0123.cs:86-94` OnVictimDeath; contract: 沒有判斷擊殺者).
- ours: `onHit cdrOnKill` fires only when the guard hit itself kills (`stars_more_skill.js:159`). A target that dies to DoT, other skills or basics within 3 s is missed.
- fix: New onHit type `cdrOnDeathWithin { seconds:"values", window:3 }`. On hit, `track.set(t, w.tick)`. Then `every(world, hero, 0.1)`: for each tracked t that is not alive and was hit within 3 s, `cutCooldown(skill, 0.7)` and delete it; drop entries older than 3 s. Add `window: 3` to the params. Text (currently "霜衛擊殺敵人時"): "被霜衛打中的敵人在 3 秒內死亡時，霜衛冷卻 −{s.values} 秒。"

### star.0124 star.cet_guard_run — BEHAVIOR | TEXT
- spec: At guard prepare, the caster gets no armor or shield from the guard (allies in radius 4 still do). The caster gets a SpeedEffect of strength 30 for the life of the charge instance; it is removed when the charge spawner is destroyed, i.e. on release (`star.0124.cs:36-45`; contract: 蓄力期間).
- ours: `set {armorBase:0, armorPerLevel:0, shieldAp:0}` OK for single player. `onCast moveBuff 1.5 s`, but `castComplete` runs in `frostGuard.recast` (`hero_rimeforge.js:289`), so the buff starts **after release** and lasts 1.5 s. The text says "施放後 1.5 秒內".
- fix: Use `flags: { chargeSpeed: "values" }` instead of onCast. In `frostGuard.use`, `addBuff(world, hero, "moveSpeed", st/100, p.timeout, { key: "frostGuardStar" })`. In `recast`, remove the buff with that key (as `reveal` does at `hero_rivetshade.js:375`). Text: "霜衛不再給自己護甲與護盾，但蓄力期間移動速度 +{s.values}%。"
  Multiplayer: "allies still get armor and shield" only matters if frostGuard ever buffs allies, which it doesn't today.

### star.0125 star.cet_guard_echo — BEHAVIOR
- spec: Guard CD +4 s. When the cone instance ends, if it hit any targets, then after 0.75 s, for each target still alive, in hit order 0.05 s apart: magic **light** damage = `ai.GetValue(dmgFactor) × 0.4` (`star.0125.cs:46,60`). dmgFactor is the charge-lerped cone formula (`ref_00868.cs:166`), i.e. a pre-mitigation, non-crit formula value.
- ours: `onHit echo { ratio 0.4, delay 0.75, element light }` (`stars_more_heroes.js:93`). The base is `result.amount × 0.4` (`stars_more_skill.js:141`). That is the post-armor, post-crit, post-amp dealt damage, which is then mitigated again, so it is double-mitigated and inherits crit. No 0.05 s stagger. Values and CD +4 OK.
- fix: Add an echo option `fromBase: true` that uses `hit.base × ratio`; `hit.base` = the lerped formula from `frostGuardRelease`. Optionally stagger by `index × 0.05`.

### star.0126 star.cet_throw_fast — BEHAVIOR | TEXT
- spec: `channelSpeedMultiplier × 1.4` (`star.0126.cs:36`). In `ref_00871.cs:98,136` the charge value is `min(elapsed × mult, maxChannelTime)`: it reaches the same max of 4 (same amp and radius cap) in 4/1.4 = 2.86 s. While the charge instance exists, monster-sourced damage taken is amplified ×1.4.
- ours: `scale { chargeMax: -0.29 }`. That caps the charge value at 2.84 (`forgeThrowRelease`, `hero_rimeforge.js:174`), so max amp, radius and stored charge are lower. The text says "最長蓄力 −29%". `takenWhileCasting 0.4` OK.
- fix: Replace with `scale: { chargeSpeed: "values" }` (0.4 → chargeSpeed × 1.4). `forgeThrow.use` already uses `max = chargeMax / chargeSpeed`, and `forgeThrowRelease` clamps to `chargeMax`, so this matches spec, also with 0127. Remove `cut`. Text: "鍛冰擲的蓄力速度 +{spct.values}，但施放期間受到的傷害 +{pct.taken}。"

### star.0127 star.cet_throw_level — OK
`maxChannelTime += (level−1) × 0.5` (`star.0127.cs:26`); ours `addPerLevel chargeMax`, which works with `chargeSpeed`.

### star.0128 star.cet_throw_aura — VALUE | BEHAVIOR
- spec (`aux_0005`; contract row): a zone that follows the caster, **radius 3.75**, delay 0.05, 0.5 s per-target tick, alive while the charge instance exists.
  - Enemy and neutral tick base = 8% of the throw burst formula, then `× (1 + spawner.GetCurrentAmp())`, i.e. × (1 + current charge seconds × ampPerSecond) (`aux_0005.cs` OnBeforeDispatchDamage; `ref_00871.cs:168`). procCoefficient 1.
  - Caster takes pure cold damage of 1% max HP per tick (2%/s), not amplified.
- ours: `channelAura` (`stars_more_skill.js:98`) uses radius 3.5 and no charge amp; self-damage 1% per 0.5 s OK; enemy hits use `proc 0.5`.
- fix: `radius: 3.75`. In `channelAura`, multiply `base` by `(1 + (h.action?.t ?? 0)/60 × skill.params.chargeSpeed × skill.params.ampPerSecond)`, clamped like `forgeThrowRelease`. Optional: `proc: 1`.

### star.0129 star.cet_dome_chase — VALUE
- spec: chasingSpeed **2.5** (maxValues; the .cs initializer 5 is a listed trap). Find radius 15. Nearest harmful-effect target from the dome center, otherwise the caster; re-find after the target dies (`ref_00872.cs` ChaseTarget).
- ours: `speed: 5` (`stars_more_heroes.js:97`); logic in `chaseDome` (`hero_rimeforge.js:129`) matches.
- fix: `speed: 2.5`. The text uses `{p.speed}`, so it updates automatically.

### star.0130 star.cet_dome_power — BEHAVIOR | TEXT
- spec (`ref_00872.cs` InitSelfDamageSettings / OnHit / ApplySelfDamage; contract row):
  - Zone and burst formulas ×1.4.
  - When the zone's per-target tick hits **the caster** (caster standing in the dome, every hitEvery), the shield branch is replaced by cold self-damage = amped tick formula × 0.05.
  - The end burst also hits the caster for 5% (95% reduction), with no stun.
- ours:
  - `dmgAmp 0.4` OK; `set {shieldAp:0}` removes the shield OK.
  - `onHit selfDamage ratio 0.05` deals 5% of **each enemy hit's dealt amount**, wherever the hero is (`stars_more_skill.js:157`). That scales with enemy count and ignores position. It is true damage, and the burst gives no self-damage.
- fix: Replace `onHit` with `flags: { selfDamage: "self" }`. In `frostDome` (`hero_rimeforge.js:137-140`), when `p.star?.selfDamage`, replace `addOwnShield` with a cold self-hit: `specDamage(hero, skill, p.dmg.tick) × 1.4 × 0.05`.
  In the burst (line 145): if the hero is within the burst radius, self-hit `specDamage(burst) × 1.4 × 0.05`, cold, no stun.
  Use a selfHurt variant with element cold. Spec uses normal `Damage` (armor applies), not pure; low priority.
  Text (currently "每次命中自己受到該傷害 5%"): "霜穹傷害 +{spct.values}，但站在霜穹裡時不再得到護盾，改為每跳受到該傷害 {pct.self} 的寒冷傷害（爆炸也會波及自己）。"

### star.0131 star.cet_dome_infinite — BEHAVIOR | TEXT
- spec (`star.0131.cs:36-44`; `ref_00872.cs:119-123,212-221` ActiveLogicUpdate/CheckInCombat, OnDestroyActor):
  - On cast, the previous dome of this skill is destroyed, with no burst.
  - The new dome is infinite while the caster is in combat. Per-target cooldown ×2 (`damageIntervalAmp` 1).
  - Size = `0.65 × sizeCurve(elapsed / originalDuration)`: grows like the normal ×1→1.5 curve. Past t = 1 it presumably holds at the last key (Unity curves clamp by default); unverified.
  - When combat ends: if ticks done ≥ 30 it is destroyed immediately **with the normal burst**; otherwise it finishes its original 30 ticks, then bursts.
- ours:
  - `scale {hitEvery: +1}` OK.
  - `radius: -0.35` and **`growTo: -0.35`**: growTo 1.5 becomes 0.975, so the dome slightly **shrinks** instead of growing to 1.5×0.65.
  - `set {ticks:100}` = fixed 10 s. `dmgScale {burst:-1}` = never bursts. An old dome is not destroyed on recast; two can overlap because the cooldown is under 10 s.
  - The text says "持續 10 秒".
- fix:
  - Drop `growTo` from `scale`.
  - Add `flags: { infinite: true }`. In `frostDome`, store the active dome on `skill.state.dome` and cancel the old one on cast (a `cancelled` flag checked in the scheduled ticks).
  - While `world.encounter` combat is active (enemies alive / section in combat), keep scheduling ticks. When combat ends, run up to 30 total ticks, then do the normal burst.
  - Remove `set.ticks` and `dmgScale.burst`.
  - Text: "…半徑 −35%，戰鬥中一直存在到下次施放（戰鬥結束後照常收尾爆炸）". Note: the spec text says 不會爆炸, but the code bursts when combat ends.

### star.0132 star.cet_fist_hurt — BEHAVIOR | TEXT
- spec: On any damage taken, throttled to 0.1 s: ByRatio on ice fist, ratio 0.04, ×0.3 if the skill is currently an Ultimate (with 0133) (`star.0132.cs:52`). ByRatio = 4% of **max** cooldown (X1). For an ultimate that is 1.2% of the charge requirement.
- ours: `onHurt cdrRatio 0.04` → `cutCooldownRatio` (`stars_more_skill.js:91`). That is remaining × 0.04, with no 0.1 s throttle, no ×0.3 for ultimate (0133 turns it into `ultLeft × 0.04`), and enemy-sourced hits only.
- fix: In `starSkillMods`' onHurt branch: `if (w.tick < readyAt) return; readyAt = w.tick + ticks(e.interval ?? 0.1); cutCooldownMaxRatio(w, skill, V(e.ratio) × (skill.ultimate ? V(e.ultRatio) : 1))`. Data: `onHurt: [{ type: "cdrRatio", ratio: "values", ultRatio: 0.3, interval: 0.1 }]`. Optionally drop the enemy-only filter. Text: add "（冰拳為終極技能時效果 ×0.3）".

### star.0133 star.cet_fist_ult — BEHAVIOR | TEXT
- spec: Ice fist becomes Ultimate with charge requirement 100. Kept exception: ours is 50 per the user's halving, not a VALUE diff.
  - Unstoppable for the whole stance status, removed with it (`star.0133.cs:43`).
  - Each fist-attack damage event (`ref_00874` = the stance basic-attack instance) adds 0.3 s; any kill or assist adds 1.5 s (lines 49, 67). Both are capped at the status's max duration, so they refill remaining time but never exceed the 7 s max (`ExtendDuration`).
  - No flat duration increase.
- ours: `scale {duration:+0.5}` (7→10.5 s) and `onCast unstoppable 7 s`. The unstoppable is hard-coded and ends 3.5 s before the stance does. No per-hit or per-kill extension. The text says "持續時間 +50%".
- fix:
  - Remove `longer` and `scale`. Replace `onCast unstoppable` with `flags: { ultStance: true, perHit: 0.3, perKill: 1.5 }`.
  - In `iceFistStance.use`: `holdUnstoppable(hero, "iceFistStar")`; in `tick` at stance end: `releaseUnstoppable`.
  - In `iceFistBasic` per victim (the basic part only, `hero_rimeforge.js` iceFistBasic step) and in a `hero.hooks.onKill` added at use: `ext(sec)` sets `st.activeUntil = min(st.activeUntil + ticks(sec), w.tick + ticks(p.duration))`. That caps the **remaining** time at the max duration, as spec does; the total stance length can exceed 7 s. Mirror it into `hero.basicOverride.until`, `hero.stanceSkillLock.until` and `st.recastUntil`.
  - Text: "冰拳變成終極技能（需求 {s.values}），架式期間不可阻擋；冰拳每命中一次剩餘時間 +0.3 秒、擊殺 +1.5 秒（剩餘時間最多回到 {p.duration} 秒）。" (Add `duration: 7` to the params or reference the skill.)

### star.0134 star.cet_fist_recast — BEHAVIOR
- spec: Punch-dash config cooldown ×0.5. The dash sets `disableKnockback = true` and `knockupAmount = 0` (`star.0134.cs:43-44`). `ref_00875.cs:53` gates the forward push on `!disableKnockback`.
- ours: `scale {dashCooldown:-0.5}` OK, `set {knockup:0}` OK. The forward push `x.knock = …` (`hero_rimeforge.js:352`) still runs.
- fix: Add `flags: { noPush: true }` and wrap line 350-353 with `if (!p.star?.noPush && …)`.

### star.0135 star.cet_cold_discount — BEHAVIOR
- spec: Per merchant item: Cold-tagged skill or gem → price × (1 − 0.6); Fire-tagged → × (1 + 1) (`star.0135.cs:86-111`). Applied once per merchant stock, multiplicatively.
- ours: `shopPriceMultiplier` (`star_effects.js:86`) uses `itemElement` (line 79). For essences that reads `def.params.element`. No essence defines it: the `gem()`/`ess()` factories (`essences_common_rare.js:7`, `essences_epic_legendary.js:8`) don't add one, and grepping `src/content/essences.js` and `batches/essences*.js` for `element:` in params finds nothing. So **gem discounts and markups never apply**. Skills use the first `dmg` element, which is fine. Additive stacking: X4.
- fix: In `itemElement`, for essences return "cold" if `COLD_GEMS.includes(def.sourceRef)` (list at `star_effects.js:221`). Add a matching `FIRE_GEMS` list from game_spec_pack `catalogs/essences.json` (component `tags & 1`; DescriptionTags Fire=1, Cold=2). Better: put the tag flags on the essence data.

### star.0136 star.cet_cold_gift — BEHAVIOR | TEXT
- spec: Every new zone, including the first (`EveryZoneStarEffect.OnCreate` calls it immediately): pick a rarity via `LootManager.SelectSkillRarity()`. Take a random Cold-tagged skill of that rarity from the loot pool, falling back Common→Legendary. **Drop it on the ground** at level 3 near the hero, toward the rift (`star.0136.cs:43`).
- ours: `starsOnZoneEnter` (`star_effects.js:47-54`) gives it into the hand **only if the hand is empty**; otherwise nothing. Uniform over all cold `slot:"any"` skills; ignores rarity; excludes equipped ones.
- fix: Put it on the ground with the existing run ground-item mechanism (`src/run/run.js` 地上物品) instead of `run.held`. Pick the rarity with the same roll the altar or loot uses, then pick uniformly within that rarity's cold pool, with the fallback order. Text: "每進入一個區域，地上出現一個 {s.values} 級的隨機寒冷記憶。"

### star.0137 star.cet_first_cold_gem — OK
+round(1.4×100) = 140 quality to the first cold gem equipped, once (`star_effects.js:223`). Spec applies it 0.5 s later via an instance, which doesn't matter. OK assumes the hard-coded `COLD_GEMS` list (`star_effects.js:221`) matches the essences whose `tags & 2` is set in game_spec_pack `catalogs/essences.json`. I didn't re-derive that list (the catalog parse failed on its structure).

### star.0138 star.cet_boss_dust — BEHAVIOR | TEXT
- spec: Kill or assist on **any boss incl. mini-boss** (`star.0138.cs:30`) drops 60 dream dust.
- ours: `starBossReward` with `if (!t.boss) return` (`stars_more.js:288`) skips mini-bosses. Amount OK.
- fix: See X2. Add `anyBoss: true` to these params, and check `t.boss || (p.anyBoss && t.miniBoss)`. Text: "每擊敗一個首領或小頭目…".

### star.0139 star.cet_start_res — OK
+70 gold and +70 dust at run start (`star_effects.js:31-32`).

### star.0140 star.cet_shield_armor — BEHAVIOR
Dealt −15% OK (stacking: X4). Armor +20 for 3 s (aux_0011.duration 3), refreshed: OK. Minor, mostly multiplayer:
- diffs: spec triggers on shields the hero **gives** (`ActorEvent_OnGiveShield`, buff goes on the target); ours polls shields the hero **receives** (`stars_more.js:119`).
  - Multiplayer: allies you shield get no armor, and shields from allies trigger it on you.
  - The frost-dome shield merges into one object via `addOwnShield`, so later ticks don't refresh the timer. Unsure whether spec's `AddAmount` fires OnGiveShield.

### star.0141 star.cet_dodge_on_hit — BEHAVIOR
- spec: On damage taken, every 0.4 s, ByRatio(Movement, 0.2) = 20% of max dodge recharge, carrying across charges (`star.0141.cs:37`).
- ours: `cutDodge({ratio})` cuts 20% of the remaining current recharge (`stars_more.js:307`). Enemy-only. Values OK.
- fix: X1, the max-ratio mode in `cutDodge`.

### star.0142 star.cet_frost_resist — MISSING | TEXT
- spec: Cold damage taken ×0.75. While the hero has a cold status, the cold effect's basic effects (its slows) are **stopped** (`StopAllBasicEffects`, `star.0142.cs:51`), and AS% and MS% get +15 each.
- ours: Cold reduction OK; +15% AS/MS while `el_cold || chill` (`stars_more.js:29`). But the cold slow still applies: `slowFactor` −21% MS (`src/sim/statuses.js:74-77`) and `currentAttackSpeed` −15% AS (`src/sim/hero.js:195`). The net is below baseline, not "no longer slowed".
- fix: Set `hero.coldSlowImmune = true` from the star (a new `mods` entry or a small flag in the handler). In `slowFactor`, skip the `el_cold` term when `target.coldSlowImmune`; in `currentAttackSpeed`, skip the `el_cold` line likewise. Text: "受到的寒冷傷害 −{spct.values}；身上帶寒冷時不再被減速，改為攻擊速度與移動速度 +{s.buff}%。"

### star.0143 star.cet_ap_leech — BEHAVIOR
Heal 1.4% of magic damage dealt to enemies; value OK. Minor diff: ours hooks `hooks.onHit`, which only runs when `procs !== false` (`combat.js:199`), so procs:false magic damage (echoes, channel aura, some DoTs) doesn't heal. Spec heals on every magic damage event except its own chain. To fix, add a post-damage hook that ignores `procs`.

### star.0144 star.cet_shield_amp — BEHAVIOR
+20% shields; value OK. Minor diff, multiplayer only: Spec amplifies shields the hero **gives** (`dealtShieldProcessor`, `star.0144.cs:15`); ours multiplies shields the hero **receives** (`hero.shieldAmp` at `combat.js:285`). Same in solo, except for shields from non-hero sources.

### star.0145 star.cet_hp_penalty — OK
Dealt −10%, max HP +150. Stacking with 0140: X4.

### star.0146 star.cet_scaling_hp — VALUE | TEXT
- spec: `maxHealthFlat = (level − 1) × 20` (`star.0146.cs:34`).
- ours: `starScalingStat perLevel` → `v × level` (`src/sim/stars.js:40`), and `starMaxHp` → `v × heroLevel` (`src/sim/stars.js:138`). That is +20 too much at every level.
- fix: Use `v × (lvl − 1)` in both places. Text: "每升一級，最大生命 +{s.values}。" ("每個英雄等級" implies level 1 counts.) Shared: generic `star.scaling_health` (star.0062) and `star.ves_scaling_hp` (star.0275) use the same branch, and their refs are also `(level − 1)` (`star.0062.cs:23`, `star.0275.cs:25`), so the fix is right for all three.

### star.0147 star.husk_attack_damage — OK
AD +10.

### star.0148 star.husk_crit_amp — OK
`critAmpFlat +0.3` → ours `critMultiplier ×1.3` (2→2.6). Same alone; multiplicative instead of additive when stacked with other crit-amp sources.

### star.0149 star.husk_execute — BEHAVIOR
- spec: Target `normalizedHealth ≤ 0.35` (`!(> threshold)`, `star.0149.cs:32`), enemy or neutral: amp +0.24 **and** sets the IsCrit attribute (line 36), which flags the hit as a crit for crit-triggered effects.
- ours: `hitAmp targetHpBelow` uses strict `<` (`stars_more.js:45`); no crit flag.
- fix: Add `critFlag: true` to this hitAmp. In `starMods` hitAmp return `{ amp, critFlag: !!c.critFlag }`; `combat.js` already handles `critFlag` without doubling. Use `<=` (or a `targetHpAtMost` key).

### star.0150 star.husk_crit_dot — BEHAVIOR | TEXT
- spec (named original `Se_Star_Husk_D_DamageOverTimeCritWithPenalty.cs:42`): heal taken −30%.
  - Trigger: a BasicAttackMain or BasicAttackSub damage event whose actor is `Ai_Atk_HuskSword_Crit` (the crit basic swing) or `Ai_D_ScarOfTheWind_DashAtk` (the wind-scar identity's dash attack).
  - DoT total = `(amount + discardedAmount) × 0.3` (`star.0150.cs:48`), as 5 ticks every 0.3 s = 1.5 s (aux_0012). Each tick keeps the source damage type (physical) and element, with procCoefficient/5.
- ours: `starCritDot` (`stars_more.js:353`) triggers on **any** crit: skills, crit flags, everything except DoT. 4 ticks over 2 s, **true** damage, no `discarded`.
- fix:
  - Move the handler from `hooks.onCrit` to `hooks.onHit`; otherwise non-crit wind-scar hits never reach it.
  - Trigger when (`hit.tags?.basic && hit.tags?.heavy && !hit.tags?.skill`) or (`hit.tags?.basic && hit.tags?.skill === "windScar"`). `heavy` = the rolled crit swing (`melee_basic.js:83`), and the wind-scar basic part carries `{ basic: true, skill: "windScar" }` (`hero_rivetshade.js:97-98`). Don't use `result.crit`: flag crits (0149's IsCrit, dark/light stacks ≥ 3) also set it, and spec keys on the crit-swing actor, not on crit.
  - `total = (result.amount + (result.discarded ?? 0)) × v`, 5 ticks at 0.3 s, `type: hit.type`, `element: result.element`, `proc: (hit.proc ?? 1)/5`.
  - Params: `seconds: 1.5, ticks: 5`.
  - Text: "受到的治療 −{pct.healCut}；普攻暴擊（或風痕突進斬）命中時，之後 1.5 秒內再造成該傷害 {spct.values} 的傷害。"

### star.0151 star.husk_dark_blade — BEHAVIOR
- spec: max HP −15%, AS% +16; basic attacks (Main and Sub) have their element set to Dark at priority −2000 (`star.0151.cs:40`).
- ours: HP and AS OK. The element conversion uses `basicElement`, which never applies (X3), so basic attacks stay physical with no element.
- fix: X3.

### star.0152 star.husk_dash_haste — BEHAVIOR
- spec: Q/W/E/R skills with `isMovementAbility` or the Mobility tag (0x200) get cooldown ×0.7 (`star.0152.cs`, ClientHeroEventOnSkillEquip). In game_spec_pack `catalogs/skills.json` the Mobility-tagged Husk skills are St_Q_Laceration (tags 788), **St_Q_DeathMark (516)** and St_R_Deception (516); St_R_AnnihilationStance (276) is not.
- ours: parameter-name heuristic (`stars_more_kit.js:129`, regex `dash|dashDistance|distance|maxDistance|blink|recoil`). It catches cross_edge (`dashDistance`) and mist_veil (`blink`) but **misses ink_nail**: its params are `blinkSpeed`/`behind`, so skill.0148 gets no reduction.
- fix: Add an explicit `mobility: true` on skill data from the spec Mobility bit (or use `content_tags.js` if it exposes mobility) and test that instead of the regex. Minimal fix: add `blinkSpeed` to the regex. Shared heuristic, so check other heroes' skills against the tag too.

### star.0153 star.husk_scaling — VALUE | TEXT
- spec: steps = count of thresholds level ≥ 5, 10, 15, 20, **max 4** (`star.0153.cs:42-59`). AD +3/step, AS% +6/step.
- ours: `per5` = `floor(lvl/5)`, uncapped (`stars_more_kit.js:62`). With MAX_LEVEL 30 (`src/sim/progression.js:22`) that reaches 6 steps (+18 AD, +36% AS).
- fix: Support `per5Cap` in `applyMods` (`Math.min(cap, floor(lvl/5))`) and in `modsMaxHp`; set `per5Cap: 4` on both mods. Check other per5 stars' refs for the same cap. Text: "英雄等級達到 5、10、15、20 時，各攻擊力 +{s.values}、攻擊速度 +{s.atk}%。"

### star.0154 star.husk_stance_extend — VALUE | BEHAVIOR | TEXT
- spec: While the stance status is active, each damage event from the stance wave, the normal swing, the crit swing, or the wind-scar dash attack adds **+0.2 s** to the remaining time. If that exceeds the current max, the max is raised too, so there is no cap (`star.0154.cs:35`). Each such event also applies ByRatio **0.005** to every equipped Ultimate (line 46): 0.5% of the charge requirement.
- ours: `scale {duration: +0.3}` = flat +30% duration (10→13 s). Neither the per-hit extension nor the ult charge exists. The text says "持續時間 +30%".
- fix: Use `flags: { hitExtend: 0.2, ultGain: 0.005 }` and remove `scale`. In `tideStance.init`, push `hero.hooks.onHit((w,h,t,hit) => …)`. If `st.activeUntil > w.tick` and (`hit.tags?.basic` or `hit.tags?.skill === "windScar"` or the wave hit, i.e. `skillDamage` from the stance with `tags.slot === skill.slot`), then `st.activeUntil += ticks(0.2)` and, for each `hero.skills[s]?.ultimate`, `cutCooldownMaxRatio(w, sk, 0.005)`.
  Unsure whether the stance itself, locked until it ends, should receive the charge. In spec it is an equipped Ultimate, so the call happens; skip it in ours if its cooldown hasn't started.
  Text: "潮勢架式期間，普攻或劍氣每命中一次持續時間 +0.2 秒，並為所有終極技能充能 0.5%。"

### star.0155 star.husk_stance_dodge — MISSING | TEXT
- spec: Wave damage ×0.4 and end distance ×0.2: OK in ours.
  Also missing in ours:
  - Wave initial speed, target speed and acceleration ×0.35, and `startInFrontDistance = 0` (`star.0155.cs` ~91-96).
  - During the stance **status lifetime**: dodge +2 charges and cooldown × `1/(1 + haste/100)`, where `haste = 30 + bonusHaste`.
  - **`bonusHaste` grows by 12 per kill or assist on any boss** (IsAnyBoss), and is persistent and saved (`SaveVar`; increment at line 54).
  - Re-enables the basic attack's range check.
- ours: `cdCut 0.23` ≈ 1 − 1/1.3, correct only with 0 boss kills. A fixed 10 s `buff` is not tied to the stance (wrong when the duration changes, e.g. with 0154). No speed or offset change. No boss growth.
- fix:
  - Data: `scale` add `waveSpeed: -0.65, waveEndSpeed: -0.65, waveDecel: -0.65`; `set: { waveOffset: 0 }`.
  - Replace the onCast buff with stance hooks. In `tideStance.use` apply `dodgeCharges +2` and `dodgeCooldownRatio = 1 − 1/(1 + (30 + bonus)/100)` via `applyMods(..., {permanent:false})`, and undo in `tick` at stance end.
  - Keep `bonus` in run state: a `world.flags` → run counter, incremented on `onKill` when `t.boss || t.miniBoss`, saved like `run.stars[].stacks` (`starEntryStacks` pattern).
  - Text: add "每擊敗一個首領（含小頭目），架式期間的迴避急速永久 +12".

### star.0156 star.husk_stance_common — OK
Normal skill, CD 12, AD% ×0.5 (`adBase`/`adPerLevel`), wave damage ×0.5, duration 3.5. Matches (traps 14/0.4/4 avoided).

### star.0157 star.husk_veil_haste — BEHAVIOR
- spec: When the veil stealth status is **destroyed**, whenever and however it ends, the hero gets 3 s of Haste equal to the veil's current speed value (`star.0157.cs:38`; aux_0013 hasteDuration 3).
- ours: `afterStealthBuff` schedules the buff at a fixed `skill.params.stealth` seconds after cast (`stars_more_skill.js:197-200`). If stealth ends early (reveal on cast, damage, or near enemy), the haste comes late; spec gives it immediately.
- fix: Add `flags: { endHaste: "values" }` and apply the buff inside `reveal()` (`hero_rivetshade.js:371`), at the start, before `if (!hero.alive) return`: `applyMods([{stat:"attackSpeed", add: p.speed/100}], {permanent:false})`, undone after `p.star.endHaste` s. Remove the onCast entry.

### star.0158 star.husk_veil_longer — OK
`addedStealthTime += (level−1) × 0.25`; ours `addPerLevel stealth`.

### star.0159 star.husk_veil_mend — BEHAVIOR | TEXT
- spec: Track all damage taken (any source). On veil cast, sum the last 4 s, **clear the tracker**, and heal it over 12 ticks × 0.25 s, the first tick immediately. The heal-over-time is destroyed with the stealth status (`star.0159.cs:71`): heals stop if stealth ends early.
- ours: `healRecent` (`stars_more_skill.js:202`) heals 12 ticks starting at +0.25 s and **keeps healing after stealth ends**. Tracker not cleared. Enemy damage only.
- fix: In the scheduled heal, `if (!(skill.state.stealthUntil > ww.tick)) return;`. First tick at 0 (`i = 0..n−1`). Clear `recent` after use. Text: add "（霧隱提早結束時回復也停止）".

### star.0160 star.husk_mark_persist — OK
Amp gain per first hit 0.04; persists across rooms and zones (`persistKeys starAmp`); a complete miss resets to 0 (`hero_rivetshade.js:224`).

### star.0161 star.husk_mark_heal — MISSING | TEXT
- spec: Per nail projectile, the first damage event heals 10% of that amount. If the projectile ends with **no** damage event: **pure damage of 30% max HP to self, ignoring shields** (`star.0161.cs:68`; penaltyAmp baseValue 0.3, no other factors).
- ours: heal OK (`onHit heal firstPerCast`). The miss penalty is missing, and the text omits it.
- fix: Add `flags: { missPenalty: 0.3 }`. In `inkNail`'s end-of-flight schedule (`hero_rivetshade.js:223-224`): `if (p.star?.missPenalty && !anyHit) dealDamage(w2, { source:null, target:hero, base: hero.maxHp × 0.3, type:"true", procs:false, ignoreShield:true, tags:{self:true} })`. That needs an `ignoreShield` option in `combat.js` around line 136: skip shield absorption when `hit.ignoreShield`.
  Text: "墨釘每次施放第一次命中時，回復傷害量 {spct.values} 的生命；完全沒打中則失去最大生命 30% 的生命（無視護盾）。"

### star.0162 star.husk_mark_dodge — MISSING | BEHAVIOR | TEXT
- spec: Mark linger +2 s. Two more effects, neither of which checks who applied the mark:
  - **Any dark damage** the hero deals to a marked enemy: +25% amp and IsCrit (`star.0162.cs:32`).
  - **Any attack-effect trigger** on a marked target (basic attacks and skills with attackEffect): dodge cooldown −1 s, scaled (line 63).
- ours: `add {markTime:+2}` OK. `onHit dodgeCdr 1 s` fires only on nail hits, not on later attacks against the marked target. The dark amp is missing; the text omits it.
- fix:
  - Mark lifetime: in spec the mark status ends on the blink recast (`ref_00884.cs:42-69`, `DestroyIfActive` after the blink) or when the linger ends. Our `skill.state.recastUntil` (zeroed on recast, `hero_rivetshade.js` inkNail.recast) is therefore the right "is marked" test.
  - In the handler add a global hit mod: `(w,h,t,hit,el) => el === "dark" && t.id === skill.state.markId && skill.state.recastUntil > w.tick ? { amp: 0.25, critFlag: true } : null`.
  - Add `hero.hooks.onAttackEffect.push((w,h,t) => { if (t.id === skill.state.markId && skill.state.recastUntil > w.tick) cutDodge(w,h,{seconds:1}); })`.
  - Expose these via `flags: { markAmp: 0.25, markDodge: 1 }` read in `inkNail.init`, or as new `starSkillMods` types. Remove the onHit `dodgeCdr`.
  - Text: "墨釘的標記時間 +{p.longer} 秒；對帶標記的敵人造成的暗屬性傷害 +25%（標記暴擊），每次攻擊帶標記的敵人時迴避冷卻 −{s.values} 秒。"

### star.0163 star.husk_cross_blue — BEHAVIOR
- spec (contract row; `ref_00885.cs` StartChargingMode/Slash):
  - Locked to spin. Invulnerable for windup × 1.5, ended early on release.
  - A movable charge channel with a **30% self-slow**, plus the usual +100% decaying speed over the charge duration. Full charge and auto-end at 1 s. Range lerps 1 → 1.2.
  - The slash keeps the normal post-slash −50% speed for 0.5 s and the **ByRatio** cooldown cut min(0.15 × hits, 0.6) of max cooldown.
- ours (`startBlueCharge`/`releaseBlue`, `hero_rivetshade.js:170-193`):
  - invuln ×1.5 OK, range OK, 1 s auto OK.
  - `releaseBlue` uses `cutCooldownRatio` (remaining). The normal spin path uses `cutCooldownMaxRatio`, so this is a bug.
  - No charge slow or speed buff, no post-slash −50% slow, no `afterBasicBlock`.
  - `castComplete` comes after the strike; the normal path calls it before the damage (B3 order).
- fix:
  - `releaseBlue`: use `cutCooldownMaxRatio`; move `castComplete` before `strike`; add the `afterSlow` buff and the basic block like line 151-153.
  - `startBlueCharge`: `addBuff(moveSpeed, +1.0, chargeTime, {decay:true, key:"crossEdgeSpin"})` and `addBuff(moveSpeed, −0.30, chargeTime, {key:"crossBlueCharge"})`. Remove the charge slow in `releaseBlue`.

### star.0164 star.husk_cross_reset — BEHAVIOR | TEXT
- spec: Cooldown +1 s. Dodge cooldown is reset only when the **red (dash) form** instance (`ref_00886`) is created (`star.0164.cs:30`). ResetCooldown = ByRatio(1): one charge's worth with carry-over (X1), not all charges.
- ours: `onCast resetDodge` fires on every cast, spin form included (`castComplete` at `hero_rivetshade.js:140` and in the spin callback / `releaseBlue`). It refills **all** charges (`stars_more_skill.js:195`). The text says "施放時重置迴避".
- fix: Gate it with `skill.state.form === "dash" && !skill.params.star?.blueOnly`; read the form before it flips. Simplest: a `flags: { resetDodgeOnDash: true }` branch inside the dash path of `crossEdge.use`.
  Reset = one charge: `mv.charges = min(max, charges + 1)` and leave the current recharge timer alone, or the X1 max-ratio(1) helper.
  Text: "交錯鋒冷卻 +{s.values} 秒，但衝刺型施放時重置一次迴避。"

### star.0165 star.husk_cross_quick — MISSING | TEXT
- spec: Cooldown ×0.7 and spin windup ×0.6: OK in ours. **No invulnerability or uncollidable during the windup** (`disableInvul`, `star.0165.cs:36`), and the post-slash slow strength becomes 0 (`selfSlowAmount = 0`). With 0163, the full-charge time also ×0.6.
- ours: still invulnerable during windup (`hero_rivetshade.js:154`); the −50% after-slow still applies (line 151). The text omits the lost invulnerability.
- fix: Add `flags: { noInvul: true, noAfterSlow: true }`. Skip line 154 (and the invuln in `startBlueCharge`) when `noInvul`; skip the `afterSlow` buff when `noAfterSlow`. Text: "交錯鋒冷卻 −{spct.values}，旋斬前搖 −{pct.castCut}，但旋斬前搖不再無敵（斬後也不減速）。"

### star.0166 star.husk_cross_single — BEHAVIOR
- spec: Per form instance (spin or dash), if it produced exactly 1 damage event (count, not deduped), ByRatio 0.3 = 30% of **max** cooldown (`star.0166.cs:49-52`; trap default 0.4 → actual 0.3 OK).
- ours: `singleCdr` with a 0.6 s grouping window (OK as an approximation), but `cutCooldownRatio` = remaining × 0.3 (`stars_more_skill.js:166`).
- fix: X1: use `cutCooldownMaxRatio`.

### star.0167 star.husk_platinum — OK
60% chance on any boss or mini-boss kill (`star_effects.js:72`, `run.js:258,455`).

### star.0168 star.husk_intimidate — OK
50% per merchant; success ×0.3, fail ×1.5. Spec intimidates on approach (within 4, out of combat, 1.25 s channel); ours rolls per merchant node, so the result is the same. Stacking with other shop stars is additive instead of multiplicative (X4).

### star.0169 star.husk_dodge_long — OK
+1 charge, +1 s cooldown, distance ×1.3.

### star.0170 star.husk_dodge_kill — BEHAVIOR
- spec: On kill or assist, and on any attack hit on **any boss incl. mini-boss** (`star.0170.cs:34`): ByRatio(dodge, 0.25) = 25% of max recharge (X1).
- ours: `starKillDodge` (`stars_more.js:311-317`) uses remaining × 0.25, and `bossBasic` checks `t.boss` only.
- fix: X1 (max-ratio `cutDodge`) and X2 (`t.boss || t.miniBoss` on line 316).

### star.0171 star.husk_dodge_empty — BEHAVIOR
- spec: Dodge cooldown +1 s (offset). On kill with `currentCharges ≤ 0`: ByRatio(0.7) = 70% of max recharge (`star.0171.cs:42`). The summary text says "當前冷卻時間減少70%", but the code is ByRatio, which is max-based; I followed the code.
- ours: penalty +1 OK; `emptyOnly` OK; cut is remaining × 0.7.
- fix: X1.

### star.0172 star.husk_fatal — BEHAVIOR | TEXT
- spec (`star.0172.cs:19-37`): death interrupt.
  - Set HP to **25% of max HP** (line 21).
  - If not already invulnerable from this status: invulnerable 3 s, then a **persistent −15% max HP applied only now** (aux_0014 PersistentStatBonusEffect, line 29).
  - The star then destroys itself (line 34): **once per run** (contract summary: 每場遊戲僅能觸發一次). No penalty before it triggers.
- ours: `starFatalMods` (`stars_more.js:320`) applies −15% max HP **from the start**. `fatalGuard` leaves HP at 1 (`combat.js:152`) and re-arms **every room** (it is rebuilt per room).
- fix:
  - Add params `fatalHpRatio: 0.25, oncePerRun: true, penaltyAfter: true`, and move the `mods` to `afterFatal`.
  - In the handler: if `run` says already used, skip the guard and apply the `afterFatal` mods permanently. On trigger, set `h.hp = max(1, round(h.maxHp × 0.25))` after the guard. Set `world.flags.starFatalUsed = def.id`, and have `run_events.js` persist it to `run`, per player.
  - `starMaxHp` / `STAR_MAXHP_STEPS.starFatalMods` must apply the −15% only when the run flag is set.
  - Shared: Bismuth `bis_second_wind` uses the same handler, so gate by params.
  - Text: "受到致命傷時改為生命回到 25% 並無敵 {s.values} 秒（每局一次），之後最大生命 −{s.hpCut}%。"
