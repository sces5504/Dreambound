// 第一次玩鎖住的大廳功能：星座、既視感、靈薄獄、清醒夢（使用者 2026-12-04：開過一場冒險就解鎖，不用打完）。
// 記在玩家檔案（localStorage，src/ui/star_board.js loadProfile）的 runsStarted；開新局時 main.js 呼叫 markRunStarted。
// 呼叫者：star_board.js（starsUnlocked）、screen_select.js（星座按鈕）、screen_lobby.js（既視感／靈薄獄／清醒夢）、lobby_help.js（導覽文字）。
import { loadProfile, saveProfile } from "./star_board.js";

/** 開放了沒：開過一局（runsStarted）；舊玩家檔案有結算紀錄或角色局數也算。 */
export function featuresUnlocked(profile = loadProfile()) {
  if ((profile?.runsStarted ?? 0) > 0 || profile?.history?.length) return true;
  return Object.values(profile?.heroes ?? {}).some((h) => (h?.runs ?? 0) > 0);
}

/** 開了一局新的冒險（單人或多人）：記進玩家檔案。 */
export function markRunStarted() {
  const profile = loadProfile();
  profile.runsStarted = (profile.runsStarted ?? 0) + 1;
  saveProfile(profile);
}
