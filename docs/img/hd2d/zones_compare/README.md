# 各區 HD-2D 場景：舊畫面 ↔ 新畫面

每張圖左邊是舊畫面（1.10）、右邊是新畫面（HD-2D），同一間房、英雄站同一個點、敵人拿掉。產生日期 2026-12-09；拍攝版本 8126c94（畫面程式指紋 `70687a799fc60ec4`）。
要不要重拍：開對照頁的「截圖集」分頁，跟現在的程式比對（現在的指紋：`node tools/render_stamp.mjs`）。
這個資料夾整個由區域場景對照頁產生（不要手改）：重截的步驟見 `demos/hd2d_zones/README.md`；即時看＝`npm start` 後開 `/demos/hd2d_zones/?mute=1`。

## 暮穗林（`zone.duskhusk`）

暗色森林。地板是一塊台地：照地形補充包，四周大多是往下的土崖、下面是低一層的森林地面，樹從那裡長上來、樹冠高過地板；鏡頭那一側往下一道崖面，再一層架子，架子上塞滿頂端接近地板的樹冠。草叢會隨風擺、英雄走過會被推開。

- 補充包把暮穗林九成的邊判成「往下的崖」，其中大多是內外量到同一個低的面（基準面）：照往下畫。想改回北、東、西高起來，把 relief 的 basePlane 換成 "unresolved"（截圖對照在 docs/img/hd2d/s63/）。
- 崖面是暗土夾石塊的像素花紋，明暗分三階（光從左前上方）。
- 架子上的樹冠不糊（景深照這一區的設定），從上面看是一片清楚的森林。
- 樹擋到英雄時會淡掉（擋到敵人淡得少一點）。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 暮穗林・起點 1（`room.spec_0182`） | 起點 | [duskhusk_01_start_spec_0182.jpg](duskhusk_01_start_spec_0182.jpg) |
| 暮穗林・戰鬥 1（`room.spec_0156`） | 戰鬥 | [duskhusk_02_combat_spec_0156.jpg](duskhusk_02_combat_spec_0156.jpg) |
| 暮穗林・戰鬥 10（`room.spec_0166`） | 戰鬥 | [duskhusk_03_combat_spec_0166.jpg](duskhusk_03_combat_spec_0166.jpg) |
| 暮穗林・商人 1（`room.spec_0176`） | 商人 | [duskhusk_04_merchant_spec_0176.jpg](duskhusk_04_merchant_spec_0176.jpg) |
| 暮穗林・首領前廳（`room.spec_0155a`） | 首領前廳 | [duskhusk_05_antechamber_spec_0155a.jpg](duskhusk_05_antechamber_spec_0155a.jpg) |
| 暮穗林・首領 1（`room.spec_0155`） | 首領房 | [duskhusk_06_boss_spec_0155.jpg](duskhusk_06_boss_spec_0155.jpg) |

## 礦潮穴（`zone.darkcave`）

濕冷的礦坑：石筍、會發冷光的青紫白礦晶、岩石。鏡頭那一側是黑色深坑，地板邊保留原本的描邊。

- 首領房與前廳原本的書架畫成礦架、籠子畫成鐵籠，前廳變成兩邊排滿礦架的走道。
- 從洞頂垂下來的鐘乳石不畫（新畫面看不到洞頂）。
- 首領房外圍一圈塌陷礦井（斷掉的支架、高岩柱），南邊入口那一段不放；起點加採掘棚、商人旁加黃銅秤。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 礦潮穴・起點 1（`room.spec_0127`） | 起點 | [darkcave_01_start_spec_0127.jpg](darkcave_01_start_spec_0127.jpg) |
| 礦潮穴・戰鬥 16（`room.spec_0117`） | 戰鬥 | [darkcave_02_combat_spec_0117.jpg](darkcave_02_combat_spec_0117.jpg) |
| 礦潮穴・戰鬥 11（`room.spec_0112`） | 戰鬥 | [darkcave_03_combat_spec_0112.jpg](darkcave_03_combat_spec_0112.jpg) |
| 礦潮穴・商人 1（`room.spec_0123`） | 商人 | [darkcave_04_merchant_spec_0123.jpg](darkcave_04_merchant_spec_0123.jpg) |
| 礦潮穴・首領前廳（`room.spec_0045a`） | 首領前廳 | [darkcave_05_antechamber_spec_0045a.jpg](darkcave_05_antechamber_spec_0045a.jpg) |
| 礦潮穴・首領 1（`room.spec_0045`） | 首領房 | [darkcave_06_boss_spec_0045.jpg](darkcave_06_boss_spec_0045.jpg) |

## 熔脊（`zone.kilnridge`）

玄武岩與熔溝：深色岩堆、尖柱、燒焦的枯樹與火棘叢。鏡頭那一側是冷卻的黑殼，縫裡有彎彎的暗橙熔流，霧帶一點暖色。

- 很大的岩堆切成一塊塊 3 格寬的石頭，避免看起來像巨大的蛋。
- 只有商人房的鐵鉤燈箱發光；起點的舊窯是熄的，戰鬥房沒有發光的景物。
- 首領房外圍一圈破爐環殘段，南邊那一段不放。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 熔脊・起點 1（`room.spec_0053`） | 起點 | [kilnridge_01_start_spec_0053.jpg](kilnridge_01_start_spec_0053.jpg) |
| 熔脊・戰鬥 1（`room.spec_0027`） | 戰鬥 | [kilnridge_02_combat_spec_0027.jpg](kilnridge_02_combat_spec_0027.jpg) |
| 熔脊・戰鬥 11（`room.spec_0038`） | 戰鬥 | [kilnridge_03_combat_spec_0038.jpg](kilnridge_03_combat_spec_0038.jpg) |
| 熔脊・商人 1（`room.spec_0049`） | 商人 | [kilnridge_04_merchant_spec_0049.jpg](kilnridge_04_merchant_spec_0049.jpg) |
| 熔脊・首領前廳（`room.spec_0026a`） | 首領前廳 | [kilnridge_05_antechamber_spec_0026a.jpg](kilnridge_05_antechamber_spec_0026a.jpg) |
| 熔脊・首領 1（`room.spec_0026`） | 首領房 | [kilnridge_06_boss_spec_0026.jpg](kilnridge_06_boss_spec_0026.jpg) |

## 霜燧峰（`zone.frostflint`）

雪山：積雪的雪松、冰晶、圖騰柱，東西頂上都鋪一層雪。鏡頭那一側是深裂縫，裂縫底下是霧裡的暗色雪松（像山谷）。

- 土坡上的雪畫得比可走的雪暗，戰場才分得出來（沒有畫成全白）。
- 首領房外圍一圈發冷光的冰岩冠，只有北半圈；起點加避風石牆。
- 首領房與起點房南半邊幾乎都是裂縫，畫面下半是一大片糊掉的雪松。
- 往下走的樓梯兩旁的欄杆不畫（遊戲裡沒有樓梯）。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 霜燧峰・起點 1（`room.spec_0106`） | 起點 | [frostflint_01_start_spec_0106.jpg](frostflint_01_start_spec_0106.jpg) |
| 霜燧峰・戰鬥 1（`room.spec_0088`） | 戰鬥 | [frostflint_02_combat_spec_0088.jpg](frostflint_02_combat_spec_0088.jpg) |
| 霜燧峰・戰鬥 7（`room.spec_0095`） | 戰鬥 | [frostflint_03_combat_spec_0095.jpg](frostflint_03_combat_spec_0095.jpg) |
| 霜燧峰・商人 1（`room.spec_0102`） | 商人 | [frostflint_04_merchant_spec_0102.jpg](frostflint_04_merchant_spec_0102.jpg) |
| 霜燧峰・首領前廳（`room.spec_0087a`） | 首領前廳 | [frostflint_05_antechamber_spec_0087a.jpg](frostflint_05_antechamber_spec_0087a.jpg) |
| 霜燧峰・首領 1（`room.spec_0087`） | 首領房 | [frostflint_06_boss_spec_0087.jpg](frostflint_06_boss_spec_0087.jpg) |

## 風桅群島（`zone.windmast`）

浮在雲上的島：灰白島岩、青苔、被風吹斜的高地樹、斷桅。鏡頭那一側是島的岩壁沒進雲海，遠處的坡也慢慢變成雲堤。

- 原本的資料幾乎沒有東西，樣子主要靠地形、霧、雲與自己加的景物。
- 擋路的大圓球畫成貼地的星石（不畫的話地板上會有看不見的牆）；浮在半空的石片不畫。
- 風從西邊吹：樹冠、旗子都往東偏。首領房外圍一圈掛破帆的斷桅；起點加風旗與風燈。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 風桅群島・起點 1（`room.spec_0086`） | 起點 | [windmast_01_start_spec_0086.jpg](windmast_01_start_spec_0086.jpg) |
| 風桅群島・戰鬥 7（`room.spec_0065`） | 戰鬥 | [windmast_02_combat_spec_0065.jpg](windmast_02_combat_spec_0065.jpg) |
| 風桅群島・戰鬥 11（`room.spec_0070`） | 戰鬥 | [windmast_03_combat_spec_0070.jpg](windmast_03_combat_spec_0070.jpg) |
| 風桅群島・商人 1（`room.spec_0081`） | 商人 | [windmast_04_merchant_spec_0081.jpg](windmast_04_merchant_spec_0081.jpg) |
| 風桅群島・首領前廳（`room.spec_0058a`） | 首領前廳 | [windmast_05_antechamber_spec_0058a.jpg](windmast_05_antechamber_spec_0058a.jpg) |
| 風桅群島・首領 1（`room.spec_0058`） | 首領房 | [windmast_06_boss_spec_0058.jpg](windmast_06_boss_spec_0058.jpg) |

## 靛痕庭（`zone.inkcourt`）

夜色的石庭：靛灰的石頭、靛紫的松、粉色的櫻、枯樹，石燈籠發暖光。過了地板是一道靛灰石壁、往裡升高成台地，大石壓進地形變成粗塊面的 3D；鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊與松、櫻。

- 黑色的墨池照地形補充包：「沒支撐的邊」（外面量不到地面）與橋、船兩邊是一片平的墨水＋石砌的岸；首領房整圈都是墨池。
- 補充包的「往上的牆」是石壁、「低障礙」是一圈矮石、「沒判定」照決定 24–26（北、東、西高起來，南邊架子上的岩塊）。
- 橋是木板橋面＋欄杆＋插進墨池的橋墩；不能走的拱橋畫在半空、鏡頭那一側壓低不擋視線；首領前廳的階梯是貼地的石階。
- 首領房外圍加了一圈斷斷續續的墨柱（立在墨池裡）；起點房加了清洗石盆。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 靛痕庭・起點 1（`room.spec_0025`） | 起點 | [inkcourt_01_start_spec_0025.jpg](inkcourt_01_start_spec_0025.jpg) |
| 靛痕庭・戰鬥 8（`room.spec_0009`） | 戰鬥 | [inkcourt_02_combat_spec_0009.jpg](inkcourt_02_combat_spec_0009.jpg) |
| 靛痕庭・戰鬥 13（`room.spec_0015`） | 戰鬥 | [inkcourt_03_combat_spec_0015.jpg](inkcourt_03_combat_spec_0015.jpg) |
| 靛痕庭・商人 1（`room.spec_0019`） | 商人 | [inkcourt_04_merchant_spec_0019.jpg](inkcourt_04_merchant_spec_0019.jpg) |
| 靛痕庭・首領前廳（`room.spec_0183a`） | 首領前廳 | [inkcourt_05_antechamber_spec_0183a.jpg](inkcourt_05_antechamber_spec_0183a.jpg) |
| 靛痕庭・首領 1（`room.spec_0183`） | 首領房 | [inkcourt_06_boss_spec_0183.jpg](inkcourt_06_boss_spec_0183.jpg) |

## 寂鐘原（`zone.hushbell`）

灰燼荒原：亂石峽谷（大石、切片岩）、矮石牆圍出的石牆房、斷柱與斷拱的廢墟、只有荊棘與焦黑枯樹的荊棘地。鏡頭那一側是深色的空洞，底下什麼都沒有。

- 這一區原本的東西最多：遠一點的坡只留四成、只放大塊的（不然大房間會有三千多個）。
- 地板中間被包住的小洞蓋上矮的骨刺、荊棘或碎石（原本是平的網，不蓋會是黑洞）；原本的巨獸頭骨都在空洞那一側，所以看不到。
- 首領房北邊加了無舌的巨鐘（鐘前面的碎牆讓開）；起點加歪斜的小鐘架、商人旁加白布旗。高的拱與柱有高度上限。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 寂鐘原・起點 1（`room.spec_0154`） | 起點 | [hushbell_01_start_spec_0154.jpg](hushbell_01_start_spec_0154.jpg) |
| 寂鐘原・戰鬥 15（`room.spec_0143`） | 戰鬥 | [hushbell_02_combat_spec_0143.jpg](hushbell_02_combat_spec_0143.jpg) |
| 寂鐘原・戰鬥 10（`room.spec_0138`） | 戰鬥 | [hushbell_03_combat_spec_0138.jpg](hushbell_03_combat_spec_0138.jpg) |
| 寂鐘原・商人 1（`room.spec_0150`） | 商人 | [hushbell_04_merchant_spec_0150.jpg](hushbell_04_merchant_spec_0150.jpg) |
| 寂鐘原・首領前廳（`room.spec_0128a`） | 首領前廳 | [hushbell_05_antechamber_spec_0128a.jpg](hushbell_05_antechamber_spec_0128a.jpg) |
| 寂鐘原・首領 1（`room.spec_0128`） | 首領房 | [hushbell_06_boss_spec_0128.jpg](hushbell_06_boss_spec_0128.jpg) |

## 樞光庭（`zone.pivotlight`）

懸在虛空裡的同心石庭：方形石板、直角石稜、斜折的石屏、帶淡金刻度的六角柱。土坡是深色的外環，鏡頭那一側是近黑的虛空，漂著折面石板的碎塊、零星星點。

- 原本的資料是村落庭園（石堆、樹籬、木箱、木屋），只拿位置與大小，換成樞光庭的樣子；平貼在地上的鋪石、浮在半空的拱頂不畫。
- 起點房的多面刻度柱帶淡金光；門廊的木屋不畫，改成門後一排折面石屏，門的兩旁再各一面。
- 首領房外圍一圈高的環石，南邊（鏡頭那一側）是缺口＝規格的「開口環」；終局走道兩旁每 6 單位一對發光的刻度柱。
- 石縫裡的草是藍灰色（舊畫面照預設是綠草）。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 刻度柱前庭（`room.spec_0057`） | 起點 | [pivotlight_01_start_spec_0057.jpg](pivotlight_01_start_spec_0057.jpg) |
| 折面門廊（`room.spec_0055`） | 戰鬥 | [pivotlight_02_combat_spec_0055.jpg](pivotlight_02_combat_spec_0055.jpg) |
| 開口環（`room.spec_0054`） | 首領房 | [pivotlight_03_boss_spec_0054.jpg](pivotlight_03_boss_spec_0054.jpg) |
