# Star audit — nac_ves (star.0222–star.0276; hero.0007 Nachia = hero.mosswhisper, hero.0008 Vesper = hero.emberanvil)

Abbreviations: SUP = supplement `reference/star.####.cs` (line numbers from `grep -n`), DATA = `src/content/batches/stars_more_heroes.js`,
KIT = `src/sim/batches/stars_more_kit.js`, SKL = `src/sim/batches/stars_more_skill.js`, MORE = `src/sim/batches/stars_more.js`,
NAC = `src/sim/batches/heroes_more_nachia.js`, VES = `src/sim/batches/heroes_more_b_vesper.js`, SUMN = `src/sim/batches/heroes_more_summons.js`.

## Notes that apply to the whole range
- **Skill names in descriptions are wrong.** Many F-star descriptions call skills by names that are not the in-game names. The real names are 月契躍, 林息令, 蛇紋祝禱, 葉犬令, 燼泉禮 (skill.0091), 灼輪壓 (0073), 封爐律 (0074) and 護爐境 (0116). The descriptions use 月之契約, 自然低語, 蛇之祝福, 林喚, 太陽洗禮, 酷日, 戒律 and 艾爾聖域. Each affected star is tagged TEXT below.
- **`pct` stat mods are a snapshot.** They multiply the stat's value at the moment they are applied (KIT `statDelta`). The spec uses additive percentage pools. Results depend on apply order. This affects 0238, 0249, 0251, 0252 and 0276. It is not tagged per star.
- **Shop modifiers add instead of multiply.** Ours sums them into one factor: `1 - Σdiscount + Σmarkup` (`src/run/star_effects.js:88`). The spec multiplies: `buyPriceMultiplier *= 1 - x` (0240 SUP:33, 0267). The result differs only when two price stars are active together.
- **Hunter test uses the room flag.** `hitCondition` tests the whole room (`world.encounter?.hunted`, MORE:42). Individual hunters already carry `e.hunter = true` (`src/sim/hunted.js:26`). The spec checks each monster (`isHunter`). This affects 0252.
- **Not diffs:** user-approved deviations, namely halved ultimate cooldowns, unlimited 護爐境 recast, and free movement during channels (rule 6).

---

### star.0222 nac_ability_power — OK
AP +10 (SUP `abilityPowerFlat = bonusAmount`). DATA:205 `starStatFlat abilityPower [..,10]`. OK.

### star.0223 nac_canine — BEHAVIOR | TEXT
- **Spec:** Fires when a *canine* entity dies within `requiredDistance` 9 of the hero, whoever killed it (SUP:46). Canine means enemy.0018, enemy.0037, enemy.0038, or the Fenrir / leaf hound summons ref_00902 / ref_00903 (SUP:97). The hero gets aux_0017: Haste (attack speed) +35 for 5 s. If it is already active, the timer resets (SUP:52). Separately, the hero's damage dealt to canine *Monsters* is reduced by 30% (`ApplyReduction(0.3)`, SUP:91).
- **Ours:** DATA:206 `on: { event: "kill" }`. Any kill by the hero gives attackSpeed +35% for 5 s. That is the wrong trigger: it should be a canine death nearby, not the hero's own kill. The damage cut uses `hitAmp {canine}` → MORE:51, which tests the regex `/hound|wolf|canine|dog|pup/` against `target.contentId`. The real canine ids are `enemy.bristlefoot` (0018), `enemy.forgefist` (0037) and `enemy.scorchtracker` (0038), and none of them match. So the −30% currently never applies.
- **Fix:**
  - Damage cut: in MORE `hitCondition`, replace the regex with a canine check on the content def: `["enemy.0018","enemy.0037","enemy.0038"].includes(world.content.get(target.contentId)?.sourceRef)`. Monsters only.
  - Haste trigger: drop `on: kill`. Add a tiny handler, or a new `on.event: "canineDeath"` in `installEventBuff`. Each tick (or every 0.1 s), scan `world.entities` for newly dead canines: enemies matched by the sourceRef above, or summons with `kind === "leafHound"` or `"fenrir"`, from any owner. Fire if `dist(e, hero) <= 9`. Mark each corpse handled with a flag such as `e.starCanineSeen`. Alternatively hook `combat.js` after `emit(world,"death")` at line 226.
  - Keep the duration at 5 s, refreshed, with no stacking (current `maxStacks` 1 is fine).
- **Text:** DATA:206 says "擊殺敵人後"; it should be "附近的犬類（含葉犬、月獸）死亡時".

### star.0224 nac_skill_haste — OK
Ability haste +15 (SUP `abilityHasteFlat`). DATA:207 `mods [{haste: 15}]` → KIT:90 adds it to q/w/e/r. OK.

### star.0225 nac_summon_speed — MISSING | TEXT
- **Spec:** On `ActorEvent_OnSpawnSummon`, each summon the hero creates gets a permanent HasteEffect of strength 18 (attack speed +18%) (SUP:21).
- **Ours:** MORE:343 sets `hero.summonAttackSpeedBonus += 0.18`, but **nothing reads it**: grep finds no consumer. Summon attack speed is computed at SUMN:122 from buffs plus share only. The star does nothing.
- **Fix:** SUMN:122: `const attackSpeed = 1 + buffSum(...) + share.attackSpeed + (owner?.summonAttackSpeedBonus ?? 0);`. `owner` is the summon's owner hero (`heroById(world, s.ownerId)`, or `world.hero` in single player).
- **Text:** DATA:208 exposes the developer note "（召喚物讀 hero.summonAttackSpeedBonus）" to players. Remove it.

### star.0226 nac_pact_heal — BEHAVIOR | VALUE | TEXT
- **Spec:** `ai_Q_MoonlightPact_Land.nachiaHealMultiplier = 0.5` (SUP:34). On **each** landing hit, if Fenrir is still valid, the caster is healed `caster.maxHp × (0.07 + 0.01L) × 0.5`. This is the same ratio used to heal Fenrir (NACHIA_Q.md star.0226).
- **Ours:** DATA:209 `onCast healMax 0.05`. The hero heals a flat 5% max HP once per cast (SKL:188). `values` 0.5 is unused.
- **Fix:**
  - DATA: change to `flags: { selfHealMul: "values" }` and drop `onCast`.
  - NAC `leapAction`, the landing `onHit` (around NAC:243): after the Fenrir heal, add `if (s.alive && p.star?.selfHealMul) heroHeal(w2, w2.hero, w2.hero, (p.landHealBase + p.landHealPerLevel * L(sk)) * w2.hero.maxHp * p.star.selfHealMul, "moonPact");`.
- **Text:** "施放月之契約時，自己回復 5% 最大生命" → "月契躍落地每命中一個敵人，自己也回復（月獸治療比例 × {spct.values}）最大生命".

### star.0227 nac_pact_slash — MISSING | TEXT
- **Spec:**
  - +1 max charge.
  - Config 0 becomes a no-target cast (SUP:20).
  - On prepare, `noJump = true` (SUP:52). Fenrir does not leap. The landing instance spawns immediately at Fenrir's *current* position, Fenrir gets 0.15 s stagger, and landing radius ×1.2 (NACHIA_Q.md star.0227).
- **Ours:** DATA:210 only adds `charges +1` (works: `startCooldown` supports charges). The leap still happens to the cursor.
- **Fix:**
  - DATA: add `flags: { noJump: true, landRadiusMul: 1.2 }`.
  - NAC `nachiaMoonPact.use`: if `p.star?.noJump`, do not build `leapAction`. Set `f.staggerUntil = tick + ticks(0.15)`, then run the same landing block (5-frame delay → `landDelay` → strike, stun, Fenrir heal) at `f.x, f.y` with `r = p.landRadius * p.star.landRadiusMul`.
  - Factor the landing block out of `leapAction` (NAC:233–250) into `landStrike(world, skill, s, x, y, r)` so both paths share it.
- **Text:** "月之契約的充能 +1" → "月契躍的充能 +1；月獸不再跳躍，改為原地撕裂周圍（範圍 +20%）".

### star.0228 nac_pact_strong — OK
`addedCharge -999` → `flags.noCast` (NAC:293). New Fenrir gets 60 armor: `add fenrirArmorBase 60` applies at spawn, and `baseArmor` keeps it. Claw dmgFactor ×1.3 (SUP:45) → `dmgScale claw 0.3`. Respawn still works. OK.

### star.0229 nac_whisper_quick — TEXT
- **Values:** OK. Cooldown ×(1−0.8) via `cooldownRatio -0.8` (8 s → 1.6 s). Haste coefficients ×0.5.
- **Text:** DATA:212 "自然低語" → "林息令".

### star.0230 nac_whisper_speed — VALUE | BEHAVIOR | TEXT
- **Spec:** When the 林息令 buff is created, `DoSpeed(buff.GetValue(hasteAmount) × 0.8)` (SUP:34). Every buff recipient (hero and summons) gets move speed = 0.8 × the buff's haste, i.e. (12+6L) × 0.8 %, halved again with 0229. It lasts the buff's 3 s.
- **Ours:** DATA:213 `onCast moveBuff 20% for 4 s`, hero only. `values` 0.8 is unused.
- **Fix:**
  - DATA: `flags: { speedMul: "values" }` and drop `onCast`.
  - NAC `nachiaGroveCommand.use` (NAC:318 and the summon loop): after each `buffAny(..., "attackSpeed", haste, p.buffTime, "groveCommand")`, add `if (p.star?.speedMul) buffAny(world, x, "moveSpeed", haste * p.star.speedMul, p.buffTime, "groveCommandSpeed")` for the hero and each summon. Summon walk speed already reads `buffSum(... "moveSpeed")` (SUMN:123).
- **Text:** "攻擊速度加成的 {spct.values} 也加到移動速度（英雄與召喚物，持續同增益）".

### star.0231 nac_whisper_tp — OK
`doTeleport = true` → `flags.teleport` (NAC:324). Summons teleport to the cast point. OK.

### star.0232 nac_blessing_long — TEXT
- **Values:** OK. +4 s on every blessing buff (`add duration 4` → 16 s; the ultimate-charge lock uses the same `p.duration`).
- **Text:** "蛇之祝福" → "蛇紋祝禱".

### star.0233 nac_blessing_save — BEHAVIOR | TEXT
- **Spec:** `doSecondWind = true` is set on **every** blessing buff (SUP:34). If a blessed beneficiary takes lethal damage (hero, summon or mate), set HP to 1. Then heal 50% of their *current* max HP through the shared heal, and destroy that blessing buff (NACHIA_R.md star.0233). It is valid for the buff's whole lifetime: 12 s, or 16 s with 0232.
- **Ours:** DATA:216 `onCast blessGuard duration 6` (SKL:209):
  - It only wraps `hero.onFatal` on the caster, and only for 6 s after the cast.
  - It is once per hero object (`starBlessUsed` is never reset).
  - It does not remove the blessing.
  - It ignores summons and mates.
  - It stacks a new wrapper on every cast.
- **Fix:**
  - DATA: `flags: { secondWind: "values" }` and drop `onCast`.
  - NAC `blessTarget`: when `p.star?.secondWind`, chain `target.onFatal`. `combat.js:152` calls `target.onFatal` for any entity, including summons. The wrapper: `prev = target.onFatal; target.onFatal = (w, t) => { const b = t.statuses.serpent_blessing; if (b && b.until > w.tick && b.secondWind) { delete t.statuses.serpent_blessing; emit status off; schedule 0 → heroHeal(w, hero, t, t.maxHp * ratio, "serpentBlessing"); return true; } return prev ? prev(w, t) : false; }`.
  - Store `secondWind: ratio` on the status object so a re-cast refreshes it. Install the wrapper once per target, guarded by `t.hmSecondWindHooked`.
- **Text:** remove "（施放後 6 秒內有效）". Say "受蛇紋祝禱的友方（含自己、召喚物）受到致命傷時…，祝禱移除".

### star.0234 nac_blessing_strong — MISSING | TEXT
- **Spec:** `dontDoSecondTarget = true` (SUP:34): only the primary target is blessed, though self can still be primary. Haste ×1.5 (SUP:38); armor unchanged.
- **Ours:** DATA:217 has the haste ×1.5 only. The second target is still blessed (NAC `nachiaSerpentBlessing.use`: `if (second) blessTarget(...)`), so the penalty is missing.
- **Fix:** DATA add `flags: { noSecond: true }`. NAC: `if (second && !p.star?.noSecond) blessTarget(world, hero, skill, second);`.
- **Text:** "蛇紋祝禱的攻擊速度加成 +{spct.values}，但不再同時祝禱第二個目標".

### star.0235 nac_call_effect — OK
Leaf hound bite `summonerAttackEffect = 0.3`, type Others → `dmgField bite.attackEffect 0.3`. The summon hit is not tagged basic, so `combat.js:205` dispatches it as `"others"` with strength 0.3. OK.

### star.0236 nac_call_frenzy — VALUE (minor)
- **Spec:** On spawn, `ReduceDuration(3)` and Haste 50 lasting `hasteDuration 5 + spawnDuration + dazeAfterSpawnDuration` (SUP:29–33).
- **Ours:** `houndLife −3` and haste 50% for 5 s (NAC:192). The extra post-spawn time is missing. Our summons have a 0.3 s spawn stagger (SUMN spawn `staggerUntil +0.3`).
- **Fix:** NAC:192: use `(p.star.spawnHasteTime ?? 5) + 0.3`. The spawn-animation length is unknown, so treat 0.3 as an assumption.

### star.0237 nac_call_more — TEXT
- **Values:** OK. +1 charge, `maxCount` 5→6, life −3 (stacks with 0236).
- **Text:** "林喚" → "葉犬令".

### star.0238 nac_call_pack — MISSING | BEHAVIOR | TEXT
- **Spec:** Count the hero's own **leaf hounds** (ref_00903 whose caster is this hero). At ≥ 4 (SUP:95): hero `abilityPowerPercentage +15` (SUP:96), and **each** valid hound gets armor +40 (SUP:107), registered once per hound. Below the threshold, everything is revoked.
- **Ours:** SKL:111 `packAp` counts **all** own summons (`summonerId` / `ownerId`), not only leaf hounds, and applies hero AP +15%. Hound armor +40 is missing.
- **Fix:** in `packAp`:
  - Filter `e.type === "summon" && e.kind === "leafHound" && e.ownerId === h.id`.
  - While on, for each such hound call `buffAny(w, hound, "armor", 40, 0.6, "packArmor")` every 0.5 s poll. Summon armor reads `buffSum(... "armor")` at SUMN:84.
  - Add param `armor: 40` in DATA:221 and pass it in `packAp`.
- **Text:** "林喚" → "葉犬令". Add "並讓每隻葉犬護甲 +40".

### star.0239 nac_forest_dust — OK
In zone_0005 (= `zone.duskhusk`, `sourceRef zone.0005`): move speed +12 and 1 dust per monster kill (SUP:69–71). DATA:222 → MORE:297 (`zoneId` comes from `encounters.js` even in rooms with no encounter). OK. Assists do not exist in single player.

### star.0240 nac_forest_shop — OK
In the forest, `buyPriceMultiplier *= 0.5` (SUP:33). DATA:223 `shopZoneDiscount 0.5`. OK, apart from the additive-combination note at the top.

### star.0241 nac_forest_start — OK
On reaching zone_0005, +160 dust. DATA:224 `zoneDust` with `zone` → `star_effects.js:42`. OK.

### star.0242 nac_summon_gold — OK
Monster kill where the killing actor's `firstEntity` is a Summon, 25% chance → 4 gold (SUP:33). MORE:404 uses `hit.tags.summon` (summon attacks). OK. The spec counts any summon-sourced kill, not only basic attacks, but in our code only summon attacks carry `tags.summon` anyway.

### star.0243 nac_ally_unstoppable — BEHAVIOR
- **Spec:** Triggers on the hero's `OnDoHeal` or `OnGiveShield` to any non-enemy target (SUP:55/63), and on any beneficial StatusEffect the hero creates on a non-enemy (SUP:71). **There is no self exclusion**: the hero's heals, shields and buffs on itself count. The effect is unstoppable for 2.5 s, ×1.7 for summons (SUP:81). Per-target cooldown is 5 s, cleared on room load.
- **Ours:** MORE:416 listens to `hmOnBenefit`, which only Nachia's own skills fire through `notifyBenefit`. It returns early on `target === h` (MORE:419).
- **Fix:**
  - Remove `target === h ||` at MORE:419. For self, call `grantUnstoppable(w, h, v)`; the hero branch already exists.
  - Optional: also fire from heals and shields that bypass `heroHeal` / `heroShield`. Fully covering "any beneficial status" would need a hook in `addBuff`; mark that ≈.

### star.0244 nac_heal_amp — BEHAVIOR | TEXT
- **Spec:** A dealt-heal and dealt-shield processor on the hero. Heals and shields **the hero gives** are amplified: +15% when the target is the hero, +25% for any other non-enemy target (summons and mates) (SUP:27).
- **Ours:** DATA:227 `mods healAmp / shieldAmp +0.15`. That multiplies heals and shields the hero **receives** from any source, including orbs and other players (`combat.js:270/285`). The ally +25% (`ally` param) is unused, and summons are allies even in single player.
- **Fix:**
  - Add `hero.dealtHealAmp = (target) => …` (array or function) and apply it in `heroHeal` / `heroShield` (`heroes_more_common.js:90/102`): ×1.25 when `target !== hero`, ×1.15 when `target === hero`.
  - Drop the received-heal mods. Self-heals from Nachia skills mostly go through `heroHeal(hero, hero)`.
  - Do not stack 0244 and 0246 with the same `IsAmountModifiedBy` guard (each star guards only itself, so the two multiply).
- **Text:** remove "（單人遊戲只算自己）". Say "你給予的治療與護盾：給自己 +15%、給友方（召喚物、隊友）+25%".

### star.0245 nac_self_waltz — OK
`selfMultiplier = 1` → `flags.selfMul` (NAC:161): shield and haste ×1 on self. OK.

### star.0246 nac_summon_armor — MISSING | TEXT
- **Spec:** Every 0.5 s, if **any** Summon is within 6.5 of the hero (SUP:43; ownership not checked), armor +15. Also a dealt-heal and dealt-shield processor: heals and shields the hero gives to a Summon get +45% (SUP:65).
- **Ours:** DATA:229 `while summonsNear` armor +15 works (MORE:32, own summons only, which is fine in single player). The `heal` param (0.45) is **unused**, so the +45% summon heal and shield amp is missing.
- **Fix:** in `heroHeal` / `heroShield` (same hook as 0244), multiply by `1 + 0.45` when `target.type === "summon"` and the hero has this star. Set e.g. `hero.summonHealAmp = 0.45` from a new `starMods` field, or from a small handler.
- **Text:** add "給召喚物的治療與護盾 +45%".

### star.0247 nac_waltz_armor — OK
Cooldown +1 s (`cooldownOffset`, SUP:25) → dodge recharge +1. Size `+0.25` (SUP:48) → `buffRadius ×1.25`. Armor = `strengthMultiplier × 50` (SUP:56). `ref_00915:43` shows the summon ×2 is a separate factor and `strengthMultiplier` stays 1 for summons. So 50 for summons and mates and `50 × selfMul` for self is correct (NAC:157/163). OK.

### star.0248 nac_waltz_long — OK
`addedCharge −1` and buff duration ×2 (SUP:23/35) → `dodgeCharges −1` and `scale buffTime +1`. OK.

### star.0249 ves_burning_power — VALUE
- **Spec:** AD% +20 while any entity with `fireStack > 0` is within **10** (SUP:40). It is also always on if a lava-land lava or forest fireplace instance exists. Check interval is 0.7 / 1.4 s.
- **Ours:** DATA:234 `nearBurning radius 6` (MORE:31).
- **Fix:** DATA:234 `radius: 10`. Optional: also return true when the room has a `campfire` prop (`draw_world.js` renders kind `"campfire"`), or when in a 熔脊 room with lava hazards. Unsure which of our rooms map to Forest_Fireplace and LavaLand_Lava.

### star.0250 ves_attack_speed — OK
Attack speed +15%. `starAttackSpeed` +0.15. OK.

### star.0251 ves_speed_risk — OK
Max HP −20%, attack speed +30. DATA:236 matches (pct snapshot note at the top).

### star.0252 ves_elite_amp — VALUE
- **Spec:** Max HP −10%. Fire or light damage to `target.IsAnyBoss()` (includes mini-bosses) **or** a Monster with `isHunter` gets amp +0.3 (SUP:36).
- **Ours:** MORE:42 `bossOrHunter`: `target.boss || world.encounter?.hunted`. Mini-bosses are excluded, and every enemy in a hunted room counts as a hunter.
- **Fix:** MORE:42 → `if (c.bossOrHunter && !(target.boss || target.miniBoss || target.hunter)) return false;`. This also affects Mist hunter_bane (MORE:43); another group's call.

### star.0253 ves_ap_to_ad — BEHAVIOR
- **Spec:** A final-stats processor, recomputed live: `AD += AP × 0.4 × (1 + bonusAttackDamagePercentage / 100)` (SUP:22).
- **Ours:** DATA:238 `mods {stat: attackDamage, from: abilityPower, ratio}` (KIT `statDelta`). It is a **one-time snapshot** of AP at `applyStars` time. Any AP gained later is never converted: temporary buffs, level growth, nac-style AP% stars, essences applied after stars. The AD% factor is also missing.
- **Fix:** convert to a polled delta. `every(world, hero, 0.25, …)` computes `want = hero.stats.abilityPower × 0.4`, then adds `want − applied` to `stats.attackDamage`. Our game has no tracked AD% pool, so leave the `(1 + AD%)` factor out as ≈, or use the sum of active `pct` AD mods if one is ever tracked.

### star.0254 ves_sun_armor — BEHAVIOR | TEXT
- **Spec:**
  - On buff BeforePrepare, `disableHaste = true` (SUP:38): the 燼泉禮 buff gives **no attack speed**.
  - When the buff is created, it gives a StatBonus for its lifetime (6 s): `attackDamagePercentage = buff.hasteAmount` (11+4L) and `armorFlat = nonBossHits × 10 + bossHits × 40`. The hit counts come from that cast's explosion (SUP:49).
- **Ours:** DATA:239 `onHit armorBuff +10/+40 for 5 s` (SKL:172). Haste stays on, there is no AD%, the duration is 5 s instead of the buff's 6 s, and each hit is a separate armor stack. Bug: `onSkillHit` also fires for every bonus fire hit (`dmg.bonus` strikes use the same skill and slot, VES:296), so armor keeps piling up on every attack effect.
- **Fix:**
  - DATA: `flags: { sunArmor: true, perHit: 10, perBoss: 40 }` and drop `onHit`.
  - VES `sunRite.use`: count blast victims in the blast `onHit` (`boss` = `t.boss || t.miniBoss`, unsure whether IsAnyBoss applies here).
  - If `p.star?.sunArmor`: replace the attackSpeed `addBuff` with `addBuff(w, hero, "attackDamagePct"…)`, or an AD flat equal to `stats.attackDamage × haste`, plus `setArmorBonus(w, hero, key + ":armor", n × 10 + b × 40, remaining buff time)`.
  - Apply these after the blast resolves (the blast fires 0.05 s after the buff is pushed). Evict them together with the buff (VES:325 eviction loop).
- **Text:** "燼泉禮的增益不再加攻速，改為攻擊力 +（攻速加成值）%，並依開場爆炸命中數加護甲（每個 +10、首領 +40）".

### star.0255 ves_sun_extend — BEHAVIOR | TEXT
- **Spec:** While a buff exists, each attack effect of type **BasicAttackMain** sets `remaining += 0.2 s` on each live 燼泉禮 buff (SUP:40), via `SetTimer(maxDuration, remaining + 0.2)`. Unsure whether it is capped at `maxDuration`; the call passes `maxDuration` as the first argument.
- **Ours:** DATA:240 `scale duration 0.3`, a hard-coded flat +30%. `values` 0.2 is unused.
- **Fix:**
  - DATA: `flags: { extendOnBasic: "values" }` and drop `scale`.
  - VES `sunRite.init` `onAttackEffect`: `if (info.type === "basicMain" && p.star?.extendOnBasic)`, then for each live `st.buffs` entry add `b.until += ticks(0.2)`. Also extend the matching `hero.buffs` entry (same key), and extend the cooldown lock (`skill.state.cdLockUntil` / `cooldownUntil`) for the newest buff.
- **Text:** "燼泉禮增益期間，每次普攻主目標觸發攻擊效果，增益時間 +{s.values} 秒".

### star.0256 ves_sun_end — BEHAVIOR | MISSING | TEXT
- **Spec:**
  - Explosion `dmgFactor ×1.5` (SUP:46), for the explosion only.
  - Buff duration ×0.34 (SUP:41).
  - When **each** buff is destroyed, by expiry or by eviction past 6, and the hero is alive and not knocked out: create a new explosion at the hero's position with `skipBuff = true` (no new buff, no cooldown lock) (SUP:60). It is the same explosion type, so it also gets ×1.5, knockback and taunt.
- **Ours:** DATA:241 `dmgAmp 0.5` is applied to **all** 燼泉禮 hits, including the on-attack-effect bonus fire damage (wrong). Duration ×0.34 is correct. The end explosion is missing.
- **Fix:**
  - DATA: replace `dmgAmp` with `dmgScale: { blast: "values" }` and add `flags: { endBlast: true }`.
  - VES `sunRite`: factor the blast strike into `blast(w, hero, skill)`.
  - When pushing a buff, `schedule(w, p.duration, …)` to call `blast` if that buff is still in `st.buffs`; the scheduled call removes the buff. In the eviction loop (VES:325), call `blast` for each evicted buff. Check `hero.alive`.
- **Text:** add "每份增益結束時在身邊再爆炸一次".

### star.0257 ves_sun_speed — VALUE | TEXT
- **Spec:** When the buff is created, `DoSpeed(buff.hasteAmount × 0.5)` (SUP:34): move speed +(11+4L) × 0.5 %, for that buff's lifetime.
- **Ours:** DATA:242 `onCast moveBuff 15% for 6 s`. At L1 that is 15% where the spec gives 7.5%. `values` is unused.
- **Fix:**
  - DATA: `flags: { moveRatio: "values" }` and drop `onCast`.
  - VES `sunRite.use`, next to the attackSpeed `addBuff`: `if (p.star?.moveRatio) addBuff(w, hero, "moveSpeed", haste × ratio, p.duration, { key: key + ":mv" })`. Evict it with the buff.
- **Text:** "燼泉禮增益期間移動速度 +（攻速加成 × {spct.values}）".

### star.0258 ves_cruel_cold — MISSING | TEXT
- **Spec:**
  - The skill's Fire tag becomes Cold, and the actual damage becomes cold.
  - `stunDurationOffset += 2` on both ends (SUP:50).
  - The charge buff's `armorAmount ×1.5` (SUP:54).
- **Ours:** DATA:243 `element cold`: `convertElement` is honoured at `combat.js:95`, and `stunMin` / `stunMax +2` are correct. **The armor ×1.5 is missing.** `params.dmg.*.element` also stays "fire", so things like `countElementSkills` and shop element checks still see a fire skill.
- **Fix:** DATA:243 add `armorAmp: 0.5, scale: { armorBase: "armorAmp", armorPerLevel: "armorAmp" }, dmgSet: { element: "cold" }`. `scorchSlam` reads `p.armorBase + p.armorPerLevel × L` (VES:153).
- **Text:** "灼輪壓的傷害轉為寒冷，暈眩 +{s.values} 秒，蓄力中護甲 +50%".

### star.0259 ves_cruel_linger — MISSING | TEXT
- **Spec:** `buffLingerDuration = 2.5` (SUP:34). When the slam instance ends, the charge buff se_Q_CruelSun_Armored, which holds **both** unstoppable and armor, is set to expire 2.5 s later instead of being destroyed (`ref_00918.cs:138–140`).
- **Ours:** DATA:244 `onCast unstoppable 2.5 s` only. The armor is removed immediately at release (VES:164).
- **Fix:**
  - DATA: `flags: { linger: "values" }` and drop `onCast`.
  - VES `scorchSlam.recast`: if `p.star?.linger`, instead of `hero.armor -= scorchArmor` plus `releaseUnstoppable` now, schedule both after `linger` seconds. The scheduled removal must check that this is still the same hero object. The VES:162 pattern stores `hero.scorchArmor`; guard against a new charge starting within the linger window by re-adding instead of double-removing.
- **Text:** "灼輪壓結束後 {s.values} 秒內仍保有不可阻擋與蓄力護甲".

### star.0260 ves_cruel_move — MISSING | TEXT
- **Spec:** `enableMovement = true` and `disableArmor = true` (SUP:34–35): no armor while charging. Shockwave `damageMin` / `damageMax` ×1.25 (SUP:39).
- **Ours:** DATA:245 `dmgAmp 0.25` is correct, since the shockwave is the skill's only damage. The **armor penalty is missing**. The movement unlock is already granted to everyone by user rule 6 (project exception; not a diff).
- **Fix:** DATA add `flags: { noArmor: true }`. VES:153: `const armor = p.star?.noArmor ? 0 : p.armorBase + p.armorPerLevel * skill.level;`. Flag for the user that with rule 6 this star is now only "+25% damage, no armor".
- **Text:** "灼輪壓傷害 +{spct.values}，但蓄力中不再增加護甲".

### star.0261 ves_disc_far — BEHAVIOR | TEXT
- **Spec:**
  - Cast range ×1.3 (SUP:26) and max HP −15%.
  - Before the jump, `r = clamp01((dist(target or point, hero) − 3) / (8.5 − 3))` (SUP:64).
  - Stomp `damageMultiplier ×(1 + r × 1.5)` (SUP:69) and stomp radius ×(1 + r × 0.5).
- **Ours:** DATA:246 range ×1.3 and HP −15% are correct. The distance bonus is `hitAmp {amp 0.75, far 4}`, checked at hit time as `dist(hero, target) >= 4` (MORE:50). The hero has already leapt to about 1 tile from the target by then, so the check essentially **never passes**. There is no radius scaling and the amp value is wrong.
- **Fix:**
  - DATA: drop `hitAmp` and add `flags: { farDmg: 1.5, farRadius: 0.5 }`.
  - VES `vowLeap.use`: after `d` is computed (VES:184), `const r = p.star?.farDmg ? clamp((d - 3) / 5.5, 0, 1) : 0;`.
  - In `stomp`, set `shape.r = p.radius * (1 + r * p.star.farRadius)` and pass `amp: r * p.star.farDmg` through `each` on both halves.
- **Text:** "最大生命 −15%，封爐律施放距離 +30%；躍得越遠，踏擊傷害最多 +150%、範圍最多 +50%（3 格起算，8.5 格達上限）".

### star.0262 ves_disc_point — TEXT (+ minor BEHAVIOR)
- **Spec:**
  - Cast method changes from Target to **Point**, clamped (SUP:21).
  - Preview radius ×1.2 and stomp `radiusMultiplier ×1.2` (SUP:52).
- **Ours:** DATA:247 `scale radius 0.2` gives stomp radius ×1.2, which is correct. Our 封爐律 already allows casting without a target: it uses the cursor point when no enemy is within 2.5 of the cursor. So the "point cast" is effectively there already. The minor gap: with a Point cast the spec lands at the point (`info.target` is null). Ours still snaps to the nearest enemy within 2.5 of the cursor (VES:176–178).
- **Fix:**
  - DATA: add `flags: { pointCast: true }`. VES `vowLeap.use`: `if (p.star?.pointCast) target = null;` so it uses `pt`.
  - Text: remove "（「沒有目標也能施放」需要改技能處理器，尚未做）" and use "封爐律改為指定地點施放，踏擊範圍 +{spct.values}". This player text currently contains 「尚未」.

### star.0263 ves_disc_melee — MISSING | TEXT
- **Spec:** +1 charge, HardCC tag, cast range ×0.5 (SUP:28). Stomp `stunDuration = 1` (SUP:57) **and `knockupAmount = 1.5`** (SUP:58).
- **Ours:** DATA:248 charges, range and stun 1 s are present; the stun is applied via `onSkillHit` on both stomp halves, which refreshes it at +0.36 s, a minor issue. **Knockup 1.5 is missing.**
- **Fix:** DATA: `flags: { stompStun: "stunTime", stompKnockup: 1.5 }` and drop `onHit`. VES `stomp`, first strike only: `each: () => ({ hitstop: 0.07, ...(p.star?.stompKnockup ? { knockup: p.star.stompKnockup } : {}) })` and `onHit: t => applyStatus(stun, p.star.stompStun)`.
- **Text:** "戒律" → "封爐律". Add "擊飛".

### star.0264 ves_sanct_offense — MISSING | TEXT
- **Spec:**
  - Ground `startShield = 0` (SUP:28): no opening shields.
  - Buff `disableUnstoppable` (SUP:32), `armorAmount = 0` (SUP:33), and haste ×1.5 (SUP:34).
  - Buff Created adds `everyFourAttackStartIndexFlat +1` (SUP:44). This is a stat on the every-4th-attack counter; the supplement warns not to treat it as an extra attack.
- **Ours:** DATA:249 has haste ×1.5 only. Shields, armor (self ×2 and mates) and self-unstoppable all remain, so the star is strictly better than spec. The combo bonus is missing.
- **Fix:**
  - DATA: add `flags: { offense: true }`.
  - VES `anvilSanctum.use`: skip the three `addShield` calls if `p.star?.offense`.
  - VES `anvilSanctum.tick`: `want.armor = 0` when offense, and skip `holdUnstoppable`. In the mate loop, skip `setArmorBonus`.
  - Combo: while `skill.state.buffUntil > tick`, set `hero.everyFourStartBonus = 1` (0 otherwise). Then in `maceBasic.use`, when the index wraps (`(index + 1) % 4 === 0`), set `hero.combo.index = bonus` instead of 0. My reading is that the 4th-attack counter restarts at 1, so empowered hits come every 3 swings while on the field. **Unsure of the exact semantics**; verify against Vesper's every-four reference before implementing.
- **Text:** "護爐境：攻速加成 +50%，但不再給護盾、護甲與不可阻擋；在場內時第四擊提早一擊".

### star.0265 ves_sanct_invuln — BEHAVIOR | TEXT
- **Spec:**
  - `groundDuration × (1 − 0.5)` (SUP:25).
  - The field buff gets `doInvulnerable = true` (SUP:29). `ref_00924.cs:59–61` calls `DoInvulnerable()` for **every** buff victim, not only the caster (only unstoppable is caster-only, line 63).
  - So invulnerability lasts as long as the field buff on each beneficiary: refreshed every 0.125 s while inside, then 0.4 s linger after leaving.
- **Ours:** DATA:250 duration ×0.5 is correct. `onCast invuln 1.5 s` (SKL:192) makes only the caster invulnerable, only for 1.5 s, whether or not they are inside the field.
- **Fix:**
  - DATA: `flags: { invuln: true }` and drop `onCast`.
  - VES `anvilSanctum.tick`: while `on`, `hero.invulnUntil = Math.max(hero.invulnUntil, skill.state.buffUntil); hero.dodgeInvuln = false;`.
  - In the mate loop, also set `mate.invulnUntil = Math.max(mate.invulnUntil, tick + ticks(p.linger))`.
- **Text:** "護爐境持續時間 −{spct.values}，但站在聖域上的友方無敵".

### star.0266 ves_sanct_point — MISSING | BEHAVIOR | TEXT
- **Spec:**
  - Config 0 and config 1 become a **Point** cast with range 13 (SUP:24/26). The field is placed at the cursor, and the recast moves it to the cursor.
  - Ground `cooldownReductionRatioByExplosionAlly = 0.12` and `…Enemy = 0.06` (SUP:46–47).
  - In `ref_00923.cs:151–167`, after the opening shields: `ApplyCooldownReductionByRatio(trigger, 0.12 × count of Self|Ally entities in the field)`. The count includes the caster and summons. After the 0.3 s blast: `ApplyCooldownReductionByRatio(trigger, 0.06 × enemies hit)`. That is one reduction each, summed linearly. The ratio is of the max cooldown; ours has the same semantic in `cutByMaxRatio` (`heroes_more_b_util.js:73`).
- **Ours:** DATA:251 `onHit cdrPerHit 0.06` (SKL:161) calls `cutCooldownRatio` per enemy hit. For ultimates that goes to `reduceUltimate`, which **returns early while the ultimate charge is locked** (`ultimate_charge.js:96`), and 護爐境 is locked for the whole field duration. So the effect is currently a **no-op**. The ally part (0.12) and the point cast are missing. Remaining-based versus max-based is moot until it works.
- **Fix:**
  - DATA: `flags: { pointCast: 13, cdrAlly: 0.12, cdrEnemy: "values" }` and drop `onHit`. Set `values` to `[0.06]`; it already is.
  - VES `anvilSanctum.use`: if `pointCast`, put the ground at `aimPoint(hero, 13)` instead of `hero.x/y`. The self-shield checks already measure distance to the ground, so that still works. In `recast`, set `g.tx/ty = aimPoint(hero, 13)`.
  - Count allies in the field (hero if inside, mates via `sanctumMates`, own summons inside the radius). Count enemies hit by the burst.
  - Bank `skill.state.pendingCdr = 0.12 × allies + 0.06 × enemies`. When the lock ends (ground destroyed, in `tick`'s `else if (g)` branch), call `reduceUltimate(world, skill, skill.state.ultReq × pendingCdr)` after the lock clears.
  - **Unsure** how the original applies a reduction during a cooldown lock. Banking it is the closest working approximation.
- **Text:** remove "（「指定地點施放」需要改技能處理器，尚未做）", which contains 「尚未」. New text: "護爐境改為指定地點施放（13 格）；開場每有一個友方在場內冷卻 −12%，爆炸每命中一個敵人 −6%".

### star.0267 ves_shop_discount — OK
Price ×(1 − 0.25). DATA:252 `shopDiscount 0.25`. OK (additive-combination note at the top).

### star.0268 ves_start_gold — OK
+200 gold at run start. `startGold` (`star_effects.js:31`). OK.

### star.0269 ves_armor — OK
Armor +12. OK.

### star.0270 ves_low_hp_armor — OK
Armor +30 while `isLowHealth` (threshold 0.35) (SUP:26). DATA:255 `hpBelow 0.35`. OK.

### star.0271 ves_heavy_shield — BEHAVIOR | TEXT
- **Spec:** Only the 破陣踏 (skill.0065, se_M_Charge) shield: `gainedShieldMaxHpRatio ×1.75` (SUP:27) and `shieldDuration ×2.5` (SUP:28).
- **Ours:** DATA:256 `mods shieldAmp +0.75` multiplies **every** shield the hero receives (`combat.js:285`). The duration change is missing.
- **Fix:** DATA:256 change behavior to `starSkillMods` with `extra { skillRef: "skill.0065" }` (same pattern as nac_self_waltz) and params `{ values: [..., 0.75], dur: 1.5, scale: { shieldRatio: "values", shieldTime: "dur" } }`. `anvilCharge` reads `p.shieldRatio` and `p.shieldTime` at VES:96. The result is 0.175 max HP for 3.75 s.
- **Text:** "破陣踏的護盾量 +{spct.values}，持續時間 +150%".

### star.0272 ves_fire_resist — VALUE (minor)
- **Spec:** `if (actor is burn status ref_00849)`: reduce by 0.9. `else if (element == Fire)`: reduce by 0.7 (SUP:34/38). So *any* non-burn fire damage, including non-burn fire DoTs such as fire ground, gets −70%.
- **Ours:** DATA:257 `takenAmp [{ -0.7, element fire, dot: false }, { -0.9, skill burn, dot: true }]` (MORE:84). Non-burn fire DoT ticks (`tags.dot`, element fire, `tags.skill !== "burn"`) get no reduction.
- **Fix:** add a `notSkill` field to `takenAmp` (MORE:84, `if (c.notSkill && hit.tags?.skill === c.notSkill) return amount;`). Change the first entry to `{ amp: "-values", element: "fire", notSkill: "burn" }`.

### star.0273 ves_health — OK
Max HP +140. OK.

### star.0274 ves_scaling_armor — VALUE
- **Spec:** Armor = 4 × (number of thresholds 5 / 10 / 15 / 20 reached), capped at 4 steps = 16 (SUP:52).
- **Ours:** `starScalingStat` (`src/sim/stars.js:43`) gives `v × floor(level / 5)` with no cap. `MAX_LEVEL` is 30 (`progression.js:22`), so ours reaches 6 steps (24) at level 30.
- **Fix:** add param `maxSteps: 4` to DATA:259 and apply `Math.min(maxSteps, floor(lvl / 5))` in `starScalingStat`. Other `per5` stars share the handler (`scaling_ad`, `scaling_ap`, Mist / Yubar); their auditors should confirm the same cap. If they do, make it the default.

### star.0275 ves_scaling_hp — VALUE
- **Spec:** `maxHealthFlat = (level − 1) × 25` (SUP:25).
- **Ours:** `starScalingStat` perLevel gives `v × level` (`stars.js:43`), and run-layer `starMaxHp` also uses `v × heroLevel` (`stars.js:131`). That is +25 HP too much at every level.
- **Fix:** add param `levelOffset: 1` (DATA:260). In `starScalingStat`, `bonusAt = v × (lvl − offset)`, and in `starMaxHp`, `v × (heroLevel − offset)`. Generic `scaling_health` and Cetus `scaling_hp` share this path; their auditors should confirm, and if they agree, make offset 1 the default.

### star.0276 ves_slow_sturdy — OK
Max HP +20% and move speed −20%. DATA:261 matches.

---
## Summary
- **OK (20):** 0222, 0224, 0228, 0231, 0235, 0239, 0240, 0241, 0242, 0245, 0247, 0248, 0250, 0251, 0267, 0268, 0269, 0270, 0273, 0276.
- **Text-only (3):** 0229, 0232, 0237 (wrong skill name in the description).
- **VALUE:** 0230, 0236 (minor), 0249, 0252, 0257, 0272 (minor), 0274, 0275, 0226.
- **BEHAVIOR:** 0223, 0226, 0230, 0233, 0238, 0243, 0244, 0253, 0254, 0255, 0256, 0261, 0262 (minor), 0265, 0266, 0271.
- **MISSING:** 0225, 0227, 0234, 0238, 0246, 0256, 0258, 0259, 0260, 0263, 0264, 0266.
- **TEXT:** 0223, 0225, 0226, 0227, 0229, 0230, 0232, 0233, 0234, 0237, 0238, 0244, 0246, 0254–0266, 0271. Player text in 0262 and 0266 contains 「尚未」, and 0225 leaks a code identifier.
