# CLAUDE.md

台股散戶財報 App。目前進行的是 `BASIC_APP_PLAN.md`（第一個可用版本：搜尋、健檢、估值的靜態網站）；`PLAN.md` 是長期的完整計畫（會員、訂閱、AI 摘要）。兩份都依 Phase 順序執行，計算邏輯、設定檔格式和資料夾命名要一致。

@PLAN.md
@BASIC_APP_PLAN.md

## 工作方式

- 每個 Phase 開始前，先列出任務清單和預計新增的檔案，等 Vincent 確認後才寫程式。
- 偏離 PLAN.md 的技術決策要先提出來討論。資料源無法取得、法規用語不確定、需求有兩種以上解讀時，停下來詢問。
- 資料欄位以實際抓到的為準，與文件不符時回報差異。現有發現記錄在 `docs/data-sources.md`。
- 小步提交，一個 commit 做一件事，commit message 用英文。
- 每個 Phase 結束時更新 PLAN.md 第 8 節「進度紀錄」。

## 語言

- 程式碼、變數、註解、commit message：英文。
- 介面文案、`copy_zh_tw.yaml`、`docs/`：繁體中文。

## 法規用語（所有輸出都要遵守，詳見 PLAN.md 第 2 節）

- 只描述事實和歷史位置，不給行動指令。不寫「建議」「買進」「賣出」「利多」「利空」「偏貴」。
- AI 摘要只摘要原文，不評論。存股的未來推估要標示「假設情境，非預測」。
- 白話文案集中放在 `copy_zh_tw.yaml`，不寫死在程式裡。

## 機密與環境

- 金鑰只放環境變數。新增變數時同步更新 `.env.example`（只放變數名稱或公開的測試值）。
- 金流一律在測試環境開發，未經確認不得切換到正式環境。

## 架構慣例

- 方案名稱、額度、功能開關只從 `config/plans.yaml` 讀取，透過 `can(user, feature)` / `quota(user, feature)` 判斷。程式裡不寫死方案名稱。
- 權限檢查一律在伺服器端（Route Handler、Server Action、RLS）。
- 計算邏輯寫成純函式，和資料存取分開，並且有單元測試。
- 全體使用者共用的計算放在 Python 管線（`pipeline/`）；因人而異的計算放在 Next.js 伺服器端（`web/lib/`）。

## 資料處理規則（Phase 0 實測得到）

- 金額統一存**元**。官方來源大多是**千元**（OpenAPI 財報、觀測站、月營收）；櫃買個股日成交是**仟股、仟元**；XBRL 依 `scale` 換算。
- 日期有多種格式（民國 7 碼、民國斜線、西元），一律經過共用的解析器處理。
- 財報：Q1–Q3 的損益表有單季 context；Q4 只有全年數，所以 Q4 = 全年 − Q3 累計；現金流量表一律是累計數。有合併報表（cr）就用合併，否則用個別報表（ir），不使用個體報表（er）。
- 抓取官方網站時，每次請求間隔至少 3 秒，加上重試和逾時；查詢區間不要太大（例如除權息結果按月查）。

## Python

- 使用 uv，Python 3.12。不要建立 `.python-version`，因為 pyenv 會讀它，擋住 uv 的 shim；改在 `pyproject.toml` 用 `requires-python` 鎖定版本。
- 執行：`uv run python ...`。

## 目錄

- 專案實際位置是 `~/Projects/Mango`，桌面的 `Mango` 是符號連結。不要搬回桌面：launchd 排程無法讀取「桌面」資料夾（macOS 隱私保護）。
- 更新與部署：`./update.sh`（每日）、`./update.sh --weekly`、`./deploy.sh`；排程設定在 `scheduling/`。

- `research/phase0/`：Phase 0 的探測腳本和樣本，是研究用程式，不要讓產品程式碼 import 它。
- 其他目錄依 PLAN.md 3.3 的規劃。
