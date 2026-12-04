[線上遊玩](https://sces5504.github.io/Dreambound/)

# 幻夢深境 Dreambound

![幻夢深境 Dreambound，青峰與綴頁在暮穗林並肩迎戰裂冠](docs/img/dreambound-ensemble-banner.jpg)

[![線上遊玩](https://img.shields.io/badge/PLAY-Online-926342?style=flat)](https://sces5504.github.io/Dreambound/) [![GitHub 專案](https://img.shields.io/badge/GitHub-Repository-343039?style=flat&logo=github)](https://github.com/sces5504/Dreambound)

你是穿梭於夢境的旅者。在分岔的星圖上選路，從戰鬥與祭壇收集記憶和精華，沿途重組技能，迎戰深處的首領。

《幻夢深境》是為桌面瀏覽器設計的俯視角動作 Roguelite，支援單人冒險與 2–4 人線上合作。

## 夢境中的選擇

- **在路線與風險之間取捨。** 從暮穗林出發，在星圖上選擇下一間房。轉往商人補充配裝、繞路打小頭目爭取獎勵，或在獵人佔領更多房間前直奔首領。
- **用記憶與精華改變打法。** 四個技能槽可以換上不同記憶，每槽可鑲嵌三顆精華。精華留在原槽，換技能時可以保留既有搭配，也能在戰鬥中重新編排。
- **調整下一趟夢境。** 出發前選擇角色、起始技能與星座。想改變規則，可以在大廳設定清醒夢，或挑戰更深的靈薄獄。
- **和朋友一起闖關。** 一人建立房間，其他人用房間碼或邀請連結加入。進入夢境後，各自搭配技能，也可以和隊友分享金幣與夢塵。

## 開始遊玩

用桌面瀏覽器開啟遊戲，以鍵盤與滑鼠操作。第一次玩，可從大廳的「？」跟著導覽走到教學關，先練習閃避、拾取與配裝。單人中途離開後，可在標題畫面選「繼續夢境」。

| 按鍵 | 動作 |
| --- | --- |
| WASD／滑鼠 | 移動／瞄準 |
| 滑鼠左鍵 | 普攻 |
| 滑鼠右鍵、Q、E、R | 施放四個技能槽。手持物品時，放入對應槽位 |
| Space／Shift | 迴避 |
| F | 互動、拾取或放下 |
| 按住 G | 拆解物品，換成夢塵 |
| Ctrl／Tab | 開啟配裝面板 |
| Esc | 開啟遊戲選單 |

## 本機開發

需要 Node.js 18 以上。專案使用原生 JavaScript，直接啟動即可，無需安裝套件或建置。

```bash
npm start
```

開啟終端機印出的網址，預設為 [localhost:5173](http://localhost:5173/?mute=1)。使用 `npm test` 執行自動測試與回放檢查。

延伸閱讀：[遊戲架構](docs/ARCHITECTURE.md) · [多人合作](docs/MULTIPLAYER_STATUS.md) · [音效與音樂](assets/audio/README.md) · [第三方函式庫](src/vendor/README.md)

特效使用 [pixelfx](https://github.com/patch-gg/pixelfx)（MIT）。連線使用 [PeerJS](src/vendor/peerjs/LICENSE)（MIT）。音訊素材的來源與授權資訊見 [音訊文件](assets/audio/README.md#來源與授權)。
