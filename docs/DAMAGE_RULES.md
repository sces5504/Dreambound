# 傷害與能力類型規格（唯一依據）

> 依規格包 DAMAGE_SYSTEM.md、STATS_SYSTEM.md、ELEMENTAL_STATUS.md、docs/spec/HEROES.md 整理。
> 程式實作：`src/sim/combat.js`（dealDamage）、`src/sim/skills/skill_common.js`（specDamage／skillDamage／成長）、
> `src/sim/statuses.js`（元素層數）、`src/sim/essences.js`（gemValue）、`src/ui/describe.js`（說明卡用同一公式）。
> 改公式時，程式、說明卡、本文件三處一起改；`npm test` 會檢查回放基準。

## 1. 能力數值（Stat）

| 名稱 | 鍵 | 說明 |
|---|---|---|
| 攻擊力 AD | `attackDamage` | 物理技能與普攻的係數基準 |
| 法力 AP | `abilityPower` | 魔法技能的係數基準 |
| 最大生命 | `maxHp` | 「額外生命」＝目前最大生命 − 角色等級成長後的基礎生命（`baseMaxHp`） |
| 護甲 | `armor` | 減傷，見 §4 |
| 暴擊率 | `critChance` | 0–1；基礎 0 |
| 暴擊倍率 | `critMultiplier` | 基礎 2 |
| 攻速 | `attackSpeed` | 倍率，基礎 1；Haste/100 加到攻速；普攻冷卻與通道 ÷ 攻速 |
| 技能急速 | `skill.haste` | 冷卻 × 1/(1+急速/100)；每技能等級 +6 |
| 移速 | `moveSpeed` | 格／秒 |

英雄等級成長（n＝等級−1）：`(基礎 + 每級固定·n) × (1 + 每級百分比·n/100)`（`src/sim/progression.js` statAtLevel）。

## 2. 傷害係數（技能資料 `params.dmg.<名字>`）

```
{ ad, ap, bonusHp, m, type, element, canCrit, critFlag, amp }
基礎傷害 = (ad·AD + ap·AP + bonusHp·額外生命) × 成長
成長（SkillDefault）= 1 + 0.25 · m · (技能等級 − 1)       m 預設 1；m=0 表示不隨等級成長（NS）
```

- **類型 type**：`physical`（物理）／`magic`（魔法）／`true`（純粹，無視護甲）。沒寫時：ad > 0 → 物理，否則魔法。
- **元素 element**：`fire` 火焰／`cold` 寒冷／`light` 光／`dark` 暗；沒寫＝無元素。精華「燼脈砂」可把技能命中轉成火焰。
- 普攻：1 AD 物理（`params.ratio` 預設 1），帶 `basic` 標籤。

## 3. 一次命中的結算順序（combat.js dealDamage）

1. 目標無敵（含迴避中）→ 無效；迴避中被打到算「見切」（只有顯示回饋）。
2. 格擋（迎刃）：來源在正面 → 擋下；「從天而降」的攻擊（unblockable）不能擋。
3. **暴擊判定**：`forceCrit` → 必暴；普攻消耗強制暴擊次數；`canCrit` 時擲骰 < 暴擊率。普攻的暴擊在出手時已決定（rollBasicCrit：暴擊時窗、每第 N 發必暴、強制暴擊次數、擲骰）。
4. **放大**：`amp = (1+hit.amp) × Π(1+精華 amp)`；精華可加 `flat`（固定值）與 `critFlag`。
5. 光／暗：目標同元素層數 × 0.05 放大；≥3 層標為暴擊。
6. `傷害 = (基礎 + flat) × amp`；**真暴擊** ×暴擊倍率；`critFlag`（暴擊旗標）只標記為暴擊、**不再加倍**。
7. 易傷、硬直易傷 ×(1+值)。
8. **護甲**：非純粹傷害 × 100/(100+護甲)（物理與魔法都受護甲影響；負護甲增傷）。四捨五入，最少 1。
9. 護盾先吸收，剩下扣生命；然後施加元素層數（§5）。
10. 擊飛（短暫暈眩）、擊退（不可阻擋的目標不受影響）、打擊停頓。
11. 觸發英雄的命中鉤子（被動、精華）；死亡處理（經驗、回復球、召喚物一起死）。

## 4. 敵人數值

- 敵人 AD／AP＝基礎 × 區域傷害倍率（森林 0.917）× (1+難度強度%)；生命 × (1+難度生命%)。難度表見 `src/run/difficulty.js`。
- 敵招傷害＝係數 × AD 或 AP（見 docs/spec/ENEMIES.md）。小頭目：+1300 生命、強度 +20%、攻速 +15%。

## 5. 元素與狀態

| 元素 | 最大層數 | 持續 | 效果 |
|---|---|---|---|
| 火焰 | 1000 | 5 秒（英雄 ×0.7） | 第一層必加，之後擲骰 < proc 才加；每 0.25 秒灼燒 |
| 寒冷 | 1 | 5 秒 | 移速 −35%（英雄 ×0.6、首領 ×0.35 強度）、攻速 −15% |
| 光 | 5 | 10 秒 | 光屬性傷害依層數放大，≥3 層暴擊 |
| 暗 | 5 | 10 秒 | 暗屬性傷害依層數放大，≥3 層暴擊 |

暈眩、定身、緩速、流血見 `src/sim/statuses.js`；不可阻擋的目標免疫暈眩、定身與擊退。

## 6. 精華數值（GemDefault）

`值 = 基礎 × (1 + 0.00999999 · m · max(品質, 1))`；資料寫 `{ base, m }`。同種精華合併品質 `max(a+b, max(a,b)+1)`。

## 7. 標籤（tags）

`basic` 普攻、`slot` 技能槽（決定哪個槽的精華生效）、`skill` 技能行為名、`effect` 攻擊效果強度（>0 才觸發「攻擊效果命中」類被動與精華）、`proc` 觸發係數、`heavy` 重擊顯示、`unblockable` 不能格擋。

## 8. 觸發規則（什麼會觸發什麼）

> 依規格 DAMAGE_SYSTEM.md（DamageData：procCoefficient、attackEffectStrength、attackEffectType、attributes）與
> behavior/csharp 全部 105 個 Gem_*.cs 用到的事件歸納。玩家在說明卡（`src/ui/item_view.js` rulesHtml）與圖鑑「規則」頁看得到。

### 8.1 每一段傷害的欄位（技能資料 `params.dmg.<名字>`，**必填**）

| 欄位 | 範圍 | 意義 | 規格對應 |
|---|---|---|---|
| `attackEffect` | 0–1 | 攻擊效果強度；> 0.001 才觸發「攻擊效果」類效果 | attackEffectStrength（DoAttackEffect clamp01） |
| `proc` | 0–1 | 觸發係數：機率型效果的觸發機會（火焰加層：目標已有火焰時擲骰 < proc） | procCoefficient |
| `chain` | true/false | 連鎖傷害：由其他效果引發，不再觸發命中類效果（防無限循環） | 本作的 procs:false |
| `type`／`element` | 見 §2 | 類型與元素 | attributes／elemental |

普攻固定：物理、1 AD、proc 1、攻擊效果強度 1；主目標＝basicMain，其他目標＝basicSub（規格 AttackEffectType）。
技能傷害的攻擊效果類型＝others。流血等持續傷害是連鎖、強度 0。

### 8.2 觸發時機（精華資料 `trigger`，**必填**；`scope`：skill＝所在技能／holder＝角色）

| trigger | 何時 | 規格事件 | 本作掛點 |
|---|---|---|---|
| `damageMod` | 此技能的傷害計算時修改（增傷、固定值、暴擊旗標） | dealtDamageProcessor | skill.hitMods／hero.globalHitMods |
| `cast` | 施放此技能完成時 | OnCastComplete | skill.onCast（castComplete） |
| `skillHit` | 此技能造成傷害之後 | OnDealDamage／ActorEvent_OnDealDamage | skill.onSkillHit |
| `basicFire` | 普攻出手時 | EntityEvent_OnAttackFired | hooks.onBasic／onBasicFire |
| `basicHit` | 普攻命中時 | EntityEvent_OnAttackHit | hooks.onBasicHit；tags.basic |
| `attackEffect` | 任何攻擊效果強度 > 0 的命中 | OnAttackEffectTriggered | hooks.onAttackEffect（strength、type） |
| `takeDamage` | 持有者受傷時 | EntityEvent_OnTakeDamage | hero.incomingMods／hurtTick |
| `kill` | 擊殺時 | ClientHeroEvent_OnKillOrAssist | hooks.onKill |
| `crit` | 暴擊時 | （dealtDamageProcessor 讀 IsCrit） | hooks.onCrit |
| `heal`／`shield` | 治療、護盾相關 | dealtHealProcessor／OnTakeShield／OnGiveShield | healAmp／shieldAmp |
| `status` | 對目標施加狀態時 | ClientEntityEvent_OnStatusEffectAdded | （之後的精華用） |
| `passive` | 常駐數值（急速、移速…） | OnEquipGem | applyEssences |

### 8.3 規則

1. 命中類效果（hooks.onHit、onCrit、onAttackEffect、skill.onSkillHit）只對 `chain` 為否的傷害觸發。
2. 攻擊效果在傷害結算後觸發，目標被打死也會觸發（規格：TriggerAttackEffects 不看目標死活）。
3. `damageMod` 只作用在帶有該技能槽標籤（tags.slot）的傷害；scope=holder 的精華作用於角色全部傷害。
4. 架式替換的普攻（冰拳、風痕前衝斬）仍算普攻（tags.basic），所以會觸發普攻類效果。
5. 被動技能的追加傷害（守鋒破綻、先鋒權、蓄雷鰭光彈…）依資料：連鎖者不再觸發命中效果。
6. 描述標籤（終極、火焰、寒冷、光、暗、攻擊效果、硬控、治療、護盾、位移）由資料自動推導（`src/content/content_tags.js`）。
