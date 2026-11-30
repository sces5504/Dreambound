// 命令編碼：把每 tick 的輸入命令壓成短陣列，存進回放腳本（tests/cases/*.json）。
//   [mx, my, ax, ay, 按鍵位元]　位元：1=attack 2=q 4=r 8=dodge 16=interact 32=w 64=e 128=dismantle
// 座標已量化到 1/16 格，所以編碼／解碼不會失真，重播結果完全一致。

const BITS = ["attack", "q", "r", "dodge", "interact", "w", "e", "dismantle"];

export function encodeCommand(cmd) {
  let bits = 0;
  BITS.forEach((k, i) => { if (cmd[k]) bits |= 1 << i; });
  return [cmd.mx, cmd.my, cmd.ax, cmd.ay, bits];
}

export function decodeCommand(arr) {
  if (!arr) return null;
  const cmd = { mx: arr[0], my: arr[1], ax: arr[2], ay: arr[3] };
  BITS.forEach((k, i) => { cmd[k] = !!(arr[4] & (1 << i)); });
  return cmd;
}
