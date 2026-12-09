// HD-2D 覆蓋層：區域包自己的記號（例：三誓斷界者終局的白幕、光柱提示）。區域包的 draws 每一筆可以給 marks＝{ screen: [...], world: [...] }，
// 格式同記號表 hd2d/overlay_marks.js 的 SCREEN_MARKS／WORLD_MARKS；另外選用 hd2d(world, rc)＝只給新畫面的更新步驟（舊畫面自己畫的東西，新畫面改用特效）；這裡在載入時加進記號表（同 marks_special.js 的做法）。舊畫面的覆蓋層是 draws 的 overlay，新畫面不呼叫它。
// 呼叫者：view.js（import 這個檔＝登記；updateZoneDraws＝每幀的更新步驟呼叫區域包的 update，生成特效、加光源）。issue #45。

import { ZONE_DRAWS } from "../zone_packs/index.js";
import { SCREEN_MARKS, WORLD_MARKS } from "./overlay_marks.js";

for (const d of ZONE_DRAWS) {
  SCREEN_MARKS.push(...(d.marks?.screen ?? []));
  WORLD_MARKS.push(...(d.marks?.world ?? []));
}

/** 更新步驟：區域包照模擬狀態生成特效、加光源（同 1.10 renderer.update 的那一行）。rc＝特效層的 rc（fx_layer.js）。 */
export function updateZoneDraws(world, rc) {
  for (const d of ZONE_DRAWS) { d.update?.(world, rc); d.hd2d?.(world, rc); } // hd2d＝只給新畫面的那一份（例：特殊首領房的出口傳送門）
}
