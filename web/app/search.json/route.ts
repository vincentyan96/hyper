import { getGroups, getIndex } from "@/lib/data";
import type { SearchDoc } from "@/lib/search";

export const dynamic = "force-static";

// Names of every listed company and industry group, loaded when the search panel first opens.
export function GET() {
  const doc = getGroups();
  const logos = new Map(getIndex().map((s) => [s.code, s.logo ?? null]));
  const body: SearchDoc = {
    stocks: Object.entries(doc.stocks).map(([code, s]) => [code, s.name, logos.get(code) ?? null]),
    groups: doc.groups.filter((g) => g.kind !== "tag").map((g) => [g.key, g.name, g.count]),
  };
  return Response.json(body);
}
