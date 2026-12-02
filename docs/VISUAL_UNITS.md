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
