import { describe, expect, it } from "vitest";

import { ALERT_THRESHOLDS, dailyMoveAlert } from "@/lib/status/alertThresholds";

describe("dailyMoveAlert", () => {
  it("is green up to the yellow threshold, either direction", () => {
    expect(dailyMoveAlert(0)).toBe("green");
    expect(dailyMoveAlert(-0.011)).toBe("green");
    expect(dailyMoveAlert(ALERT_THRESHOLDS.yellow)).toBe("green");
  });
  it("is yellow above the yellow threshold and up to the red one", () => {
    expect(dailyMoveAlert(0.021)).toBe("yellow");
    expect(dailyMoveAlert(-0.03)).toBe("yellow");
  });
  it("is red when the absolute change is above 3%", () => {
    expect(dailyMoveAlert(0.0301)).toBe("red");
    expect(dailyMoveAlert(-0.05)).toBe("red");
  });
  it("has no colour without a daily change", () => {
    expect(dailyMoveAlert(null)).toBeNull();
    expect(dailyMoveAlert(undefined)).toBeNull();
  });
});
