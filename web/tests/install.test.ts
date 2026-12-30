import { describe, expect, it } from "vitest";

import { externalUrl, installWay } from "@/lib/install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
const none = { standalone: false, canPrompt: false, touchPoints: 5 };

describe("installWay", () => {
  it("guides iPhone and iPad, prompts on Android", () => {
    expect(installWay(IPHONE, none)).toBe("ios");
    expect(installWay(MAC, none)).toBe("ios");
    expect(installWay(ANDROID, { ...none, canPrompt: true })).toBe("prompt");
    expect(installWay(ANDROID, none)).toBeNull();
    expect(installWay(MAC, { ...none, touchPoints: 0 })).toBeNull();
  });
  it("sends readers inside LINE to the browser", () => {
    expect(installWay(`${IPHONE} Line/14.0.0`, none)).toBe("in-app");
    expect(installWay(`${ANDROID} Line/14.0.0/IAB`, none)).toBe("in-app");
    expect(externalUrl("https://example.test/market/?a=1#x")).toBe("https://example.test/market/?a=1&openExternalBrowser=1#x");
  });
  it("says nothing once installed", () => {
    expect(installWay(IPHONE, { ...none, standalone: true })).toBeNull();
  });
});
