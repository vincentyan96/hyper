// Pure parts of the screenshot recognition function: request checks and output cleaning.
// Kept free of the SDK so they can be unit tested (web/tests/recognize.test.ts).

export const MAX_IMAGE_BYTES = 3_000_000; // base64 length; the page sends ~0.5 MB
export const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const ALLOWED_ORIGINS = ["https://hyper-self.vercel.app", "http://localhost:3000", "http://localhost:4321"];

export interface RecognizedItem {
  code: string;
  name: string;
  quantity: number;
  unit: "股" | "張";
  /** average cost per share when the screenshot shows it */
  avg_cost?: number;
  /** amount paid for the whole holding when the screenshot shows it */
  total_cost?: number;
}

/** JSON schema for the model's structured output. */
export const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    is_holdings_screen: { type: "boolean" },
    holdings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          code: { type: "string" },
          name: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string", enum: ["股", "張"] },
          avg_cost: { type: "number" },
          total_cost: { type: "number" },
        },
        required: ["code", "name", "quantity", "unit", "avg_cost", "total_cost"],
        additionalProperties: false,
      },
    },
  },
  required: ["is_holdings_screen", "holdings"],
  additionalProperties: false,
} as const;

export function checkRequest(body: unknown): { image: string; mediaType: MediaType } | string {
  const b = body as { image?: unknown; media_type?: unknown } | null;
  if (!b || typeof b.image !== "string" || typeof b.media_type !== "string") return "bad_request";
  if (!(MEDIA_TYPES as readonly string[]).includes(b.media_type)) return "bad_type";
  if (b.image.length === 0 || b.image.length > MAX_IMAGE_BYTES) return "bad_size";
  if (!/^[A-Za-z0-9+/]+=*$/.test(b.image)) return "bad_request";
  return { image: b.image, mediaType: b.media_type as MediaType };
}

/** Keep only well-formed rows: a plausible code (or none), a name, and a positive quantity. */
export function cleanItems(raw: unknown): RecognizedItem[] {
  const list = (raw as { holdings?: unknown } | null)?.holdings;
  if (!Array.isArray(list)) return [];
  const out: RecognizedItem[] = [];
  for (const r of list.slice(0, 100)) {
    const x = r as Partial<RecognizedItem>;
    const code = typeof x.code === "string" ? x.code.trim().toUpperCase() : "";
    const name = typeof x.name === "string" ? x.name.trim().slice(0, 30) : "";
    const q = typeof x.quantity === "number" ? x.quantity : NaN;
    if (!(q > 0 && q < 1e9) || (!name && !code)) continue;
    if (code && !/^\d{4,6}[A-Z]?$/.test(code)) continue;
    const c = typeof x.avg_cost === "number" ? x.avg_cost : NaN;
    const total = typeof x.total_cost === "number" ? x.total_cost : NaN;
    out.push({
      code,
      name,
      quantity: q,
      unit: x.unit === "張" ? "張" : "股",
      ...(c > 0 && c < 1e7 && { avg_cost: c }),
      ...(total >= 1 && total < 1e11 && { total_cost: total }),
    });
  }
  return out;
}

/** Best-effort per-instance limit; the hard cap is the spend limit on the API key. */
export function makeLimiter(perHour: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now: number): boolean => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= perHour) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    return true;
  };
}
