# 資料源驗證報告（Phase 0）

## A. 基礎版（BASIC_APP_PLAN.md）結論

> 補充驗證日期：2026-10-18。基礎版只需要健檢和估值，範圍是 150 檔，不需要資料庫。

### A.1 欄位與來源

BASIC_APP_PLAN 建議「一個來源能滿足就優先用 FinMind」。實測結果：**FinMind 免費方案可以提供 4.1、4.2 需要的所有欄位**。

| 計算需要的欄位 | FinMind 資料集與欄位 | 單季或累計 | 已驗證 |
|---|---|---|---|
| 單季營收（年增率） | `TaiwanStockFinancialStatements` / `Revenue` | **單季（含 Q4）** | 台積電 2024Q4 為 868,461,178 千元，2025Q2 為 933,791,869 千元，與 XBRL 一致 |
| 單季 EPS（TTM、8 季） | 同上 / `EPS` | **單季（含 Q4）** | 台積電 2025Q2 為 15.36 |
| 稅後淨利（合併） | 同上 / `IncomeAfterTaxes` | 單季 | 與 XBRL `ProfitLoss` 一致 |
| 營業現金流 | `TaiwanStockCashFlowsStatement` / `CashFlowsFromOperatingActivities` | **累計（年初至今）**，需要相減換算 | 台積電 2024 年 Q1–Q4 為 4,363 → 8,140 → 12,060 → 18,262 億 |
| 總資產、總負債 | `TaiwanStockBalanceSheet` / `TotalAssets`、`Liabilities` | 時點數 | 欄位存在 |
| 流動資產、流動負債 | 同上 / `CurrentAssets`、`CurrentLiabilities` | 時點數 | 欄位存在 |
| 每日收盤價 | `TaiwanStockPrice` / `close` | 日 | **未還原** |
| 本益比、淨值比、殖利率 | `TaiwanStockPER` / `PER`、`PBR`、`dividend_yield` | 日，可回溯到 2021 年以前 | 虧損公司 `PER` 是 **0.0，不是空值** |
| 股票分割 | `TaiwanStockSplitPrice`（可抓全市場，2021 年起 33 筆） | 事件 | 含面額變更和 ETF 分割 |
| 減資 | `TaiwanStockCapitalReductionReferencePrice`（免費版**只能逐檔查詢**） | 事件 | 2505 有資料 |

金額單位都是**元**，不需要換算。

### A.2 頻率限制與請求次數

- 免費方案**必須指定 `data_id`**，不能一次抓全市場；全市場查詢會回「Your level is free」。分割資料例外。
- 每檔需要 6 次請求（股價、本益比、損益、資產負債、現金流、減資），初次抓取 150 檔約 900 次。
  - 匿名每小時 300 次，約需 3 小時。
  - **註冊 token 後每小時 600 次，約 1.5 小時**。建議註冊。
- 每日更新：股價和本益比可以改用證交所 OpenAPI（`STOCK_DAY_ALL`、`BWIBBU_ALL`），一次請求就涵蓋全市場，FinMind 只在財報季更新。

### A.3 分割與減資對本益比的影響（已驗證）

FinMind 的股價和 EPS **都沒有還原**。以國巨（2327）為例：2025-08-25 面額變更，1 股換 4 股。
- 股價：8/13 為 546，8/25 為 143。
- 單季 EPS：分割前 2025Q2 為 9.74，分割後 2025Q3 為 3.10。
- 如果直接用分割後股價除以「分割前三季＋分割後一季」的 TTM EPS，本益比會嚴重失真。證交所當天公布的本益比是 14.83。

**處理方式**：從 `TaiwanStockSplitPrice` 取得比例（分割前價格 ÷ 分割後參考價），把事件日之前的股價和每股數字（EPS）都除以比例。減資的處理方式相同，但換股率要從減資資料推算。付費的還原股價資料集（`TaiwanStockPriceAdj`）屬於 Backer 方案，不使用。

### A.4 股票範圍（`config/universe.yaml`）

- 臺灣指數公司的網頁無法直接讀取，所以改用追蹤這兩個指數的 ETF 持股：**元大 0050（臺灣50）和 0051（臺灣中型100）**，交易日期 2026-10-16。
- 結果：50＋100＝150 檔，沒有重複。新聞報導的 2026 年 9 月成分股調整（6446 納入臺灣50、3661 移到中型100）都有反映出來。
- 其中 **17 檔金融保險業**，標記為 `is_financial: true`，健檢顯示「暫不支援」。
- **差異：150 檔全部是上市公司，沒有上櫃公司**，因為這兩個指數只收上市股票。BASIC_APP_PLAN Phase 1 的驗收要求「抽一檔上櫃」，需要決定怎麼處理（見 A.6）。
- ETF 持股與指數成分股在調整日前後可能短暫不一致。重新產生清單：`uv run python probes/universe.py`。

### A.5 授權（基礎版）

- FinMind 免費方案允許「個人、學術、web/app 開發等非商業用途」。不收費、只給朋友試用的網站屬於這個範圍。
- 但所有方案都禁止「再散布原始資料」。網站會公開 `web/public/data/{code}.json`，其中河流圖需要的每日股價屬於原始資料。見 A.6。
- 頁面上需要標示資料來源「FinMind」。

### A.6 需要決定的事

1. **上櫃股票**：(a) 驗收改成只抽上市公司；或 (b) 在 universe 額外加一檔上櫃股（例如 6488 環球晶）作為測試。
2. **JSON 中的原始股價**：(a) 小範圍試用時接受現狀，頁面標示來源；(b) 股價改用證交所 OpenAPI（政府資料開放授權，標示出處就可以利用），但歷史回補仍要從 FinMind 取得。
3. **註冊 FinMind token**：由 Vincent 註冊，把 token 放進 `.env` 的 `FINMIND_TOKEN`。

---

### A.7 加權指數漲跌拆解（大盤分析頁，2026-10-19 驗證）

| 用途 | 來源 | 欄位 |
|---|---|---|
| 官方指數與類股指數收盤、漲跌 | 證交所 OpenAPI `exchangeReport/MI_INDEX` | `日期`、`指數`、`收盤指數`、`漲跌`（+/-）、`漲跌點數`、`漲跌百分比`（點數與百分比都是正數，正負號在 `漲跌`） |
| 個股收盤與漲跌 | `exchangeReport/STOCK_DAY_ALL` | `ClosingPrice`、`Change`（帶正負號，相對參考價） |
| 普通股股數、產業別 | `opendata/t187ap03_L`（上市公司基本資料） | `實收資本額`（元）、`普通股每股面額`（字串，例如「新台幣 10.0000元」）、`特別股`（股數）、`產業別`（代碼） |

- 普通股股數 = 實收資本額 ÷ 面額 − 特別股。面額不全是 10 元（國巨 2.5 元、愛普 5 元、長華 1 元等）。
- 存託憑證（91 開頭，面額是美金、泰銖、港幣或「不適用」）和無面額股（2 檔）**無法由實收資本額換算股數，不納入**。實測：納入存託憑證時，加總和官方漲跌差 12%；排除後只差 1%。這也顯示加權指數不含存託憑證。
- 10/16 驗算：官方 +141.39 點，各股加總 +142.63 點，差 1.24 點。股數是最新公告數字（出表日期 10/18），不是當日數字。
- 產業代碼對照（`pipeline/config/twse_industries.yaml`）：32 個代碼各自依市值加權算出的漲跌幅，都和官方類股指數一致，差距大多不到 0.05 個百分點（資訊服務差 0.16）。build.py 每天重新比對，超過 0.2 個百分點的產業不顯示。
- 各股加總和官方漲跌相差超過 max(5 點, 5%) 時，整個區塊不發布。
- 三大法人買賣超（`fund/BFI82U`）回應 302 轉址，目前拿不到，沒有使用。

### A.8 大盤估值、景氣燈號、融資與外資（大盤分析頁，2026-10-19 驗證）

| 用途 | 來源 | 範圍與單位 | 查證 |
|---|---|---|---|
| 景氣對策信號、領先／同時／落後指標 | 國發會「景氣指標及燈號」，政府資料開放平臺 dataset 6099（ZIP 內 `景氣指標與燈號.csv`，UTF-8 BOM） | 月資料，指標自 1982-01、燈號自 1984-01；燈號值有尾端空白（`黃藍 `） | 下載連結從 dataset 頁面取得（ws.ndc.gov.tw，可能隨更新改變）；index.ndc.gov.tw 的 JSON 被 Cloudflare 擋（403）。國發會會修正過去月份，例如 2026-04 新聞寫 39 分，CSV 現為 40 分 |
| 融資餘額 | FinMind `TaiwanStockTotalMarginPurchaseShortSale` | 2001 年起；`MarginPurchase` 單位張、`MarginPurchaseMoney` 單位元 | 10/16 融資張數 9,538,664 與證交所 OpenAPI `MI_MARGN` 各股合計完全一致，**只含上市市場** |
| 外資買賣超 | FinMind `TaiwanStockTotalInstitutionalInvestors` | 2005 年起，買進、賣出金額（元），名稱 `Foreign_Investor`、`Foreign_Dealer_Self` 等 | 10/15、10/16 與證交所網站 `BFI82U` 逐欄一致（只抽查這兩天；OpenAPI 沒有這張表），**只含上市市場** |
| 投信買賣超 | 同上 `Investment_Trust` | 10/16 為 110.5 億元，與證交所 `BFI82U` 一致 | 只含上市市場 |
| 臺股期貨三大法人未平倉 | FinMind `TaiwanFuturesInstitutionalInvestors`（data_id=TX），期交所 OpenAPI 只有最新一日 | 口數；淨未平倉 = 多方 − 空方 | 10/16 外資 −93,675、投信 82,464、自營商 3,197 口，與期交所 OpenAPI 完全一致；期貨資料約 15:00 就有當日數字，比股市資料早 |
| 美股指數、美國 VIX | FinMind `USStockPrice`（^GSPC、^DJI、^IXIC、^SOX、^VIX） | 美國當地收盤 | 授權同 FinMind（§4）；指數編製機構（S&P、CBOE）的轉載規範收費前需確認 |
| 加權指數長歷史 | FinMind `TaiwanStockPrice` TAIEX，2015-06 起 | 多期間歷史位置用 | 1999 年起都有 |
| 經濟數據行事曆 | `pipeline/config/econ_calendar.yaml`，手動維護 | 美國 CPI、非農（BLS）、FOMC（Fed）、財政部進出口 | 主計總處（TLS 錯誤）、國發會（403）行事曆抓不到，要手動補 |
| VIX（臺指選擇權波動率指數） | 期交所網站；OpenAPI 與 FinMind 都沒有 | — | 🛑 未取得，授權待確認 |
| 大盤本益比、淨值比 | 無官方開放資料歷史（FinMind 的 TAIEX PER 沒有資料；證交所只有個股 `BWIBBU`，網站歷史受條款限制） | — | 見下 |

**大盤估值的做法**（`compute/market_valuation.py`）：
- 定義：本益比 = 近四季 EPS 為正的公司總市值 ÷ 這些公司近四季淨利合計；股價淨值比 = 總市值 ÷ 淨值合計。
- 成分股合計（目前顯示）：151 檔中，有完整 5 年資料的 143 檔（占成分股市值 98.9%），用個股頁同一套還原股價與「法定公告期限後才計入」的 TTM EPS；股數取自證交所 `t187ap03_L` 與櫃買 `mopsfin_t187ap03_O` 的目前股數。
- 查證：10/16 成分股合計本益比 26.40、淨值比 4.73；改用證交所個股本益比、淨值比對 151 檔合計是 26.10、4.76，差約 1%（組成與 EPS 認列時點不同）。
- 全體上市（累積中）：`daily.py` 每天用證交所個股本益比、淨值比和股數，算全體上市普通股合計，存在 `pipeline/.cache/exchange/market_valuation_history.json`。10/16 為本益比 24.85、淨值比 4.12（1,075 檔，本益比含 865 檔獲利公司）。**這個檔只在本機，刪除 .cache 會失去累積的歷史。**

### A.9 個股重大訊息與新聞（個股頁，2026-10-19 驗證）

| 用途 | 來源 | 結果 |
|---|---|---|
| 重大訊息（含全文） | 證交所 OpenAPI `opendata/t187ap04_L`、櫃買 `mopsfin_t187ap04_O` | ✅ 政府開放授權。**每次只有最新一天**的公告（週一上午看到的是週日的），所以 `news.py` 每天 08:30（含週末）抓取，存成 `pipeline/.cache/announcements/{日期}.json` 累積，從 2026-10-17 開始。欄位：`發言日期`（民國 7 碼）、`發言時間`（HMMSS，去掉前導零）、`主旨`（證交所的鍵名有尾端空白 `"主旨 "`）、`符合條款`、`事實發生日`、`說明`（全文，CRLF）；櫃買用 `SecuritiesCompanyCode`、`CompanyName`，其餘欄名相同 |
| 重訊歷史 | 觀測站 `ajax_t05st01` | ⚠️ 網站內容，商業使用需書面同意；依 Vincent 決定不回補 |
| 媒體新聞標題 | Google News RSS | 🛑 feed 內明訂只限「personal, non-commercial use」 |
| 媒體新聞標題 | Yahoo股市 RSS（`tw.stock.yahoo.com/rss?s=2330.TW`） | 🛑 官方說明限個人或非營利組織的私人、非商業用途，需標示「Yahoo股市」、標題不得修改、可隨時要求停用。依 Vincent 決定改放外部連結 `tw.stock.yahoo.com/quote/{代號}.TW(O)/news`，不在本站顯示標題 |
| 財報狗（參考） | statementdog.com/news | 編輯自寫的整理稿（標題、日期、150–350 字摘要、標籤），屬其著作，不取用；個股頁回傳 202 空白，未能檢視 |

**AI 摘要**（`summarize/announcements.py`，設定 `config/summary.yaml`，提示詞 `config/prompts/announcement_v1.md`）：
- 模型 `claude-haiku-5-5`，effort `low`，JSON 輸出三個欄位（發生什麼事、關鍵數字、對照）。
- 防錯：摘要裡的每個數字都要在原文出現（全形、千分位、前導零都先正規化）；出現禁用詞、`stop_reason` 不是 `end_turn`、JSON 無效時都丟棄，頁面改顯示官方主旨。
- 每則只摘要一次，存 `.cache/summaries/{id}.json`（含模型、提示詞版本、token、費用、request id）；每日預算上限在設定檔，花費記在 `.cache/summaries/_spend/`。
- 沒有 `ANTHROPIC_API_KEY` 時只抓取，不摘要。

### A.10 HYPER 功能更新（2026-10-21，branch `hyper-update`）

| 用途 | 來源 | 結果 |
|---|---|---|
| 自營商買賣超 | FinMind `TaiwanStockTotalInstitutionalInvestors`（既有快取） | ✅ `Dealer_self`（自行買賣）+ `Dealer_Hedging`（避險）= 證交所的「自營商合計」。不需新來源 |
| 美股指數當日漲跌 | FinMind 美股日收盤（既有） | ✅ `recent_change` 另輸出 `change_1d`，表情指標用當日數字 |
| 今日消息 AI 報導標題 | Google News RSS `news.google.com/rss/search?q=…&hl=zh-TW` | 🛑 **授權不符**：feed 的 `<copyright>` 寫明「solely for … a personal feed reader for personal, non-commercial use. Any other use of the feed is expressly prohibited.」（2026-10-21 再次確認，與 A.9 相同）。程式已寫好（`sources/google_news.py`、`compute/ai_news.py`），**上線前要換來源或取得授權**。挑選與去重邏輯（媒體白名單、禁用詞、bigram 重疊係數 ≥ 0.2 視為同一事件）與來源無關，可沿用 |
| 整體市場現金持股比例 | 投信投顧公會（SITCA）國內股票型基金資產配置 | ⚠️ 未找到報表入口：`sitca.org.tw/ROC/Industry/IN2xxx.aspx` 是 ASP.NET 表單（需 `__VIEWSTATE` 回傳），試過 IN2105、IN2211、IN2213、IN2629，都不是股票／現金比例表。需要報表名稱或網址才能繼續；未實作 |
| AI 題材產業 | `pipeline/config/themes.yaml`（人工整理） | ABF、CCL、CPO、被動元件；代號已和證交所／櫃買公司清單比對。2456 奇力新已併入國巨，不列入。數值只計入 universe 內的公司 |
| 每日大盤分析報告 | `prompts/market_report_v2.md` | `.env` 目前**沒有 `ANTHROPIC_API_KEY`**，所以報告一直是固定句型版本；v2 只用假的 client 測過，尚未用真實模型驗證 |

### A.12 個股技術面、籌碼面、風險評估（2026-10-22 驗證，branch `hyper-update`）

| 欄位 | 來源 | 單位與注意事項 |
|---|---|---|
| 三大法人個股買賣超 | FinMind `TaiwanStockInstitutionalInvestorsBuySell`（每檔一次請求） | `buy`、`sell` 單位**股**；`name` 分成 `Foreign_Investor`、`Foreign_Dealer_Self`、`Investment_Trust`、`Dealer_self`、`Dealer_Hedging`，外資＝前兩者合計，自營商＝後兩者合計，換算成張。當日下午就有資料（10/22 傍晚已有 10/22） |
| 個股融資融券 | FinMind `TaiwanStockMarginPurchaseShortSale` | 餘額與限額單位**張**；`MarginPurchaseLimit` 是融資限額，融資使用率＝`MarginPurchaseTodayBalance` ÷ 限額 |
| 均線、漲跌幅、振幅、波動、最大跌幅 | 既有的 FinMind 股價＋證交所／櫃買 OpenAPI 每日收盤 | 均線與漲跌幅用還原分割、減資後的收盤價；振幅用原始最高、最低價 ÷ 前一日收盤（`merge_prices` 現在也帶入 OpenAPI 的最高、最低價） |

- 證交所 OpenAPI 只有全市場融資融券（`MI_MARGN`），**沒有個股三大法人**；櫃買有 `tpex_3insti_daily_trading`、`tpex_mainboard_margin_balance`（只有最新一天）。為了上市上櫃一致，個股籌碼統一用 FinMind。
- 請求量：每檔 2 次，151 檔共 302 次，匿名（每小時 300 次）約 1 小時。`pipeline/chips.py` 只抓最後一筆之前 7 天起的資料，合併進 `pipeline/.cache/chips/{code}.json`（保留 120 個交易日），不寫 FinMind 快取。排程：週二到週五 07:30 消息排程、週六每週排程。
- 授權同 FinMind（A.5）。

### A.13 籌碼分布、K 線、AI 供應鏈族群（2026-10-24 驗證，branch `hyper-update`）

| 欄位 | 來源 | 單位與注意事項 |
|---|---|---|
| 外資持股 | FinMind `TaiwanStockShareholding`（每檔一次請求） | `ForeignInvestmentShares` 單位**股**、`ForeignInvestmentSharesRatio` 為 %、`NumberOfSharesIssued` 為已發行股數；每個交易日一列，10/24 已有 10/22 |
| 董監持股 | 證交所 OpenAPI `opendata/t187ap11_L`、櫃買 `mopsfin_t187ap11_O`（全市場各一次請求） | **月報**（10/20 出表、資料年月 11509）；單位股。一列是一人一個職稱：同一法人會以「董事本人」重複列出多席、也會再以「大股東本人」列出，經理人也在表內。董監＝職稱含「董事」或「監察人」者（含法人代表人），**同一姓名只算一次**。欣興合計 228,825 張、占 13.9% |
| 投信、自營商持股 | 無 | 官方沒有公布持股數，籌碼分布只列近 5 日買賣超 |
| K 線 | 既有 FinMind 股價（2021 起）＋OpenAPI 每日收盤 | 開高低收依股本事件換算到目前股數（與其他歷史價格一致），成交量換算後以張計；週線、月線在前端合併 |
| 族群外同業 | OpenAPI 每日收盤與本益比（`.cache/daily/`） | 只有最新一天的本益比、殖利率；沒有 5 年歷史，所以不算估值位置 |

- 外資持股與董監持股在每週排程（`chips.py --holders`）抓取：每檔多 1 次 FinMind 請求，151 檔約多半小時；董監月報存 `.cache/holders/directors/{YYYY-MM}.json`，下個月起可算「較上月」增減。
- AI 供應鏈族群（`pipeline/config/themes.yaml`）：22 個族群、133 檔，代號與名稱都和證交所、櫃買公司名單核對；一家公司只歸入一個族群。這是本站依公開產業資料整理的分組，不是官方分類。

### A.14 股東會年報（市場定位、研發擴產的 AI 摘要；2026-10-24 驗證）

- 來源：證交所電子資料查詢 `doc.twse.com.tw/server-java/t57sb01`。`step=1&co_id=…&year=<民國年>&mtype=F` 列出股東會資料（Big5 HTML），中文年報是「股東會年報」那列（2025 年度起檔名代碼為 F11，之前為 F04；英文版另列）。下載：POST `step=9`、`kind=F`、`filename` 會回一頁含 `/pdf/…` 暫存連結，再 GET 取得 PDF。上市、上櫃都有。每次請求間隔 3 秒。
- **文字層問題**：部分年報內嵌中文字型沒有 Unicode 對照，pypdfium2 讀出亂碼（欣興 2024 年度年報 81 頁中 63 頁無法讀）。這些頁面改用本機文字辨識（RapidOCR，`uv` 套件，不需安裝系統軟體），每頁約 3 秒；數字辨識正確，少數字會辨識成簡體字。欣興 2025 年度年報文字層大多可讀，只有 2 頁需要辨識。
- 只讀「致股東報告書」與「營運概況」章節：由目錄找出印刷頁碼，再用頁尾頁碼校正 PDF 頁序（印刷頁碼與 PDF 頁序不同）。每份年報約 1 分鐘，文字快取在 `.cache/annual/{code}/`。
- 摘要：`summarize/company_report.py`，模型與價格見 `config/summary.yaml`；與重訊摘要相同的檢查（數字必須出現在原文、禁用詞）。需要 `ANTHROPIC_API_KEY`；沒有金鑰時只下載與讀取，不摘要。年報一年一份（5–6 月），每份只摘要一次。

### A.15 全市場產業地圖與同業比較（2026-11-03 驗證，branch `hyper-update`）

| 欄位 | 來源 | 說明 |
|---|---|---|
| 股票清單、官方產業別 | 證交所 `t187ap03_L`（1,099 家）、櫃買 `mopsfin_t187ap03_O`（897 家） | 已有快取（`daily.py` 每天更新）。KY 股上市 92 家、上櫃 30 家，名稱含「KY」。上市產業別 `91` 是存託憑證（TDR）；`32`、`33`、`34` 不在 `twse_industries.yaml`（沒有類股指數），名稱另外補 |
| 本益比 | 證交所 `BWIBBU_ALL`、櫃買 `tpex_mainboard_peratio_analysis` | 已有（`daily_quotes.py`）。虧損公司空白 |
| 近四季 EPS、毛利率 | 觀測站 `ajax_t163sb04`（損益表彙總，`TYPEK=sii`／`otc`） | 一季、一個市場一次請求，1.6 MB，回應 20 秒到 4 分鐘不等；連線偶爾會出現 SSL 錯誤（curl 35），需要重試。數字是年初累計、千元；依產業格式分成多張表（一般業有「營業毛利（毛損）淨額」，金融業沒有毛利）。上市 2026Q2 共 1,088 家 |
| 傳產轉型 AI、AI 細分族群 | 網路報導（`pipeline/config/themes.yaml` 的 `basis`、`source`） | 只用來分類，不取用任何數字 |

- **OpenAPI `t187ap06` 不能用**：它只有「最新一季」，而且申報期間只列出已經申報的公司（2026-11-03 上市只有 53 家第三季資料），其他公司會整批消失。
- 近四季（TTM）＝今年累計＋去年全年－去年同期累計（`transform/quarterly.py` 的 `ttm_from_ytd`）。每家公司用已申報的最新一季；還沒申報第三季的用第二季。
- 需要的季度：申報中的一季和前一季，加上各自去年全年與去年同期，共 5 季 × 2 市場。已過申報期限 7 天以上的季度永久快取，只有申報中的季度每天重抓一次（`update.sh --news`，每天 07:30）。
- **產業內頁五項指標（2026-11-13 補充）**：損益表彙總另取「營業利益（損失）」與「淨利（淨損）歸屬於母公司業主」（沒有子公司的公司此欄為「--」，改用「本期淨利」）；新增資產負債表彙總 `ajax_t163sb05`（上市 1,088 家，約 1.4 MB、46 秒），取「歸屬於母公司業主之權益（合計）」，「--」時改用權益總計。單季成長需要同年前兩季與去年同季前一季，損益表需要的季度增為 7 季 × 2 市場；資產負債表只要申報中與前一季。觀測站**沒有全市場現金流量表彙總**（`ajax_t163sb20` 逾時、`ajax_t164sb05` 需要公司代號），自由現金流只有本站收錄的股票（FinMind `CashFlowsFromOperatingActivities` ＋ `PropertyAndPlantAndEquipment`）。預估本益比＝收盤價 ÷（最新一季單季 EPS × 4），沒有分析師預估來源，畫面標示為推算。
- `themes.yaml` 原有 22 族群的成員是先前依公開產業報導整理，沒有逐檔記錄來源連結；這次新加的傳產轉型 AI 與玻纖布族群有逐檔記錄依據與連結。

### A.11 FinMind 配息資料的缺陷（2026-10-21 與證交所 TWT49U 比對）

ETF 列表有幾檔殖利率超過 9%，逐筆和證交所除權息結果（`rwd/zh/exRight/TWT49U`，按月查）比對：

- **大額配息是真的**：00830 2026-01-20 配 9.0 元、006208 2026-07-16 配 4.75 元、00881 2026-08-18 配 4.6 元、00922 2026 年配 2.0 + 2.1 元、00918 2026 年三次合計 3.63 元，都和證交所一致。殖利率高是這一年配息大增，不是計算錯誤。
- **同一除息日重複兩列**：金額相同的重複列（006208 2022-07-18、00713 2023-03-17、00850 2023-08-16 與 2023-11-16、00878 2023-08-16、00929 2024-02-29、00981A 2026-06-16），以及 0 元加實際金額的兩列（006208 2026-07-16、00919 2026-06-16）。年度配息加總與次數會多算。
- **有配息卻記為 0 元**：0056 2025-01-17（證交所 1.07 元）、00881 2025-01-17（0.75 元）、00881 2026-01-20（2.65 元）。漏算使 00881 的殖利率從 14.8% 低估為 9.4%。

處理（`transform/dividends.py`）：同一除息日只留金額最大的一列；過去日期的 0 元列，若證交所當天是純現金配息（權/息 = 息），填入證交所金額並標記 `filled_from`。`fetch.py` 只查有 0 元列的月份，快取在 `.cache/exchange/twt49u/`。TWT49U 只涵蓋上市；上櫃的 0 元列仍維持原狀。未來除息日的 0 元列（金額未公告）不處理。

### A.16 K 線資料檢查（2026-11-13，branch `hyper-update`）

逐檔檢查 151 檔 `kline/{code}.json` 後發現三個問題，已修正：

- **K 線停在 10/22**：每日收盤（證交所、櫃買 OpenAPI）併入 FinMind 歷史時沒有帶開盤價，K 線只收錄四個價格齊全的日子，所以 FinMind 最後一次每週更新之後的日子全部被略過。改為一併帶入開盤價與成交金額（證交所 `TradeValue`、櫃買 `TransactionAmount`，單位元）。舊的每日快取沒有成交金額，10/23 起到修正前的「成交均價（VWAP）」為空，之後的交易日正常。
- **轉上市前的開盤價不可靠**：12 檔（6805、7610、6919、6526、6789、2646、6691、7769、2645、7750、6770、6515）在上市前（興櫃或上櫃期間）的 FinMind `open` 有 1,190 筆落在當日最高、最低之外，看起來是前一日均價。K 線把開盤價夾回當日高低區間內；所有技術指標都不使用開盤價，不受影響。
- **外資買賣超只有約 107 日**：`chips.py` 只保留 120 個交易日，週線、月線的外資軌道大多是空的。改為一次性回補 2021 年起的 `TaiwanStockInstitutionalInvestorsBuySell`（`fetch.py --only institutional`，每檔 1 次請求，不列入每週重抓），近期仍由 `chips.py` 更新；外資張數和成交量一樣換算到目前股本基準。

指標公式（KD 9-3-3、MACD 12-26-9、Wilder RSI／DMI／ATR、布林 20-2、BIAS、%R、CCI、MTM、PSY、OBV）逐一核對，未發現錯誤。

### A.17 年報營業比重（2026-11-14）

市場定位的「主要產品」改為圓餅圖。`summarize/product_mix.py` 只送營運概況中第一個「比重」前後約 2,800 字給模型，模型照抄營業比重；每個百分比必須出現在原文、至少兩項、合計 90%–105% 才採用，否則維持文字。151 檔中 100 檔通過，27 檔原文沒有百分比或表格不完整，17 檔營運概況沒有「比重」。每次約 3,600 個輸入 token（約 US$0.0005）。

### A.18 當日盤後資料改用交易所網站（2026-11-17，經 Vincent 決定）

**問題**：證交所 OpenAPI 要到**隔天下午約 14:30** 才放出前一個交易日的完整資料（11/11 14:37 拿到 11/10、11/17 14:34 拿到 11/16），櫃買 OpenAPI 當天就有。FinMind 加權、櫃買指數當天 14:36 已有；FinMind 三大法人、融資總計當天 14:35 還沒有，21:30 才有。

**作法**（`pipeline/sources/exchange_web.py`）：轉成 OpenAPI／FinMind 相同欄位，後續計算不變；網站還沒公布時退回 OpenAPI。每次請求間隔 3 秒。

| 資料 | 網站端點 | 對應 |
|---|---|---|
| 上市個股收盤 | `rwd/zh/afterTrading/MI_INDEX?type=ALLBUT0999` | OpenAPI STOCK_DAY_ALL；漲跌號是 HTML（`<p style= color:green>-</p>`） |
| 上市類股指數 | 同上 `type=IND`（6 張表、267 列） | OpenAPI MI_INDEX |
| 上市本益比 | `rwd/zh/afterTrading/BWIBBU_d?selectType=ALL` | OpenAPI BWIBBU_ALL |
| 上櫃收盤 | `www/zh-tw/afterTrading/dailyQuotes?type=EW`（股、元） | OpenAPI tpex_mainboard_daily_close_quotes |
| 上櫃本益比 | `www/zh-tw/afterTrading/peQryDate` | OpenAPI tpex_mainboard_peratio_analysis |
| 上市三大法人總計 | `rwd/zh/fund/BFI82U?type=day`（元） | FinMind TaiwanStockTotalInstitutionalInvestors |
| 上市個股法人 | `rwd/zh/fund/T86?selectType=ALLBUT0999`（股） | FinMind TaiwanStockInstitutionalInvestorsBuySell |
| 上櫃個股法人 | `www/zh-tw/insti/dailyTrade?type=Daily&sect=EW`（股；欄名重複，依位置對應） | 同上 |

**驗證**（2026-11-16 一天）：指數 267 列與 OpenAPI 完全一致；15,233 檔收盤、成交、漲跌、本益比、淨值比、殖利率一致，唯一差異是無成交證券的成交量 OpenAPI 為空白、網站為 0；三大法人總計 6 列與 FinMind 一致；151 檔個股法人五類買賣股數全部一致。

**公布時間實測（2026-12-29）**：兩個市場的收盤表 15:00 前就有；本益比、殖利率、淨值比表到 18:05 仍是空的，18:42 已公布。因此改成**收盤表到齊就先更新**，不等本益比表（經 Vincent 同意）：

- 個股頁的本益比由本站用收盤價 ÷ 近四季 EPS 計算，不受影響。
- 淨值比、殖利率（以及未收錄個股的本益比）先沿用前一次公布的每股淨值、股利、EPS，以當天收盤價換算（`fill_valuation()`），個股頁 ★ 會註明日期；17:10、21:40 的更新會補上當天公布的數字。單日漲跌超過 11%（分割、減資）不換算。
- 用 12/28 換算 12/29 和實際公布比對：本益比 1,518 檔中位誤差 0.01%、淨值比 1,926 檔 0.16%、殖利率 1,441 檔 0.07%。

**排程**：盤後輪詢 14:00–18:15 每 15 分鐘，兩個市場的收盤表到齊就更新部署；17:00 抓法人；融資融券交易所約 21:00 才公布，維持 21:30。公布時間是一般情況，待交易日實測。

**授權**：這些是網站內容，不是開放資料（見第 4 節），使用條款禁止未經同意的自動下載。Vincent 決定先使用並同時向證交所、櫃買申請書面同意或詢問付費盤後資料方案（待辦）。

### A.19 HYPER 修改需求：數據（2026-11-21，branch `hyper-update`）

- **個股範圍**：完整分析維持 151 檔，全市場 1,996 家只有產業頁數字（經 Vincent 同意，等 FinMind token 後再擴大）。
- **大盤本益比**：查不到證交所公布的大盤本益比（使用者提到約 22.5，來源不明）；沿用 A.8 的成分股合計定義（2026-11-20 為 20.2，全體上市累積值 17.1），畫面標明算法。
- **一年高低點**：`risk` 加 `high`、`low`、`last` 與日期，期間和「距一年高點」相同（近 250 個交易日，目前股數基準）。
- **個股融資券與外資持股改用交易所全市場表（2027-01-02）**：上市 `MI_MARGN`、`MI_QFIIS`，上櫃 `margin/balance`、`insti/qfii`，每天每張表各一次請求就有全市場，不再逐檔查 FinMind。核對：2026-12-15 融資餘額、限額、融券 148 檔全部一致；2026-12-29 外資持股與發行股數（2330、2327）一致。由晚上的 `daily.py --flows` 抓，漏掉的日子最多往回補 6 個交易日。
- **擴大到 600 檔（2027-01-02 開始）**：原 151 檔加上市值最大的 449 檔（最小約 105 億元），名單由 `pipeline/tools/expand_universe.py` 產生，先放 `config/universe_pending.yaml`；`backfill.yml` 抓齊歷史後才移入 `universe.yaml`。大盤本益比仍只用原本的成分股（`index` 欄有值者），定義與歷史不變。櫃買的產業名稱「金融業」統一成「金融保險業」，才不會對金融股做健檢。
- **收錄股以個股頁為準（2027-01-02）**：151 檔收錄股在產業頁、同業比較的本益比、近四季 EPS、EPS 年增、PEG、預估本益比，改用個股頁同一份數字（`own_figures()`），已還原分割與股票股利。原本直接用觀測站彙總，緯穎顯示 EPS 年增 −29.6%（還原後 +48.2%）、國巨 +15.2%（還原後 +76.2%）。未收錄股的單季 EPS 在股數變動時改用「單季淨利 × 本期累計 EPS ÷ 本期累計淨利」推算；近四季 EPS 與年增仍未還原。
- **FinMind 第四季 EPS 偶爾算錯（2027-01-02）**：淨利都正確，只有 EPS 錯。三種情況：全年數直接放進第四季（可成 2474 的 2024Q4：19.4，應為 5.52）；全年只扣上半年（辛耘 3583、信紘科 6667 的 2025Q4）；年報公布前做過分割或減資，用新股數的全年減舊股數的前三季（智通 8932、大研生醫 7780、浩鼎 4174 的 2025Q4）。`fix_q4_eps()` 用單季淨利和股數比對，差太多才改。
- **季底後、財報公布前的除權或分割（2027-01-02）**：這時公布的 EPS 通常已用新股數計算（兆聯 6944：2026-07-23 配股 1.3 倍，2026Q2 的 8.75 已是新股數），不能再除一次。`eps_to_current_basis()` 用「淨利 ÷ EPS」推算財報用的股數來判斷；原本的 151 檔有 11 檔的部分季別因此更正，其中藥華藥 6446、洋基工程 6691、聯友金屬 7610 影響目前的近四季 EPS。股數變動不到 10% 的無法和四捨五入分辨，照舊調整。
- **FinMind 沒有興櫃期間的分割（2027-01-02）**：康霈 6919 在 2024-03-29 面額由 10 元改為 5 元，分割資料表沒有這筆，股價走勢會斷一截。改由 `pipeline/config/share_events.yaml` 補上；`tools/check_pending.py` 會列出停牌後價格變動超過 25% 的股票（price gap），有證據才加入清單。
- **PEG**：本益比（收盤 ÷ 近四季 EPS）÷（近四季 EPS 年增率 × 100），兩者都為正才算。觀測站損益彙總表另補 2024Q2–Q4（一年前的近四季 EPS 需要前兩年的季度）。2026-11-21 全市場 909 家有值。
- **自由現金流率**：近四季自由現金流 ÷ 同四季營收（營收取觀測站彙總表）。自由現金流只有收錄股（A.15），FinMind 現金流量表目前最新到 2026Q2，所以和損益指標（2026Q3）期別可能不同，另存 `fcf_period` 標示。
- **時間基準**：`groups.json` 每家公司有 `period`（損益與成長的季度）與 `fcf_period`；營收、獲利年增與季增是單季比較，營業利益率、ROE、PEG 是近四季。

### A.20 產業面資料（2026-11-21）

| 區塊 | 資料 | 來源 | 範圍 |
|---|---|---|---|
| 競爭護城河 | 近 12 季單季毛利率（最新、平均、高低、標準差） | FinMind 損益表 | 151 檔 |
| 競爭護城河 | 原物料上漲期（2021Q3–2022Q2）平均毛利率 vs 前四季 | 同上，期間在 thresholds.yaml | 151 檔（2020 年起有資料者） |
| 競爭護城河 | 應收、應付、存貨天數與現金循環天數，現在和一年前（含關係人） | FinMind 損益表、資產負債表 | 151 檔 |
| 產業生命週期 | 族群營收 2021–2025 年複合成長率、最新近四季年增率、依規則分成長／成熟／衰退期 | 觀測站損益彙總表全年數（另補 2021–2023 年 Q4） | 60 個族群，同一批公司比較 |
| 兩者 | 年報「營運概況」的產業描述，分 8 個主題，每點附原文引述 | 年報 OCR ＋ AI 摘錄（`summarize/industry_outlook.py`） | 年報讀得到的約 140 檔 |

- 生命週期規則：年複合成長 ≥ 10% 或最新近四季年增 ≥ 20% 為成長期（2021 基期偏高，2026-11-21 經 Vincent 同意加後者）；年複合成長與近四季年增都 < 0 為衰退期；其餘為成熟期；族群內少於 3 家不判斷。**導入期無法只從營收判斷**，只有年報原文明寫時才顯示。
- AI 摘錄防錯：引述必須在原文找得到（忽略空白與全半形）、數字必須在原文、不能有禁用詞，否則丟棄該點；生命週期階段只在原文明寫時保留。年報是公司自述且可能是一年前的資料，畫面要標示年度與「公司年報自述」。
- 年報文字無法使用：2330、1101、3231、3045（文字層損毀）；另有 7 檔沒有年報。

## B. 完整版（PLAN.md）驗證結果

> 驗證日期：2026-10-18（週日）。所有結論都來自實際呼叫，樣本存在 `research/phase0/samples/`，重跑方式見 `research/phase0/README.md`。
> 「未驗證」代表這次沒有實測，不可當作事實。

---

## 0. 先講結論

| 項目 | 狀態 | 一句話 |
|---|---|---|
| 每張資料表都有來源 | ✅ | 全部找到官方來源，FinMind 可當備案 |
| 歷史回溯年限 | ✅ | 股價、估值、除權息、公司行動可回溯 5 年以上；財報 XBRL 整包可回溯到 2013Q1 |
| 現金流量表 | ⚠️ | 證交所與櫃買的 OpenAPI **沒有現金流量表**，要改用觀測站 XBRL 整包 |
| 0050 分割 | ✅ | 在證交所「ETF 分割」清單（TWTCAU），**不在**股票面額變更清單 |
| ETF 配息完整度 | ✅ | 證交所除權息結果完整；FinMind 有錯誤資料 |
| 上市公司歷史減資的換股率與退還股款 | ⚠️ | 證交所只提供未來的預告；櫃買有完整歷史 |
| 重訊發布延遲 | ⏳ | 驗證當天是週日，**要在交易日補測** |
| **資料授權** | 🛑 | 證交所與櫃買網站條款**禁止未經同意以程式自動下載**；需要先處理（第 4 節） |

---

## 1. 共通規則（所有來源）

- **日期格式不一致**：民國 7 碼 `1151016`、民國斜線 `110/10/01`、`114年07月01日`、西元 `20211001`、`2021-01-01` 都有。Transform 層需要統一的解析器。
- **時間格式**：重訊的「發言時間」是去掉前導零的 HMMSS，例如 `70003` = 07:00:03，`55041` = 05:50:41。
- **金額單位（重要）**：

  | 來源 | 單位 |
  |---|---|
  | OpenAPI 財報（t187ap06/07） | 千元 |
  | 觀測站彙總表、個別現金流量表、月營收 | 千元（頁面標示「仟元」） |
  | XBRL | 依 `scale` 屬性換算後為**元**（例如 `scale="3"` 就乘以 1000） |
  | FinMind 財報 | 元 |
  | 證交所個股日成交（STOCK_DAY） | 股、元 |
  | 櫃買個股日成交（tradingStock） | **仟股、仟元** |
  | 櫃買全市場日行情（dailyQuotes） | 股、元 |

- **數字字串**：有千分位逗號、`--`、空字串、`N/A`。漲跌欄位含 HTML（`<p style='color:green'>-</p>`）。
- **編碼**：觀測站月營收靜態頁是 **cp950（Big5）**，其他來源是 UTF-8。
- **公司名稱**：櫃買的資料有尾端空白，也有全形空白（`　`），需要清理。
- **頻率限制**：每次請求間隔 2–3 秒，整個驗證過程都沒有遇到限流或封鎖。唯一的問題是證交所 TWT49U 查整年範圍時逾時（超過 30 秒），改成按月查只要約 1 秒。官方沒有公布限流數字。

---

### A.21 試用版修改階段①（2026-12-30，branch `hyper-update`）

| 用途 | 來源 | 結果 |
|---|---|---|
| 今日消息四分類 | Google News RSS，四組關鍵字（`config/news.yaml`） | Vincent 2026-12-30 決定試用期沿用；feed 條款仍只允許個人非商業使用（A.10），**收費前要換來源**。feed 沒有觀看數，改以「幾家媒體報導同一事件」排序；24 小時內優先，不足 6 則補到 48 小時 |
| 年報章節 | 公開資訊觀測站年報 PDF | 查出 17 檔抓錯頁或漏抓（例如 2330 只抓到封底 194 字，2303、3006、4958、5876 抓到其他章節），原因是兩頁併一頁的版面、目錄沒有「目錄」二字、「一」用部首字元 ⼀ 或注音 ㄧ。現在章節開頭要出現業務範圍、營業比重等字樣才採用。2412、2884 原本抓到「僅永續專章」，已排除 |
| 年報 AI 摘要 | `summarize/company_report.py` | 禁用詞與數字檢查不變；未通過時把原因送回重寫，最多 3 次，仍未通過的句子刪除 |
| 每檔每日 AI 摘要 | `summarize/stock_daily.py`，輸入只有站內資料 | 151 檔全部通過檢查，一次約 US$0.03；輸入沒變就不重做。結果在 `daily_brief.json` 的 `ai`，持股由手機自行挑選，不上傳 |
| 外資、董監持股 | FinMind `TaiwanStockShareholding`、董監持股彙總 | 過去每週更新漏了 `--holders`，149 檔沒有籌碼分布；已加入每週更新 |

市場定位、研發擴產 151 檔全部有內容；營業比重圓餅圖 118 檔。

補不到的欄位與原因：營業比重 33 檔（年報沒寫百分比、只有單一產品，或各項加總不是 100%）；產業面年報摘錄 2 檔（2834、2887，沒有句子通過檢查）；2646、6919、6949 沒有發過現金股利；沒有短期借款的 30 檔不計算「現金對短期借款」；2021 年以後才有財報的 13 檔無法比較 2020–2022 年原物料上漲期的毛利率；7610 為創新板，沒有融資融券；17 檔金融股不支援健檢。

## 2. 各資料表的來源

### 2.1 `stocks`

| 來源 | 端點 | 欄位重點 |
|---|---|---|
| 證交所 OpenAPI | `/opendata/t187ap03_L` | `公司代號`、`公司簡稱`、`產業別`（代碼，例如 `01`）、`上市日期`（西元 8 碼） |
| 櫃買 OpenAPI | `/mopsfin_t187ap03_O` | `SecuritiesCompanyCode`、`CompanyAbbreviation`、`SecuritiesIndustryCode`、`DateOfListing` |
| ETF 清單 | 證交所 `/opendata/t187ap47_L`（基金基本資料，272 檔） | `基金代號`、`基金類型`、`上市日期` |

- 上市 1,096 家、上櫃 893 家（2026-10-17）。**ETF 不在**公司基本資料裡，要從基金清單另外取得。
- 產業別只給**代碼**，需要再建一張代碼對中文名稱的對照表。月營收資料的 `產業別` 欄有中文名稱，可以用來對照。
- **判斷金融業**：XBRL 檔名和 OpenAPI 財報都依產業格式分開（`ci` 一般業、`basi` 銀行、`bd` 證券、`fh` 金控、`ins` 保險、`mim` 異業）。`is_financial` 可以用「財報格式是 basi/bd/fh/ins」判斷，比用產業別更準確。
- 下市公司：OpenAPI 只有現存公司。證交所有 `/company/suspendListingCsvAndHtml`（終止上市），還沒測。

### 2.2 `daily_prices`

| 用途 | 上市 | 上櫃 |
|---|---|---|
| 每日增量 | OpenAPI `STOCK_DAY_ALL`（1,380 列，含 ETF） | OpenAPI `tpex_mainboard_daily_close_quotes`（12,587 列，**含權證、債券，要過濾**） |
| 歷史回補（按日期抓全市場） | `rwd/zh/afterTrading/MI_INDEX?date=YYYYMMDD&type=ALLBUT0999`（1,139 檔，含本益比欄位） | `www/zh-tw/afterTrading/dailyQuotes?date=YYYY/MM/DD&type=EW` |
| 歷史回補（按股票抓整月） | `rwd/zh/afterTrading/STOCK_DAY?date=&stockNo=` | `www/zh-tw/afterTrading/tradingStock?code=&date=` |

- **建議按日期回補**：5 年約 1,250 個交易日 × 2 個市場 ≈ 2,500 次請求。按股票回補需要約 2,000 檔 × 60 個月 = 12 萬次。
- OpenAPI 只提供最新一天的資料。
- 價格是**未還原**的原始價，所以分割、減資要依 `corporate_actions` 自己調整（PLAN 原本就這樣規劃）。

### 2.3 `daily_valuation`

| 用途 | 上市 | 上櫃 |
|---|---|---|
| 每日增量 | OpenAPI `BWIBBU_ALL`：`PEratio`、`DividendYield`、`PBratio` | OpenAPI `tpex_mainboard_peratio_analysis` |
| 歷史 | `rwd/zh/afterTrading/BWIBBU_d?date=&selectType=ALL`：多了 `股利年度`、`財報年/季` | `www/zh-tw/afterTrading/peQryDate?date=` |

- **虧損公司的本益比是空字串**（例如台泥 2026-10-16），存成 NULL。
- 本益比河流圖需要用**自己算的 TTM EPS**（PLAN 4.3），交易所提供的本益比只能拿來交叉檢查。

### 2.4 `quarterly_financials`（最重要的發現）

| 來源 | 涵蓋範圍 | 現金流量表 | 歷史 | 評估 |
|---|---|---|---|---|
| OpenAPI t187ap06（損益）/ t187ap07（資產負債） | 最新一季，全市場，依產業格式分表 | ❌ **沒有** | ❌ 只有最新一季 | 不夠用 |
| 觀測站 `ajax_t163sb04` / `ajax_t163sb05` 彙總表 | 指定一季，全市場（上市 1,048 列） | ❌ 沒有彙總版 | ✅ | 可以用，但缺現金流量 |
| 觀測站 `ajax_t164sb05` 個別公司 | 一家公司、一季 | ✅ | ✅ | 回補需要約 2.3 萬次請求 |
| **觀測站 XBRL 季度整包**（推薦） | 一季、所有公司（2025Q2：2,679 個檔案） | ✅ | ✅ 2013Q1 起 | **推薦** |
| FinMind | 單一公司 | ✅ | ✅ | 備案；商業使用需要付費（第 4 節） |

**XBRL 整包細節**（`research/phase0/probes/mops_xbrl.py`）：
- 網址：`https://mopsov.twse.com.tw/server-java/FileDownLoad?step=9&fileName=tifrs-{YYYYQn}.zip&filePath=/home/html/nas/ifrs/{YYYY}/`
  - 只接受 GET（HEAD 會回 307）。一季 80–130 MB，下載需要 75–140 秒。
- 一家公司一個 iXBRL 的 `.html`。檔名格式是 `tifrs-fr1-{m1|m2}-{產業格式}-{cr|ir|er}-{代號}-{YYYYQn}.html`
  - `cr` = 合併、`ir` = 個別（沒有子公司的公司）、`er` = 個體（另外附的母公司報表）。**規則：有 cr 就用 cr，否則用 ir，永遠不用 er。**
  - `m1`/`m2` 的意義**還不確定**。
- 標準 IFRS 標籤，已驗證可以使用的對應：

  | schema 欄位 | 標籤 |
  |---|---|
  | revenue | `ifrs-full:Revenue` |
  | gross_profit | `ifrs-full:GrossProfit` |
  | operating_income | `ifrs-full:ProfitLossFromOperatingActivities` |
  | net_income | `ifrs-full:ProfitLoss`（另有歸屬母公司的 `ProfitLossAttributableToOwnersOfParent`） |
  | eps | `ifrs-full:BasicEarningsLossPerShare` |
  | operating_cash_flow | `ifrs-full:CashFlowsFromUsedInOperatingActivities` |
  | capex | `ifrs-full:PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities`（**負數**） |
  | total_assets / total_liabilities | `ifrs-full:Assets` / `ifrs-full:Liabilities` |
  | current_assets / current_liabilities | `ifrs-full:CurrentAssets` / `ifrs-full:CurrentLiabilities` |

- **累計數與單季（已驗證）**：
  - Q1–Q3 的損益表**同時有單季 context**（例如 `From20250401To20250630`）和累計 context（`From20250101To20250630`），可以直接取單季數。
  - **Q4 只有全年數**（`From20240101To20241231`），所以 Q4 單季 = 全年 − Q3 累計。
  - 現金流量表**一律只有累計數**，每一季都要相減換算。
  - 資產負債表是時點數（`AsOf20250630`）。
- 交叉驗證：台積電 2025Q2 單季營收 933,791,869 千元、EPS 15.36；台泥 2025H1 營收 70,310,678 千元，和觀測站彙總表一致。
- 2020Q3 的格式相同，所以 5 年河流圖需要的 TTM EPS 可以取得。
- 覆蓋率：上市櫃 1,989 家中有 1,975 家在整包裡。缺少的 14 家是 91xx 存託憑證（TDR）和最近才新上市的公司。
- 金融業（例如 2884 玉山金）沒有營收、毛利、流動資產等欄位，這符合 PLAN「金融業不做健檢」的規劃。

### 2.5 `monthly_revenue`

| 用途 | 來源 |
|---|---|
| 最新月 | OpenAPI 證交所 `t187ap05_L`、櫃買 `mopsfin_t187ap05_O`：當月、上月、去年同月、年增率、累計年增率、`備註` |
| 歷史 | 觀測站 `https://mopsov.twse.com.tw/nas/t21/{sii|otc}/t21sc03_{民國年}_{月}_0.html`（`_1` 是外國公司） |

- 單位千元，存入前要乘以 1000。
- 歷史頁面是 cp950 編碼，表格依產業分段，有「合計」列需要排除。
- `ytd_yoy` 可以直接取用，不必自己算。
- `備註` 欄有公司對營收變動的說明，可以存起來，月營收模板目前用不到。

### 2.6 `dividends`

| 用途 | 上市 | 上櫃 |
|---|---|---|
| 預告（未來） | OpenAPI `TWT48U_ALL`（55 列） | OpenAPI `tpex_exright_prepost` |
| 結果（歷史） | `rwd/zh/exRight/TWT49U?startDate=&endDate=`（**按月查**） | `www/zh-tw/bulletin/exDailyQ?startDate=&endDate=`（有現金股利、每仟股無償配股） |

- **ETF 配息完整度（已驗證）**：比對 2025 年的 0050（半年配）、0056 / 00878（季配）、00929（月配）。證交所的除權息結果**全部吻合**（00929 共 12 次）。
- **FinMind 有錯誤資料**：0056 在 2025-01-17 的配息被記成 0.0，正確是 1.07。
- **沒有股利發放日（`pay_date`）**：官方的除權息資料都沒有發放日。FinMind 的 `CashDividendPaymentDate` 有，但商業使用受限。PLAN 的報酬計算是用除息日入帳，所以影響不大，建議 `pay_date` 允許 NULL。
- TWT49U 只有「權值+息值」合計。現金股利和股票股利要從「詳細資料」或櫃買的分欄取得。上市部分的拆分方式要在 Phase 1 確認。
- 櫃買 OpenAPI 的 `mopsfin_t187ap39_O`（股利分派）**出表日期是 2021 年，資料已經停更**，不要使用。

### 2.7 `corporate_actions`

| 類型 | 上市 | 上櫃 |
|---|---|---|
| 股票面額變更（分割） | `rwd/zh/change/TWTB8U`（2021 年起 9 筆） | `www/zh-tw/bulletin/pvChgRslt`（13 筆，**明細有換股率**） |
| ETF 分割 / 反分割 | `rwd/zh/split/TWTCAU`（11 筆，**含 0050**） | `bulletin/etfSplitRslt`、`bulletin/etfRvsRslt`（目前 0 筆） |
| 減資 | `rwd/zh/reducation/TWTAUU`（128 筆） | `www/zh-tw/bulletin/revivt`（90 筆，**明細有換股率和退還股款**） |

- **0050 分割**：恢復買賣日 114/06/18，停止前收盤 188.65，參考價 47.16，比例 4。FinMind 的 `TaiwanStockSplitPrice` 也有同一筆資料。
- **上市的清單不直接給比例**，要用「停止前收盤 ÷ 恢復參考價」反推，結果需要四捨五入到合理的比例，有誤差風險。
- **上市歷史減資的換股率與退還股款是缺口**：
  - TWTAUU 只有參考價和「減資原因」。
  - `reducation/TWTAVU`（減資預告表）有「減資換股率」和「每股退還股款」，但**只回傳即將發生的事件**，日期參數會被忽略。
  - 對策：(1) 每天把 TWTAVU 存檔，從現在開始累積；(2) 過去 5 年約 128 筆，用觀測站重訊內文或人工補建一次。
- 資料品質：TWTCAU 中 00631L（115/03/31）的「分割/反分割」欄位是空的。
- **現金減資會退還現金**：持股報酬要把它當成一筆現金流入。schema 需要新增欄位（見第 5 節）。

### 2.8 `announcements`（重大訊息）

| 用途 | 來源 |
|---|---|
| 即時清單 | 觀測站 `POST /mops/web/ajax_t05sr01_1`（step=0, TYPEK=all） |
| 內文 | 同一個端點，step=1，帶入該列的 `SEQ_NO`、`SPOKE_TIME`、`SPOKE_DATE`、`COMPANY_ID`、`skey` |
| 公司歷史 | 觀測站 `POST /mops/web/ajax_t05st01`（co_id + 年度）。台積電 113 年有 272 則，可以做 Phase 3 的 50 則測試集 |
| 每日彙總 | OpenAPI 證交所 `t187ap04_L`、櫃買 `mopsfin_t187ap04_O`（含完整 `說明` 內文和 `符合條款`） |

- **內文是完整的**：OpenAPI 的 `說明` 欄位和觀測站明細頁都有全文。
- **抓取頻率**：觀測站即時頁面本身每 **180 秒**自動刷新一次（`setInterval(..., 180000)`），建議以 3 分鐘為上限。
- **發布延遲：還沒測**。驗證當天是週日，清單只有 4 則例行公告。要在交易日用 `research/phase0/probes/mops_announcements.py` 每 3 分鐘抓一次，記錄 `fetched_at` 減去發言時間的差值。
- 唯一鍵建議用 `(code, spoke_date, spoke_time, seq_no)`。
- GitHub Actions 的 cron 最短間隔 5 分鐘，而且常延遲，**撐不起 3 分鐘頻率**。Phase 1 需要討論替代方案（Supabase Cron + Edge Function，或一台常駐的小 worker）。

### 2.9 交易日曆（schema 沒有這張表，建議新增）

- 證交所 `rwd/zh/holidaySchedule/holidaySchedule?date=YYYY0101` 可以查歷年資料（2021 年 27 筆）。OpenAPI 版本只有當年度。
- 櫃買 `bulletin/tradingDate` 會忽略年份參數，一律回傳當年度，而且是 HTML。兩個市場的休市日相同，**直接用證交所的資料**。
- 有些休市日（例如颱風假）是臨時公告。實務上可以用「當天有沒有收盤資料」反推交易日，兩者互相校驗。

### 2.10 FinMind（備案）

- 匿名每小時 300 次，註冊後 600 次。付費方案：Backer 1,600 次、Sponsor 6,000 次、Sponsor Pro 20,000 次。
- 這次用到的資料集（現金流量表、股利、分割參考價、減資參考價、股價）**免費方案都可以使用**。
- 單位已換算成元，財報是累計數。
- 已知錯誤：0056 2025-01-17 配息記成 0。
- **商業使用的限制見第 4 節。**

---

## 3. 頻率與排程建議（給 Phase 1）

| 工作 | 來源 | 頻率 |
|---|---|---|
| 每日股價、估值、除權息預告、減資預告存檔 | OpenAPI＋TWTAVU | 交易日 14:30 之後 |
| 月營收 | OpenAPI＋觀測站 | 每月 1–15 日每天抓 |
| 季報 | XBRL 整包（一季一次，約 110 MB）＋ OpenAPI 先行 | 財報公告月份每天檢查 |
| 重訊 | 觀測站即時清單＋明細 | 交易日每 3 分鐘（需要 GitHub Actions 以外的排程） |
| 歷史回補 | rwd / www 按日期查詢、XBRL 整包 | 一次性，每次請求間隔 3 秒以上 |

---

## 4. 🛑 資料授權（需要 Vincent 決定，Phase 1 前要處理）

以下是條款原文的摘要，不構成法律意見。

**證交所網站使用條款**（https://www.twse.com.tw/zh/page/terms/use.html）
- 第 6 條：「非依臺灣證券交易所同意之方式或經臺灣證券交易所同意者，禁止透過包括但不限於自動化裝置、指令碼、自動程式、蜘蛛程式、爬蟲程式或擷取程式等方式下載本網站之軟體或資料。」
- 第 8 條：未經事前書面同意，不得使用、重製、散布等，「但臺灣證券交易所已授權『政府資料開放平臺』提供公眾使用之本網站資料，不在此限。」
- 頁面沒有說明如何申請同意。

**櫃買中心網站使用條款**（https://www.tpex.org.tw/zh-tw/gtsm_disclaimer.html）
- 第五條和第七條的內容同上，第七條還多列了「販售」。
- 櫃買有付費的「資訊購買」服務（https://www.tpex.org.tw/zh-tw/service/data/overview.html），簽訂盤後資料訂購條款同意書後可以自動下載。

**公開資訊觀測站**是證交所的網站，沒有另外的條款，適用證交所條款。

**政府資料開放平臺**：證交所和櫃買在 data.gov.tw 的資料集採用「政府資料開放授權條款－第 1 版」，一般可以商業利用，但要註明出處。**還沒有逐一確認哪些 OpenAPI 端點列在 data.gov.tw 上。**

**FinMind**（https://finmind.github.io/Pricing/、/Disclaimer/）
- Free、Backer、Sponsor 方案僅限非商業用途。商業用途要用 **Sponsor Pro（NT$3,330／月，或 NT$29,620／年）**。
- 所有方案都禁止「再散布原始資料、建立鏡像 API」和「將即時資料直接呈現於 web、App 等對外介面」。

**目前的處境**
- 每日增量資料大多可以用 OpenAPI。如果 OpenAPI 資料集確實列在 data.gov.tw 上，授權相對清楚。
- **歷史回補（rwd / www 端點）、XBRL 整包、觀測站重訊和月營收歷史**都屬於網站內容，正式商業使用需要書面同意，或者改走付費管道。

**建議的作法**（可以同時進行）
1. 以公司名義寫信給證交所與櫃買，說明用途並申請書面同意，同時詢問付費的盤後資料方案和價格。
2. 逐一確認我們使用的 OpenAPI 端點有哪些列在 data.gov.tw 上。
3. 詢價授權的資訊廠商（證交所簽約資訊公司），作為比較基準。
4. 請律師確認：衍生指標（燈號、百分位）的呈現方式算不算「散布」。
5. 在取得授權前，Phase 1 可以先用這些來源**開發與測試**（低頻率、只存需要的資料），但**上線前一定要完成授權**。

---

## 5. Schema 修正建議（待確認後再寫 migration）

| 資料表 | 修改 | 原因 |
|---|---|---|
| **新增 `trading_calendar`** | `date PK, is_open, note` | 匯入驗證、定期定額遇假日順延都需要 |
| **新增 `industries`** | `code, market, name` | 官方只給產業代碼 |
| `stocks` | 新增 `report_format`（ci/basi/bd/fh/ins/mim）、`delisted_date` | 用財報格式判斷 `is_financial`；歷史持股可能已下市 |
| `quarterly_financials` | 新增 `net_income_parent`、`report_type`（consolidated/individual）、`source`、`fetched_at` | EPS 是以歸屬母公司淨利計算，健檢要決定用哪一個淨利；方便追溯來源 |
| `corporate_actions` | 新增 `cash_refund_per_share`、`halt_date`、`ratio_source`（official/derived）、`source` | 現金減資會退現金；上市的比例是反推的 |
| `dividends` | `pay_date` 允許 NULL；新增 `source` | 官方沒有發放日 |
| `announcements` | 新增 `seq_no`、`spoke_time`、`rule_clause`、`fetched_at`；唯一鍵 `(code, published_at, seq_no)` | 去除重複、量測延遲 |
| `daily_valuation` | `pe` 允許 NULL | 虧損公司沒有本益比 |

**需要在 Phase 2 前決定的事**：獲利品質（營業現金流 ÷ 淨利）的分母要用合併淨利（`ProfitLoss`）還是歸屬母公司淨利？我建議用合併淨利，因為營業現金流也是合併數字。

---

## 6. 待辦（交易日補測與 Phase 1 早期確認）

- [ ] 交易日量測重訊的發布延遲（每 3 分鐘抓一次，觀察一整天）
- [ ] XBRL 檔名中 m1 / m2 的意義
- [ ] 上市 TWT49U 的現金股利與股票股利拆分方式
- [ ] 證交所終止上市清單的格式
- [ ] 確認使用的 OpenAPI 端點是否列在 data.gov.tw
- [ ] 5 年內上市減資約 128 筆的換股率與退還股款補建方式
