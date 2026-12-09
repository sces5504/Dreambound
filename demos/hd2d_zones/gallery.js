// 區域場景對照頁的「截圖集」分頁：讀 docs/img/hd2d/zones_compare/index.json（capture.js 產生），每一區一段（說明＋每間房一張左右對照圖，點圖開原尺寸）。
// 呼叫者：page.js（切到截圖集分頁時）。

const DIR = "../../docs/img/hd2d/zones_compare/";
const GROUP_NAME = { start: "起點", combat: "戰鬥", merchant: "商人", antechamber: "首領前廳", boss: "首領房" };

export async function showGallery(root) {
  if (root.dataset.loaded) return;
  root.textContent = "讀取截圖集…";
  let m;
  try { m = await (await fetch(`${DIR}index.json`, { cache: "no-store" })).json(); } catch { root.textContent = "還沒有截圖（按「重截截圖」產生，見 demos/hd2d_zones/README.md）。"; return; }
  root.dataset.loaded = "1";
  const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  root.replaceChildren(el("p", { textContent: `截圖日期 ${m.generated}。左邊舊畫面（1.10）、右邊新畫面（HD-2D），同一間房、英雄站同一個點、敵人拿掉。` }));
  for (const z of m.zones) {
    root.append(el("h2", { textContent: z.name }), el("p", { textContent: z.caption.look }));
    if (z.caption.decisions.length) root.append(el("ul", {}, z.caption.decisions.map((d) => el("li", { textContent: d }))));
    for (const im of z.images) {
      const a = el("a", { href: DIR + im.file, target: "_blank" }, [el("img", { src: DIR + im.file, loading: "lazy", alt: im.name })]);
      root.append(el("figure", {}, [a, el("figcaption", { textContent: `${GROUP_NAME[im.group] ?? im.group}：${im.name}（${im.room}）` })]));
    }
  }
}
