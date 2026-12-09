# 各區 HD-2D 場景：舊畫面 ↔ 新畫面

每張圖左邊是舊畫面（1.10）、右邊是新畫面（HD-2D），同一間房、英雄站同一個點、敵人拿掉。產生日期 2026-12-09；拍攝版本 818acec（畫面程式指紋 `8ca1536cb00f7461`）。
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

濕冷的礦坑。地板照地形補充包：北、東、西多半是一層一層冷色岩層的岩壁（比地板明顯高），真的往下的地方是低一層的洞底、石筍從那裡長上來；外面量不到地面的地方是深坑（往下沉進暗霧、不種東西）。鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊與石筍。大的岩石是粗塊面的 3D，能走的鷹架與橋是木板，下面是坑底。

- 補充包把一半的邊判成「往下的崖」，大多是內外量到同一個低的面（基準面）：照補充包往下，畫成低一層的洞底；往上的牆、真的深坑也照補充包。改成北、東、西高起來只要把 BASE_PLANE 換成 "unresolved"（對照圖 docs/img/hd2d/r40/r40_ab_*）。
- 石筍、礦晶、岩石、岩柱、坑道支架、礦架、鐵籠重畫：滴水環、晶面與亮稜、岩層紋、鐵片與鏽；洞窟自己的植物是灰藍的穴菇叢（不發光）。只有青、紫、白的礦晶發冷光。
- 首領房與前廳原本的書架畫成礦架、籠子畫成鐵籠、折梯畫成木梯；從洞頂垂下來的鐘乳石不畫。
- 首領房外圍一圈塌陷礦井（斷掉的支架、高岩柱），南邊入口那一段不放；起點加採掘棚、商人旁加黃銅秤（四周都是深坑的商人房放在地板邊）。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 礦潮穴・起點 1（`room.spec_0127`） | 起點 | [darkcave_01_start_spec_0127.jpg](darkcave_01_start_spec_0127.jpg) |
| 礦潮穴・戰鬥 16（`room.spec_0117`） | 戰鬥 | [darkcave_02_combat_spec_0117.jpg](darkcave_02_combat_spec_0117.jpg) |
| 礦潮穴・戰鬥 11（`room.spec_0112`） | 戰鬥 | [darkcave_03_combat_spec_0112.jpg](darkcave_03_combat_spec_0112.jpg) |
| 礦潮穴・商人 1（`room.spec_0123`） | 商人 | [darkcave_04_merchant_spec_0123.jpg](darkcave_04_merchant_spec_0123.jpg) |
| 礦潮穴・首領前廳（`room.spec_0045a`） | 首領前廳 | [darkcave_05_antechamber_spec_0045a.jpg](darkcave_05_antechamber_spec_0045a.jpg) |
| 礦潮穴・首領 1（`room.spec_0045`） | 首領房 | [darkcave_06_boss_spec_0045.jpg](darkcave_06_boss_spec_0045.jpg) |

## 熔脊（`zone.kilnridge`）

炭黑的玄武岩火山脊。地板照地形補充包：北、東、西多半是一根根柱狀節理的岩脊（比地板明顯高）；外面量不到地面的地方是熔溝——一道岩殼崖面往下到冷卻的黑殼，殼縫裡有壓低亮度的暗橙熔流；真的往下的地方是低一層的碎石地，枯樹與岩柱從那裡長上來。鏡頭那一側往下一層架子，塞滿頂端接近地板的岩塊。大岩堆是粗塊面的 3D，霧帶一點暖色。

- 補充包的「往下的崖」裡內外量到同一個低的面（基準面）這一區很少：照補充包往下畫成低一層的碎石地（只有 0037、0038、0039 看得出差別）。改成高起來只要把 BASE_PLANE 換成 "unresolved"（對照圖 docs/img/hd2d/r41/r41_ab_*）。
- 熔岩只畫在補充包「沒支撐的邊」（熔溝）；低一層的地面與架子是碎石，沒有熔流，地形也不發光（亮度在預警以下）。
- 很大的岩堆壓進地形、切成幾塊高低不一的 3D 岩塊；小岩石、玄武岩柱（規格的石筍）、燒焦的枯樹、火棘叢重畫；熔脊自己的植物是枯樹、火棘叢與燒焦的樹樁。
- 只有商人房的鐵鉤燈箱發光；起點的舊窯是熄的，戰鬥房沒有發光的景物。熔脊沒有橋與階梯。
- 首領房外圍一圈破爐環殘段，南邊那一段不放；沒有岩脊的方向站在熔溝邊的平地上。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 熔脊・起點 1（`room.spec_0053`） | 起點 | [kilnridge_01_start_spec_0053.jpg](kilnridge_01_start_spec_0053.jpg) |
| 熔脊・戰鬥 1（`room.spec_0027`） | 戰鬥 | [kilnridge_02_combat_spec_0027.jpg](kilnridge_02_combat_spec_0027.jpg) |
| 熔脊・戰鬥 11（`room.spec_0038`） | 戰鬥 | [kilnridge_03_combat_spec_0038.jpg](kilnridge_03_combat_spec_0038.jpg) |
| 熔脊・商人 1（`room.spec_0049`） | 商人 | [kilnridge_04_merchant_spec_0049.jpg](kilnridge_04_merchant_spec_0049.jpg) |
| 熔脊・首領前廳（`room.spec_0026a`） | 首領前廳 | [kilnridge_05_antechamber_spec_0026a.jpg](kilnridge_05_antechamber_spec_0026a.jpg) |
| 熔脊・首領 1（`room.spec_0026`） | 首領房 | [kilnridge_06_boss_spec_0026.jpg](kilnridge_06_boss_spec_0026.jpg) |

## 霜燧峰（`zone.frostflint`）

雪山：不能走的邊緣是一層層斜的藍灰岩層、上緣積雪的山壁，往裡一階一階高起來，大的碎岩壓進地形變成積雪的 3D 大石。鏡頭那一側往下一層架子，塞滿頂端接近地板的矮雪松；照地形補充包，「沒支撐的邊」是規格的深裂縫（往下到冷霧裡），「同高不可走」是一片淺淺的冰湖。雪松、矮杜松、冰晶、圖騰柱都是這一區自己的，頂上一團一團的積雪。

- 補充包說首領房的場地邊是一圈欄杆（獨立障礙）、外面往下：場地畫成一塊圓台，邊上一圈木欄杆（南半圈壓矮），冰岩冠站在欄杆外那一圈平地上，只有北半圈與東西兩側。
- 冰原（0095–0097）的「同高不可走」鋪成離地板 7 單位以內的冰湖（比地板低 0.3、藍灰的冰與長裂紋），浮冰立在冰上；再往外照最近的牆高起來。
- 起點、兩間商人房幾乎四周都是深裂縫：是霧裡的一座島；避風牆、暖布包站在地板外那一圈平地上。裂縫裡不種東西是一個開關（EMPTY_CREVASSE）：關掉就照架子種矮雪松。
- 首領前廳的走道是一座木橋（規格 BridgeMiddle）；往下走的樓梯欄杆照舊不畫（遊戲裡沒有樓梯）。
- 往下的崖照補充包往下（basePlane "down"，同暮穗林）；換成 "unresolved" 就是北、東、西都高起來。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 霜燧峰・起點 1（`room.spec_0106`） | 起點 | [frostflint_01_start_spec_0106.jpg](frostflint_01_start_spec_0106.jpg) |
| 霜燧峰・戰鬥 1（`room.spec_0088`） | 戰鬥 | [frostflint_02_combat_spec_0088.jpg](frostflint_02_combat_spec_0088.jpg) |
| 霜燧峰・戰鬥 7（`room.spec_0095`） | 戰鬥 | [frostflint_03_combat_spec_0095.jpg](frostflint_03_combat_spec_0095.jpg) |
| 霜燧峰・商人 1（`room.spec_0102`） | 商人 | [frostflint_04_merchant_spec_0102.jpg](frostflint_04_merchant_spec_0102.jpg) |
| 霜燧峰・首領前廳（`room.spec_0087a`） | 首領前廳 | [frostflint_05_antechamber_spec_0087a.jpg](frostflint_05_antechamber_spec_0087a.jpg) |
| 霜燧峰・首領 1（`room.spec_0087`） | 首領房 | [frostflint_06_boss_spec_0087.jpg](frostflint_06_boss_spec_0087.jpg) |

## 風桅群島（`zone.windmast`）

浮在雲上的島：不能走的邊緣照地形補充包長——往上是一層層灰藍岩層、帶斜裂面的島岩壁，往下是低一層的島台，鏡頭那一側往下一層架子塞滿島底的岩塊與風剪松；補充包「沒支撐的邊」是雲海的空隙，往下沉進淡藍的霧裡，只在深處飄幾朵雲。大岩壓進地形變成 3D。植物是這一區自己的：被西風削成旗形的風剪松、銀白的風穗草、青藍的雲苔墊；土坡頂是被風吹斜的草皮。

- 補充包說這一區很多「往下的崖」內外量到同一個低的面（基準面，比地板低 2.5）：照往下畫成低一層的島台（basePlane "down"）；換成 "unresolved" 就是北、東、西都高起來。
- 拱廊石柱照規格是一節節疊的，很多位置只剩上面幾節有碰撞器：同一個位置合成一根從地面立起的整根柱子（之前只畫貼地那幾節）。浮在半空的碎石照舊不畫。
- 擋路的大圓球畫成貼地的星石（不畫的話地板上會有看不見的牆）；貼地的高柱畫成風蝕的立石。
- 風從西邊吹：樹冠、草穗、旗子都往東。首領房外圍一圈掛破帆的斷桅；起點加風旗與風燈（站在地板外那一圈平地上）。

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

灰燼荒原上的碎石台、斷牆與粗岩。地板照地形補充包：北、東、西是風化粗岩的台地（比地板明顯高），不少邊是一圈矮石緣；廢墟與石牆房的矮石牆、碎牆、破碎石台與碎地板是粗塊的 3D 石塊，大石壓進地形。量到真落差的房間，地板是一塊石台：旁邊是低一層的灰燼地，高的灰枯樹與岩片從下面長上來；鏡頭那一側往下一層架子，塞滿頂端接近地板的粗岩、岩片與灰枯樹。外面量不到地面的地方是深色的空洞，底下什麼都沒有。植物只有扭轉的灰枯樹、荊棘與灰粉的枯灌木（這一區自己的，沒有綠色）。

- 補充包的「往下的崖」裡內外量到同一個低的面（基準面）只在首領房有：照補充包往下畫成低一層的灰地。改成高起來的台地只要把 BASE_PLANE 換成 "unresolved"（對照圖 docs/img/hd2d/r44/r44_ab_*；北邊本來就被規格的碎牆圍住，差別很小）。
- 其他房間的「往下的崖」內外量到的不是同一個面（不是基準面、是真的落差），照往下畫：規格的「空洞保留清楚深色邊界及暗底」。
- 牆、石台、碎地板從立牌換成 3D 石塊（頂端壓在視線以下，不擋角色）；斷柱、拱、骨質尖塔、切片岩還是立牌（重畫過）。這一區沒有橋與階梯。
- 原本的東西最多：遠一點的坡只留四成。地板中間被包住的小洞蓋上矮的骨刺、荊棘或碎石（原本是平的網，不蓋會是黑洞；洞邊是矮石緣的放碎石）。
- 立牌全部重畫、不借別區或共用的岩石畫法；崖面與大石側面改成大片的岩面（第一版是一排排的方石，像砌的牆）。
- 首領房北邊台地上的無舌巨鐘（鐘前面讓開）；起點的歪斜小鐘架、商人旁的白布旗。高的拱與柱有高度上限。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 寂鐘原・起點 1（`room.spec_0154`） | 起點 | [hushbell_01_start_spec_0154.jpg](hushbell_01_start_spec_0154.jpg) |
| 寂鐘原・戰鬥 15（`room.spec_0143`） | 戰鬥 | [hushbell_02_combat_spec_0143.jpg](hushbell_02_combat_spec_0143.jpg) |
| 寂鐘原・戰鬥 10（`room.spec_0138`） | 戰鬥 | [hushbell_03_combat_spec_0138.jpg](hushbell_03_combat_spec_0138.jpg) |
| 寂鐘原・商人 1（`room.spec_0150`） | 商人 | [hushbell_04_merchant_spec_0150.jpg](hushbell_04_merchant_spec_0150.jpg) |
| 寂鐘原・首領前廳（`room.spec_0128a`） | 首領前廳 | [hushbell_05_antechamber_spec_0128a.jpg](hushbell_05_antechamber_spec_0128a.jpg) |
| 寂鐘原・首領 1（`room.spec_0128`） | 首領房 | [hushbell_06_boss_spec_0128.jpg](hushbell_06_boss_spec_0128.jpg) |

## 樞光庭（`zone.pivotlight`）

懸在虛空裡的同心石庭：不能走的邊緣照地形補充包長——往上是深色外環（方形石板的台地，崖面是大塊的切石），補充包「沒支撐的邊」是虛空：首領房的場地與終局島四周往下沉進暗靛的霧，只有幾根從虛空升起的方石柱；平台的崖邊在地板高度有一條亮線（亮線留在外框）。大石堆壓進地形變成 3D 的方石；立牌是直角石稜、折面石屏、帶淡金刻度的六角柱，材質只有石與虛空。

- 原本的資料是村落庭園（石堆、樹籬、木箱、木屋），只拿位置與大小，換成樞光庭的樣子；平貼在地上的鋪石、浮在半空的拱頂不畫。
- 首領房的場地與終局島四周照補充包全是「沒支撐的邊」，畫成虛空；開口環的環石立在從虛空升起的石台上，南邊（鏡頭那一側）是缺口＝規格的「開口環」。
- 終局島的走道兩旁是一圈平台邊（補充包「同高不可走」），每 6 單位一對發淡金光的刻度柱站在上面。
- 這一區沒有植物（規格沒寫；材質只留石與虛空）；石縫裡的細草是藍灰色。
- 門廊的木屋不畫，改成門後一排折面石屏，門的兩旁再各一面；起點房的多面刻度柱帶淡金光。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 刻度柱前庭（`room.spec_0057`） | 起點 | [pivotlight_01_start_spec_0057.jpg](pivotlight_01_start_spec_0057.jpg) |
| 折面門廊（`room.spec_0055`） | 戰鬥 | [pivotlight_02_combat_spec_0055.jpg](pivotlight_02_combat_spec_0055.jpg) |
| 開口環（`room.spec_0054`） | 首領房 | [pivotlight_03_boss_spec_0054.jpg](pivotlight_03_boss_spec_0054.jpg) |

## 特殊首領房（`special`）

五位特殊首領的手做房間（不在任何區域的房間池裡）：每間的說明照它自己的場景主題。

| 房間 | 種類 | 圖 |
| --- | --- | --- |
| 無星之徑（`room.polaris_starless`） | 首領房 | [special_01_boss_polaris_starless.jpg](special_01_boss_polaris_starless.jpg) |
| 噬誓窟（`room.maw_den`） | 首領房 | [special_02_boss_maw_den.jpg](special_02_boss_maw_den.jpg) |
| 空殼獵巢（`room.obliviax_nest`） | 首領房 | [special_03_boss_obliviax_nest.jpg](special_03_boss_obliviax_nest.jpg) |
| 無晝星庭（`room.erebos_starcourt`） | 首領房 | [special_04_boss_erebos_starcourt.jpg](special_04_boss_erebos_starcourt.jpg) |
| 曙光囚庭（`room.light_jail`） | 首領房 | [special_05_boss_light_jail.jpg](special_05_boss_light_jail.jpg) |
