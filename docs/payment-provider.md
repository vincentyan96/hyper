# 金流商評估（Phase 0）

> 評估日期：2026-10-18。以閱讀官方網站與開發文件為主，**沒有實際串接**。申請身分：**公司**。
> 「未驗證」代表官方頁面讀不到或沒有寫，要向業務或技術窗口確認。

---

## 0. 結論

**推薦：綠界 ECPay**（信用卡定期定額＋綠界 B2C 電子發票）。

理由：
1. **有原生的信用卡定期定額**，支援月繳和年繳，排程由綠界執行，我們不需要自己保存卡號或跑扣款排程。
2. 電子發票是**同一家公司的產品**，以公司名義申請沒有資格問題。
3. 測試環境公開，有測試商店代號和測試卡號，可以馬上開始 Phase 5 的開發。
4. 一般賣家可以線上申請，不需要系統設定費或年費。

主要限制（Phase 5 的設計要配合）：
- 定期定額的**金額固定**：方案改價、月繳改年繳都要「取消舊訂單、建立新訂單」。
- 扣款**沒有自動重試**：失敗後要等下一期，或由我們呼叫 `ReAuth` 補授權。**連續失敗 6 次會自動取消**。
- 每期**只通知一次**，文件沒有寫重送機制，需要定期用查詢 API 對帳。
- **14 天免費試用和定期定額的衝突**：定期定額在建立訂單時就會**立刻做第一次授權**，「先綁卡、14 天後才扣款」做不到。見第 3 節。

---

## 1. 三家比較

| 項目 | 綠界 ECPay | 藍新 NewebPay | TapPay |
|---|---|---|---|
| 原生定期定額 | ✅ `PeriodType` D/M/Y | 未驗證（第三方套件和文章顯示有） | ❌ 讀到的頁面都沒有，要自己保存 token 並排程扣款 |
| 改價 / 暫停 API | 只有補授權（ReAuth）和終止（Cancel）；其他變更要到後台操作 | 未驗證 | 不適用（自己控制） |
| 失敗處理 | 不自動重試；失敗 6 次自動取消 | 未驗證 | 自己實作 |
| 通知 | `ReturnURL`（首期）、`PeriodReturnURL`（後續每期）；回應必須是 `1|OK` | 未驗證 | 未驗證（文件是 PDF，讀不到） |
| 簽章 | CheckMacValue（SHA256，參數排序後 URL encode） | 未驗證 | 未驗證 |
| 電子發票 | ✅ 自家 B2C API（另外簽約） | 未驗證（一般認知是旗下 ezPay） | 首頁提到，但沒有 API 細節，可能要另外串接 |
| 國內信用卡費率 | 一般賣家 **2.75%，每筆最低 5 元**＋訂單處理費 1 元；特約 1.85%–2.75% | 未驗證 | 2.75%（依風險議定） |
| 固定費用 | 一般賣家：無；特約：設定費 5,000＋年費 13,000 | 未驗證 | 開辦費 5,000＋年費 11,000 |
| 發票費用 | 新戶首年 0 元（2 萬張）；之後 2 萬張／年 6,000 元 | 未驗證 | 未驗證 |
| 測試環境 | ✅ 公開（stage 網址、測試商店、測試卡） | 未驗證 | 有 Sandbox，細節未驗證 |
| 公司申請 | ✅ 線上申請；電子發票限「中華民國境內營利登記公司」 | 未驗證 | 約 2–4 週上線；要求的文件未驗證 |
| 撥款 | 一般賣家：付款後 10 日內 | 未驗證 | 未驗證 |
| 營業稅 | 費用另外加收 5% | — | 另外加收 5% |

**藍新**的官方網站與 ezPay 對自動抓取一律回 HTTP 403，這次無法閱讀官方文件，所以表格多為未驗證。如果要把藍新列入候選，需要你用瀏覽器下載它的「信用卡定期定額 API 技術手冊」和費率表給我。

---

## 2. 綠界的實作要點（給 Phase 5）

**定期定額參數**（https://developers.ecpay.com.tw/?p=2868）
- 必填：`ChoosePayment=Credit`、`PeriodAmount`、`PeriodType`、`Frequency`、`ExecTimes`。`TotalAmount` 要等於 `PeriodAmount`。
- 月繳：`PeriodType=M, Frequency=1, ExecTimes` 最多 999。
- 年繳：`PeriodType=Y, Frequency=1, ExecTimes` 最多 99。
- 扣款日遇到當月沒有那一天（例如 31 日），改在當月最後一天扣款。
- 不支援銀聯卡。海外卡要另外開通。
- 首次授權失敗的訂單不會進入排程，要重新建立。

**訂單作業**（https://developers.ecpay.com.tw/?p=2900）
- `CreditCardPeriodAction` 的 `Action` 只有 `ReAuth`（補授權最近一次失敗的扣款）和 `Cancel`（終止）。
- 取消後不能恢復，重新訂閱就是建立新訂單。
- `ReAuth` 在測試環境**無法測試**。

**通知與簽章**（https://developers.ecpay.com.tw/?p=5631、?p=2902）
- 每期 POST 到 `PeriodReturnURL`，`RtnCode=1` 代表成功，欄位包含 `TotalSuccessTimes`、`TotalSuccessAmount`、`amount`、`process_date` 等。
- 必須回傳純字串 `1|OK`。
- 只接受 80 / 443 port。
- `SimulatePaid=1` 是後台模擬付款，**不能開通權限**。
- 冪等鍵建議用 `MerchantTradeNo` 加上期數（`TotalSuccessTimes`）或 `process_date`。實際收到的欄位要在測試環境確認。

**電子發票**（https://developers.ecpay.com.tw/?p=7809）
- 沒有讀到「定期定額每期自動開立發票」的說明，所以設計成：收到扣款成功通知後，由我們的伺服器呼叫 B2C 開立 API。
- 「延遲開立」和「觸發開立」兩個 API 還沒細讀。

**測試環境**（https://developers.ecpay.com.tw/?p=2856）
- 付款：`https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5`
- 後台：`https://vendor-stage.ecpay.com.tw/`
- 測試卡：`4311-9522-2222-2222`，安全碼任意，3D 簡訊碼固定為 `1234`
- 公開的測試商店代號和金鑰寫在官方文件上；我們的 `.env` 也只放測試值。

---

## 3. 需要你決定：14 天試用怎麼做

PLAN 4.8 規定試用 14 天，享有基本版全部功能。綠界定期定額**建立訂單時就會扣第一期**，所以有三種做法：

| 方案 | 作法 | 優點 | 缺點 |
|---|---|---|---|
| **A. 試用不綁卡（建議）** | 試用期間不需要信用卡；結束前 3 天 Email 提醒；使用者自己按「訂閱」才建立定期定額訂單 | 最符合「不恐嚇、不強迫」的設計原則；沒有退款爭議；實作最簡單 | 試用轉付費率會比「綁卡試用」低 |
| B. 試用結束當天才建立訂單 | 先收卡做 1 元驗證（或不驗證）；第 14 天由我們發起建立訂單 | 轉換率較高 | 使用者要在第 14 天回來輸入卡片，或者我們要保存卡號（不行），所以實際上會退化成 A |
| C. 綁卡／不定期扣款產品 | 用綠界的「綁卡／定期扣款」，由我們決定扣款時間 | 可以做到真正的綁卡試用 | 綠界文件寫明「僅開放給特約商店申請使用」，需要特約合約（設定費 5,000＋年費 13,000 起）；排程和重試都要自己做 |

我的建議是**先用 A**。等 Phase 6 有真實的轉換數據後，再評估要不要升級到 C。

---

## 4. 需要你處理的事（我無法代辦）

1. **註冊綠界會員**（https://member.ecpay.com.tw/MemberReg/MemberRegister），以公司身分申請金流，並向業務確認：
   - 一般賣家是否可以使用**信用卡定期定額**（官網寫「信用卡分期、綁定信用卡請聯繫銷售顧問」）
   - 定期定額通知有沒有重送機制
   - 退款 API 是否適用於定期定額的單期退款
2. **申請綠界電子發票**：需要國稅局稅籍資料函、工商憑證，還要申請字軌（政府審核）。這個流程最慢，建議盡早開始。
3. 如果要比較藍新：用瀏覽器下載它的定期定額 API 手冊和費率表給我。
4. 決定第 3 節的試用方案。

---

## 5. 費用試算（月繳 NT$179 為例，綠界一般賣家）

- 手續費：179 × 2.75% = 4.92，套用最低收費 5 元
- 訂單處理費：1 元
- 營業稅：5%
- **每筆約 6.3 元，占營收約 3.5%**
- 電子發票：首年免費，之後每年 6,000 元可開 2 萬張

年繳的費率比例較低（2.75% 加上固定費用），所以「年繳 8 折」實際的金流成本占比會比月繳低。

---

## 資料來源

- [綠界 定期定額](https://developers.ecpay.com.tw/?p=2868)、[訂單作業](https://developers.ecpay.com.tw/?p=2900)、[付款結果通知](https://developers.ecpay.com.tw/?p=5631)、[檢查碼](https://developers.ecpay.com.tw/?p=2902)、[測試介接資訊](https://developers.ecpay.com.tw/?p=2856)、[B2C 電子發票](https://developers.ecpay.com.tw/?p=7809)
- [綠界 費率](https://www.ecpay.com.tw/Business/payment_fees)、[收款標準](https://www.ecpay.com.tw/Business/payment_standard)、[電子發票](https://www.ecpay.com.tw/Business/invoice)、[電子發票申請](https://www.ecpay.com.tw/Business/invoice_ApplyInfo)
- [TapPay 費率](https://www.tappaysdk.com/taiwan-zhtw/help/pricing)、[申請流程](https://www.tappaysdk.com/taiwan-zhtw/help/onboarding)、[信用卡](https://www.tappaysdk.com/taiwan-zhtw/service/payments/credit-card)、[3D 驗證](https://www.tappaysdk.com/taiwan-zhtw/service/options/3d-secure)
- 藍新：https://www.newebpay.com/（HTTP 403，無法閱讀）
