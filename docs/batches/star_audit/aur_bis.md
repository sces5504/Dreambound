# Star audit: star.0064–star.0118 (Aurena = hero.iren, Bismuth = hero.leafstitch)

Spec root (SUP) = `star_spec_supplement_2026-12-04 2/`. Data: `src/content/batches/stars_more_heroes.js` (Aurena lines 145–172, Bismuth 176–202).
Handlers: `src/sim/batches/stars_more.js` (SM), `stars_more_kit.js` (KIT), `stars_more_skill.js` (SKL), `src/run/star_effects.js` (RUN), skill bodies in `src/sim/batches/heroes_more_bismuth.js` (BIS) and `heroes_more_aurena.js` (AUR).
All maxValues in our data already equal the supplement's (including every `validation/default_value_traps.json` entry for this range), unless a section says otherwise.

## Cross-cutting findings (read first; referenced below as X1–X4)

**X1. "No duplicate traveler memory" is hard-coded, but duplicates are possible.**
- Spec: `Hero_Bismuth.HasSameTravelerMemory()` (base pack `behavior/csharp/Hero_Bismuth.cs:99-129`) is true when two of Q/W/E/R hold the same character-rarity skill type. It is cached and re-evaluated on skill equip/unequip.
- Ours: the comment at stars_more_heroes.js:175 says single player can never have a duplicate, so every Bismuth star bakes in the "no duplicate" branch.
- That assumption is false. `hero.leafstitch.slots.q` and `.r` hold the same four skills, `screen_select.js:31` picks each slot independently, and `run.js:51-55` (`newRun` pick) does not dedupe. So Q = R = `skill.ember_ring` is a legal start, and the edit panel may also allow it.
- Affected: 0093, 0094, 0102, 0109, 0111, 0116.
- Fix:
  - Add `hasSameTravelerMemory(hero)` in a shared spot, e.g. `src/sim/heroes.js` or `heroes_more_common.js`. It returns true when two of `hero.skills.q/w/e/r` share `def.id` and `def.slot !== "any"` (character memory).
  - Add a run-layer twin over `run.equipment.slots` for RUN (0093, 0111).
  - Hero rebuild on loadout change already re-runs handlers, which covers the equip/unequip refresh.
  - Store the base values in data (e.g. `nonDupAmp`) and apply `(1+nonDupAmp)` only when the helper is false.

**X2. F stars modify only the first matching skill instance.**
- Ours: `starSkillOf` (`src/sim/stars.js:26`) uses `.find`. With Q = R = the same Bismuth skill, only Q's instance gets cooldown, count, flags and onHit.
- Spec: `DoSkillBonusAll` / `base.skills` covers every matching SkillTrigger, and the BeforePrepare hooks fire for every instance of that skill.
- Fix: make `applyStars` call the handler once per matching skill instance. Add a `starSkillsOf` returning all matches, and keep the hero-level parts (mods, onDodge hooks) single. Alternatively, have `starSkillMods` loop over all matches.

**X3. Ratio cooldown reductions use "remaining × ratio"; the spec uses "max cooldown × ratio".**
- Spec: `ApplyCooldownReductionByRatio` reduces by `GetMaxCooldownTime × ratio` and can spill across charges (base pack `AbilityTrigger.cs:702-740`).
- Ours: `cutCooldownMaxRatio` already exists (`skill_common.js:77`), but SKL `cdrRatioOnKill` (line 160) calls `cutCooldownRatio`, which reduces remaining time.
- Affects 0071 and 0099.
- Note, outside stars: `aurenaPressingPulse.use` (AUR:215) also uses `cutCooldownRatio` for its own empower reduction. Spec `ref_00857.cs:63-66` uses the ratio of max cooldown.

**X4. Player text uses source skill names instead of our display names.**
- Our names (`heroes_more.js:199-221`): 0086 = 暮雨 (dusk_rain), 0088 = 落頁 (falling_pages, shots = 光頁), 0087 = 燼環 (ember_ring), 0089 = 開卷斬 (open_slash), 0095 = 迴響圈 (echo_ring), 0098 = 迫脈 (pressing_pulse), 0077 = 暖裂 (warm_rift), 0083 = 銅芒 (copper_glint).
- The F-star descriptions instead say 扭曲心智, 純魂/魂彈, 煉獄故事, 勇者之心, 連鎖反應, 危險理論, 金爆, 還原/金屑.
- The supplement bans source names in player text. Fix each desc listed below.
- The "（含「沒有重複記憶」×2）" style notes also leak an internal rule. Replace them with player wording, e.g. 「若 Q、R 沒有裝同一個記憶，效果加倍」.

---

# Bismuth (hero.leafstitch) — priority

### star.0092 star.bis_attack_speed — OK
Spec: attackSpeedPercentage +15 (`star.0092.cs:15-18`). Ours: `starAttackSpeed` adds +0.15 (`src/sim/stars.js:31`). Matches.

### star.0093 star.bis_dismantle_speed — VALUE | BEHAVIOR
- **Spec** (`star.0093.cs:28-90`):
  - `player.dismantleDreamDustMultiplier *= 0.65`.
  - On the hero's own dismantle, rarity Character maps to Epic and Unique maps to Legendary. Mult is 0.7/1/1.5/3.
  - Gain = 5 × mult, × 1.5 when there is no duplicate, added permanently as attack speed percentage points.
- **Ours:**
  - RUN:122-131 stacks `mult` and applies `{attackSpeed add 5 scale 0.015}` per stack (= 7.5% × mult, so the no-duplicate branch is always on).
  - The rarity map is `{common,rare,epic,legendary}[rarity ?? "common"] ?? 1`. Character memories (rarity `undefined`; all 79 hero skills) get **0.7** instead of 1.5. `unique` items get **1** instead of 3.
  - The dust penalty is additive in `dismantleBonus` (RUN:111-116): `1 + bonus + skillBonus − 0.35`. Spec is multiplicative (base pack `SkillTrigger.cs:1240`: `num *= dismantleDreamDustMultiplier * dismantleSkillDreamDustMultiplier`; `Gem.cs:1159` likewise), e.g. with 0110: 0.65 × 1.35 = 0.8775, not 1.0.
- **Fix:**
  - Map rarity `undefined` (character memory) to epicMult and `unique` to legendaryMult.
  - Store per-dismantle gain as `5 × mult × (dup ? 1 : 1.5)` in the entry, e.g. `atk.atkSpd += …`, and apply `{attackSpeed add: 1 (×0.01)}` from that sum. Today a constant scale of 0.015 bakes in ×1.5 (X1).
  - Make the dust multiplier multiplicative: `(1 + generic) × (isSkill ? 1 + skillBonus : 1) × (atk ? 1 − 0.35 : 1)`. Use it in both `dismantlePreview` and `starsOnDismantle`.
  - Optional: center message 「攻擊速度 +x%」.

### star.0094 star.bis_bonus_arrow — BEHAVIOR | TEXT
- **Spec:**
  - On every `EntityEvent_OnAttackHit` (basic-attack hit), with chance 0.75 (`!(rand > chance)`), spawn projectile `aux_0002` from the hero toward the victim (`star.0094.cs:57-63`). Projectile: speed 20, collision radius 0.25, random curve 3, end distance 8 (`auxiliary_parameters.json#aux_0002`).
  - `aux_0002.OnEntity` deals **no damage**. It only calls `TriggerAttackEffects(caster, target, 1, AttackEffectType.Others)` (`aux_0002.cs`).
  - Max HP −15% only when a duplicate exists (`star.0094.cs:33-45`).
- **Ours** (SM:363-369): an instant `dealDamage` of **0.5 × AD physical** with `effect: 1`. That deals real damage, which the spec doesn't. The HP penalty never applies (X1).
- **Fix:**
  - Replace the damage with an attack-effect-only trigger.
  - Calling only `hooks.onAttackEffect` would under-trigger. Some consumers read `hit.tags.effect` inside `onHit` hooks instead, e.g. `common_skills.js:176-178` and `strengthOf` users in `passives.js` / `hero_rimeforge.js`.
  - So add a zero-damage path in `dealDamage` instead: a `hit.effectOnly` flag that skips damage, HP, shields and the "hit" emit, but runs the `onHit` and `onAttackEffect` block (combat.js:199-208) with `tags: { effect: 1 }` and `result.amount = 0`. Today the `Math.max(1, …)` at combat.js:128 forces at least 1 damage.
  - Optionally spawn a cosmetic/travelling projectile (speed 20) and fire on arrival.
  - Add `{stat:"maxHp", pct:-15}` gated by the X1 helper.
  - Desc: drop 「0.5 倍攻擊力的物理傷害」. Say the extra arrow only triggers attack effects (攻擊效果), and that max HP −15% applies only if Q and R hold the same memory.

### star.0095 star.bis_attune — BEHAVIOR
- **Spec:** `aux_0010` (maxStack 8, no autoDecay) gains +1 stack on `EntityEvent_OnAttackHit` (`aux_0010.cs:47-50`). That is on **hit**, not on fire. Each stack is +1.5 AD flat and +1.5 AP flat. Any damage taken from an enemy/neutral actor clears all stacks (`aux_0010.cs:36-45`).
- **Ours:** `on.event "basic"` hooks `hero.hooks.onBasic` (SM:125). Prism Eyes fires that when the shot is **launched** (BIS:61), so misses still stack. Clearing via `onHurt` happens only when post-shield `dealt > 0` (KIT:196-202), so fully shield-absorbed hits don't clear.
- **Fix:**
  - Add an event `"basicHit"` in `installEventBuff` that pushes to `hero.hooks.onBasicHit` (already called at BIS:74), and use it here.
  - Unsure whether spec OnTakeDamage fires on fully shielded hits. Leave as is unless confirmed.
  - Lifecycle, unsure: our stacks live in closures created at hero build, so they reset whenever the hero is rebuilt (each room / loadout change). The spec status lives on the hero for the whole run. If rooms rebuild the hero, carry `stacks` over (e.g. on `world.hero` of the previous build, like `starIgnoreDelusion` does at SM:497).

### star.0096 star.bis_haste_auto — MISSING | TEXT
- **Spec** (`star.0096.cs:26-107`):
  - abilityHasteFlat +20.
  - Auto-cast loop runs while in combat, alive, not channelling, not in a zone transition or cutscene.
  - Every `castMinInterval` (0.05 s solo, 0.2 s coop) it advances `_index` (0→Q, 1→W, 2→E, 3→R) and tries that skill. The skill must be active, castable and not already queued.
  - Targetless skills cast immediately.
  - Targeted skills pick the closest valid target within `effectiveRange`, skipping entities younger than `lerp(0.25, 0.75, netId×0.25 frac)` s. They cast at the predicted position (random lead 0–0.5).
- **Ours:** `haste: values` only (+20 to Q/W/E/R haste). There is no auto-cast.
- **Fix:**
  - Add a dedicated handler (e.g. `starAutoCast`) that runs every tick via `every(world, hero, 1/60, …)`. Throttle with `castMinInterval` (`world.heroes.length > 1 ? 0.2 : 0.05`) and rotate the index.
  - For each slot, skip if `!skill`, `!canUse`, or `hero.action` is set. Require an enemy within the skill's range (`params.range ?? targetRange`) that has been alive ≥ 0.25–0.75 s, using `world.tick − e.bornTick` (`world.js:153`). Then aim at it (set the hero's aim/cursor input) and set `hero.buffer[slot] = world.tick`. The normal `tryUse` path in `hero.js:248-261` then does `canUse`/`use`, so cooldown, charges, silence and curse locks all apply.
  - It must work with the bot and replay. It uses only world state, no RNG beyond the seeded lead, or drop the lead.
  - Desc: add 「戰鬥中大部分記憶會自動施放」.

### star.0097 star.bis_mind_full — BEHAVIOR | TEXT
- **Spec:**
  - Cooldown +1.5 (`cooldownOffset`).
  - `spawner.bonusOnFullCharge = 3` (`star.0097.cs:31-35,55`).
  - In `ref_00861.ShootAndDestroy`, `count = floor(lerp(1, clampedCount, charge) + 0.01)`. **Only if `count == clampedCount`** (full charge) is `count += 3` (`ref_00861.cs:118-123`). Partial charges are unchanged.
- **Ours:** `add {countBase:+3, countCap:+3}` (data line 181). That raises the max *and* the interpolation, so partial charges also get more shots, e.g. half charge gives about +1.5.
- **Fix:**
  - Data: replace `add` with `flags: { fullChargeBonus: "values" }`.
  - In BIS `release` (BIS:244-252), after computing `n`: `if (n === maxN) n += p.star?.fullChargeBonus ?? 0`.
  - Desc: 「暮雨冷卻 +1.5 秒；蓄滿放出時多 3 發」.

### star.0098 star.bis_mind_still — VALUE | BEHAVIOR | TEXT
- **Spec:** `spawner.countOffset += 4`, added **after** the 12 clamp: `clampedCount = min(round(countRaw),12) + countOffset` (`ref_00861.cs:36`). Also `channel.canMove = false` (`star.0098.cs:36-38`). Per stars.json rules, the charge then blocks movement **and dodge** and skips the default self-slow.
- **Ours:** `add {countCap:+4}` changes `min(roundEven(3+0.6667L), 12→16)` (BIS:250). That only matters when `roundEven(…) > 12`, i.e. memory level ≥ 15. At L1 it is min(4,16) = 4. **The star does nothing at normal levels**, and the no-move part is missing.
- **Fix:**
  - Data: `flags: { countOffset: "values", noMove: true }`.
  - BIS:250 becomes `maxN = min(roundEven(...), p.countCap) + (p.star?.countOffset ?? 0)`. It must be applied before the lerp, so the indicator and partial charges scale like the spec (lerp uses clampedCount including the offset).
  - In `bismuthDuskRain.use` (BIS:228): `allowMove: !p.star?.noMove`.
  - Skip the `duskRain` self-slow buff when noMove.
  - Block the movement slot while this charge action is active. Check whether `hero.js` already lets dodge interrupt a `charge` action; if it does, gate it.
  - The `charge_preview.js:67` count should use the same formula.
  - Desc: 「蓄力時不能移動，但暮雨多 4 發」.

### star.0099 star.bis_mind_quick — BEHAVIOR | TEXT
- **Spec:** no flat cooldown change. On shoot, if `count < clampedCount` (released before full charge), `ApplyCooldownReductionByRatio(trigger, 0.4)`, i.e. 40% of max cooldown (X3) (`star.0099.cs:42-52`).
- **Ours:** `cooldownRatio: -0.4`, a permanent ×0.6 cooldown even on full-charge releases.
- **Fix:**
  - Data: `flags: { partialCdr: "values" }` and remove `cooldownRatio`.
  - In BIS `release`, after `n` is computed (before any 0097 bonus): `if (n < maxN && p.star?.partialCdr) cutCooldownMaxRatio(world, skill, p.star.partialCdr)`.
  - Cooldown starts in `use` (BIS:226), so `skill.cooldownUntil` exists by then.
  - Desc: 「未蓄滿就放出時，暮雨冷卻減少最大冷卻的 40%」.

### star.0100 star.bis_soul_elements — BEHAVIOR | TEXT
- **Spec:** each falling-page projectile (`ref_00862`) gets `elemental = Random.Range(0,4)` at BeforePrepare (`star.0100.cs:22-25`). The explosion uses that element instead of Light: `exp.NetworkelementalOverride = elemental` (`ref_00862.cs:71-77`). One roll per projectile, shared by every target of that blast.
- **Ours:** SKL `randomElement` onHit (SKL:140) adds an extra random element stack **per target hit**. The blast still deals and applies **light**, so the target gets light plus a random element.
- **Fix:**
  - Data: `flags: { randomElement: true }` and remove onHit.
  - In `bismuthFallingPages` (BIS:120-131), roll once per shot `el = ["fire","cold","light","dark"][floor(nextFloat(w.rng)*4)]` when the flag is set, and pass `{ ...p.dmg.blast, element: el }` to `strike`.
  - Order of `ElementalType` is not given in the pack. Any fixed order is fine since it's uniform.
  - Desc: 「落頁每一頁的爆炸改為隨機元素（火／寒／光／暗）」.

### star.0101 star.bis_soul_quick — TEXT
- **Spec:** cooldown ×0.5, `spawnCountOffset −2` after the 8 clamp (`star.0101.cs:16-36`, `ref_00863.cs:15,31`).
- **Ours:** `cooldownRatio −0.5` plus `add {countBase:−2, maxCount:−2}`. That is numerically equivalent: `min(roundEven(x−2), 6) == min(round(x),8) − 2` for x ≥ 2.51.
- **Fix:** desc name only. 純魂/魂彈 → 落頁/光頁.

### star.0102 star.bis_soul_speed — BEHAVIOR | TEXT
- **Spec:**
  - On each cast, `spawnCountOffset += RoundToInt(attackSpeedMultiplier / basicCooldown)` (`star.0102.cs:58-63`). That is current attacks per second; basic cooldown is 1.1, so ×1.0 gives +1 and ×1.65 gives +2 (banker's rounding). It is added after the 8 clamp (solo cap 30).
  - Cooldown +2 s **only if duplicate** (`star.0102.cs:37-46`).
- **Ours:** fixed `add {countBase:+1, maxCount:+1}` (always +1). The description is garbled: 「每多一發魂彈，每秒攻擊次數 +1」 is reversed.
- **Fix:**
  - Data: `flags: { extraByAtkSpd: true }` and remove `add`.
  - In `bismuthFallingPages.use` (BIS:113): `n = min(maxCount, roundEven(...)) + (p.star?.extraByAtkSpd ? roundEven(currentAttackSpeed(world, hero) / hero.skills.basic.params.cooldown) : 0)`. `currentAttackSpeed` is the same helper that `basicCooldownTicks` uses in `heroes_more_common.js:60`.
  - Add `cooldown: +2` gated by X1.
  - Desc: 「落頁多射出等同每秒普攻次數（四捨五入）的光頁；若 Q、R 裝同一個記憶，冷卻 +2 秒」.

### star.0103 star.bis_tale_extend — BEHAVIOR | TEXT
- **Spec:**
  - Cooldown +1.
  - Per ring instance, **each hit on an entity** adds `RandomRoundToInt(min(0.2, 2 − added)/0.1)` = 2 ticks (0.2 s). Total added is capped at 2 s, i.e. 20 ticks (`star.0103.cs:62-74`).
- **Ours:** `scale {ticks: +0.2}`, so 30 → 36 ticks: a fixed +0.6 s regardless of hits.
- **Fix:**
  - Data: `flags: { durPerHit: 0.2, durMax: 2 }` and remove `scale`.
  - In `bismuthEmberRing.use` (BIS:149-176), replace the 30 pre-scheduled ticks with a self-rescheduling tick loop (`left` counter). In the strike `onHit`, if the flag is set and `added < durMax`, add `round(min(durPerHit, durMax − added)/interval)` ticks. Deterministic rounding is fine: 0.2/0.1 is integral.
  - Extend `skill.state.activeUntil`, `skill.cooldownUntil` and `recastUntil` by the same ticks, since the cooldown is locked while the ring lives (BIS:155).
  - stars.json rules note that spec RandomRoundToInt consumes one RNG draw per hit even when the input is integral. If we want RNG parity, draw `nextFloat(w.rng)` once per hit. Otherwise deterministic rounding is fine: 0.2/0.1 = 2 exactly.
  - Desc: 「燼環冷卻 +1 秒；每命中一次敵人，持續時間 +0.2 秒（最多 +2 秒）」.

### star.0104 star.bis_tale_inner — TEXT
- **Spec:** `doInnerhits = true` (full circle) and dmgFactor ×0.6 (`star.0104.cs:30-34`).
- **Ours:** `set {hitsInside:true}` (read at BIS:169) and `dmgAmp −0.4`. Multiplicative in `combat.js:102`, so it matches.
- **Fix:** desc name. 煉獄故事 → 燼環.

### star.0105 star.bis_tale_dash — OK
Spec: cooldown +2, damage reduction 0.2, 2 recasts while the ring lives (`star.0105.cs`). Ours matches (dash 4 / 25 from the base spec; BIS:178-187). The desc already uses 燼環.

### star.0106 star.bis_tale_small — TEXT
- **Spec:** dmgFactor ×1.35 and sizeMultiplier ×0.65, scaling both radii (`star.0106.cs:30-34`, maxValues radiusReduction 0.35).
- **Ours:** `scale {inner,outer: −0.35}` and `dmgAmp +0.35`. Matches.
- **Fix:** desc name. 煉獄故事 → 燼環.

### star.0107 star.bis_heart_refill — TEXT
- **Spec:** `addedCharges = 999`, so one recharge refills all charges (`star.0107.cs`).
- **Ours:** `refillAll: true`, used in `tickCharges` (`skill_common.js:48`). Matches, though only the first instance is affected (X2).
- **Fix:** desc name. 勇者之心 → 開卷斬.

### star.0108 star.bis_heart_reset — BEHAVIOR | TEXT
- **Spec:**
  - On any **Movement** skill use, `ResetCooldown` on every open-slash instance (`star.0108.cs:41-50`).
  - `ref_00865.targetLimitCount = 2`: the slash hits only the 2 entities closest to the rect center (`ref_00865.cs:74-83`).
  - **There is no damage penalty.**
- **Ours:** `resetOnDodge` (SKL:88) plus an invented `dmgAmp −0.3`. No target limit. `values: 2` is unused.
- **Fix:**
  - Data: remove `dmgAmp`. Add `flags: { targetLimit: "values" }`.
  - In `bismuthOpenSlash.use` (BIS:205 strike), pass a `filter` that keeps only the `targetLimit` victims nearest to the rect center (origin + dir × length/2). Pre-compute via `victimsIn` and sort by distance.
  - `resetOnDodge` must reset all instances (X2).
  - Semantics: spec `ResetCooldown` is `ApplyCooldownReductionByRatio(ratio 1)` (base pack `Actor.cs:1615-1626`), i.e. **one max-cooldown worth** spilling across charges (`AbilityTrigger.cs:716-740`). With open slash's 2 charges at 0, it restores 1 charge and carries the remainder into the next. Ours (SKL:88) refills **all** charges. Change it to `cutCooldownMaxRatio(w, skill, 1)`, and check that it carries over to the next charge.
  - Desc: 「迴避會重置開卷斬的冷卻，但開卷斬最多只打 2 個目標」.

### star.0109 star.bis_heart_shield — BEHAVIOR | TEXT
- **Spec:**
  - Cooldown +1.
  - On `ActorEvent_OnDealDamage` where `obj.actor is ref_00865` (the slash instance itself), shield = `(amount + discardedAmount) × 0.3 × (no duplicate ? 2 : 1)` for 2.5 s (`star.0109.cs:31-41`). maxValues shieldRatio is 0.3 and nonDuplicateBonusAmp 1. The .cs default 0.5 is a trap; ours correctly avoids it.
- **Ours:** `onHit [{type:"shield", ratio:0.6, duration:2.5}]` on `skill.onSkillHit` (SKL:156).
  - The ratio is pre-doubled (X1). With Q = R = open_slash it should be 0.3.
  - Because of X2, only one slot's slash produces shields at all.
  - `onSkillHit` fires for every hit carrying `tags.slot` of that skill with `procs !== false` (`combat.js:94,211`). Essence procs checked in `essences.js` use `procs: false` and no slot tag, so they do **not** trigger it. This is likely fine. I did not check every essence handler.
  - `result.amount` is pre-shield, pre-incoming-mod damage including overkill. That equals spec `amount + discarded`, so the value is fine.
- **Fix:**
  - Data: `ratio: 0.3` and `nonDupAmp: 1`. Shield ratio = `0.3 × (hasSameTravelerMemory ? 1 : 2)`.
  - Optional hardening: skip the shield when `hit.tags?.proc`, so only the slash's own damage counts.
  - Desc: 「開卷斬冷卻 +1 秒；開卷斬造成傷害的 30% 轉為護盾（2.5 秒）；若 Q、R 沒有裝同一個記憶，護盾加倍」.

### star.0110 star.bis_skill_dust — VALUE
- **Spec:** `dismantleSkillDreamDustMultiplier *= 1.35` (`star.0110.cs:13-15`), multiplicative with other dismantle multipliers.
- **Ours:** added into `dismantleBonus` (RUN:111-116).
- Alone it's correct. With 0093 it gives 1.0 instead of 0.8775, and with generic dismantle stars it gives a sum instead of a product.
- **Fix:** see 0093 (multiplicative formula).

### star.0111 star.bis_knowledge — BEHAVIOR
- **Spec:** on kill or assist of any boss (incl. mini-boss) while alive, spawn `Random.Range(1,5)` books. Each book has a random type from the Common chaos pool filtered to maxHp/AD/AP/haste/attackSpeed/armor. Amount = `RandomRoundToInt(qty × 0.25 × (no dup ? 1.5 : 1))`, minimum 1 (`star.0111.cs:34-71`).
- **Ours:** RUN:235-251 matches. Pool keys match `CHAOS.pools.common` (`roommods_more.js:92`). Books are auto-read (documented project choice), and the ×1.5 is always applied.
- **Fix:** gate `(1 + nonDuplicateBonus)` on the run-layer X1 helper.

### star.0112 star.bis_reveal — OK
Spec: reveal 4 nodes on each new zone (`RevealNodesStarEffect`). Ours: `revealNodes` (RUN:62-71).

### star.0113 star.bis_journal — OK
- **Spec:** after the transition, create `essence_0037` with quality 50, statPercentage 30 and dodgeEffectAmp 0.5 (`star.0113.cs:20-30`).
- **Ours:** `startGem` with quality 50 and statPct 30 (RUN:161-178). dodgeAmp is derived as 0.2 + statPct/100 = 0.5 (`essences_epic_legendary.js:401`), so the value matches.
- Notes:
  - Auto-socketing is a documented project choice.
  - Optional: write `dodgeAmp: 0.5` explicitly (`startGem.dodgeAmp`) instead of relying on the derivation.

### star.0114 star.bis_shop_discount — OK
- **Spec:** `buyPriceMultiplier *= 0.8`.
- **Ours:** additive `1 − 0.2` (RUN:88). Same when alone. Combined with markups the spec would be multiplicative, so note it if shop stars get reworked.

### star.0115 star.bis_crystal — OK
Spec: maxHp −15%, plus a new-run gem `essence_0052` with quality 100, health bonus `(100/85−1)×100`, sell 400 and dust 200 (`star.0115.cs:15-37`). Ours: data line 199 plus RUN:172 `hpPct`, read in `essences.js:350` and `run.js:609,800`. Matches.

### star.0116 star.bis_keep_moving — BEHAVIOR | TEXT
- **Spec** (`star.0116.cs:30-73`):
  - One speed effect with strength s.
  - Moving means walking, or a friendly displacement such as a dash.
  - While moving, or within a grace of 0.25 s after stopping, s moves linearly toward `max = 25 × (no dup ? 1.3 : 1)` at rate `max/5` per second.
  - After the grace, s decays linearly to 0 at `max/0.5` per second (0.5 s).
- **Ours:** `on.event "moving"` (SM:125-132).
  - Polls every 0.25 s and adds a discrete +6.5% stack each second (5 stacks).
  - Clears **instantly** on stop: no grace, no decay.
  - Dashes count only if input is held.
  - `pct` mods use the *current* moveSpeed (`KIT:45`), so the 5 stacks compound: 1.065^5 ≈ +37%, not +32.5%.
  - The no-dup ×1.3 is baked into `values: 32.5` (X1).
- **Fix:**
  - New small handler (e.g. `starRampSpeed`). Every tick, compute `moving = |input| > 0.1 || (hero.action?.kind === "dash")`, track `lastMove`, and step `s` with MoveTowards using rates `max/5` and `max/0.5`.
  - Apply as **one** moveSpeed delta on the base speed. Use a fixed base, e.g. `hero.baseMoveSpeed`, or an `addBuff`-style multiplier, then undo and reapply when it changes.
  - Data: `max: 25`, `nonDupAmp: 0.3`, `ramp: 5`, `decay: 0.5`, `grace: 0.25`.
  - Desc: 「持續移動 5 秒內移速逐漸提升到 +25%（若 Q、R 沒有裝同一個記憶，+32.5%）；停下 0.25 秒後在 0.5 秒內降回」.

### star.0117 star.bis_dodge_stay — BEHAVIOR | TEXT
- **Spec:** +2 movement charges. Every sprint instance gets `minDistance = 0` and a target point at hero + dir × 0.001, so **no displacement at all** (`star.0117.cs:25-34`). The Se_M_Sprint buff still applies.
- **Ours:** `dodgeCharges +2` plus `dodgeDistance −0.7` (×0.3 → 0.825).
  - While moving, the dash is 0.825 units.
  - Standing still, `dodge_dash.js:30` uses `max(minDistance 2, min(distance, toCursor))`, so it dashes **2 units**.
- **Fix:**
  - Replace `{dodgeDistance:-0.7}` with a new KIT mod `{ dodgeInPlace: true }` that sets `mv.params.distance = 0.001` and `mv.params.minDistance = 0`, with undo.
  - `dodge_dash` clamps duration to ≥ 2 ticks, so the invulnerability/dodge window still exists. Confirm with the user whether a 2-tick i-frame is acceptable.
  - Desc: 「迴避多 2 次充能，但迴避不再位移（原地發動）」.

### star.0118 star.bis_second_wind — BEHAVIOR | TEXT
- **Spec** (`star.0118.cs:13-62`), a death interrupt at priority 100:
  - Set HP to **25% of max HP**.
  - If not already under `ref_00867`, apply it: invulnerable for 3 s (`ref_00867.cs:31-33`).
  - **Destroy one random skill** among the present Q/W/E/R/Identity.
  - Then **destroy the star itself**. It is once per run, and the loss persists.
- **Ours:** `starFatalMods` (SM:320-327) plus `fatalGuard` (SM:165).
  - Once **per room**.
  - HP left at **1** (`combat.js:152` forces `hp = 1`).
  - Invented penalty: room-only haste −30.
- **Fix:**
  - Let `onFatal` return a target HP. Change combat.js:152 to `const r = target.onFatal?.(world, target); if (target.hp <= 0 && r) target.hp = typeof r === "number" ? r : 1`. The handler returns `round(maxHp × 0.25)`.
  - Set `world.flags.starConsumed = [...] (def.id)` and `world.flags.destroySkill = slot`, with the slot picked by `world.rng` among the non-empty q/w/e/r/identity.
  - Session/run (`run_events.js` pattern): remove that skill from `run.equipment.slots`, and mark the star entry consumed (e.g. `entry.consumed = true`) so `applyStars` skips it and it saves.
  - Remove `hasteCut`/`afterFatal`.
  - Desc: 「受到致命傷時改為回復到 25% 生命並無敵 3 秒，但隨機摧毀一個已裝備的記憶（含被動）；整局只觸發一次」.
  - This changes a documented ≈ approximation (`docs/batches/stars_more.md:118`) that was not a user decision.

---

# Aurena (hero.iren; character is user-set unavailable — audit only)

### star.0064 star.aur_ability_power — OK
AP +9 (`starStatFlat`). Matches.

### star.0065 star.aur_attack_speed — OK
Attack speed +15%. Matches.

### star.0066 star.aur_attack_damage — OK
AD +9. Matches.

### star.0067 star.aur_low_hp_power — OK
Spec: `HealthThresholdBonusStarEffect` with `normalizedHealth < 0.5` strict, re-checked on damage and every 0.5 s; AD% and AP% +14 (`star.0067.cs`, `HealthThresholdBonusStarEffect.cs:83-87`). Ours: `while hpBelow 0.5` polled every 0.25 s, `pct 14`. Matches. Minor: our `pct` uses the current stat, including temporary buffs, at the moment the condition flips.

### star.0068 star.aur_chain_charged — VALUE | TEXT
- **Spec:** the echo ring becomes channel `aux_0001`: chargeFullDuration 3, **completeDuration 4** (auto-release), canMove, castOnButtonRelease, cast on self (`auxiliary_parameters.json#aux_0001`). At release, charge > 0.9 snaps to 1. Range ×lerp(1, 1.25), effect ×lerp(1, 1.5) (`aux_0001.cs` DoCharge).
- **Ours:** `chargeMax: 3` is both full and auto-release; `k = t/max`, no 0.9 snap (AUR:236-260).
- **Fix:**
  - Data: `chargeFull: 3`, `chargeMax: 4`. In `recast`, `k = min(1, t/ticks(chargeFull))` with `if (k > 0.9) k = 1`, and auto-release at `chargeMax`.
  - Desc: 「最多蓄力 3 秒（4 秒自動放出）」.

### star.0069 star.aur_chain_gold — VALUE | TEXT
- **Spec:** per damage event from the ring instance, gold = `RandomRoundToInt(2 × tickInterval)`. tickInterval is 0.4 (`dependency_parameters.json#ref_00856`), so the expected value is **0.8** per hit (`star.0069.cs:31-37`).
- **Ours:** 0.5 per hit (SKL:158, fractional carry).
- **Fix:**
  - Data: `values: [0.8]`, or store `perSecond: 2` and multiply by `skill.params.interval` (0.4) in the handler. Fractional carry is an acceptable deterministic stand-in for RandomRoundToInt.
  - Desc: 連鎖反應 → 迴響圈.

### star.0070 star.aur_chain_global — BEHAVIOR | TEXT
- **Spec:** with `globalTravelerHealMultiplier 0.7`, each heal tick also heals every **player hero** not inside the ring by amount × 0.7 (`ref_00856.cs:135-144`). Summons outside get nothing.
- **Ours:** AUR:292-294 heals self outside the ring ×0.7 (correct), but `alliesIn(..., global > 0 || inside)` heals **all allies anywhere, including summons**.
- **Fix:**
  - Outside the ring, only `type === "hero"` mates get `amount × global`. Summons are healed only when inside.
  - Desc: 「…對不在圈內的自己與隊友也有效」. Drop 召喚物.
  - This changes a documented "本作設計" (`stars_more.md:69`). Flag it to the user.

### star.0071 star.aur_chain_cdr — BEHAVIOR | MISSING | TEXT
- **Spec** (`star.0071.cs:23-38`, stars.json rules):
  - Sets `disableHeal = true`: **the echo ring no longer heals at all**.
  - Kill tracking over 0.5 s on the ring instance. Each Monster kill gives `ApplyCooldownReductionByRatio(skill, 0.15)`, i.e. 15% of the max requirement (X3).
- **Ours:** onHit `cdrRatioOnKill` → `cutCooldownRatio`, which takes 15% of *remaining* (for an ultimate, `ultLeft × 0.15`). The ring still heals.
- **Fix:**
  - Data: `flags: { noHeal: true }`. In `echoRingTicks` (AUR:276), skip the whole heal block when `st.noHeal`.
  - Switch SKL `cdrRatioOnKill` to `cutCooldownMaxRatio`. Global change: check other users of `cdrRatioOnKill` and decide per star.
  - Verify the kill reduction isn't swallowed. The ring locks ultimate charge while active (`lockUltimateCharge`, AUR:270). Check `reduceUltimate` during the lock; kills happen during the ring.
  - Desc: 「迴響圈不再治療，但每擊殺一個敵人，冷卻（充能需求）−15%」. Name 連鎖反應 → 迴響圈.

### star.0072 star.aur_theory_low — VALUE | BEHAVIOR | TEXT
- **Spec:** sets skill `healHpThreshold = 0.4`. That is the **empower threshold**: `ref_00857.cs:55-66` compares `hp/max − 0.02 < healHpThreshold`; ours is `params.threshold` 0.6. The empowered heal `healAmount` is ×1.4 (`star.0072.cs:30-36`).
- **Ours:** never changes `params.threshold` (it stays 0.6) and never scales `healAp`. It adds an invented onCast "heal 10% missing HP if below 40%" (SKL:187).
- **Fix:**
  - Data: `set: { threshold: 0.4 }` and `scale: { healAp: 0.4 }`. Remove `onCast`.
  - Desc: 「迫脈的強化門檻改為生命 40%，但強化時的治療 +40%」.

### star.0073 star.aur_theory_twice — OK
Spec: cooldown +1 (maxValues; .cs default 2 is a trap), empowerCount 2, can't cast when not empowered. Ours: `cdAdd 1`, `set empowerCount 2`, `empoweredOnly` (AUR:189). Matches. Text uses 迫脈.

### star.0074 star.aur_theory_steady — TEXT
Spec: when the theory buff is created, 1.5 s unstoppable and remove `ref_00853`, the delusional status (`star.0074.cs`). Ours: onCast `unstoppable` plus `removeDelusion`. Matches. Fix: desc name 危險理論 → 迫脈.

### star.0075 star.aur_burst_light — TEXT
Spec: sacrifice ×0.7 (maxValues 0.3; .cs 0.4 is a trap) and damage ×0.6. Ours: `scale costBase/costPerStack −0.3` and `dmgAmp −0.4`. Matches. Fix: desc 金爆 → 暖裂.

### star.0076 star.aur_burst_dodge — BEHAVIOR | TEXT
- **Spec** (`star.0076.cs:33-85`):
  - `_lastDodgeTime` is set on Movement-skill use **only if in combat at that moment**.
  - Free cast while `now − lastDodge < 3`.
  - **Any warm-rift cast resets `_lastDodgeTime = −∞`**, so a dodge gives exactly one free cast.
- **Ours:** `freeBurst` (AUR:118-124) lets every cast within 3 s of `dodgeStartTick` be free. Warm rift has a 0.25 s cooldown, so that's up to about 12 free casts per dodge. Combat is checked at cast time, not dodge time.
- **Fix:**
  - In `aurenaWarmRift` cast callback (AUR:135), set `skill.state.dodgeUsedAt = hero.dodgeStartTick` on every cast.
  - In `freeBurst`, require `hero.dodgeStartTick !== skill.state.dodgeUsedAt`.
  - Optionally record `inCombat` at dodge time via `hooks.onDodge`.
  - Desc: 「迴避後 3 秒內的下一次暖裂不犧牲生命」.

### star.0077 star.aur_burst_clean — OK
Spec: `castForFreeIfNoWitherInCombat`. Ours: `freeNoWither` checks wither 0 and enemies alive (AUR:121). Matches.

### star.0078 star.aur_reduce_effect — BEHAVIOR | TEXT
- **Spec:** per copper projectile instance, **only the first** damage to an enemy triggers attack effects (Others) (`star.0078.cs:23-35`, `didEffect` per instance).
- **Ours:** `dmgSet {attackEffect:1}`. The projectiles pierce (`pierce: true`, AUR:173), so every target hit triggers.
- **Fix:**
  - Data: `flags: { firstHitEffect: true }` and remove `dmgSet`.
  - In `aurenaCopperGlint` (AUR:166-176), keep a per-projectile `let did = false`. Pass `each: () => (p.star?.firstHitEffect && !did ? (did = true, { attackEffect: 1 }) : {})`.
  - Desc: 「銅芒每一發第一個命中的敵人觸發攻擊效果」.

### star.0079 star.aur_reduce_cd — BEHAVIOR | TEXT
- **Spec:** cooldown ×0.3, and projectiles stop colliding with allies (`collisionTargets &= ~Ally`). That means no ally heal, the "ButNoHeal" part (`star.0079.cs:23-28`).
- **Ours:** cooldown ×0.3 only. `onAllyHit` heal remains (AUR:174).
- **Fix:**
  - Data: `flags: { noAllyHit: true }`. In `aurenaCopperGlint`, pass `onAllyHit: p.star?.noAllyHit ? null : …`.
  - Desc: 「銅芒冷卻 −70%，但不再治療友方」.

### star.0080 star.aur_reduce_more — TEXT
Spec: `shootCount +1` and sacrifice override 0.15. Ours: `add shots +1` and `set sacrifice 0.15`. Matches. Fix: desc 還原／金屑 → 銅芒.

### star.0081 star.aur_stone_bonus — VALUE
- **Spec:** on death of any gold or dream-dust stone (hero alive), drop `RandomRoundToInt(amount × 0.7)` gold or dust (`star.0081.cs:22-35`).
- **Ours** (SM:204-214): gold uses `e.gold × v`, which is correct. Dust uses only `w.dreamWatch` (`roommods_more.js:185-205`, the pure-dream room mod). The **default per-room dream stones** (`room_stones.js` → `room_mods.js:103`, field `e.dust`) aren't in `dreamWatch`, so they give **0 bonus dust**.
- **Fix:** `const base = e.dust || (w.dreamWatch?.find((x) => x.e === e)?.dust ?? 0); addDust(w, h, base * v, e)`. The same handler serves the Lacerta flat star, which is unaffected.

### star.0082 star.aur_zone_gold — OK
105 gold on each new zone, including the first (RUN:29-45).

### star.0083 star.aur_merchant_hit — BEHAVIOR
- **Spec:** on any damage to the merchant, give up to 4 gold per hit. The cap is 80 per merchant **per player**, stored in the merchant's persistent data, so it survives revisits (`star.0083.cs:20-31`).
- **Ours** (SM:183-202): the cap reads `w.merchantTakenBase`, but **nothing ever sets `merchantTakenBase`** (grep), so the cap resets every time the room is rebuilt. It is also shared across players (one body counter). Only hooks `onHit` (procs ≠ false), not all damage.
- **Fix:** persist the per-merchant, per-seat taken amount in run, e.g. `run.roomProps[node].merchantTaken[seat]`. Seed `w.merchantTakenBase` from it at room build, and write it back with `runGold`.

### star.0084 star.aur_potion_gold — OK
20 gold per regen-orb heal (SM:330-340).

### star.0085 star.aur_reveal — OK
Reveal 5 per zone.

### star.0086 star.aur_armor — OK
Armor +12.

### star.0087 star.aur_low_hp_armor — OK
Armor +40 while hp < 0.4.

### star.0088 star.aur_low_hp_heal — BEHAVIOR
- **Spec:** while low HP (< 0.5), amplify **both heals dealt by the hero and heals taken** by 0.35, and mark them crit. Applied once per heal (`star.0088.cs:13-23`).
- **Ours:** `healAmp` on the hero only, so taken heals only (`combat.js:270`).
- **Fix:** add a dealt-heal amp hook, e.g. `hero.dealtHealAmp` read in `heroHeal` (`heroes_more_common.js`) when `target !== hero`. Skip when the target is the hero so self-heals aren't doubled. Affects Aurena's heals on allies and summons.

### star.0089 star.aur_heal_risk — BEHAVIOR
Spec: taken damage +20% from enemy/neutral, and heal amp +30% on dealt **and** taken heals. Ours: taken +0.2 (enemy only) and taken-heal amp only. Fix: same dealt-heal hook as 0088.

### star.0090 star.aur_share_heal — VALUE | BEHAVIOR
- **Spec:**
  - On every heal the hero takes, even overheal, pick the ally (not self) within **radius 7** with the lowest normalizedHealth **≤ 1**. Full-HP allies qualify.
  - Heal it for `(amount + discardedAmount) × 0.4`, which includes overheal. No re-share in the same chain (`star.0090.cs:24-44`).
- **Ours** (SM:440-457): `radius: 8`. Uses `onHealed`, which fires only when `gained > 0` and passes `gained` (no overheal). Excludes full-HP allies (`bestRatio 0.999`).
- **Fix:**
  - Data: `radius: 7`.
  - Hook `onHealResult` (`combat.js:277`) and use `amount` (pre-cap) instead of `gained`.
  - Start `bestRatio = 1` with `<=`.
  - Desc: 「7 格內」.

### star.0091 star.aur_hurt_speed — VALUE
- **Spec:** on taking any damage, apply or refresh `aux_0009` with speed +25 and **duration 1.5 s** (`auxiliary_parameters.json#aux_0009`; the .cs initializer 3 is not the value).
- **Ours:** `duration: 2`, enemy-source non-DoT only (SM:129).
- **Fix:** data `duration: 1.5`. Optionally include DoT and any source.
