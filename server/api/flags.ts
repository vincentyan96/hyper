// GET /api/flags: the feature switches kept in Vercel Edge Config (item "features"), so a feature
// can be turned on or off from the Vercel dashboard without a new deploy (Vincent 2026-12-15, B3).
// EDGE_CONFIG is the store's read connection string, https://edge-config.vercel.com/<id>?token=<t>.
// Without it, or when the store cannot be read, the site keeps its built-in defaults ({}).

const json = (body: unknown, maxAge: number) =>
  new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      // a switch takes effect within a minute; the CDN answers in between
      "cache-control": `public, s-maxage=${maxAge}, stale-while-revalidate=300`,
    },
  });

export async function GET(): Promise<Response> {
  const conn = process.env.EDGE_CONFIG;
  if (!conn) return json({}, 300);
  try {
    const url = new URL(conn);
    const token = url.searchParams.get("token");
    const res = await fetch(`https://edge-config.vercel.com${url.pathname}/item/features`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const features = (await res.json()) as unknown;
    return json(features && typeof features === "object" ? features : {}, 60);
  } catch (e) {
    console.error("flags", e);
    return json({}, 30);
  }
}
