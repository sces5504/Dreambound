// 商人房的裝飾營火擺在哪裡（使用者 2026-12-05：地上的貨不畫，改在攤位中間放一堆營火；只是外觀，沒有碰撞）。
// 呼叫者：renderer.js（舊畫面進房時放進場景物件）、hd2d/room_objects.js（新畫面）。只讀 world。

/** 商人房的裝飾營火位置＝房間攤位（前 4 個）的中心；沒有商人或沒有攤位＝null。 */
export function shopFire(world) {
  if (!world.loot?.merchant) return null;
  const params = world.room?.def?.params?.shopStands ? world.room.def.params : world.content?.get?.(world.roomId)?.params;
  const st = (params?.shopStands ?? []).slice(0, 4);
  if (!st.length) return null;
  return { x: st.reduce((a, p) => a + p.x, 0) / st.length, y: st.reduce((a, p) => a + p.y, 0) / st.length };
}
