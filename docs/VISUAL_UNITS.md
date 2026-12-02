# 外觀翻新：逐項紀錄（60 個敵人／首領）

> 用途：外觀翻新 V3／V4 的進度表與驗收紀錄（規格包 `VISUAL_ACCEPTANCE.md` 要求逐 ID 保留）。做法與規則在 `docs/VISUAL_STYLE.md`，階段在 `docs/PLAN.md`。
> 每做完一區就把該區每一列的「狀態」改成：做完｜動作樣式（哪幾招共用哪個樣式）｜保留的外觀旗標｜沒做或沒驗到的。

## 怎麼讀這張表

- **繪製器**：`src/content/` 素材綁定裡的 `painter` 名稱。翻新時**名稱與匯出的函式名稱都不改**（原地重寫），所以內容綁定與測試的 import 不用動。
- **舊圖**：翻新前待機圖的寬×高、腳底錨點到左／右／上緣的像素數；「離地」＝腳底錨點到圖最下緣的空隙（浮空的單位）。
  新圖要對齊同一個落腳點與差不多的佔地（判定半徑不變，1 格＝16 像素），不然打中的位置看起來會落在空氣上。
- **招式**：模擬裡 `startAction` 的名稱（規格包 `enemy_animation_bindings.json` 的 moveKeys）。不是每招一套動畫：幾招共用一個動作樣式（`pose.move`）。
- 首領的外觀旗標（`pose.flags`＝模擬的 `e.drawFlags`、`pose.armorBroken`）每一個值都要畫得出看得出差別的圖。

### 暮穗林

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.bristlefoot` | 棘足 | `bristlefoot` | 32×31；16／15／27 | 0.5 | bite、charge | 做完 |
| `enemy.buttonback` | 鈕甲 | `buttonback` | 30×21；14／15／19 | 0.45 | nip | 做完 |
| `enemy.mossbladder` | 苔囊 | `mossbladder` | 41×30；19／21／28 | 0.7 | spit、melee、backdash | 做完 |
| `enemy.burlmaul` | 榆槌 | `burlmaul` | 45×59；22／22／57 | 0.9 | swipe、powerBomb、rage | 做完 |
| `enemy.slatepincer` | 磐鉗 | `slatepincer` | 46×32；22／23／30 | 0.85 | lunge、jump | 做完 |
| `enemy.riftcrown` | 裂冠（首領） | `riftcrown` | 61×75；30／30／73 | 0.9 | dashAttack、blink、delayedAttack、mainSkill、missiles、stomp、spawn、altSkill、lines、trackingStomp、specialAttack | 做完 |

### 靛痕庭

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.hangblade` | 懸刃侍 | `hangblade` | 24×34；7／5／31；離地 6 | 0.45 | charge、kite | 做完｜一種樣式：轉平後收 → 整把刺出 |
| `enemy.rentsleeve` | 裂袖刀影 | `rentsleeve` | 28×40；14／13／32 | 0.35 | double、blink | 做完｜一種樣式：收刀到腰側 → 往前橫斬（double 的第二刀維持出手姿勢） |
| `enemy.hookspear` | 鉤矛巡影 | `hookspear` | 36×42；13／19／37 | 0.45 | attack、dash | 做完｜thrust（thrust、dash）、sweep |
| `enemy.inkeave` | 墨簷哨 | `inkeave` | 32×40；13／13／32 | 0.6 | rain、retreat、kite | 做完｜shoot（retreat）、rain（朝天拉弓）；kite 只是走位 |
| `enemy.emberhorn` | 燼角伏獸 | `emberhorn` | 72×56；34／35／47 | 1.5 | entry、swipe、pounce、fireRain | 做完｜swipe、pounce、roar（fireRain、entry） |
| `enemy.flintseal` | 燧紋守者（首領） | `flintseal` | 80×84；33／32／64 | 0.75 | stepArc、gatherSeal、wheelSweep、palms、rockLines、lightSpear、smokeFan、unionFist、flintRush、sealCollapse | 做完｜palm（palms、lightSpear、smokeFan、unionFist、flintRush）、sweep（stepArc、wheelSweep）、seal（gatherSeal、rockLines、sealCollapse、phase）；狂暴沿用腳下怒氣與發光點變亮 |
| `enemy.foldedge` | 折鋒游衛（首領） | `foldedge` | 64×92；17／30／71 | 0.75 | slantStep、curveStep、lineThrust、rockHammer、hangingBlades、twinReturn、shadowShift、backCut、spearMark、refractArray | 做完｜thrust（slantStep、curveStep、lineThrust、backCut、twinReturn）、hammer（rockHammer：武器換成石錘）、cast（hangingBlades、refractArray、shadowShift、spearMark、phase） |

### 礦潮穴

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.ashwing` | 灰絨掠翼 | `dcAshwing` | 34×30；16／16／28；離地 11 | 0.4 | bite、dash | 做完｜一種樣式：兩翼往後上方收 → 收翼俯衝；四格拍翼 |
| `enemy.cragclaw` | 裂岩伏爪 | `dcCragclaw` | 46×30；17／15／24 | 0.85 | lunge、jump | 做完｜預設＝前足抬起再砸下；jump＝收足壓低再彈開；破甲＝岩甲碎裂、露出發亮內殼 |
| `enemy.gloomshard` | 幽晶碎核 | `dcGloomshard` | 36×42；14／12／33；離地 17 | 0.6 | bolt、barrage、teleport | 做完｜預設＝單手聚光推出；both（barrage）＝雙臂張開 |
| `enemy.misttail` | 霧尾潛行者 | `dcMisttail` | 50×22；27／15／12 | 0.6 | stream、kite、camo | 做完｜一種樣式：縮身抬頭、喉嚨亮 → 頭往前送、尾巴反甩（迷彩＝模擬的 alpha，沒動） |
| `enemy.bellwarden` | 沉鐘守衛 | `dcBellwarden` | 46×52；21／20／46 | 0.9 | slam、hypnotize | 做完｜預設（slam）＝身體弓起再沿長軸前頂；hypno（hypnotize）＝膜鰭大張、頭端聚光。造型照規格改成魚龍／骨鰭游獸（舊圖是拿鐘的人形） |
| `enemy.lampseer` | 洞燈司祭（首領） | `dcLampseer` | 76×90；25／34／78 | 0.8 | attack、blink、blinkBarrage、tunnelVision、hallucination、redFissure、greenOrb、substitution、yellowDiagram、purpleOrb | 做完｜cast（attack、redFissure、greenOrb、yellowDiagram、purpleOrb）、gather（tunnelVision、hallucination、substitution）、blink（blink、blinkBarrage：雙臂收胸前、袍片內收） |
| `enemy.echoshade` | 迴聲幻軀 | `dcEchoshade` | 76×90；27／34／79 | 0.8 | attack | 做完｜和洞燈司祭共用骨架（paintSeer 的 bare）：衣袍少、裸骨、頭肩碎棘；cast |

### 熔脊

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.cinderwalker` | 裂焰行者 | `lavaCinderwalker` | 32×48；13／12／46 | 0.45 | cinderLine、cinderBlast、cinderResidue、cinderBackstep、cinderShift | 做完｜預設＝雙手收胸前再一起往前導火（burn 階段維持出手）；blast（cinderBlast）＝雙手高舉再下壓 |
| `enemy.riftspider` | 赤縫伏蛛 | `lavaRiftspider` | 44×30；22／19／23 | 0.6 | spiderBite、spiderShot、spiderJump | 做完｜預設（咬）＝前足抬起再撲；spit（spiderShot）＝前半身抬高、口器聚光；jump（spiderJump）＝收足壓低再彈開 |
| `enemy.forgefist` | 赤爐重拳 | `lavaForgefist` | 60×56；28／27／41 | 1.3 | forgeVolley、forgeRing | 做完｜預設（forgeVolley）＝扭腰收右拳再砸下（punch 階段維持出手）；ring（forgeRing）＝雙拳高舉再砸地 |
| `enemy.scorchtracker` | 燎痕追跡者 | `lavaScorchtracker` | 40×28；20／19／24 | 0.45 | wolfBite、wolfBlast | 做完｜一種樣式：弓背張口 → 往前撲咬。自爆（wolfBlast）沒有招式動作可讀（模擬只發預警圈），維持平常姿勢 |
| `enemy.lava_pillar` | 熔脈立柱 | `lavaPillar` | 28×64；12／11／61 | 0.7 | pillarBolt | 做完｜不會動：裂光跟著呼吸明滅 |
| `enemy.cinder_titan` | 赤燼泰坦（首領） | `lavaCinderTitan` | 84×96；41／40／86 | 1 | titanPunch、titanAltPunch、titanWallStun、titanStomp、titanJump、titanMeteor、titanRoar、titanBreath、titanShield、titanDash、titanSwipe、titanBomb | 做完｜punch（titanPunch、titanSwipe、titanWallStun）、punchL（titanAltPunch：換左臂）、stomp（titanStomp、titanJump）、dash（titanDash）、roar（titanRoar、titanBreath、titanMeteor、titanShield、titanBomb） |

### 霜燧峰

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.rimedancer` | 冰棱舞者 | `snowRimedancer` | 32×42；12／12／38 | 0.6 | attack、doubleSwipe、iceBreaker | 做完｜預設＝彎爪收攏再往外展開；break（iceBreaker）＝整個上提、彎爪舉高再砸下 |
| `enemy.driftshard` | 遊離晶簇 | `snowDriftshard` | 34×34；11／12／26；離地 6 | 0.35 | attack、kite | 做完｜一種樣式：各片轉成水平、排成一束 → 整束往前送；被打到短暫散開 |
| `enemy.notchaxe` | 裂牙斧客 | `snowNotchaxe` | 34×38；11／18／30 | 0.45 | attack、throw、jump | 做完｜預設＝單側肩拉起斧柄再劈下；throw＝斧拉到身後甩出（出手後手上沒有斧）；jump＝斧舉過頭、縮腿騰空。改成側面的駝背身形 |
| `enemy.rimestalker` | 霜徑獵手 | `snowRimestalker` | 46×28；23／22／21 | 0.5 | attack、pounce、stalk | 做完｜預設（咬）＝壓低前身張口咬；pounce＝後腿蹬低再伸展撲出 |
| `enemy.northoath` | 北境鐵誓 | `snowNorthoath` | 40×42；17／18／34 | 1 | attack、sword、guard | 做完｜預設＝持盾前頂、抬武器側肩再劈下；call（sword）＝武器高舉過頭 |
| `enemy.winterking` | 凜冬獵王（首領） | `snowWinterking` | 92×64；44／47／55 | 0.85 | attack、swipe、auraBlade、summonSword、deathFromAbove、whirlwind、auraSlice、summonArrow、auraExplosion、auraBladeRain、capture | 做完｜slash（attack、auraSlice、capture）、slashL（swipe：換左刀）、cross（auraBlade、auraExplosion）、spin（whirlwind：雙刀平舉）、call（summonSword、summonArrow、auraBladeRain、deathFromAbove、roar）。舊圖是寬 92 的橫向大圖，新圖是直立的狼頭戰王（高約 62） |

### 風桅群島

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.prismrunner` | 折光奔影 | `skyPrismrunner` | 30×42；14／13／35 | 0.7 | attack、teleport、run | 做完｜一種樣式：長頸後收、尖瓣收攏 → 頭往前送、尖瓣張開 |
| `enemy.lumenhulk` | 逐光巨軀 | `skyLumenhulk` | 64×58；31／30／49 | 0.9 | beam、melee、flee | 做完｜預設（melee）＝一側長臂抬起再掃下；beam＝冠角與胸身壓低再挺起放光 |
| `enemy.vinehulk` | 藤縛雲軀 | `skyVinehulk` | 64×58；31／31／49 | 0.9 | beam、melee、flee、root | 做完｜和逐光巨軀共用 paintHulk（爪瓣偏青）；多一個 root＝雙臂高舉再插向地面 |
| `enemy.gustling` | 逐風幼影 | `skyGustling` | 24×26；10／10／24；離地 5 | 0.45 | summon、attack、reposition | 做完｜一種樣式：頭後縮聚勢、眼亮 → 往前頂；短瓣 4 格一圈收合 |
| `enemy.starseed` | 墜星核心 | `skyStarseed` | 30×36；11／12／28 | 0.65 | attack、selfDestruct | 做完｜預設＝核心聚光再放；burst（selfDestruct）＝整顆脹大、核光越來越亮 |
| `enemy.duskweaver` | 暮星織者（首領） | `skyDuskweaver` | 76×104；26／27／102；離地 5 | 1.2 | pillar、teleport、swipe、stellarDash、starfall、createSeeds、blackhole、phaseChange、laser、lineAtk、pullAtk、altTeleport、starBuff | 做完｜cast（pillar、starfall、createSeeds、laser、pullAtk、starBuff、phaseChange）、swipe、dash（stellarDash、lineAtk）、hole（blackhole；hole 階段維持出手） |

### 寂鐘原

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.despair_displacer` | 裂隙穿行獸 | `despairDisplacer` | 44×26；16／20／23 | 0.6 | attack、dash、blink、egg | 做完｜預設＝頭胸後縮再往前咬；dash＝整條拉直、背棘往後伏。分節身體照循環格數波動 |
| `enemy.despair_dreadbug` | 躍棘甲蟲 | `despairDreadBug` | 38×32；16／17／23 | 0.7 | attack、jump、jumpBack | 做完｜預設＝壓腹、前鉤抬高再鉤下；jump（jump、jumpBack）＝騰空縮腿 |
| `enemy.despair_fly` | 灰針翅獸 | `despairFly` | 34×40；12／16／36；離地 17 | 0.35 | attack、melee、paralyze | 做完｜預設＝口器往前推出；charge（paralyze）＝腹部鼓起聚光。拍翼兩格交替、前後兩層錯開 |
| `enemy.despair_rat` | 裂囊奔鼠 | `despairRat` | 32×20；16／12／13 | 0.35 | attack、kite、explosion | 做完｜一種樣式：縮身、腹囊漲亮 → 往前竄 |
| `enemy.despair_artillery` | 囊砲重獸 | `despairArtillery` | 56×54；18／23／44 | 1.6 | barrage、melee | 做完｜預設（melee）＝前足抬起再刺下；barrage＝腹部壓縮、前端抬高、砲口聚光（fire 階段維持出手） |
| `enemy.despair_spawner` | 裂巢孵化器 | `despairSpawner` | 52×40；23／22／28 | 1.4 | spawn | 做完｜不會走：呼吸；蓄勢／出手時殼瓣張開、內縫亮 |
| `enemy.despair_pillar` | 碎輪石柱 | `despairPillar` | 32×46；13／12／37 | 1 | — | 做完｜不會動：受擊晃一下；windup 狀態出現亮裂紋 |
| `enemy.despair_egg` | 裂隙蛋殼 | `despairEgg` | 18×20；7／6／15 | 0.5 | — | 做完｜不會動：windup 狀態（模擬只給階段名稱）中心縫光大亮 |
| `enemy.despair_azurak` | 裂冠地龍（首領） | `despairAzurak` | 104×84；44／49／76 | 3 | atk、summonDisplacers、stompBlock、stompGlobal、stompTarget、roll、altAtk、spawnMonsters、doubleStomp、roarAtk、stompProjectile | 做完｜strike（atk、altAtk）、stomp（stompBlock、stompGlobal、stompTarget、doubleStomp、stompProjectile）、roar（roarAtk、summonDisplacers、spawnMonsters；roar 階段維持出手）、roll（出手時收成重甲團，用 pose.frame 轉） |

### 特殊首領／樞光庭

| ID | 名稱 | 繪製器 | 舊圖（寬×高；錨點左／右／上；離地） | 半徑 | 招式（模擬的 action 名稱） | 狀態 |
|---|---|---|---|---|---|---|
| `enemy.trioath` | 三誓斷界者（首領） | `spTrioath` | 72×88；25／34／73 | 0.85 | spawnAttack、dash、forceAtk、swipe、grab、jump、drop、goldRain、adaptAtk、arbalest、iceBlock、iceClaw、smiteStorm、starfall、doom、rageAtk、dashAttack、massDelusion、massSilence | 做完｜正面高大白髮戰士（單側重肩甲、長披風、分節腿甲、另一側暗金）；武器模組 greatsword／spells／dual／none 各自獨立部件、破甲；樣式 swing、dash、cast |
| `enemy.polaris` | 晝蝕雙相者（首領） | `polarisSprite` | 64×88；19／18／79 | 0.7 | holyAtk、holyDash、holyShortGuard、holyScatter、flame、holyCleanse、holyCounter、holyGoldenSpear、holyPurgatory、holyRainFire、holySummon、monsterAtk、monsterDash、monsterSlashDash、monsterCircularSwipe、monsterJumpStomp、monsterPizzaLightning、monsterScream、monsterSmite | 做完｜修長女性人形（兜帽、胸甲、長布與裙片、赤足）；晝相／獸相同骨架換材質（獸相多爪、背後蝕光碎片、單眼）、破甲裂光；樣式 throw、dash、guard、cast、claw、slam、roar |
| `enemy.polaris_beacon` | 銀輝信標 | `polarisBeaconSprite` | 32×40；9／14／29 | 0.6 | smite | 做完｜浮空的白銀光晶＋兜帽似的白蓋與短布條、底下光圈；蓄勢變亮 |
| `enemy.maw_devourer` | 暮顎吞誓者（首領） | `spMawDevourer` | 80×64；37／33／51 | 0.65 | atk、shadowWalk、darkSpear、pillarOfFlame、scatterShot、precisionShot、chainReaction、annihilation、moonlightPact、purgatory、cataclysm、shadowOverdrive、chomp、sliceThroat | 做完｜纖細黑色人形（長髮、尾飾、兩對羽刃）；七種形態改羽刃角度與刃緣色（stance 分左右）；樣式 slash、cast、aim、dash |
| `enemy.maw_pactbeast` | 棘契伴獸 | `spMawPactBeast` | 44×44；18／15／32 | 0.7 | atk | 做完｜冷月灰藍的四足狼形（長吻、尖耳、長尾、背棘）；走路對角步、撲咬 |
| `enemy.obliviax_hunter` | 空殼巡獵者（首領） | `obliviaxHunter` | 72×84；33／22／75 | 1 | atk、dashAtk、turnAtk、turretMode、needleAtk、artillery、backStep、shadowWalk、chargeSequence、laugh | 做完｜側面的黑色外骨骼獵手（後伸長頭骨、背棘、細腰、大爪、反關節腿、鋸齒長尾）；17 種旗標姿勢（姿勢表）、揮爪看出手進度 |
| `enemy.obliviax_phantom` | 黑曜承影 | `obliviaxPhantom` | 40×56；12／11／47 | 0.45 | — | 做完｜跟首領同一個輪廓縮小、靛黑配紫灰邊光；rise／dash 兩種姿勢 |
| `enemy.erebos` | 無晝引路者（首領） | `erebosGuideSprite` | 64×84；23／19／79 | 1.22 | atk、meteor、ripple、teleport、starRain、gaze、tormentor、blackhole、antiGravity | 做完｜枯瘦高挑的死靈法師（骨甲、紫袍、撕裂長袖、節瘤骨杖）；階段 1／2（星冠、完整星軌）、失衡彎身；樣式 thrust、raise、slam、spread |
| `enemy.erebos_slowbuoy` | 緩流浮標 | `erebosSlowBuoySprite` | 28×26；14／13／14 | 0.5 | — | 做完｜浮空暗紫核心＋三片繞行的骨白符片、腳下暗紫環 |
| `enemy.erebos_beambuoy` | 聚光浮標 | `erebosBeamBuoySprite` | 22×42；11／10／36 | 0.5 | — | 做完｜細長尖核＋兩側骨白浮片、面向側箭頭骨片；蓄光變亮 |
| `enemy.erebos_vortex` | 黑渦之核 | `erebosVortexSprite` | 48×36；18／20／16 | 0.6 | — | 做完｜暗核＋兩圈斷續環帶、碎屑往裡捲；白渦（flags.white）蒼白核、碎屑往外 |
| `enemy.light_warden` | 曙核守望者（首領） | `lightWardenSprite` | 80×88；30／30／57 | 1.5 | beamAtk、beamBarrage、lightning、summon | 做完｜金褐與骨白的浮空鎧甲巨人（寬肩、角冠、長臂、成排翼刃、垂掛甲片）；六種姿態看 flags.mode、招式中照樣浮動（階段分類 loop） |
| `enemy.light_mote` | 曙塵 | `lightMoteSprite` | 24×28；5／5／21 | 0.5 | pulse | 做完｜白金光核＋四片繞行的短光片；蓄勢光片外張 |

## V4 驗收紀錄（2026-12-02）

結論：**60 個單位全部換成樣板 A、都登記成新風格、遊戲／圖鑑／多人客端都畫得出來；模擬的結果沒有變**。好不好看要使用者實測。

### 對照規格包 `VISUAL_ACCEPTANCE.md` 逐條

| 驗收條目 | 怎麼驗的 | 結果 |
|---|---|---|
| 接入前：保留基準、不重錄、60 項 ID 不改 | 單人逐 tick 基準與回放基準都是翻新前凍結的，整個翻新期間沒有重錄；規格包 `enemy_animation_bindings.json` 的 60 個 ID → 素材綁定 → `draw_world.js` 的 `STYLED` | 60／60，繪製器名稱與內容 ID 都沒改 |
| 不變 1：同種子同輸入，結果一致 | `npm test` 的 `sp_baseline`（29 個情境逐 tick 雜湊）、`replay`（6） | 全過 |
| 不變 2：切回舊圖結果一致；缺圖、慢、FPS 不影響戰鬥 | `tests/assets.test.mjs`「換素材清單（alt／missing）重播：關鍵玩法事件與存檔不變」；測試是無畫面跑的（模擬不讀畫面）；`?assets=alt` 開一局打一場 | 通過，沒有錯誤 |
| 不變 3：前搖／命中／後搖沿用原值，新的劍、翼、尾不進碰撞 | `git diff 31121bf..HEAD -- src/sim src/run src/net`（翻新期間的全部提交） | 沒有任何改動；動畫只讀 `e.action` |
| 不變 4：房主與客端看到同樣的外觀 | `tests/enemy_anim.test.mjs`（客端觀看世界的敵人算得出同樣的姿勢、畫得出來）；瀏覽器開兩個分頁（`?mp=host`／`?mp=join`）打凜冬獵王，從客端看 | 通過；客端看得到兩位新造型角色與首領的蓄勢、衝刺、收回，兩邊主控台都沒有錯誤 |
| 不變 5：舊存檔可讀、ID 不變 | `npm test` 裡讀寫存檔的測試（`flow`、`assets` 等）；內容 ID 沒改（只有使用者授權的四個角色顯示名） | 通過 |
| 逐項：60 個單位的待機／移動／前搖／攻擊／回復 | `sheet.mjs --check`（招式樣式 × 外觀旗標 × 破甲 × 左右）＋ `real_poses.mjs`（預覽世界真的跑，每一刻的姿勢都畫）＋預覽頁下半 60 張小卡 | 26868 個姿勢沒有丟錯、沒有碰到畫布邊；實跑 60 個單位 5706 張不同的圖、問題 0 個 |
| 逐項：受擊、死亡 | **沒有新動畫**：沿用原本的白閃、後仰與屍體淡出（屍體用新的待機圖） | **沒做新的**（要的話是下一輪的工作） |
| 逐項：固定物／法術區域的生成、作用中、結束 | 石柱、蛋殼、浮標、黑渦、信標：新圖只有本體（待機＋蓄光）；生成與破碎沿用原本的特效 | 本體換新，特效沒動 |
| 逐項：每個 move 插槽 | 下一節的表（實際跑到的招式 → 動作樣式） | 每招都有蓄勢／出手／收回；例外 2 招見後面 |
| 首領：階段、困難招式、特殊姿態、武器切換 | `real_poses.mjs`（含困難池與低血量情境）實際跑到的外觀旗標；跑不到的另外在預覽世界直接叫首領放那一招 | 三誓 4 種武器形態（含破甲）、雙相 2 相、暮顎 7 種形態（星災 `star` 是直接叫出來看的）、巡獵者 17 種姿勢（蓄力衝鋒 `charge`／`vanish`／`land`、大笑 `laugh` 是直接叫出來看的）、黑曜承影 `rise`／`dash`（同上）、引路者 3 種（含第 2 階段與失衡）、守望者 6 種、黑渦白色 |
| 幻影、召喚物、小頭目／強化外觀 | 幻膚染色、獵人紅框、靈薄獄光環、小頭目放大都是疊在精靈上的既有畫法，沒有改；暮穗林（V1）在遊戲裡看過小頭目 | **其餘各區沒有逐隻開幻膚／獵人／靈薄獄來看**（留給實測） |
| 8 位角色對照原圖；伊芮不變；頭像、圖鑑、戰場同一人 | V2 做完（`docs/PROGRESS.md` V2 一節）；選角頭像與圖鑑用同一個繪製器 `paintHeroById` | 做完，等使用者實測 |
| 足點、影子、錨點、鏡像、遮擋；預警在大模型下看得到 | 每隻新圖的落腳點對齊舊圖（上表「舊圖」欄）；預警圈、遮擋排序的程式沒有動；鏡像後發光點的位置由 `finishSprite` 一起翻 | 沒有逐隻量測貼牆與多人交疊（留給實測） |
| 交付記錄：逐 ID | 本檔上面的表（繪製器、招式、動作樣式、旗標、狀態）＋下一節 | 有 |

### 每個單位的招式用哪個動作樣式

不是每招一套動畫（規格包也這樣要求）：幾招共用一個樣式；「（通用）」＝用那一隻的通用出手（一樣有蓄勢 → 出手 → 收回）。
下表是 `real_poses.mjs` 實際跑到的招式（模擬裡的招式名稱，跟規格包 moveKeys 的拼法不一定一樣）。走位類的招式（後撤、換位、閃現、逃跑）都沒有另外的姿勢。
用外觀旗標畫的首領（空殼巡獵者、曙核守望者）招式不分樣式，姿勢直接跟著模擬給的旗標換。

| ID | 名稱 | 動作樣式＝實際跑到的招式（模擬的招式名稱） | 外觀旗標數 |
|---|---|---|---|
| `enemy.bristlefoot` | 棘足 | （通用）＝charge、bite | — |
| `enemy.buttonback` | 鈕甲 | （通用）＝nip | — |
| `enemy.mossbladder` | 苔囊 | （通用）＝spit、melee、backdash | — |
| `enemy.slatepincer` | 磐鉗 | （通用）＝lunge、jump | — |
| `enemy.burlmaul` | 榆槌 | （通用）＝rage、powerBomb、swipe | — |
| `enemy.riftcrown` | 裂冠 | cast＝blink、missiles、spawn、lines；claw＝dashAttack；slam＝stomp、trackingStomp | — |
| `enemy.hangblade` | 懸刃侍 | （通用）＝charge | — |
| `enemy.rentsleeve` | 裂袖刀影 | （通用）＝blink、double | — |
| `enemy.hookspear` | 鉤矛巡影 | thrust＝dash、thrust；sweep＝sweep | — |
| `enemy.inkeave` | 墨簷哨 | rain＝rain；shoot＝retreat | — |
| `enemy.emberhorn` | 燼角伏獸 | roar＝entry、fireRain；pounce＝pounce；swipe＝swipe | — |
| `enemy.flintseal` | 燧紋守者 | sweep＝stepArc、wheelSweep；palm＝palms、lightSpear、flintRush、unionFist、smokeFan；seal＝gatherSeal、phase、sealCollapse | — |
| `enemy.foldedge` | 折鋒游衛 | thrust＝slantStep、curveStep、lineThrust、twinReturn、backCut；hammer＝rockHammer；cast＝shadowShift、spearMark、phase、refractArray | — |
| `enemy.ashwing` | 灰絨掠翼 | （通用）＝dash、bite | — |
| `enemy.cragclaw` | 裂岩伏爪 | jump＝jump；（通用）＝lunge | — |
| `enemy.gloomshard` | 幽晶碎核 | （通用）＝bolt；both＝barrage | — |
| `enemy.misttail` | 霧尾潛行者 | （通用）＝stream | — |
| `enemy.bellwarden` | 沉鐘守衛 | hypno＝hypnotize；（通用）＝slam | — |
| `enemy.lampseer` | 洞燈司祭 | cast＝attack、greenOrb、purpleOrb；blink＝blinkBarrage；gather＝hallucination | — |
| `enemy.echoshade` | 迴聲幻軀 | cast＝attack | — |
| `enemy.cinderwalker` | 裂焰行者 | （通用）＝cinderLine、cinderBackstep；blast＝cinderBlast | — |
| `enemy.riftspider` | 赤縫伏蛛 | spit＝spiderShot；（通用）＝spiderBite；jump＝spiderJump | — |
| `enemy.forgefist` | 赤爐重拳 | （通用）＝forgeVolley；ring＝forgeRing | — |
| `enemy.scorchtracker` | 燎痕追跡者 | （通用）＝wolfBite | — |
| `enemy.lava_pillar` | 熔脈立柱 | （沒有招式） | — |
| `enemy.cinder_titan` | 赤燼泰坦 | punch＝titanPunch；stomp＝titanStomp、titanJump；punchL＝titanAltPunch；dash＝titanDash；roar＝titanShield、titanBreath、titanBomb | — |
| `enemy.rimedancer` | 冰棱舞者 | （通用）＝attack、doubleSwipe；break＝iceBreaker | — |
| `enemy.driftshard` | 遊離晶簇 | （通用）＝attack | — |
| `enemy.notchaxe` | 裂牙斧客 | jump＝jump；（通用）＝attack；throw＝throw | — |
| `enemy.rimestalker` | 霜徑獵手 | pounce＝pounce；（通用）＝attack | — |
| `enemy.northoath` | 北境鐵誓 | call＝sword；（通用）＝attack | — |
| `enemy.winterking` | 凜冬獵王 | call＝roar、summonSword、summonArrow、deathFromAbove、auraBladeRain；cross＝auraBlade、auraExplosion；slash＝attack、auraSlice；slashL＝swipe；spin＝whirlwind | — |
| `enemy.prismrunner` | 折光奔影 | （通用）＝teleport、attack | — |
| `enemy.lumenhulk` | 逐光巨軀 | beam＝beam；（通用）＝melee | — |
| `enemy.vinehulk` | 藤縛雲軀 | beam＝beam；root＝root；（通用）＝melee | — |
| `enemy.gustling` | 逐風幼影 | （通用）＝reposition、attack | — |
| `enemy.starseed` | 墜星核心 | （通用）＝attack、mirageStomp；burst＝selfDestruct | — |
| `enemy.duskweaver` | 暮星織者 | （通用）＝teleport、altTeleport、phaseChange；dash＝stellarDash、lineAtk；cast＝pillar、laser、pullAtk、pullAfter、createSeeds、starfall、starBuff；swipe＝swipe | — |
| `enemy.despair_displacer` | 裂隙穿行獸 | dash＝dash；（通用）＝blink、attack | — |
| `enemy.despair_dreadbug` | 躍棘甲蟲 | jump＝jump；（通用）＝attack | — |
| `enemy.despair_fly` | 灰針翅獸 | （通用）＝attack、melee；charge＝paralyze | — |
| `enemy.despair_rat` | 裂囊奔鼠 | （通用）＝attack | — |
| `enemy.despair_artillery` | 囊砲重獸 | barrage＝barrage；（通用）＝melee | — |
| `enemy.despair_spawner` | 裂巢孵化器 | （沒有招式） | — |
| `enemy.despair_pillar` | 碎輪石柱 | （沒有招式） | — |
| `enemy.despair_egg` | 裂隙蛋殼 | （沒有招式） | — |
| `enemy.despair_azurak` | 裂冠地龍 | （通用）＝burrow；strike＝atk、altAtk；stomp＝stompTarget、stompProjectile、stompGlobal、stompBlock；roar＝summonDisplacers、spawnMonsters；roll＝roll | — |
| `enemy.trioath` | 三誓斷界者 | dash＝dash、jump、dashAttack；swing＝forceAtk、swipe、adaptAtk、rageAtk；cast＝grab、goldRain、starfall、doom、smiteStorm、iceBlock、arbalest、massDelusion | 4 |
| `enemy.polaris` | 晝蝕雙相者 | throw＝holyAtk；dash＝holyDash、monsterSlashDash、monsterDash、monsterSmite；cast＝holyPurgatory、holyScatter、holyRainFire、monsterPizzaLightning；（通用）＝daze；claw＝monsterAtk、monsterCircularSwipe、monsterAtk2；roar＝monsterScream；slam＝monsterJumpStomp | 2 |
| `enemy.polaris_beacon` | 銀輝信標 | （沒有招式） | — |
| `enemy.maw_devourer` | 暮顎吞誓者 | aim＝darkSpear、precisionShot；slash＝atk；cast＝scatterShot、annihilation、purgatory、moonlightPact、chainReaction；dash＝shadowWalk | 8 |
| `enemy.maw_pactbeast` | 棘契伴獸 | （通用）＝atk | — |
| `enemy.obliviax_hunter` | 空殼巡獵者 | （通用）＝atk、shadowWalk、turnAtk、dashAtk、turretMode、backStep、artillery、needleAtk、needleBurst | 17 |
| `enemy.obliviax_phantom` | 黑曜承影 | （沒有招式） | 2 |
| `enemy.erebos` | 無晝引路者 | thrust＝atk、teleport；raise＝starRain、meteor；slam＝ripple；spread＝tormentor | 3 |
| `enemy.erebos_slowbuoy` | 緩流浮標 | （沒有招式） | — |
| `enemy.erebos_beambuoy` | 聚光浮標 | （沒有招式） | — |
| `enemy.erebos_vortex` | 黑渦之核 | （沒有招式） | 2 |
| `enemy.light_warden` | 曙核守望者 | （通用）＝summon、beamAtk、beamBarrage、lightning | 6 |
| `enemy.light_mote` | 曙塵 | （通用）＝pulse | — |

### 實際跑起來沒有蓄勢／出手姿勢的招式（2 個）

- 晝蝕雙相者 `daze`（暈眩）：整招只有一個收招階段，本來就是站著不動。
- 空殼巡獵者 `shadowWalk`：這招期間牠是隱形的，現身的姿勢由旗標 `shadow＋appear` 畫。

（晝蝕雙相者獸相的落雷 `monsterSmite` 原本也在這裡：整招只有一個叫 `recover` 的階段，圖完全不動。已補上——一開始給砸地的出手姿勢再收回，見下面。）

### 預覽世界平常跑不到、另外叫出來看的

暮顎吞誓者的星災（`star`）、空殼巡獵者的蓄力衝鋒（`charge`／`vanish`／`land`，連帶黑曜承影的 `rise`／`dash`）與大笑（`laugh`，英雄死了才會放）。
做法：在預覽世界裡直接呼叫那一招的函式（只為了看圖，不改任何程式），確認旗標出現、每一刻的姿勢都畫得出來、沒有碰到畫布邊。**沒有在正常的一場戰鬥裡看過這幾個瞬間**。

### 這一階段另外改的

- 裂冠地龍（`enemy.despair_azurak`）的翻滾（`dash` 階段）原本整段是同一張圖，甲團不會轉；階段分類改成 `loop`、甲團的花紋跟著循環格轉。
- `enemy_anim.js` 的階段分類可以只改某一招的某個階段（寫「招式名稱.階段名稱」），多一種 `strike`（沒有蓄勢的瞬發招式：一開始就是出手姿勢，停一下再收回）。用在晝蝕雙相者獸相的落雷。
- 暮顎吞誓者的外觀旗標補上沒有左右的架勢 `{ form: "stance" }`（模擬會給，原本檢查工具沒畫到）。
- 新測試 `tests/enemy_anim.test.mjs`（6 條）：待機／走路的循環、蓄勢進度、出手停留與收回、繪製器自己的 `hold`／`loop`／`strike`、多人客端的姿勢。
- 新工具 `demos/visual_styles/real_poses.mjs`、預覽頁下半 `roster.js`（每隻輪播「通用」＋每個樣式 × 每個形態，破甲的圖不一樣的也播）。

