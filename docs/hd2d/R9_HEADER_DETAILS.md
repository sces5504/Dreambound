# R9 附錄：檔頭原文（2026-12-09 審查修正 #2）

CLAUDE.md 的「檔頭 2–5 行」：這些新檔的檔頭原本 6–22 行，縮成 5 行以內；原文（規則、細節）放在這裡，沒有丟掉資訊。每一節＝一個檔，照原樣。

## src/render/hd2d/ambient_desc.js

```
// HD-2D 的螢火蟲與光柱（丁達爾光；issue #61）：場景描述的 ambient——一間房進房算一次的純資料（同一間房每一幀同一個物件，像景物）。
// 產生法是 1.10 的那一份（src/render/ambient.js 的 planAmbient：同一個種子、同一串亂數、區域主題的 motes／rays／rayColor），光池＝ground_plan.js 的陽光光池。
// 動的部分不在這裡：螢火蟲怎麼飄、怎麼閃在著色器裡照 1.10 的公式算（three_ambient.js，每幀只改時間）；光柱的明暗起伏也是。
// 螢火蟲的光（1.10 的 addLights）每幀進光源清單：fireflyLights（lights.js 呼叫）。
// 靈薄獄的裝飾房間關掉螢火蟲與它們的光（1.10 limbo_fx.js 的 decorated：規格 disableOtherEnvParticles；1.10 只關了點、光還留著，這裡一起關，見筆記）。
// 呼叫者：view.js（進房時建、每幀放進描述）、lights.js（螢火蟲的光）。node 裡可以跑。筆記 docs/hd2d/F9_FIREFLIES_SHAFTS.md。
```

## src/render/hd2d/structures.js

```
// HD-2D 的「構件」（issue #63，地形補充包 V2）：之前不畫的橋、階梯、木樁、船，照規格包的擺放資料拼成一個一個方塊（純資料，node 裡可以跑）。
// 呼叫者：各區場景主題的 plant（例 zone_ink_scene.js：structures(ctx, 擺放資料)）→ ctx.structures；three_structures.js 照它建一張網格（粗塊面、貼像素圖樣，同 #60 的地形）。
// 規則（docs/hd2d/R2_SURFACE_CLASSES.md「橋、階梯」）：
//   - 模擬是平的：中心落在可走格上的橋＝橋面貼著地板（高 0.06），欄杆在橋的兩側、橋墩往下到下面的地形（墨池的水面）——走在橋上的角色照常畫在橋面上；
//   - 不在可走格上的橋（例：靛痕庭 0007、0008 墨池上的拱橋）照規格的高度另一層（橋面＝頂端 − 欄杆高），橋墩到水面；高過視線上限的切頂（cap，同地形：不擋角色）；
//   - 階梯：在可走格上＝平的（模擬沒有坡），只畫踏面的邊（一階一條）；不在可走格上＝真的一階一階往下（靠可走格那一端在上面）；
//   - 木樁（規格的細柱）、船（墨池上）照位置與大小；浮在半空的（底部離地 > 1）不畫。
// 一個方塊 { x, y, w, d, a, z0, z1, mat, shadeLow? }：中心、沿朝向 a 的長 w 與垂直方向的長 d、底與頂的高度、材質（MATS 的鍵）；shadeLow＝底部暗一點（沒進水裡）。
```

## src/render/hd2d/surface_codec.js

```
// HD-2D 地形補充包 V2 的逐邊表面分類（issue #63）：補充包每一段邊界（可走格的一條邊）→ 精簡的「一段一段」資料的格式（編碼與解碼）。純資料，node 裡可以跑。
// 誰用：tools/hd2d/surface_classes.mjs（編碼，產生 src/content/scene_surfaces/<區>.js）；surface_field.js（解碼，進房建地形時）；tests/hd2d_surfaces.test.mjs。
// 一段（run）＝同一條直線上、朝同一邊、分類與參數都一樣的連續幾條格邊：[dir, c, r, len, cls, p, f]——
//   dir＝不可走那一側的方向（0 北、1 東、2 南、3 西）；(c, r)＝第一條邊「可走那一格」的格座標；len＝幾條（北、南沿 +c，東、西沿 +r）；
//   cls＝CLASSES 的序號；p＝參數（往下：落差 × 10；往上的牆：實際牆面離格邊多遠 × 100；低障礙：高 × 10；其他 0）；f＝旗標（FLAG_*）。
// 來源與規則：docs/hd2d/R2_SURFACE_CLASSES.md；補充包的分類表 SURFACE_RULES.md。
```

## src/render/hd2d/surface_field.js

```
// HD-2D 地形的「逐邊表面分類 → 每個地形頂點用哪一種樣子」（issue #63，地形補充包 V2）。純資料，node 裡可以跑。
// 呼叫者：terrain.js（場景主題的 relief 有 surfaces＝這間房的逐邊分類時）；結果交給 terrain_relief.js 算高度。
// 做法（docs/hd2d/R2_SURFACE_CLASSES.md）：
//   - 每一段邊在「外面那一格」的地形頂點種一個標記，再用兩趟掃描（同 terrain.js 的距離）把最近的標記往外帶——每個不可走的頂點知道離它最近的是哪一種邊；
//   - 決定遠處樣子的邊（往上的牆、往下的崖、沒支撐的邊、沒判定）帶一份 far；低障礙、同高不可走只管靠近邊的一圈（band，帶距離）；
//   - 獨立障礙物、地圖淨空／門、懸挑不種標記：樣子照旁邊的邊（物件本身由擺放資料畫，補充包說不要擴成整面牆或補實牆）。
```

## src/render/hd2d/terrain_relief.js

```
// HD-2D 地形的「高起來的邊緣」（issue #60，docs/HD2D.md 第五輪決定 24–27）：場景主題寫了 relief 的區域，terrain.js 用這裡的規則算高度（純資料，node 裡可以跑）。
// 呼叫者：terrain.js（buildTerrain 的第三個參數 relief；沒有 relief 的區域照 #32 的舊規則，一個位元組都不變）。做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R1_RAISED_TERRAIN.md。
// 規則：
//   - 升高的地方（北邊、側邊、被包住的區塊）：過了平的那一圈馬上一道崖面（lip），再往裡慢慢爬高（climb），高度切成一階一階（step）——粗塊面的台地；
//   - 鏡頭那一側的外緣：先一道往下的崖面（drop），再往下到一層「架子」（shelf，約一棵樹／一塊大石的高度），架子上塞滿頂端接近地板高的樹冠或岩塊（場景主題種）；
//   - 真的低處（墨池這種區域特色，low）：一道崖面往下到一片平的水面（pool）；被包住的地方（橋的兩邊）也可以是低處；
//   - 大石、石牆壓進地形（stamps）：一塊粗塊面的凸起（三階），材質記成 mat＝1（貼圖換成岩石）；
//   - 升高的地形一律壓在「從可走點往鏡頭的視線」下面（cap，同 #32；地形不會淡出，角色永遠看得到）。
```

## src/render/hd2d/three_ambient.js

```
// HD-2D 的螢火蟲與光柱在 three.js 裡的那一層（薄的一層；issue #61）：進房照場景描述的 ambient（ambient_desc.js）建兩個網格，之後每幀只改時間（uniform），不重建、不重傳。
//   螢火蟲：一個實例化網格，每隻一片面向鏡頭的 3×3 像素（中間亮 0.9 × 亮度、亮到 0.7 以上多一個十字 0.3 × 亮度，同 1.10 drawFireflies）；
//          怎麼飄、怎麼閃在頂點著色器裡照 1.10 的公式算（src/render/ambient.js fireflyAt，改一邊要改另一邊；螢火蟲的光在 CPU 用 fireflyAt 算，兩邊對不上會看到光跟點分開）。
//   光柱：每道一片斜在空中的四邊形，底邊貼地在陽光光池上、頂端往 rayTop 斜上去；底下最亮、往上淡到 0（同 1.10 的漸層），亮度照 0.7＋0.3 sin(時間 × 0.6＋相位) 起伏。
// 兩個都畫在自發光那一層（markEmissive：同 1.10 畫在 emissive 畫布，合成時加上去、泛光取它）、加亮混色、照深度測試（被樹與地形擋住）、不寫深度（景深照後面那個東西）。
// 呼叫者：three_scene.js（每幀 sync＋setTime）。
```

## src/render/sprites/scenery_kit.js

```
// HD-2D 景物立牌的共用像素畫法（#39 起；每區的場景主題換色盤就能用）：岩石（單顆／一叢）、立石與石碑、柱子、柵欄。
// 呼叫者：各區的場景主題（src/render/zone_packs/zone_<區>_scene*.js），經 placed.js／scenery_fill.js 畫進立牌的貼圖集。node 裡可以跑（只用 PixelBuffer）。
// 畫法跟暮穗林的樹同一家（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光的三到五階明暗、雜湊做的細碎紋理；
// 立牌後仰半個俯角（決定 17），所以畫的是「微俯視的正面」：上面一條是頂面（亮）、下面是正面（暗一點），底部最暗。
// 每個函式回傳 { buf, ax, ay }：ax／ay＝腳底（格的最下面一排的中間）。w、h 是格的像素大小（立牌的大小＝w／16 × h／16 單位）。
// 色盤 pal＝6 階由暗到亮的石色；accent＝裂紋、刻字的顏色；outline＝外框色。
```

## src/render/zone_packs/zone_darkcave_scene.js

```
// 礦潮穴（Zone_DarkCave，主題 "darkcave"）的 HD-2D 場景主題（issue #40；2026-12-09 照 #60／#63 的新做法重做）：濕冷的礦坑。
//   地形（relief）：逐邊表面分類（地形補充包 V2，src/content/scene_surfaces/darkcave.js）——往上的牆＝冷色岩層的岩壁；往下的崖裡內外量到同一個低的面（基準面，約七成）照補充包往下（BASE_PLANE "down"，使用者 2026-12-10 決定）、
//         其餘往下的崖＝低一層的洞底（石筍從那裡長上來）、
//         「沒支撐的邊」＝深坑（往下＋霧，不種東西；規格「黑色深坑」，決定 26 的區域特色）、低障礙＝一圈矮岩；沒判定照決定 24–26（北、東、西高起來，南邊架子上塞岩塊與石筍）。
//         大的規格岩石（ShattRocks、Cliff Cave…）壓進地形變成粗塊面的 3D；能走的鷹架（Scaffolding）與橋是木板的構件，下面是坑底。
//   景物：照規格包碰撞物件的擺放資料放（src/content/scene_placements/darkcave.js：石筍、礦晶簇、小岩石、礦架、鐵籠、岩柱、木梯），再在岩壁上、洞底、架子上補滿（石筍、濕石、穴菇、不發光的晶簇）。
//   規格的地標（zone_briefs.json zone.0002）：起點房出生點旁的採掘棚、商人房的黃銅秤、首領房外圍一圈「塌陷礦井」（斷掉的坑道支架與高岩柱，斷續；南邊鏡頭那一段不放）。
//   光：青、紫、白的礦晶發冷光（稀疏的礦光）、採掘棚與黃銅秤的銅燈發暖光；霧＝壓暗的青灰。
// 呼叫者：zone_darkcave.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R3_DARKCAVE.md。
```

## src/render/zone_packs/zone_darkcave_scene_sprites.js

```
// 礦潮穴（Zone_DarkCave，主題 "darkcave"）的共用色盤與 HD-2D 景物立牌的像素圖：石筍、礦晶簇、濕石岩塊、穴菇叢、礦架、鐵籠、坑道支架、岩柱、木梯，以及舊畫面也用的採掘棚、黃銅秤。
// #40 重做（2026-12-09）：立牌重畫得精緻一點（滴水環、晶面、岩層紋；礦架的背板與鐵片、鐵籠的鏽與木底座）；岩石不再借 scenery_kit.js 的 paintRock，改用這一區自己的 paintCaveRock。
// 呼叫者：zone_darkcave_scene.js（新畫面：照擺放資料或補滿時挑一格）；zone_darkcave.js（舊畫面的地面主題：色盤、採掘棚、黃銅秤從這裡拿）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0002：#222C3A #374C57 #6B8A8B #D7B779（「濕石大面配淺礦脈」「黑色深坑保留粗淺的邊線」「高石柱可淡出前景遮擋層」
//   「起點有採掘棚，商人掛黃銅秤，首領房用塌陷礦井作輪廓」）。畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光。
// 每個 paint* 回傳 { buf, ax, ay }（ax／ay＝腳底）；新畫面的 w、h＝格的像素。
```

## src/render/zone_packs/zone_despair_scene.js

```
// 寂鐘原（Zone_Despair，區域檔名 hushbell，主題 "despair"）的 HD-2D 場景主題（issue #44；2026-12-09 照 #60／#63 的新做法重做）：灰燼荒原上的碎石台、斷牆與粗岩。
//   地形（relief）：逐邊表面分類（地形補充包 V2，src/content/scene_surfaces/hushbell.js）——往上的牆（這一區最多：41%）與沒判定（24%）＝風化的粗岩台地（比地板明顯高，北、東、西）；
//         低障礙（15%）＝一圈矮石緣（規格「低矮碎牆形成外緣」）；往下的崖（9%，0134–0143、0151、首領房；量到 1.5–6 單位的真落差、幾乎都不是基準面）＝鏡頭那一側往下一層架子
//         （塞滿頂端接近地板的粗岩塊、高的切片岩與灰枯樹）、其他方向＝低一層的灰燼地（高的灰枯樹與切片岩從下面長上來）；
//         「沒支撐的邊」（1%）＝深色的空洞（往下沉進暗霧，不種東西；規格「空洞保留清楚深色邊界及暗底」）。基準面只在首領房有，照補充包往下（BASE_PLANE "down"，使用者 2026-12-10 決定）。
//         規格包的大石（Rock8A、ShattRocks、SlicedRocksGath_M1，長邊 ≥ 3）壓進地形變成粗塊面的 3D（很大的切成幾塊；低一層的地方只壓離地板 6 單位內的）。
//   3D 石塊構件（three_structures.js 的方塊，跟橋同一條管線）：矮石牆（Stone_Wall）、碎牆（Broken_Wall、Broken_Entrance：一段段高低不一的斷口）、
//         破碎石台（Base_Broken：三層往上縮的方石、最上層缺一角）、碎地板（Base_Floor_Broken：幾塊高低不一的鋪石）；頂端壓在視線上限以下（不擋角色）。這一區沒有橋與階梯。
//   景物立牌：照擺放資料放的切片岩（SlicedRocks_S1）、小的碎岩、斷柱、拱、骨質尖塔（Bio*）；補滿分三次（台地、低一層的灰燼地、架子），只用寂鐘原自己的東西
//         （灰枯樹、荊棘、灰粉的枯灌木、碎岩、切片岩、斷柱；畫法 zone_despair_scene_sprites.js）；台地離地板 8 單位以外只留一部分（房間大，立牌才不會上千個）。
//         規格的地標：首領房北邊台地上的無舌巨鐘、起點的歪斜小鐘架、商人房的白布旗。
//   地形貼圖：台地頂＝乾灰泥夾露出的石片（比崖面亮一階）；崖面＝幾個很大的風化岩面（交界只有一部分是裂縫、灰粉的風化色塊）；大石側面＝小一號的切面；
//         低一層的地面與架子＝灰燼碎石。都不是砌的石（構件的方石才是人工牆）。霧＝暗的灰紫。
// 呼叫者：zone_despair.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R7_HUSHBELL.md。
```

## src/render/zone_packs/zone_despair_scene_sprites.js

```
// 寂鐘原（Zone_Despair，主題 "despair"）HD-2D 景物立牌的像素圖（#44；2026-12-09 照 #60／#63 的新做法重畫，不再借共用的岩石畫法）：
//   石頭：風化的灰岩（paintAshBoulder：幾個粗的切面、頂面一片灰粉的風化色塊、一道裂）、切片岩（paintShard：幾片斜立的厚岩板，切面一層層、頂上的斷口受光）；
//   廢墟：斷柱（paintRuinColumn：柱礎、一節節的鼓石、淺的凹槽、斷口的頂面）、拱（paintArch：大塊方石的墩柱、托石、放射縫的拱石、拱頂之前斷掉）；
//   寂鐘原自己的植物：灰枯樹（paintAshenTree：扭轉的灰白樹幹、樹洞、往下垂的細枝，樹皮上幾片灰粉的地衣——跟熔脊挺直的焦黑枯樹不同）、
//   灰粉的枯灌木（paintAshShrub：一叢放射的細枝、枝頭乾掉的灰粉葉與穗）、荊棘（paintBramble：幾條拱起又垂下的帶刺黑藤、零星乾掉的花苞）；
//   骨質尖塔（paintSpire：彎的骨刺、一節一節、尖端亮）、灰屑（paintAshChip：地面小物）。
//   植物的顏色只用寂鐘原的色盤（灰紫、灰粉、褪色的米灰），沒有綠色。
// 呼叫者：zone_despair_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0007：#292836 #4E4657 #8A7379 #D3AE9D；補充包 HD2D_ART_GUIDE「荒域：破碎石台、斷牆、粗岩與風化色塊；景物輪廓保持簡單」。
// 畫法：1 單位＝16 像素、深色外框、左上受光。每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）；w、h＝格的像素。
```

## src/render/zone_packs/zone_ink_scene.js

```
// 靛痕庭（Zone_Ink，主題 "ink"）的 HD-2D 場景主題（issue #39）：夜色的石庭。
//   景物：先照規格包碰撞物件的擺放資料放（src/content/scene_placements/inkcourt.js：岩石、松與櫻、石燈籠、石塔、石像、石碑、柱、柵欄），
//         再在土坡與中間的土丘上補滿一層（松、櫻、岩石；避開已經放了東西的地方）；首領房另外在場地外圍立一圈斷續的墨柱（規格的地標描述）。
//   地形貼圖：土坡＝靛色苔地夾灰白碎石；斷崖＝墨池（近黑的靛色，淡淡的波光）；外圍深處更暗。
//   地面小物：靛紫色的草叢（只給新畫面）＋地板邊上的小石子。光：石燈籠發暖光；霧＝壓低亮度的靛色（「霧光壓低亮度」）。
// 呼叫者：zone_ink.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。
```

## src/render/zone_packs/zone_lavaland_scene.js

```
// 熔脊（Zone_LavaLand，主題 "lavaland"）的 HD-2D 場景主題（issue #41；2026-12-09 照 #60／#63 的新做法重做）：炭黑的玄武岩火山脊。
//   地形（relief）：逐邊表面分類（地形補充包 V2，src/content/scene_surfaces/kilnridge.js）——往上的牆＝柱狀節理的炭黑岩脊（比地板明顯高）；
//         「沒支撐的邊」＝熔溝（一道岩殼崖面往下到一片平的熔岩面：冷卻的黑殼夾壓低亮度的暗橙熔流；決定 26 的區域特色，只在補充包有這種邊的地方）；
//         往下的崖＝鏡頭那一側往下一層架子（塞滿頂端接近地板的岩塊與玄武岩柱）、其他方向＝低一層的玄武岩碎石地（枯樹與岩柱從那裡長上來；沒有熔岩）；
//         低障礙＝一圈矮岩；沒判定照決定 24–26（北、東、西高起來，南邊架子）。基準面（往下的崖、內外量到同一個低的面）這一區很少，照補充包往下（BASE_PLANE "down"，使用者 2026-12-10 決定）。
//         規格包的大岩堆（SlicedRocksGath…）壓進地形變成粗塊面的 3D（很大的切成幾塊、高低不一）；熔脊沒有橋與階梯（擺放資料裡沒有），所以沒有構件。
//   景物：照規格包碰撞物件的擺放資料放（src/content/scene_placements/kilnridge.js：小岩石、玄武岩柱（規格的石筍 Stal*）、燒焦的枯樹、火棘叢、商人房的木桶木箱），
//         再在岩脊上、低一層的地面、架子上補滿（玄武岩塊、岩柱、熔脊自己的植物：枯樹、火棘叢、燒焦的樹樁）。熔溝裡不種東西。
//   規格的地標（zone_briefs.json zone.0001）：起點房出生點旁的冷灰舊窯、商人房商人旁的鐵鉤燈箱（發暖光）、首領房圍著場地一圈低矮的破爐環（斷續；南邊鏡頭那一段不放）；
//         地標先放，旁邊（佔地 2.2 單位內）的規格岩石、岩柱、枯樹讓開；找不到岩脊就站在熔溝邊的平地上（不站進熔溝）。
//   地面小物：焦枯草叢（舊畫面主題的顏色）＋地板外那一圈的玄武岩小石。光：只有鐵鉤燈箱；霧＝壓暗的暖灰（熔溝的蒸氣，規格「暖色蒸氣只在邊緣，壓低亮度」）。
// 呼叫者：zone_lavaland.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md、施工筆記 docs/hd2d/R5_KILNRIDGE.md。
```

## src/render/zone_packs/zone_lavaland_scene_sprites.js

```
// 熔脊（Zone_LavaLand，主題 "lavaland"）的 HD-2D 景物立牌像素圖（#41；2026-12-09 照 #60／#63 的新做法重畫）：
//   炭黑的玄武岩塊（paintBasaltRock：頂面積灰、正面柱狀節理、偶爾一道暗橙細裂）、玄武岩柱叢（paintSpire：規格包的石筍 Stal*；六角柱的頂面、三個面、橫的斷口，柱頂平的或斷成尖的）、
//   熔脊自己的植物：燒焦的枯樹（paintDeadTree：樹皮一片片、裂縫透一點餘燼、枝椏上緣積灰）、火棘叢（paintEmberShrub：黑的刺枝＋暗紅的小葉＋零星的餘燼果）、燒焦的樹樁（paintCharStump）；
//   兩個地標的 HD-2D 版（paintColdKilnHd 冷灰舊窯、paintFurnaceRuin 破爐環殘段；舊畫面照舊用 zone_lavaland_theme.js 的畫法，那邊不改）、商人房的木桶與木箱、地上的玄武岩小石。
//   色盤與鐵鉤燈箱照舊在舊畫面的 zone_lavaland_theme.js（這裡 import）。
// 呼叫者：zone_lavaland_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0001：#29232E #5B4144 #B65E45 #F9B267（「深色玄武岩步道，邊沿露出細橙裂紋」）；補充包 HD2D_ART_GUIDE「熔脊：炭黑岩殼與少量暖色裂光」。
// 畫法同暮穗林的樹（sprites/props.js）：1 單位＝16 像素、深色外框、左上受光；每個 paint* 回傳 { buf, ax, ay }（ax／ay＝腳底），w、h＝格的像素。
```

## src/render/zone_packs/zone_sky_scene.js

```
// 風桅群島（Zone_Sky，區域檔名 windmast，主題 "sky"）的 HD-2D 場景主題（issue #43；2026-12-09 照新做法重做：docs/hd2d/R6_WINDMAST.md，舊做法 E4_WINDMAST.md）：浮在雲上的島。
//   地形（#60 高起來的邊緣＋#63 地形補充包 V2 的逐邊分類）：往上的牆＝一層層灰藍岩層、帶斜裂面的島岩壁（比地板明顯高）；往下的崖＝低一層的島台（「基準面」照往下，basePlane "down"），
//         鏡頭那一側往下一層架子、塞滿頂端接近地板的島底岩塊與高的風剪松；沒支撐的邊＝雲海的空隙（往下沉進淡藍的霧、只在深處飄幾朵雲）；
//         規格的大岩（Rock_00x、Cliff_Formation）壓進地形變成 3D 的島岩。土坡頂是被風吹斜的草皮（不是石板，樹才不會像長在磚牆上）。
//   景物：照擺放資料放（src/content/scene_placements/windmast.js：拱廊石柱整根、擋路的球＝星石、貼地的高柱＝風蝕立石；浮在半空的碎石不畫），
//         再補滿這一區自己的植物（風剪松、風穗草、雲苔墊）與小島岩；遠處的雲堤；規格的地標：首領房外圍一圈斷桅掛破帆、起點房的短風旗與風燈。
//   地面小物：草叢用舊畫面主題的高地青草＋地板外那一圈平地的碎石與帆布屑。光：風燈發暖光；霧＝天空的淡藍；架子上的東西不糊（景深）。
// 呼叫者：zone_sky.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。
```

## src/render/zone_packs/zone_sky_scene_sprites.js

```
// 風桅群島（Zone_Sky，主題 "sky"）HD-2D 景物立牌的像素圖（issue #43；2026-12-09 照新做法重做，docs/hd2d/R6_WINDMAST.md）：
//   這一區自己的植物——風剪松（被西風削成旗形的矮松：樹幹往東歪、枝葉只長在東邊、一片片扁平往東拖）、風穗草（銀白的穗被風吹斜）、雲苔墊（青藍的苔墊開米白小花）；
//   島岩（有斷面的灰藍岩塊：受光面、背光面、斜的裂面、上緣一點地衣）、拱廊的石柱（整根：柱礎、有凹槽的柱身、柱頭、裂縫）、風蝕的立石（擺放資料的 galaxyProp）、
//   星石（擋路的球）、斷桅掛破帆（首領房）、起點的風旗、島下的雲、地上的碎石與帆布屑。
//   不借別區的樹與岩石（暮穗林的 paintCanopy／paintTrunk、scenery_kit 的 paintRock／paintColumn／paintStele 都不用）；雲、風燈是舊畫面同一區的畫法（zone_sky_props.js）。
// 呼叫者：zone_sky_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0003：#34415C #769DB2 #BED3CF #ECE3BD（「浮台由灰白石板及青苔接合，雲層用緩慢的深淺面」
//   「浮台邊使用實線岩壁和落差色」「起點繫短風旗，商人以帆布棚辨識，首領房環繞斷桅」）。1 單位＝16 像素、深色外框、左上受光；風從西邊吹（樹、草、旗都往東）。
// 每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。
```

## src/render/zone_packs/zone_snowmountain_scene.js

```
// 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）的 HD-2D 場景主題（issue #42；2026-12-09 照新做法重做：docs/hd2d/R4_FROSTFLINT.md）：積雪的山脊。
//   地形（#60 高起來的邊緣＋#63 地形補充包 V2 的逐邊分類）：往上的牆＝一層層斜的藍灰岩層、上緣積雪的山壁；往下的崖＝鏡頭那一側一層架子塞滿矮雪松、其他方向是低一層的雪地；
//         沒支撐的邊＝規格的「深裂縫」（往下到冷霧裡、不種東西）；同高不可走＝淺 0.3 的冰湖（relief.flat）；沒判定照決定 24–26；大的碎岩、雪崖壓進地形變成積雪的 3D 大石。
//   景物：照規格包碰撞物件的擺放資料放（src/content/scene_placements/frostflint.js：冰晶、黑曜石晶簇、圖騰柱、浮冰、石碑、柵欄、木桶、柴堆、木板堆），
//         再補滿一層（積雪的雪松、覆雪的矮杜松、小石頭、小冰晶）；構件：首領前廳的木橋、首領房場地邊一圈欄杆、木樁、階梯；
//         規格的地標：首領房外圍一圈冰岩冠、起點房的矮石避風牆、商人的暖布包。
//   地形貼圖：土坡＝低對比的雪面夾短短的藍灰石脊；低處＝暗的藍灰雪；冰湖＝藍灰的冰、長裂紋。地面小物：覆雪枯草＋地板外的小雪堆與冰屑。光：大的冰晶發冷光；霧＝冷的藍灰。
// 呼叫者：zone_snowmountain.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。
```

## src/render/zone_packs/zone_snowmountain_scene_sprites.js

```
// 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）HD-2D 景物立牌的像素圖（issue #42；重做 2026-12-09，docs/hd2d/R4_FROSTFLINT.md）：
//   植物用這一區自己的：積雪的雪松（高的長在土坡與低一層的雪地、矮的塞在鏡頭那一側的架子上）、覆雪的矮杜松；
//   冰晶簇（冰與黑曜石）、圖騰柱、浮冰、木桶、柴堆、木板堆、積雪的小岩石、規格的地標（首領房的冰岩冠、起點的矮石避風牆、商人的暖布包）。
//   石碑、柵欄、細柱用共用的 sprites/scenery_kit.js（換霜燧峰的色盤），再用 snowCap 在頂上鋪一層雪。大的岩石壓進地形（3D，不在這裡）。
// 呼叫者：zone_snowmountain_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0004：#303A55 #536C86 #9AB6C7 #E2ECE9（「雪面用低對比顆粒，石脊露出短藍灰片」「深裂縫與冰牆用較深輪廓」
//   「起點設矮石避風牆，商人使用暖布包，首領房以冰岩冠環繞」）。畫法：1 單位＝16 像素、深色外框、光從左上；面分三到四階、積雪是一團一團的（亮的上緣＋雪下一排影子）。
// 舊畫面（2D）的同名道具在 zone_snowmountain.js 的 themes.snowmountain.props（那是從上往下看的足跡畫法，新畫面不用）。
// 每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。
```

## src/render/zone_packs/zone_special_arena_scene.js

```
// 特殊首領房（手做的矩形房間：曙光囚庭 lightJail、噬回燼場 mawden、星軌庭 erebosnight、殼巢 obliviaxNest、無星之庭 polarisStarless）的 HD-2D 場景主題（issue #45），
// 以及共用的 landmarkCards：房間的碰撞障礙（room.rectObstacles，例：光牢稜柱、甲骨肋、星軌碑；樞光庭起點房的多面刻度柱）照舊畫面主題的畫法（theme.props）立成景物立牌——
// 不畫就是「被看不見的東西擋住」。舊畫面的錨點是佔地底邊中點（drawProp），這裡的腳底也是。
//   手做的房間整個矩形都是可走的地板（terrain.js：沒有 grid），障礙站在地板上（模擬的碰撞會擋住角色），所以不經過 placed.js（它跳過站在地板上的物件）。
//   地形（2026-12-09 重做，docs/hd2d/R8_PIVOTLIGHT.md）：沒有補充包資料，照決定 24–26——北、東、西升高（主題色的崖面與台地），南邊往下一層架子塞頂端接近地板的岩塊（3D）。
//   補滿：離地板近的土坡種主題色的岩石（scenery_kit 的 paintRock，色盤＝主題的樹冠色往亮推一點）與少數縮小的地標。
//   光：發光的地標（光牢稜柱淡金、星柱銀白、燼牙暗紅、星軌碑黯紫、殼巢琥珀）帶小光源；霧＝主題的暗色。地形貼圖照預設（主題的地面色）。
// 另外 arenaExitFx：新畫面的出口傳送門（房門與出口的特效 room_fx.js 只處理原版房間；舊畫面在地面上畫自己的光門，所以只給新畫面：區域包 draws 的 hd2d 欄位）。
// 呼叫者：zone_special.js（區域包的 scenes 表、draws）→ ZONE_SCENES → src/render/hd2d/scene_theme.js、hd2d/zone_marks.js；zone_special_primus_scene.js（landmarkCards）。介面見 scene_theme.js 檔頭；筆記 docs/hd2d/E6_PIVOTLIGHT.md（舊做法）、R8_PIVOTLIGHT.md（2026-12-09 重做）。
```

## src/render/zone_packs/zone_special_primus_scene.js

```
// 樞光庭（Zone_Primus，區域檔名 pivotlight，主題 "pivotlight"）的 HD-2D 場景主題（issue #45；2026-12-09 照新做法重做：docs/hd2d/R8_PIVOTLIGHT.md，舊做法 E6_PIVOTLIGHT.md）：懸在虛空裡的同心石庭。
//   地形（#60 高起來的邊緣＋#63 地形補充包 V2 的逐邊分類）：往上的牆＝深色外環（方形石板的台地，崖面是大塊的切石、亮線留在外框）；補充包「沒支撐的邊」＝虛空
//         （首領房的場地與終局島四周、起點房南邊的缺口：往下沉進暗靛的霧，只有幾根從虛空升起的方石柱）；往下的崖＝低一層的外環、鏡頭那一側的架子塞頂端接近地板的方石塊；
//         規格的大石堆（BlockedRocksGathered…）壓進地形變成 3D 的方石。材質只有兩種（石與虛空，補充包「終局：較少材質種類、清楚的平台輪廓」）。
//   景物：照擺放資料放（src/content/scene_placements/pivotlight.js：規格的場景是村落庭園——石堆、樹籬、箱桶、木屋、石像——只拿位置與大小：
//         小石堆／箱桶／原木＝直角石稜、樹籬＝折面石屏、拱廊柱＝刻度柱、石像＝刻度碑；浮在半空的拱頂、碰撞小方塊不畫），房間的碰撞障礙（起點房的多面刻度柱）照舊畫面的畫法立起來，
//         再補滿：深色外環的土坡種直角石稜與少數刻度柱。這一區沒有植物（規格沒寫；石縫的藍灰細草是地面小物）。
//   規格的地標：首領房的大型開口環（場地外圍、從虛空升起的石台上立高的環石，南邊鏡頭那一側是缺口）、終局島走道兩旁的刻度柱（淡金光，站在平台邊上）、門廊的門面與兩旁的折面石屏。
// 呼叫者：zone_special.js（區域包的 scenes 表）→ ZONE_SCENES → src/render/hd2d/scene_theme.js。介面見 scene_theme.js 檔頭；做法 docs/hd2d/D1_ZONE_RECIPE.md。
```

## src/render/zone_packs/zone_special_primus_scene_sprites.js

```
// 樞光庭（Zone_Primus，主題 "pivotlight"）HD-2D 景物立牌的像素圖（issue #45；2026-12-09 重畫：docs/hd2d/R8_PIVOTLIGHT.md）：
//   直角石稜（小的石塊：頂面是兩三塊方形石板、外緣一圈亮線、正面分受光與背光兩個面＋倒角的亮稜、缺角、細裂縫、淡金刻槽）、
//   折面石屏（一片片真的往前後折的石板：近的折線亮、遠的折線暗，頂緣亮線、鏤空的方格窗、淡金的嵌條、底座）、
//   刻度柱（六角柱：柱頭的六角頂面、柱身三個面、每面一排長短交錯的淡金刻度、柱礎）、開口環的環石（高的直角石板、一角斜切、淡金縱槽與刻度）、刻度碑（凹進去的碑面、同心方框）。
// 這一區沒有植物（規格的美術簡報只寫石板、石稜、亮線；終局區「較少材質種類」）：石縫的藍灰細草是地面小物（clutter.tufts），不是立牌。
// 呼叫者：zone_special_primus_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0008：#282C47 #505D7D #9BABC1 #F4DDAB（「無反光的方形石板」「亮線留在外框」「深色外環和直角石稜界定可走範圍」
//   「起點有多面刻度柱，途中以折面門廊辨識，首領房使用大型開口環」）。1 單位＝16 像素、深色外框、左上受光（同暮穗林的樹）。每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）。
```

## tests/hd2d_ambient.test.mjs

```
// HD-2D 的螢火蟲與光柱（丁達爾光；issue #61）：1.10 的 src/render/ambient.js 有、新畫面原本沒有。
// 驗的是對外行為（真的新畫面＋假的後端 → 場景描述）：
//   1. 出現在哪裡、幾隻、什麼顏色＝1.10（同一份 ambient.js 的產生法、同一個種子；區域主題的 motes／rays 照舊）；靈薄獄的裝飾房間關掉螢火蟲（含它們的光）；
//   2. 螢火蟲的光進光源清單（同 1.10 的 addLights：亮到 0.5 以上才發光、半徑 1.3、強度 0.25 × 亮度）；
//   3. 光柱是 3D 場景裡斜照的光：底邊貼地在陽光光池上、頂端在空中（往太陽那一邊斜上去）。
// 房間一律從 tests/arena.mjs 搭；施工筆記 docs/hd2d/F9_FIREFLIES_SHAFTS.md。
```

## tests/hd2d_primus_flow.test.mjs

```
// HD-2D 新畫面演得出三誓斷界者的流程畫面（issue #45）：舊畫面靠區域包的 draws（zone_special_primus.js 的 update 生成 pixelfx、overlay 畫白幕與光柱提示），
// 新畫面原本沒接。這裡用真的模擬跑首領房（原版 room.spec_0054，含平移過來的終局區），每一刻交給新畫面（view.js）畫，看場景描述：
//   1. 轉階：過場（運鏡導演）開著、適應球的特效（從首領身上升起，在地面之上）出現；
//   2. 拋離的巨刃：刃的特效跟著投射物飛、有高度（高弧），不再畫暫代的光球；
//   3. 結局：白幕（覆蓋層固定在畫面上的一筆，4.5 秒起變白、傳送後淡掉）、門檻與光柱的特效、光柱可用時英雄在旁邊有提示、用了光柱光變大、演出結束整個白。
// 紅燈時：訊息寫哪一段、少了什麼。
```

## tests/hd2d_scene_theme.test.mjs

```
// HD-2D 的區域場景主題（issue #39；做法 docs/hd2d/D1_ZONE_RECIPE.md）：每區一份場景主題（地形貼圖、景物立牌、地面小物、光與霧），掛在區域包的畫面登記上（src/render/zone_packs/）。
//   1. 登記：ZONE_SCENES 是各區域包 scenes 欄位合起來的；暮穗林（forest）有一份、會種景物；
//   2. 主題決定一間房的景物：給一份測試用的主題，buildScenery 照它種、照它的草叢顏色、照它的地形貼圖；
//   3. 沒有登記場景的主題：只有地形與草叢，沒有景物立牌（跟 #32 一樣；用熔脊的房間、注入「沒有場景」，熔脊之後有自己的場景時這一條不用改）；
//   4. 地形貼圖的預設算法＝#32 的（數字釘在搬到主題之前的程式算的值）。
// 暮穗林搬到主題登記之後畫面不變：場景描述快照（tests/hd2d_scene/scenes.json）每一個鍵都一樣（hd2d_scene.test.mjs）。
```

## tests/hd2d_surfaces.test.mjs

```
// HD-2D 地形補充包 V2 的逐邊表面分類（issue #63；施工筆記 docs/hd2d/R2_SURFACE_CLASSES.md）：
//   1. 資料（src/content/scene_surfaces/<區>.js，tools/hd2d/surface_classes.mjs 產生）：暮穗林、靛痕庭每一間房（房間池＋首領前廳）都有、
//      每一段邊都落在模擬可走格的邊上（裡面可走、外面不可走），解出來的分類數量跟補充包一樣；
//   2. 地形照分類長（往上的牆高起來、往下的崖照落差往下、沒支撐的邊＝墨池、低障礙＝一階、同高不可走＝平的、沒判定＝第五輪決定 24–26）；
//   3. 橋、階梯畫出來（橋面蓋在可走的橋上、欄杆、橋墩往下到水面；跨層的高橋照實際高度，壓在視線下面）；
//   4. 建景物不碰模擬（世界的狀態、亂數一個位元組都不變）。
// 紅燈時：訊息寫哪一間房、哪一段邊或哪一個構件。
```

## tests/hd2d_zone_darkcave.test.mjs

```
// HD-2D 礦潮穴的場景（issue #40；做法 docs/hd2d/D1_ZONE_RECIPE.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 擺放資料的名字分對：規格包的石筍叫 Stal1–Stal9（分成 stalactite，不是 other）；
//   3. 照規格包的擺放資料放：戰鬥房有石筍、礦晶簇、岩石；青／紫／白的礦晶發冷光；掛在洞頂的鐘乳石（底部離地 > 2.5）不畫；首領房與前廳有礦架、鐵籠；
//   4. 規格的地標：首領房外圍一圈斷續的「塌陷礦井」（斷掉的支架與岩柱；南邊鏡頭那一段不放）、起點房的採掘棚、商人房的黃銅秤；
//   5. 首領（提燈探者）在首領房畫得出來、首領前廳也是；手做的舊房間（沒有原版可走格）不會出錯；
//   6. 同一個畫風：每一格景物都有深色外框、顏色不是亮的純色（跟暮穗林的樹、靛痕庭的石頭同一套畫法）；
//   7. #40 重做（#60／#63 的新做法）：深坑只在補充包有「沒支撐的邊」的房間、深坑裡不種東西；基準面的往下的崖照補充包往下（低一層的洞底）、往上的牆多的地方岩壁比地板明顯高；
//      大石壓進地形；能走的鷹架與橋是木板構件；地標不站在坑裡；補滿只用這一區自己的東西（石筍、濕石、穴菇、晶簇），折梯不畫成石階。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
```

## tests/hd2d_zone_despair.test.mjs

```
// HD-2D 寂鐘原（Zone_Despair，區域檔名 hushbell，主題 "despair"）的場景（issue #44；2026-12-09 照 #60／#63 的新做法重做；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/R7_HUSHBELL.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 效能的預算（這一區碰撞物件最多）：每間房的景物立牌 ≤ 1800、全區的格放得進一頁貼圖集、3D 石塊每間 ≤ 1500 塊；
//   3. 照規格包的擺放資料放：大石壓進地形、矮石牆／碎牆／台基／碎地板是 3D 石塊（不擋路、不擋角色）、切片岩／斷柱／拱／骨質尖塔是立牌；
//      靠地板的擋路物件（導航網格為它挖了洞）一定畫（立牌、石塊或大石）；浮在頭上的牆段、平的網、埋在地下的藤、太大的塔頂不畫；高的拱與柱有上限；
//   4. 地形照補充包：北、東、西明顯高；「沒支撐的邊」是深色的空洞（沒有水、沒有立牌）；鏡頭那一側的架子塞滿頂端接近地板的東西；霧暗、架子不糊；
//   5. 使用者點名：植物是這一區自己的（沒有綠色、不長在石頭上）、格都是 despair| 的；台地頂、崖面、大石側面的貼圖不是一排排的磚縫；
//   6. 規格的地標（巨鐘在北邊台地上、小鐘架、白布旗都站得住）；首領（裂冠地龍）與首領前廳；手做的舊房間；同一個畫風（深色外框、不是亮的純色）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
```

## tests/hd2d_zone_ink.test.mjs

```
// HD-2D 靛痕庭的場景（issue #39；做法 docs/hd2d/D1_ZONE_RECIPE.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 照規格包的擺放資料放：碑林那幾間有石燈籠、石塔、石像、石碑、柱子、柵欄、岩石；石燈籠會發光；
//   3. 規格的地標：首領房外圍一圈斷續的墨柱、起點房的清洗石盆；
//   4. 兩位首領（燧印、摺鋒）都在首領房（room.spec_0183）裡畫得出來、首領前廳也是；手做的舊靛痕庭房間（沒有原版可走格）不會出錯；
//   5. 同一個畫風：靛痕庭的每一格景物都有深色外框、顏色是低飽和的靛灰（跟暮穗林的樹同一套畫法）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
```

## tests/hd2d_zone_kilnridge.test.mjs

```
// HD-2D 熔脊的場景（issue #41；做法 docs/hd2d/D1_ZONE_RECIPE.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 照規格包的擺放資料放：玄武岩堆、尖柱（規格的石筍 Stal*）、燒焦的枯樹（TRUNK、SM_DT*）、火棘叢（Plant）、商人房的木桶木箱；熔溝上的熱氣扭曲體積（Distortion）不畫；
//   3. 規格包的岩堆很大：佔地切成幾塊，不是只有南緣一排；
//   4. 規格的地標：起點房的冷灰舊窯（不發光）、商人房商人旁的鐵鉤燈箱（發暖光）、首領房一圈斷續的低矮破爐環（南邊鏡頭那一段不放）；地標旁邊的規格岩石讓開；
//   5. 熔溝（鏡頭那一側的斷崖）：冷卻的黑殼為主、一小部分是壓低亮度的暗橙熔流；
//   6. 首領（赤燼泰坦）在首領房畫得出來、首領前廳也是；手做的舊熔脊房間不會出錯；
//   7. 同一個畫風：每一格景物都有深色外框、很飽和的亮色很少（跟暮穗林的樹、靛痕庭的石頭、礦潮穴的礦晶同一套畫法）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
```

## tests/hd2d_zone_pivotlight.test.mjs

```
// HD-2D 樞光庭（Zone_Primus，區域檔名 pivotlight，主題 "pivotlight"）的場景（issue #45；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/R8_PIVOTLIGHT.md（2026-12-09 重做）、E6_PIVOTLIGHT.md（舊做法））：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs；樞光庭只有 3 間房：起點 0057、門廊 0055、首領房 0054）；
//   2. 地形照地形補充包 V2：首領房的場地與終局島四周是虛空（沒支撐的邊）、往上的牆比地板明顯高、終局島走道兩旁是高 0 的平台邊；
//   3. 虛空裡稀稀的方石柱（壓進地形）、規格的大石堆壓進地形、鏡頭那一側的架子塞頂端接近地板的方石；
//   4. 照規格包的擺放資料放（換成樞光庭的樣子：直角石稜、折面石屏、刻度柱）；浮在半空的拱頂不畫；起點房的多面刻度柱、門廊地板中間的小洞畫得出來；
//   5. 規格的地標：首領房的大型開口環（環石站在從虛空升起的石台上，南邊缺口）、終局島平台邊的刻度柱（發淡金光）、門廊的門兩旁的折面石屏與門面；
//   6. 首領（三誓斷界者）在首領房畫得出來；手做的舊樞光庭房間不會出錯；
//   7. 同一個畫風：每一格景物的外緣是深色外框。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
```

## tests/hd2d_zone_sky.test.mjs

```
// HD-2D 風桅群島（Zone_Sky，區域檔名 windmast，主題 "sky"）的場景（issue #43；做法 docs/hd2d/D1_ZONE_RECIPE.md；重做 docs/hd2d/R6_WINDMAST.md，舊做法 E4_WINDMAST.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 地形照補充包的逐邊分類（#60＋#63）：「基準面」的往下的崖＝低一層的島台（往下，basePlane "down"）、往上的牆＝明顯高、沒支撐的邊＝雲海的空隙（往下到霧裡、只有深處的雲）、
//      鏡頭那一側的架子塞滿頂端接近地板的岩塊與風剪松；大岩（Cliff_Formation、Rock_00x）壓進地形；
//   3. 使用者點名的兩件事：樹不長在石頭／磚牆上（土坡頂是草皮、不是石板的格子）、樹是這一區自己的（風剪松，青藍的針葉，不是別區的樹）；
//   4. 照擺放資料放：拱廊石柱整根（碰撞器只剩上面幾節的也畫）、浮在半空的碎石不畫、擋路的球＝星石、貼地的高柱＝風蝕立石；
//   5. 規格的地標：首領房外圍一圈斷桅（站得住的地方）、起點房的風旗與風燈；首領（暮織者）畫得出來；舊房間不會出錯；
//   6. 同一個畫風：每一格景物（雲除外）都有深色外框、不是亮的純色。
// 紅燈時：訊息寫哪一間房、哪一個立牌。測試的接縫＝buildScenery(world) 回傳的地形陣列（heights、surf、mat、walk、dist）與立牌、場景描述（同 #63 的測試）。
```

## tests/hd2d_zone_snowmountain.test.mjs

```
// HD-2D 霜燧峰（Zone_SnowMountain，主題 "snowmountain"）的場景（issue #42；做法 docs/hd2d/D1_ZONE_RECIPE.md、筆記 docs/hd2d/E3_FROSTFLINT.md，重做 docs/hd2d/R4_FROSTFLINT.md）：
//   1. 各區共用的規則（tests/hd2d_zone_rules.mjs）：每間房建得出景物、不站在可走格上、鏡頭那一側沒有冒出來的東西、角色不被蓋住、視線不被擋；
//   2. 照規格包的擺放資料放：冰晶、黑曜石晶簇、圖騰柱、浮冰（大的碎岩、雪崖壓進地形）；往下走的樓梯欄杆不畫；大的冰晶發冷光；
//   2b. 地形照補充包的逐邊分類（重做，#60＋#63）：同高不可走＝淺的冰面、沒支撐的邊＝裂縫（不種東西）、鏡頭那一側的架子塞滿頂端接近地板的雪松；
//       構件：首領前廳的橋（BridgeMiddle）、首領房場地邊的一圈欄杆、木樁；木板堆是立牌不是橋面；
//   3. 規格的地標：首領房外圍一圈冰岩冠（不在鏡頭那一側）、起點房出生點北邊的矮石避風牆；
//   4. 首領（冬王）在首領房（room.spec_0087）裡畫得出來、首領前廳也是；手做的舊霜燧峰房間（沒有原版可走格）不會出錯；
//   5. 同一個畫風：每一格景物都有深色外框、不是亮的純色，石頭與冰是冷色（藍 ≥ 紅）。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
```

## tests/hd2d_zone_special_arenas.test.mjs

```
// HD-2D 五位特殊首領的首領房（手做的矩形房間：曙光囚庭、噬回燼場、星軌庭、殼巢、無星之庭）的場景（issue #45；src/render/zone_packs/zone_special_arena_scene.js、筆記 docs/hd2d/E6_PIVOTLIGHT.md、R8_PIVOTLIGHT.md）：
//   1. 房間的碰撞障礙（光牢稜柱、甲骨肋、燼牙、星軌碑、殼、脊、星柱…）每一個都畫成立牌（腳底＝佔地底邊中點，同舊畫面），不會被看不見的東西擋住；
//   2. 補滿的岩石不站在地板上、腳底貼地形；鏡頭那一側沒有冒出地面的東西（決定 18）；同一個種子結果一樣；
//   3. 會發光的地標帶光源；霧是暗的；
//   4. 首領在自己的房間畫得出來（首領是立牌）；
//   5. 清房、出口開了以後，出口（房間北邊的缺口外）有傳送門（新畫面的房門與出口特效只處理原版房間，這五間另外接），站在平的地上、不被北邊升高的地形埋住；
//   6. 地形照決定 24–26（2026-12-09 重做，docs/hd2d/R8_PIVOTLIGHT.md）：北、東、西升高，南邊架子塞岩塊。
// 紅燈時：訊息寫哪一間房、哪一個立牌。
```

## tools/hd2d/surface_classes.mjs

```
// HD-2D 地形補充包 V2 → 遊戲用的逐邊表面分類（issue #63）：每一區一個檔 src/content/scene_surfaces/<區>.js，鍵＝目前房間的 id（runtimeRoomId，例 "room.spec_0156"、首領前廳 "room.spec_0183a"）。
// 只帶畫面要的東西（分類、落差、牆面位置、低障礙多高、旗標），一段一段合併（格式 src/render/hd2d/surface_codec.js）；模擬不讀、可走格不改。
// 用法：
//   node tools/hd2d/surface_classes.mjs                         → 只印每區的統計（不寫檔）
//   node tools/hd2d/surface_classes.mjs --write duskhusk --write inkcourt   → 寫那幾區的檔
//   --pack <補充包資料夾>（預設 sodrecomp/deliverables/terrain_hd2d_supplement_2026-12-09_v2 2）
// 人工覆寫：tools/hd2d/surface_overrides.mjs（房號＋邊的 id → 分類），寫檔前套用。做法與規則：docs/hd2d/R2_SURFACE_CLASSES.md。
// 誰用：開發者手動執行（結果提交進專案；遊戲執行時不需要補充包）。
```
