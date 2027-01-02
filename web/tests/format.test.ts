import { describe, expect, it } from "vitest";

import { formatPercent, formatSignedPercent } from "@/lib/format";

describe("percentages that round to zero", () => {
  it("carry no minus sign", () => {
    expect(formatPercent(-0.0003)).toBe("0.0%");
    expect(formatSignedPercent(-0.0003)).toBe("0.0%");
    expect(formatSignedPercent(0.0003)).toBe("0.0%");
  });
  it("keep the sign otherwise", () => {
    expect(formatPercent(-0.0006)).toBe("-0.1%");
    expect(formatSignedPercent(0.021)).toBe("+2.1%");
  });
});
