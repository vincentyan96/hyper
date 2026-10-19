# HYPER

輸入一檔台股，用白話看懂公司體質（財報紅綠燈）與目前股價在歷史上的位置（本益比河流圖）。
計畫見 [BASIC_APP_PLAN.md](BASIC_APP_PLAN.md)（目前版本）與 [PLAN.md](PLAN.md)（長期完整版）。

## 架構

```
FinMind API → pipeline/fetch.py（本地快取）→ pipeline/build.py（健檢、估值）→ web/public/data/*.json → Next.js 靜態網站
```

沒有資料庫；股票範圍在 [config/universe.yaml](config/universe.yaml)。

## 需要的工具

- [uv](https://docs.astral.sh/uv/)（Python 3.12）
- Node.js 20 以上

## 更新資料

```sh
cd pipeline
uv sync
uv run python fetch.py      # 抓取 universe 內所有股票（有快取，可中斷續跑）
uv run python build.py      # 計算並輸出 web/public/data/
uv run pytest               # 單元測試
```

- 匿名使用 FinMind 每小時 300 次請求，151 檔初次抓取約 3.5 小時。把 token 放進根目錄 `.env` 的 `FINMIND_TOKEN` 可以加倍。
- `fetch.py --refresh` 會忽略快取重新抓取（例如新財報公布後）。
- `build.py` 只讀快取，不會呼叫 API；無法產出的股票與原因記在 `pipeline/.cache/build_report.json`。

## 啟動網站

```sh
cd web
npm install
npm run dev                 # http://localhost:3000
npm run build               # 靜態輸出到 web/out/
```

同一個 Wi-Fi 下的手機可以用 `npx next dev -H 0.0.0.0` 啟動後，連到這台電腦的區網 IP。

## 每日自動更新

| 排程 | 時間 | 內容 |
|---|---|---|
| 每日 | 週一至週五 18:30 | 證交所／櫃買 OpenAPI 全市場收盤與本益比、加權指數、除權息預告 → 產生資料 → 建置 → 部署（約 1 分鐘） |
| 每週 | 週六 09:00 | 另外重抓 FinMind 股價、本益比、股利、減資；財報公布月份再加財報（匿名約數小時） |

用 macOS launchd 執行，設定檔在 `scheduling/`（安裝與移除方式見該資料夾的 README）。Mac 在排程時間睡眠的話，醒來後會補跑一次。紀錄在 `logs/update-YYYY-MM-DD.log`。手動執行：`./update.sh` 或 `./update.sh --weekly`。

專案位於 `~/Projects/Mango`（桌面上的 `Mango` 是捷徑）：macOS 不允許背景排程讀取「桌面」資料夾。

## 部署

網站部署在 Vercel：https://hyper-self.vercel.app

```sh
cd web && npm run build && cd ..
./deploy.sh                 # 上傳 web/out 到 Vercel 專案 hyper（同一個網址）
```

網站是 PWA：iPhone 用 Safari「分享 → 加入主畫面」、Android 用 Chrome「安裝應用程式」，就能像 App 一樣全螢幕開啟；看過的頁面離線也能開。

需要根目錄 `.env` 裡的 `VERCEL_TOKEN`（https://vercel.com/account/tokens）。`deploy/hyper/.vercel` 保存專案連結，請勿刪除。

## 文件

- [docs/data-sources.md](docs/data-sources.md)：資料源驗證（Phase 0）
- [docs/verification-phase1.md](docs/verification-phase1.md)：資料與計算驗收
