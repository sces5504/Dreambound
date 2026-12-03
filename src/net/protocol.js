// 多人連線的訊息格式與共用常數（房主與客端都用）。訊息都是可以直接 JSON 的物件，欄位 t＝種類。
// 客端 → 房主：
//   { t: "hello", name, playerId, version }      想加入（大廳在 M6；M3 的測試入口直接入座）
//   { t: "in", list: [[seq, 編碼後的命令], …] }   輸入：可靠有序的通道每筆只送一次；會掉包的通道（測試假網路）才把還沒被確認的全部一起送；命令編碼見 src/run/commands.js
//   { t: "need", epoch }                          請房主重送完整狀態（發現序號跳號、或太久沒收到）
//   { t: "act", id, kind, data }                  一次性的操作（不是每 tick 的輸入）：kind "edit"＝編輯面板的操作（data＝session.edit 的 op）
//                                                 id＝這位玩家自己編的請求編號；沒收到回覆會重送，房主對同一個 id 只執行一次、回同一個結果
// 房主 → 客端：
//   { t: "room", epoch, seat, seats, roomId, roomSeed, nodeType, n, tick, state }   進房／重送：完整狀態（seat＝收的人坐第幾位）
//   { t: "snap", epoch, n, tick, d, ev, ack }     每 SNAP_EVERY 個 tick：d＝跟上一份的差異（沒變就省略）、ev＝這段時間的事件、ack＝每個座位已經用掉的輸入序號
//   { t: "chat", text }（客端 → 房主）／{ t: "chat", seat, name, text }（房主 → 大家）　聊天；system: "join"｜"away"｜"back"｜"left"＝系統訊息（沒有 text）
//   { t: "res", id, result }                      act 的結果（{ ok, reason? }）
//   { t: "idle", epoch, view }                    房主不在房間裡（選路、結算）：客端顯示等待
// epoch＝房間世代（每次進新房間＋1，舊房間的訊息一律丟掉）；n＝這個房間裡的第幾份（客端檢查有沒有跳號）。
// 呼叫者：src/net/host.js、src/net/client.js。

export const PROTOCOL_VERSION = 6; // 2：輸入只送一次、房主的輸入排隊規則、打擊停頓不吃輸入；3：起點房、過房準備規則、一次性操作 dev（2026-12-01；新舊版混用會對不上，所以不能一起玩）（4＝小頭目的隨機特技：新事件 miniboss.*、telegraph.move；舊版看不到會移動的預警）（5＝2026-12-03：敵人範圍攻擊打到每位英雄、地面傷害 0.3 秒一跳、持續型增益的身上特效、護爐境給隊友——舊版的分頁預演與畫面會對不上，要重新整理）（6＝2026-12-03：晚到的人自己走進戰鬥區段（lateEntry）、輕按 G 取消過房提案、給隊友金幣／夢塵（事件 coop.give、聊天 system "give"）、給友方的治療／護盾／增益、每人各自的料理鍋）
export const SNAP_EVERY = 2; // 每幾個 tick 送一份狀態（60Hz 模擬 → 30Hz）
export const INPUT_KEEP = 30; // 一包輸入最多帶幾筆還沒確認的
export const AWAY_MS = 5000; // 這麼久沒收到某位玩家的任何訊息＝失聯（清掉他的輸入，英雄留在場上）
export const LEAVE_MS = 60000; // 失聯超過這麼久（從最後一則訊息算）＝離開這一局；之前回來可以坐回原座位
export const CHAT_MAX = 120; // 一則聊天最多幾個字
export const INTERP_TICKS = 3; // 客端畫面比收到的最新狀態晚幾個 tick（拿來平滑別人的移動）

/** 命令裡「按一下」的鍵：房主沒收到新輸入而沿用上一筆時要清掉，不然會重複觸發（例：拆解）。 */
export const PRESS_KEYS = ["q", "w", "e", "r", "dodge", "interact", "dismantle"];
export const releasePresses = (cmd) => (cmd ? { ...cmd, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false } : cmd);
/** 把好幾筆命令併成一筆（房主積太多輸入時追進度）：移動與瞄準用最新的，按鍵只要有一筆按了就算。 */
export function mergeCommands(list) {
  const out = { ...list[list.length - 1] };
  for (const c of list) { for (const k of PRESS_KEYS) if (c[k]) out[k] = true; if (c.attack) out.attack = true; }
  return out;
}
