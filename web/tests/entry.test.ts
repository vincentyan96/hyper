import { expect, it } from "vitest";

import { isOpenPage } from "@/lib/entry";

it("asks for the main screen everywhere but the introduction, privacy and sign-in return pages", () => {
  for (const p of ["/intro", "/intro/", "/privacy/", "/auth/finish/"]) expect(isOpenPage(p), p).toBe(true);
  for (const p of ["/", "/market/", "/stock/2330/", "/introduction/", "/custom"]) expect(isOpenPage(p), p).toBe(false);
});
