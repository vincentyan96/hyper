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

## 部署

網站部署在 Vercel：https://hyper-self.vercel.app

```sh
cd web && npm run build && cd ..
./deploy.sh                 # 上傳 web/out 到 Vercel 專案 hyper（同一個網址）
```

需要根目錄 `.env` 裡的 `VERCEL_TOKEN`（https://vercel.com/account/tokens）。`deploy/hyper/.vercel` 保存專案連結，請勿刪除。

## 文件

- [docs/data-sources.md](docs/data-sources.md)：資料源驗證（Phase 0）
- [docs/verification-phase1.md](docs/verification-phase1.md)：資料與計算驗收
