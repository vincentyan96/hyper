import { describe, expect, it } from "vitest";

import { checkLineRequest, lineProfile, lineUid } from "../../server/api/_lib/line-core";

const ORIGINS = ["https://hyper-self.vercel.app", "http://localhost:3000"];

describe("checkLineRequest", () => {
  it("accepts our own return page", () => {
    expect(checkLineRequest({ code: "abc-123", redirect_uri: "https://hyper-self.vercel.app/auth/finish/" }, ORIGINS)).toEqual({
      code: "abc-123",
      redirectUri: "https://hyper-self.vercel.app/auth/finish/",
    });
  });
  it("rejects another site or another path", () => {
    expect(checkLineRequest({ code: "a", redirect_uri: "https://evil.example/auth/finish/" }, ORIGINS)).toBe("bad_redirect");
    expect(checkLineRequest({ code: "a", redirect_uri: "https://hyper-self.vercel.app/other/" }, ORIGINS)).toBe("bad_redirect");
    expect(checkLineRequest({ code: "a", redirect_uri: "https://hyper-self.vercel.app/auth/finish/?x=1" }, ORIGINS)).toBe(
      "bad_redirect",
    );
  });
  it("rejects malformed bodies", () => {
    expect(checkLineRequest(null, ORIGINS)).toBe("bad_request");
    expect(checkLineRequest({ code: "", redirect_uri: "https://hyper-self.vercel.app/auth/finish/" }, ORIGINS)).toBe("bad_request");
    expect(checkLineRequest({ code: "a b", redirect_uri: "https://hyper-self.vercel.app/auth/finish/" }, ORIGINS)).toBe("bad_request");
    expect(checkLineRequest({ code: "a", redirect_uri: "not a url" }, ORIGINS)).toBe("bad_request");
  });
});

describe("line profile", () => {
  it("prefixes the uid", () => expect(lineUid("U123")).toBe("line:U123"));
  it("keeps only a name and an https picture", () => {
    expect(lineProfile({ name: " 小明 ", picture: "https://profile.line-scdn.net/x" })).toEqual({
      displayName: "小明",
      photoURL: "https://profile.line-scdn.net/x",
    });
    expect(lineProfile({ name: "", picture: "http://x" })).toEqual({});
  });
});
