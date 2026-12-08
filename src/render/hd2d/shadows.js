// HD-2D 的景物影子：進房時算一次（景物不會動），結果是地形每個頂點「照得到太陽幾成」（0 全在影子裡 … 1 全亮）。純資料，node 裡可以跑。
// 呼叫者：view.js（進房、或影子從關變開時，照景物的鍵記住）；three_post.js 把它放進地形資訊貼圖，後製照「腳底」那一點取（post_desc.js 檔頭）。
// 兩種影子（docs/hd2d/S8_LIGHT_POST.md）：
//   1. 地形自己的影子：每個頂點往太陽的方向走，路上的地形比視線高就被擋住（軟邊：差多少、離多遠決定擋幾成）。
//   2. 樹的影子：樹冠當成一顆橢球，沿太陽的方向投到它腳底的高度，變成地上一塊軟邊的橢圓（樹幹太細不算）。
// 會動的東西（英雄、敵人、投射物）不在這裡：它們用腳下的圓影子（scene_desc.js 的 shadows，跟 1.10 一樣），每幀不用重算。

const RAD = Math.PI / 180;
/** 太陽：從西北偏西、仰角 50° 照下來（影子往東南落：北邊與西邊土坡上的樹把影子投到地板邊上，看得到；假設，規格沒有光源資料）。 */
export const SUN = (() => {
  const elev = 50 * RAD, az = 160 * RAD; // az：從 +x（東）逆時針轉到「太陽在哪一邊」的水平方向；160° ≈ 西北偏西（世界 y 小＝北）
  const h = Math.cos(elev);
  return { dir: [Math.cos(az) * h, Math.sin(elev), -Math.sin(az) * h], elev: 50 };
})();
/** 地形自己的影子往太陽走多遠、一步多遠（單位）。 */
const REACH = 14, STEP = 0.5;
/** 樹影最深擋掉幾成（樹冠有縫，不是全黑）。 */
const TREE_SHADE = 0.75;

/** scenery＝scenery.js 的景物（地形＋樹）。回傳 { key, lit: Float32Array（地形頂點的順序）, sun }。 */
export function bakeShadows(scenery, { sun = SUN } = {}) {
  const t = scenery.terrain, { cols, rows, cell, x0, y0, heights } = t;
  const lit = new Float32Array(cols * rows).fill(1);
  const [lx, ly, lz] = sun.dir;
  // 1. 地形自己的影子
  const hmax = heights.reduce((m, h) => Math.max(m, h), -Infinity);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, x = x0 + c * cell, y = y0 + r * cell, h = heights[i];
    let block = 0;
    for (let s = STEP; s <= REACH; s += STEP) {
      const py = h + ly * s;
      if (py > hmax) break; // 已經比整片地形最高的地方還高
      const over = t.heightAt(x + lx * s, y + lz * s) - py;
      if (over > 0) block = Math.max(block, Math.min(1, over / (0.12 * s + 0.15)));
      if (block >= 1) break;
    }
    lit[i] = 1 - block;
  }
  // 2. 樹的影子：樹冠橢球沿太陽方向投到腳底的高度
  const hor = Math.hypot(lx, lz), ux = lx / hor, uz = lz / hor; // 太陽的水平方向
  const stretch = 1 / Math.tan(sun.elev * RAD); // 影子沿太陽方向拉長的比例（高度每 1 單位）
  for (const tr of scenery.trees) {
    const lean = Math.cos((tr.lean * Math.PI) / 180);
    const top = tr.size.h * tr.anchor.y * lean; // 腳底以上的高度
    const rad = Math.min(tr.size.w * 0.42, top * 0.45); // 樹冠半徑
    const lift = Math.max(rad, top - rad); // 樹冠中心離腳底多高
    const k = lift / ly; // 中心沿太陽方向投到腳底高度
    const cx = tr.foot.x - lx * k, cy = tr.foot.y - lz * k;
    const along = rad * (1 + stretch * 0.6), across = rad; // 地上的橢圓：沿太陽方向長一點
    const shade = TREE_SHADE * (tr.shade ?? 1);
    const ext = along + 1;
    const c0 = Math.max(0, Math.floor((cx - ext - x0) / cell)), c1 = Math.min(cols - 1, Math.ceil((cx + ext - x0) / cell));
    const r0 = Math.max(0, Math.floor((cy - ext - y0) / cell)), r1 = Math.min(rows - 1, Math.ceil((cy + ext - y0) / cell));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const dx = x0 + c * cell - cx, dy = y0 + r * cell - cy;
      const a = (dx * ux + dy * uz) / along, b = (-dx * uz + dy * ux) / across;
      const d = Math.sqrt(a * a + b * b);
      if (d >= 1) continue;
      const i = r * cols + c;
      if (heights[i] > tr.footH + top) continue; // 比樹還高的地方照不到樹影
      const s = d < 0.55 ? 1 : 1 - (d - 0.55) / 0.45; // 軟邊
      lit[i] *= 1 - shade * s;
    }
  }
  return { key: scenery.key, lit, sun };
}
