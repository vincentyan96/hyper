import { beforeEach, describe, expect, it, vi } from "vitest";

// A stand-in for Firestore: one document per account, merged the way setDoc(…, {merge: true}) does.
const h = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  uid: "ann" as string | null,
  offline: false,
  GONE: { gone: true },
}));
vi.mock("firebase/firestore/lite", () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, _col: string, uid: string) => uid,
  serverTimestamp: () => "now",
  deleteField: () => h.GONE,
  getDoc: async (uid: string) => {
    if (h.offline) throw new Error("offline");
    const d = h.docs.get(uid);
    return { exists: () => d !== undefined, data: () => structuredClone(d) };
  },
  setDoc: async (uid: string, fields: Record<string, unknown>) => {
    if (h.offline) throw new Error("offline");
    const d = h.docs.get(uid) ?? {};
    for (const [k, v] of Object.entries(fields)) {
      if (k !== "data") d[k] = v;
      else {
        const map = { ...((d.data as Record<string, unknown>) ?? {}) };
        for (const [key, value] of Object.entries(v as object)) {
          if (value === h.GONE) delete map[key];
          else map[key] = value;
        }
        d.data = map;
      }
    }
    h.docs.set(uid, d);
  },
}));
vi.mock("@/lib/auth/firebase", () => ({
  getAuthClient: () => ({ app: {}, currentUser: h.uid && { uid: h.uid, email: `${h.uid}@example.test`, displayName: h.uid } }),
}));

import { leave, pull, push } from "@/lib/sync/cloud";

class Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key = (i: number) => [...this.m.keys()][i] ?? null;
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
}
/** switch to another phone, or a fresh one */
const device = (s = new Storage()) => {
  vi.stubGlobal("localStorage", s);
  return s;
};
const H = "portfolio-v2";
const W = "watchlist-v1";
const held = (...codes: string[]) => JSON.stringify(codes.map((code) => ({ code, name: code, shares: 1000 })));
const codesOf = (raw: string | null) => (JSON.parse(raw ?? "[]") as { code: string }[]).map((x) => x.code);

beforeEach(() => {
  h.docs.clear();
  h.uid = "ann";
  h.offline = false;
  vi.stubGlobal("window", new EventTarget());
});

describe("cloud copy", () => {
  it("shows the same holdings and watchlist on another phone", async () => {
    const a = device();
    a.setItem(H, held("2330"));
    a.setItem(W, '["1303"]');
    await pull();
    const b = device();
    await pull();
    expect(codesOf(b.getItem(H))).toEqual(["2330"]);
    expect(b.getItem(W)).toBe('["1303"]');
    // a removal on the second phone reaches the first
    b.setItem(H, "[]");
    await push();
    device(a);
    await pull();
    expect(codesOf(a.getItem(H))).toEqual([]);
    expect(h.docs.get("ann")).toMatchObject({ email: "ann@example.test", created_at: "now" });
  });
  it("saves and clears the device on signing out, and brings all of it back", async () => {
    const a = device();
    a.setItem("hyper:theme", "dark");
    await pull();
    a.setItem("hyper:custom", '["home/news"]');
    await leave();
    expect(a.getItem("hyper:custom")).toBeNull();
    expect(a.getItem("hyper:theme")).toBe("dark");
    await pull();
    expect(a.getItem("hyper:custom")).toBe('["home/news"]');
  });
  it("clears nothing when the last changes cannot be saved", async () => {
    const a = device();
    await pull();
    a.setItem(W, '["2330"]');
    h.offline = true;
    await expect(leave()).rejects.toThrow();
    expect(a.getItem(W)).toBe('["2330"]');
    h.offline = false;
    await pull();
    expect((h.docs.get("ann")?.data as Record<string, string>)[W]).toBe('["2330"]');
  });
  it("never mixes in what another account left on the device", async () => {
    const a = device();
    a.setItem(H, held("2330"));
    await pull();
    h.uid = "bob";
    await pull();
    expect(a.getItem(H)).toBeNull();
    expect(JSON.stringify(h.docs.get("bob"))).not.toContain("2330");
    expect(JSON.stringify(h.docs.get("ann"))).toContain("2330");
  });
  it("does not write when nothing changed", async () => {
    device().setItem(W, "[]");
    await pull();
    h.docs.clear();
    await push();
    expect(h.docs.size).toBe(0);
  });
});
