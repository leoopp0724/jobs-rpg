# 賈伯斯互動 RPG 報告網站｜STEVE JOBS: THE INNOVATION PARADOX

> 企業管理個案報告第一組互動遊戲系統：**免安裝大螢幕上帝視角 Host（自動錄影）＋ 手機掃碼 5×5 戰爭迷霧 Controller**

## 系統亮點

1. **電腦＆手機皆完全免安裝**：大螢幕開啟 `/`（投影畫面），全班手機掃碼開啟 `/play` 直接加入。
2. **零彈窗全自動 15 分鐘錄影**：
   - 統一將主舞台繪製在單一 `1280×720` HTML5 Canvas 上，透過 `canvas.captureStream(20)` ＋ Web Audio API 混音 ＋ `MediaRecorder`（動態檢測支援度，優先 MP4，其次 WebM，1.5 Mbps 穩態）自動錄製。
   - 主持人隱形控制面板位於 Canvas 之外，**踢人、冷凍、核對學號絕不會被錄進影片**。
   - **每幕切換自動分段下載存檔** ＋ **每 3 秒寫入 IndexedDB 防當機暫存**，另提供 `getDisplayMedia({ preferCurrentTab: true })` 備選錄影。
3. **隱私與三層防惡搞（絕不封鎖教室共用的出口 IP）**：
   - 進房輸入 **學號** ＋ **4 字內短暱稱**（含髒話過濾）。完整學號僅存於伺服器與主持人私密面板，大螢幕與錄影影片僅顯示 4 字短暱稱＋職能色環。
   - 同一學號綁定 `localStorage` Device Token，禁止不同手機重複冒用登入。
   - 系統自動降噪：移動限速（每秒最多 2 步）、45 秒無動作自動轉 `Zzz` 睡眠（不卡投票分母）、持有關鍵道具掛機 30 秒自動釋放回原地。
4. **四大節奏控速閥與三幕企管主線**：
   - 改編自第一組 48 頁報告：第一幕（1976–1985 車庫起飛與墜落）➔ 第二幕（1986–1997 Pixar、NeXT 棄硬轉軟與微軟 1.5 億世紀談判）➔ 第三幕（1998–2011 G4 Cube 停損、iPod 價值翻譯、iPhone 三合一與正反評價）。
   - 含階段時間鎖、雙職能接力鎖、5 秒集氣光圈、10 秒快問快答阻力（答錯冷卻 5 秒）、個人 2 項支線小成就與 5 種結局＋企管三維指標復盤卡。

## 本機／教室啟動與壓測

```bash
npm install
npm start
# 瀏覽器打開：
#   大螢幕 Host：http://localhost:3000/
#   手機控制器：http://localhost:3000/play
```

執行 40 人同時連線壓測與地圖連通性檢查：

```bash
npm run test:stress
```

## 雲端上線方式（手機 4G/5G 與教室 Wi-Fi 皆可掃碼）

- **方式 A（推薦，完整權威後端）**：將本儲存庫連結至 [Render](https://render.com/)、[Railway](https://railway.app/) 或 Cloud Run（內建 `Dockerfile` 與 `npm start`），取得公開 HTTPS 網址後即可在教室直接投影使用。
- **方式 B（純靜態 Vercel + Firebase RTDB 選用）**：專案內附 `vercel.json`、`public/js/firebase-config.js` 與 `database.rules.json`。
