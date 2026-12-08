// 「測試一律用共用的測試場地」的自動檢查：掃 tests/*.mjs 的原始碼，找直接建房間、自己定義「什麼都不按」輸入的地方。
// 負責：規則（arenaViolations）與例外清單（ARENA_EXCEPTIONS，每項附原因）。呼叫者：tests/arena.test.mjs 最後兩個測試。
// 擋的是「不小心又寫一份」，不是存心繞過：整個模組 import 再用算出來的名字呼叫、把輸入拆成好幾行寫，這裡抓不到。
// 新測試被它擋下來時：改用 tests/arena.mjs 的場景；缺場景或缺選項就擴充 tests/arena.mjs。真的搬不動才在這裡加例外並寫原因。

// 規則 1：這個名字只能出現在共用場地（import 與呼叫都算一次，改名 import 也抓得到）。名字拆開寫，這個檔才不會抓到自己。
const ROOM_BUILDER = new RegExp("\\bcreate" + "World\\b", "g");
// 規則 2：一行裡出現又一份「什麼都不按」就算一次。兩種寫法都抓（欄位順序、引號、有沒有空白都不管）：
//   (a) 移動與瞄準四個欄位都是 0；(b) 把按鍵欄位一個一個寫成 false（attack 與 dodge 都有）。
// 某一步自己瞄準、只有四個欄位的輸入（{ mx: 0, my: 0, ax: foe.x, ay: foe.y }）不算。
const zeroField = (k) => new RegExp(`\\b["']?${k}["']?\\s*:\\s*0(?![\\w.])`);
const offField = (k) => new RegExp(`\\b["']?${k}["']?\\s*:\\s*false\\b`);
const ZERO_MOVE_AIM = ["mx", "my", "ax", "ay"].map(zeroField), KEYS_OFF = ["attack", "dodge"].map(offField);
const isIdleLine = (line) => ZERO_MOVE_AIM.every((re) => re.test(line)) || KEYS_OFF.every((re) => re.test(line));

/** 不檢查的檔：共用場地自己。 */
const SKIP = new Set(["arena.mjs"]);

/**
 * 例外清單：檔名 → { rooms＝規則 1 出現幾次, idles＝規則 2 出現幾次, reason＝為什麼搬不過去 }。
 * 次數要剛好：多一個＝有人又自己建了一份；少了＝已經搬走，把例外拿掉。
 */
export const ARENA_EXCEPTIONS = {
  "arena.test.mjs": { idles: 3, reason: "共用場地自己的測試：idle() 的預期值要把每個欄位寫出來（1 處），加上餵給這個檢查的違規範例字串（2 行）" },
  "combat.test.mjs": { rooms: 2, reason: "測「新局選的起始記憶進到房間裡」：房間設定要從一局走進節點（enterNode）導出來，不是任何一種場景（import＋1 處）" },
  "flow.test.mjs": { idles: 1, reason: "某一步專用的命令：瞄準敵人、按著 W，其他鍵一個一個寫出來（session 輸入）；不是重複的「什麼都不按」" },
  "gem_effects.test.mjs": { rooms: 2, reason: "整份房間設定是一局走到引路針任務節點導出來的（真的房間、遭遇、修飾器），不是任何一種場景（import＋1 處）" },
  "stars.test.mjs": { rooms: 3, reason: "房間設定是一局走進地圖節點／讀檔後導出來的；測的就是「一局與房間裡的英雄一致」（import＋2 處）" },
  "multi_harness.mjs": { rooms: 2, reason: "多英雄的整局工具：凍結基準與連線測試經過它跑，行為不能改（import＋1 處）" },
  "net_harness.mjs": { idles: 1, reason: "連線測試用的物件版 idle（展開成每筆命令）；凍結基準經過這個工具跑，不動它" },
  "run_save_fixes.test.mjs": { idles: 1, reason: "只有四個欄位的 session 輸入（其他鍵是「沒給」而不是 false）；換成共用的會改變送進去的命令" },
  "run_events.test.mjs": { idles: 1, reason: "寫在單一步驟上的四欄位 session 輸入；換成共用的會改變送進去的命令" },
  "stars_aurbis.test.mjs": { idles: 2, reason: "兩個測試各自的四欄位 still（session 輸入）；換成共用的會改變送進去的命令" },
};

const count = (source, pattern) => (source.match(pattern) ?? []).length;
const countIdleLines = (source) => source.split("\n").filter(isIdleLine).length;

/**
 * 檢查一個檔。file＝檔名（不含資料夾）、source＝原始碼、exceptions＝例外清單（測試可以換一份）。
 * 回傳違規訊息的陣列（空的＝沒事）。
 */
export function arenaViolations(file, source, exceptions = ARENA_EXCEPTIONS) {
  if (SKIP.has(file)) return [];
  const ex = exceptions[file] ?? {};
  const out = [];
  const check = (found, allowed, what, fix) => {
    if (found > allowed) out.push(`tests/${file}：${what}（${found} 處${allowed ? `，例外清單只准 ${allowed} 處` : ""}）。${fix}`);
    else if (found < allowed) out.push(`tests/${file}：例外清單記了 ${allowed} 處「${what}」，現在只有 ${found} 處——已經搬走的話，把 tests/arena_guard.mjs 的例外改掉。`);
  };
  check(count(source, ROOM_BUILDER), ex.rooms ?? 0, "直接建房間",
    "改用共用測試場地 tests/arena.mjs 的場景（emptyRoom／skillArena／enemyArena／bossArena）；缺場景或缺選項就擴充 tests/arena.mjs。");
  check(countIdleLines(source), ex.idles ?? 0, "自己定義「什麼都不按」的輸入",
    "改用 tests/arena.mjs 的 idle()（要蓋掉欄位就 idle({ q: true })）。");
  return out;
}
