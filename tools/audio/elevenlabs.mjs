// ElevenLabs API 的小包裝（只給 tools/audio/generate.mjs 用；遊戲本身不連 ElevenLabs）。
// 金鑰從 ~/.config/elevenlabs/api_key 讀（不在專案裡、不進 git）；每次呼叫回傳音檔位元組與花費的點數。
// 音效：POST /v1/sound-generation（約每秒 10 點）；音樂：POST /v1/music（約每秒 12.5 點，2026-12-03 實測）。

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const API = "https://api.elevenlabs.io/v1";
const KEY_FILE = join(homedir(), ".config/elevenlabs/api_key");

function apiKey() {
  const key = readFileSync(KEY_FILE, "utf8").trim();
  if (!key.startsWith("sk_")) throw new Error(`${KEY_FILE} 不是有效的 ElevenLabs 金鑰（要 sk_ 開頭）`);
  return key;
}

async function post(path, body, { tries = 6 } = {}) {
  for (let i = 1; ; i++) {
    const res = await fetch(API + path, { method: "POST", headers: { "xi-api-key": apiKey(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return { bytes: Buffer.from(await res.arrayBuffer()), cost: Number(res.headers.get("character-cost")) || null, songId: res.headers.get("song-id") };
    const text = await res.text();
    if (i >= tries || (res.status < 500 && res.status !== 429)) throw new Error(`ElevenLabs ${path} ${res.status}: ${text.slice(0, 300)}`);
    await new Promise((r) => setTimeout(r, 4000 * i)); // 429（太多同時請求／忙碌）：等一下再試
  }
}

/** 音效。duration 0.5–30 秒；loop＝可無縫循環（環境音）。 */
export function soundEffect({ prompt, duration, influence = 0.5, loop = false }) {
  const body = { text: prompt, duration_seconds: duration, prompt_influence: influence, model_id: "eleven_text_to_sound_v2" };
  if (loop) body.loop = true;
  return post("/sound-generation?output_format=mp3_44100_192", body);
}

/** 音樂（純演奏）。seconds＝長度。 */
export async function music({ prompt, seconds }) {
  const r = await post("/music?output_format=mp3_44100_192", { prompt, music_length_ms: Math.round(seconds * 1000), force_instrumental: true });
  return { ...r, cost: r.cost ?? Math.round(seconds * 12.5) }; // 音樂回應沒有 character-cost 標頭，用實測單價估
}

/** 目前方案與已用點數（注意：已用點數會延遲更新）。 */
export async function subscription() {
  const res = await fetch(API + "/user/subscription", { headers: { "xi-api-key": apiKey() } });
  const d = await res.json();
  return { tier: d.tier, used: d.character_count, limit: d.character_limit };
}
