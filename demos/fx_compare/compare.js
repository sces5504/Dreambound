// 特效前後對照頁的排版（demos/fx_compare/index.html 載入）：讀 before.json／after.json（tools/fx_compare/capture.mjs 產生），
// 照票分組，一格一個項目；配方類的連續圖（橫向幾格＋最後一格「整段疊起來」）在這裡輪播。只顯示，不算任何東西。

const ROOT = "../../";
const GROUPS = [
  { ticket: 12, title: "大小設定原本沒作用的 12 筆", sub: "票 #12" },
  { ticket: 13, title: "圓形、區域與精華（固定大小）", sub: "票 #13，稽核 A2、A4" },
  { ticket: 14, title: "扇形與長方形", sub: "票 #14，稽核 A1、A3" },
  { ticket: 15, title: "手寫的技能畫面換成特效配方", sub: "票 #15，從遊戲畫面截" },
  { ticket: null, title: "備用（這一輪不一定動，先留底）", sub: "有改到才會出現改之後" },
];
const el = (tag, props = {}, kids = []) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const load = (name) => fetch(`./${name}.json`).then((r) => (r.ok ? r.json() : { items: [], screenshots: [] })).catch(() => ({ items: [], screenshots: [] }));
const [before, after] = await Promise.all([load("before"), load("after")]);
const afterOf = new Map([...(after.items ?? []), ...(after.screenshots ?? [])].map((it) => [it.key, it]));

let mode = "play";
const strips = []; // 輪播中的連續圖：{ canvas, img, item }

/** 判定形狀 → 一句話（單位：格）。 */
function shapeText(s) {
  const n = (v) => Math.round(v * 100) / 100;
  if (s.kind === "circle") return `圓，半徑 ${n(s.r)} 格`;
  if (s.kind === "arc") return `扇形，半徑 ${n(s.r)} 格、左右各 ${Math.round((s.halfArc * 180) / Math.PI)}°`;
  if (s.kind === "rect") return `長方形，長 ${n(s.length)} × 寬 ${n(s.width)} 格`;
  return s.kind;
}
/** 交給特效庫的東西 → 一行（名稱＋跟大小有關的選項）。 */
function spawnText(sp) {
  const bits = Object.entries(sp.opts ?? {}).filter(([k]) => !["angle", "flip", "aim", "seed"].includes(k)).map(([k, v]) => `${k} ${typeof v === "object" ? JSON.stringify(v) : v}`);
  if (sp.scale && sp.scale !== 1) bits.push(`整體倍率 ${Math.round(sp.scale * 100) / 100}`);
  return `<code>${sp.fx}</code>${bits.length ? `（${bits.join("、")}）` : ""}`;
}

/** 一張連續圖 → 會輪播的畫布。 */
function stripView(item) {
  const canvas = el("canvas", { width: item.cell.w, height: item.cell.h });
  const img = new Image();
  img.src = ROOT + item.image;
  img.onload = () => draw({ canvas, img, item }, 0);
  strips.push({ canvas, img, item });
  return canvas;
}
function draw({ canvas, img, item }, now) {
  if (!img.complete || !img.naturalWidth) return;
  const frame = mode === "union" ? item.frames : Math.floor(now / 0.22) % (item.frames + 2) % item.frames; // 播完停一下再重來
  canvas.getContext("2d").drawImage(img, frame * item.cell.w, 0, item.cell.w, item.cell.h, 0, 0, item.cell.w, item.cell.h);
}

function side(label, item, shot, kept = false) {
  const box = el("div", { className: "side" }, [el("span", { textContent: label })]);
  if (!item) box.append(el("div", { className: "empty", textContent: kept ? "保留（使用者決定不換）" : "還沒改" }));
  else if (shot) box.append(el("img", { src: ROOT + item.image, alt: label }));
  else box.append(stripView(item));
  return box;
}

function card(item, shot = false) {
  const aft = afterOf.get(item.key) ?? null;
  const c = el("div", { className: "card" });
  c.append(el("h3", { innerHTML: `${shot ? item.name : item.name}<code>${shot ? item.skill : item.id}</code>` }));
  if (shot) c.append(el("p", { innerHTML: `用 <b>${item.skillName}</b> 截的；現在畫在 ${item.where}` }));
  else c.append(el("p", { innerHTML: `判定：<b>${item.shapes.map(shapeText).join("；")}</b>${item.shapeFrom === "模擬事件" ? "" : `（${item.shapeFrom}）`}　事件：${item.event}` }));
  c.append(el("p", { textContent: item.note ?? "" }));
  if (aft?.fixed) c.append(el("p", { className: "fixed", textContent: `改了什麼：${aft.fixed}` }));
  c.append(el("div", { className: "pair" }, [side("改之前", item, shot), side("改之後", aft, shot, shot && item.ticket === 15)]));
  if (!shot) {
    const fam = aft && aft.family !== item.family ? `<span class="changed">聲音家族：${item.family ?? "無"} → ${aft.family ?? "無"}</span>` : `聲音家族：${item.family ?? "無"}${aft ? "（沒變）" : ""}`;
    c.append(el("div", { className: "fx", innerHTML: `改之前：${item.spawns.map(spawnText).join("　")}${aft ? `<br>改之後：${aft.spawns.map(spawnText).join("　")}` : ""}<br>${fam}` }));
  }
  return c;
}

const main = document.getElementById("main");
for (const g of GROUPS) {
  const items = (before.items ?? []).filter((it) => it.ticket === g.ticket), shots = (before.screenshots ?? []).filter((it) => it.ticket === g.ticket);
  if (!items.length && !shots.length) continue;
  main.append(el("h2", { innerHTML: `${g.title}<small>${g.sub}・${items.length + shots.length} 項</small>` }));
  main.append(el("div", { className: "cards" }, [...items.map((it) => card(it)), ...shots.map((it) => card(it, true))]));
}
// 「其他同類」：同樣畫成一條水平線的地面特效 12 個（flat.json，tools/fx_compare/flat_list.mjs 產生）。全部改了（票 #18–#20），每個有改之前／改之後。
const flat = (await load("flat")).items ?? [];
if (flat.length) {
  main.append(el("h2", { id: "flat", innerHTML: `其他同樣畫成一條水平線的地面特效（12 個都改了）<small>票 #18–#20・${flat.length} 個特效</small>` }));
  main.append(el("p", { className: "lead", textContent: "兩種改法。腳下本來就有一個圓、只是太扁的（砸地、雷鳴、落地、暗影觸手）：把貼地的那一層前後拉開。真的沿一條線排開的（冰環、地震、土石爆炸、石刺、荊棘、冰錐、毒雲、毒池）：換成俯視的版本，地上的東西攤在一個橢圓上。圖是預設大小；白圈＝同樣寬度的圓形判定（正圓，對照用）。" }));
  main.append(el("div", { className: "cards" }, flat.map((it) => {
    const c = el("div", { className: "card" });
    c.append(el("h3", { innerHTML: `<code>${it.fx}</code>` }));
    c.append(el("p", { textContent: `${it.why}。改之前量到的範圍：寬 ${it.box[0] + it.box[1]}、原點以上 ${it.box[2]}、以下 ${it.box[3]} 像素；聲音家族：${it.family ?? "無"}${it.to && it.toFamily !== it.family ? ` → ${it.toFamily ?? "無"}` : ""}` }));
    if (it.fixed) c.append(el("p", { className: "fixed", textContent: `已經改了：${it.fixed}` }));
    c.append(el("div", { className: "pair" }, it.after ? [side("改之前", it, false), side("改之後", { ...it, image: it.after }, false)] : [side("現在的樣子（預設大小，還沒改）", it, false)]));
    c.append(el("div", { className: "fx", innerHTML: `<b>${it.where.length} 處在用</b>（標 ＊ 的有照判定縮放）：${it.where.map((w) => `${w.where}${w.fit ? "＊" : ""}`).join("、")}` }));
    return c;
  })));
}

if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); // 網址帶 #flat＝直接跳到「其他同類」那一區
document.getElementById("count").textContent = `共 ${(before.items ?? []).length + (before.screenshots ?? []).length} 項，已有改之後 ${afterOf.size} 項`;

for (const b of document.querySelectorAll("button[data-mode]")) b.onclick = () => { mode = b.dataset.mode; document.querySelectorAll("button[data-mode]").forEach((x) => x.classList.toggle("on", x === b)); };
const tick = (ms) => { for (const s of strips) draw(s, ms / 1000); requestAnimationFrame(tick); };
requestAnimationFrame(tick);
