// POST /api/recognize: read the holdings in a broker app screenshot (Vercel Function).
// The image is sent to the Claude API and not stored. Only code, name, quantity, average cost per share and amount paid come back.
import Anthropic from "@anthropic-ai/sdk";

import { ALLOWED_ORIGINS, OUTPUT_SCHEMA, checkRequest, cleanItems, makeLimiter } from "./_lib/recognize-core.js";

const MODEL = process.env.RECOGNIZE_MODEL ?? "claude-haiku-5-5";
const PER_HOUR = Number(process.env.RECOGNIZE_PER_HOUR ?? 20);
const allow = makeLimiter(PER_HOUR);

const SYSTEM = `你會收到一張券商 App、網頁或對帳單的「庫存／持股」截圖。
只列出畫面上每一檔持有的台股或 ETF：
- code：畫面上有顯示股票代號才填，沒有就填空字串，不要自己推測代號。
- name：畫面上的股票名稱。
- quantity 與 unit：持有數量與單位，依畫面標示填「股」或「張」；畫面寫「庫存股數」或零股時用「股」。
- avg_cost：畫面上有顯示每股平均成本（例如「成本均價」「平均成本」「持有均價」「均價」）才填該數字（元／股）；沒有顯示、或只顯示總成本金額時填 0，不要自己用總金額換算。
- total_cost：畫面上有顯示這檔的投資總金額（例如「總成本」「投資成本」「付出成本」「成本金額」「持有成本」）才填該金額（元）；沒有顯示時填 0，不要把市值當成成本，也不要自己用均價換算。
不要輸出市值、損益、帳號、姓名或任何其他資訊。看不清楚的列直接略過，不要猜。
如果截圖不是持股畫面，is_holdings_screen 填 false，holdings 給空陣列。`;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json(403, { error: "forbidden" });
  if (!process.env.ANTHROPIC_API_KEY) return json(503, { error: "not_configured" });
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!allow(ip, Date.now())) return json(429, { error: "too_many" });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "bad_request" });
  }
  const req = checkRequest(body);
  if (typeof req === "string") return json(400, { error: req });

  // stay inside the function's 30 s limit so the page gets our JSON, not a platform timeout page
  const client = new Anthropic({ timeout: 25_000, maxRetries: 1 });
  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: req.mediaType, data: req.image } },
            { type: "text", text: "請列出這張截圖中的持股。" },
          ],
        },
      ],
    });
    // max_tokens: more rows than fit in one answer; refusal or anything else: nothing usable
    if (response.stop_reason === "max_tokens") return json(502, { error: "too_long" });
    if (response.stop_reason !== "end_turn") return json(502, { error: "unreadable" });
    const text = response.content.find((b) => b.type === "text");
    const parsed = text && text.type === "text" ? (JSON.parse(text.text) as { is_holdings_screen?: boolean }) : null;
    if (!parsed?.is_holdings_screen) return json(200, { holdings: [], not_holdings: true });
    return json(200, { holdings: cleanItems(parsed) });
  } catch (error) {
    // one specific code per failure so the page can say what went wrong; details go to the Vercel log
    console.error("recognize failed", error instanceof Anthropic.APIError ? { status: error.status, message: error.message } : error);
    if (error instanceof SyntaxError) return json(502, { error: "unreadable" });
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError)
      return json(503, { error: "auth" });
    if (error instanceof Anthropic.RateLimitError) return json(429, { error: "busy" });
    if (error instanceof Anthropic.APIConnectionTimeoutError) return json(504, { error: "timeout" });
    if (error instanceof Anthropic.APIConnectionError) return json(502, { error: "connection" });
    if (error instanceof Anthropic.BadRequestError) return json(400, { error: "bad_image" });
    if (error instanceof Anthropic.APIError) {
      if (error.status === 529 || error.status === 503) return json(503, { error: "busy" });
      return json(502, { error: "upstream", status: error.status ?? null });
    }
    return json(500, { error: "server" });
  }
}
