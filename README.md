# get-ticket-bot

台灣演唱會購票助手（合法輔助版）。  
定位是「加速操作」而非「繞過平台保護機制」。

## 功能

- 開賣時間倒數與自動進場
- 自動嘗試點擊購票按鈕（可自訂 selectors）
- 保留人工完成登入、驗證碼、最終送出
- 支援 `--dry-run` 安全演練

## 快速開始

1. 安裝 Node.js 20+
2. 安裝套件：

```bash
npm install
```

3. 複製環境檔：

```bash
cp .env.example .env
```

4. 修改 `.env` 參數（特別是 `OPEN_TIME`，範例已預設為你提供的 KKTIX 活動）
5. 執行：

```bash
npm start
```

或先演練：

```bash
npm run test:dry
```

## 重要說明

- 不提供繞過驗證碼、排隊機制、登入限制等行為
- 請遵守各售票平台服務條款與當地法規
- 各平台 DOM 結構差異大，建議針對單一站點做客製 selectors
- 內建 KKTIX 基本輔助：嘗試勾選條款、選張數、按下一步（失敗會回退人工）

## 下一步（可擴充）

- 單一平台專用腳本（例如 KKTIX / 拓元等）
- Telegram / LINE Notify 開賣提醒
- 多分頁併發監控與失敗重試策略
