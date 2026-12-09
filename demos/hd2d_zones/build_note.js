// 截圖集的「這張是哪一版拍的、要不要重拍」：拍的時候 capture.js 記下 { commit, stamp, date }（伺服器的 /__build：commit＋畫面程式的指紋 tools/render_stamp.mjs），
// 看的時候跟伺服器現在的指紋比。指紋只看畫面相關的資料夾（src/render、景物擺放資料、房間佈局、three.js），所以截圖本身 commit 進去、改文件都不會變成「過期」。
// 呼叫者：gallery.js（每區、每張圖的提示）。純函式，node 也能載入（tests/hd2d_zones_page.test.mjs）。

/**
 * build＝那張圖記下的版本（舊的截圖沒有＝undefined）；current＝伺服器現在的 { commit, stamp }（拿不到＝null，例：線上版的靜態網站）。
 * 回傳 { stale: true（要重拍）| false（還是最新）| null（不知道）, text（給人看的一句話） }。
 */
export function buildNote(build, current) {
  const when = build ? `拍攝版本 ${build.commit ?? "（不明）"}${build.dirty ? "＋未提交的改動" : ""}${build.date ? `、${build.date}` : ""}` : "這張圖沒記拍攝版本";
  if (!current?.stamp) return { stale: null, text: `${when}（伺服器沒給現在的版本，無法比對）` };
  if (!build?.stamp) return { stale: true, text: `${when}：請重拍（見 demos/hd2d_zones/README.md）` };
  if (build.stamp !== current.stamp) return { stale: true, text: `${when}：畫面程式之後改過（現在 ${current.commit ?? "？"}），請重拍` };
  return { stale: false, text: `${when}：跟現在的畫面程式一樣` };
}
