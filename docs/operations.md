# 營運手冊：功能開關、快速回復、承載量

最後更新：2026-12-16

## 1. 功能開關（不用重新部署）

開關存在 Vercel Edge Config，名稱 `hyper-flags`，項目 `features`。網站透過 `/api/flags` 讀取，改完約 1 分鐘內生效。

**操作步驟**：Vercel 後台 → 專案 hyper → Storage → Edge Config → `hyper-flags` → Items → 編輯 `features`，把要開的設成 `true`、要關的設成 `false`，按 Save。

| 開關 | 控制的功能 | 目前 |
|---|---|---|
| `etf` | 下方功能列的 ETF 分頁與 ETF 頁面（2026-12-17 Vincent 決定開放，程式預設改為開） | 開 |
| `analysis_picks` | 大盤看分析的「修改產業資訊」 | 開 |
| `photo_import` | 持股追蹤的拍照上傳 | 開 |
| `home_news` | 首頁今日消息 | 開 |
| `dca` | 個股存股試算 | 開 |

- 目前網站實際只讀 `etf`。其他四個開關已經預留，要真的能關掉，還需要在對應頁面加上判斷，之後依需要再加。
- 讀不到開關時（Edge Config 故障、網路錯誤），網站使用程式內建的預設值（`web/lib/flags.ts`），不會壞掉。
- 讀取用的連線字串放在 `secrets/edge-config.txt`（不進 git），`deploy.sh` 會同步到 Vercel 的 `EDGE_CONFIG` 環境變數。

## 2. 出錯時快速回復

```
./rollback.sh            # 列出最近的正式部署，切回上一個
./rollback.sh <網址>      # 切回指定的部署
```

- 回復只是把網域指回舊的部署，不會重建或刪除任何東西，通常幾秒內完成。
- 回復之後，Vercel 不會自動把網域移到新的部署。修好問題後，要執行 `npx vercel@62.2.0 promote <新部署網址>`，或在 Vercel 後台的 Deployments 按 Promote。
- 單一功能有問題時，先用第 1 節的開關關掉那個功能，比整站回復影響更小。
- 資料有問題（某天抓錯）時，重跑 `./update.sh` 再 `./deploy.sh`，或先回復到前一天的部署。

## 3. 承載量

### 架構

網站是靜態網頁加 JSON 資料，由 Vercel 的 CDN 直接送出，沒有資料庫，也沒有每次請求都要執行的程式。伺服器函式只有三個：

- `/api/recognize`：拍照辨識，會呼叫 Anthropic API。有每個 IP 的頻率限制，費用上限由 Anthropic 後台的月預算控制。
- `/api/flags`：功能開關，CDN 快取 60 秒，絕大多數請求不會執行到函式。
- `/api/line-login`：LINE 登入（目前未啟用）。

### 測試結果（2026-12-16，從本機一個 IP 對正式站）

| 路徑 | 平均每秒請求 | 中位延遲 | 備註 |
|---|---|---|---|
| `/` | 113 | 121 ms | 前 73 個請求正常，之後被防護擋下 |
| `/market/` | 131 | 124 ms | 全部被擋 |
| `/stock/2330/` | 136 | 117 ms | 全部被擋 |
| `/data/2330.json` | 135 | 119 ms | 全部被擋 |
| `/api/flags` | 143 | 112 ms | 全部被擋 |

測試方式：每個路徑 20 個同時連線、持續 20 秒（autocannon）。

**判讀**：

- 同一個 IP 在幾秒內送出約 100 個請求，Vercel 內建的 DDoS 防護就會開始驗證，回傳 403。防護維持了約 8 分鐘，期間只影響這台電腦的 IP，用瀏覽器開網站會自動通過驗證。
- 所以從單一 IP **測不出網站的上限**。被擋下之前的回應時間大約 120 ms，都正常。
- 真實使用者分散在不同 IP，每個人的請求量遠低於防護門檻，不會觸發。
- 實際的限制是**流量額度**，不是伺服器負載。

### 流量估算

壓縮後的傳輸量：

| 項目 | 大小 |
|---|---|
| 首頁 | 52 KB |
| 大盤頁 | 117 KB |
| 個股頁 | 119 KB（另加個股資料約 15 KB、K 線約 25 KB） |
| 族群資料 | 144 KB（看分析選產業時才下載） |
| 程式檔 | 第一次造訪需下載，之後由瀏覽器快取 |

- 一次造訪看 3–5 頁，約 0.5–1 MB。
- Vercel 免費方案每月流量 100 GB，大約可支撐每月 10 萬次以上的造訪。試用期 20–30 人遠低於這個量。

### 收費前要處理

- Vercel 免費方案（Hobby）限非商業使用。開始收費前，要升級到 Pro 方案（每月 20 美元起）。上線收費前請再到 Vercel 官網確認最新條款與價格。
- 資料更新目前在本機（launchd），主電腦關機就不會更新。B2 的雲端主機完成後才能解決。

## 4. 資料更新排程（GitHub Actions）

2026-12-17 起，資料更新從 Mac 的 launchd 改到 GitHub Actions（repo `vincentyan96/hyper`，公開）。原因是 Mac 用電池、闔上螢幕時會睡眠，排程無法準時執行，還會卡住後面的工作。

| 工作 | 台灣時間 | 內容 |
|---|---|---|
| news | 每天 07:33 | 重訊與 AI 摘要；週二到週五加跑個股籌碼（約 70 分鐘） |
| poll | 週一到週五 14:00–18:45，每 15 分鐘 | 當天收盤一出來就更新；網站已是當天收盤就不執行 |
| evening | 週一到週五 17:07、21:37 | 三大法人、期貨；21:37 融資 |
| daily | 週一到週五 18:37 | 備援的完整每日更新 |
| weekly | 週六 09:07 | FinMind 全面重抓（獨立一個 job），接著籌碼（含外資與董監持股，供籌碼分布）與部署 |

- GitHub 的排程延遲很嚴重：2026-12-18～22 收盤後的排程延遲 4～8 小時，有幾天到半夜才跑。因此收盤後的更新改為**接力**：每天早上的消息排程跑完後，直接觸發 14:30 抓收盤（還沒公布就每 15 分鐘再試，最晚 18:45）→ 17:10 抓法人 → 21:40 抓融資融券，每一棒跑完觸發下一棒（直接觸發會立即開始）。只在交易日接力，原本的排程保留當備援。
- 接力斷掉時（例如早上的消息排程整天沒跑），可以手動補：Actions → update → Run workflow，task 選 `poll`、at 留空、勾 chain，會從抓收盤開始接完當天三棒。
- 資料快取（`pipeline/.cache`，不含年報 PDF）存在 Actions cache，每次執行還原最新一份、結束後另存一份。年報 PDF 只在 Mac，`company_reports.py` 也在 Mac 手動執行；它產生的 AI 摘錄存在 repo 的 `pipeline/records/`（2026-12-30 起，不再放快取），提交並推送後，下一次更新就會上線。
- 金鑰放在 repo 的 Secrets：`VERCEL_TOKEN`、`VERCEL_ORG_ID`、`VERCEL_PROJECT_ID`、`ANTHROPIC_API_KEY`、`SEED_KEY`（FinMind token 申請後加 `FINMIND_TOKEN`）。Vercel 專案的環境變數不由雲端同步，換金鑰時在 Mac 執行一次 `./deploy.sh`，或到 Vercel 後台修改。
- 手動執行：GitHub 網站 Actions → update → Run workflow，選擇工作；或在終端機執行 `gh workflow run update.yml -R vincentyan96/hyper -f task=daily`。
- 失敗時 GitHub 會寄 Email 給 repo 擁有者。網站的「資料更新延遲」提示照常運作。
- 自動重試（2026-12-30）：證交所、櫃買、OpenAPI 每個請求最多試 3 次；重訊其中一個來源失敗時保留另一個；抓收盤時斷線由 15 分鐘後的下一輪再試，不算失敗。21:40 那一棒跑完後，若當天的收盤、法人、融資還有缺，22:50 會再跑一次；仍缺時 relay 工作會標成失敗，GitHub 寄一封通知信。
- 指數成分表只會往新的日期更新：OpenAPI 晚一天，過去半夜那次更新會用前一天的舊表蓋掉新表，造成「今日個股貢獻點數」消失（2026-12-28、12-29）。
- 公開 repo 連續 60 天沒有 commit 時，GitHub 會停用排程；每月 1 日的 keepalive 工作會重新啟用。
- 美國勞工統計局（bls.gov）會擋 GitHub 主機（403），美國經濟數據發布日只會沿用快取裡的資料。
- 回到 Mac 排程：見 `scheduling/README.md` 開頭。

## 5. 公司商標

- 個股圖示用公司自己的商標（來源：公司官網或維基百科），由 `pipeline/sources/logos.py` 統一畫成 160×160 的方形圖。151 檔中有 143 檔；找不到可用圖檔的 8 檔列在 `pipeline/config/logos.yaml` 的 `exclude`，顯示灰底簡稱。
- 商標屬於各公司。圖檔直接放在 repo 的 `web/public/logos/`（公開、不加密，Vincent 於 2026-12-29 決定）。
- 更換或新增商標：把圖放成 `web/public/logos/{代號}.png`，提交並推送，下一次更新就會上線。
- 有公司要求移除時：刪掉該檔並推送，網站會改顯示灰底簡稱；git 歷史裡仍會留有舊檔，要另外清除。

## 6. 會員登入與雲端資料（2026-12-30）

- 登入方式：Google、Email 驗證連結。LINE 按鈕在沒有設定 `NEXT_PUBLIC_LINE_CHANNEL_ID` 時不顯示。
- 登入後存到 Firestore `users/<帳號代號>`：Email、名稱、建立時間、最近使用時間，以及持股、手續費折扣、自選股、客製化與模塊排列。登入前的資料只在使用者自己的裝置。
- 同一台裝置第一次登入時，本機和雲端的內容會合併；兩邊都有的股票以雲端為準，不會相加。登出時先存到雲端再清除本機，存不成功就不登出。
- 權限規則在 `firestore.rules`：每個帳號只能讀寫自己的那一份。改了要貼到 Firebase 主控台「Firestore Database」→「規則」→「發布」。
- 客戶清單：Firebase 主控台「Authentication」→「使用者」，或「Firestore Database」的 `users`。
- 匯出客戶清單：在 Mac 執行 `uv run pipeline/tools/customers.py`，產生 `customers/customers-<日期>.xlsx`（Email、名稱、登入方式、註冊時間、最近登入、最近使用，不含持股）。第一次要先到 Firebase 主控台「專案設定」→「服務帳戶」→「產生新的私密金鑰」，把下載的檔案改名放到 `secrets/firebase-admin.json`。這把金鑰能讀寫全部客戶資料，不要傳給別人，也不要寫進 `.env`（`deploy.sh` 會把那裡指定的金鑰傳到 Vercel）。`customers/` 和 `secrets/` 都不會進公開 repo。逐次登入紀錄經 Vincent 決定先不做（2027-01-02）。
- 客戶要求刪除帳號時，也要刪除之前匯出的 Excel 檔。
- 開啟登入：在 GitHub repo 的 Settings → Secrets and variables → Actions → Variables 設定四個 `NEXT_PUBLIC_FIREBASE_*`（都是公開值），下次更新時生效；刪除這四個變數就會關閉。在 Mac 執行 `./deploy.sh` 時讀的是 `.env`，那裡已有四個值，會直接開啟登入。
- 開啟前要先完成：貼上規則、確認隱私權說明（`/privacy/`，文字在 `copy_zh_tw.yaml` 的 `privacy_*`）並填入 `privacy_contact`、用兩支手機實際登入測試。
