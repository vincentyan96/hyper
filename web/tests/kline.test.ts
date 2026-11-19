import { describe, expect, it } from "vitest";

import {
  aggregate, bias, bollinger, cci, direction, dmi, ema, kd, macd, momentum, obv, psy, rsi, sma, williamsR, type Candle,
} from "@/lib/kline/indicators";

const c = (date: string, open: number, high: number, low: number, close: number, volume = 10, foreign: number | null = null): Candle => ({
  date, open, high, low, close, volume, foreign,
});

describe("aggregate", () => {
  const days = [
    c("2024-01-04", 10, 12, 9, 11, 5, 1), // Thu
    c("2024-01-05", 11, 13, 10, 12, 6, null), // Fri
    c("2024-01-08", 12, 12, 8, 9, 7, -2), // Mon, next week
    c("2024-02-01", 9, 10, 9, 10, 1, 3),
  ];
  it("builds weekly candles", () => {
    const w = aggregate(days, "week");
    expect(w).toHaveLength(3);
    expect(w[0]).toEqual(c("2024-01-04", 10, 13, 9, 12, 11, 1));
    expect(w[1].date).toBe("2024-01-08");
  });
  it("builds monthly candles", () => {
    const m = aggregate(days, "month");
    expect(m.map((x) => [x.date, x.open, x.high, x.low, x.close, x.volume, x.foreign])).toEqual([
      ["2024-01-04", 10, 13, 8, 9, 18, -1],
      ["2024-02-01", 9, 10, 9, 10, 1, 3],
    ]);
  });
  it("does not change the daily input", () => {
    aggregate(days, "week");
    expect(days[0].high).toBe(12);
  });
});

describe("averages", () => {
  it("sma", () => expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]));
  it("ema seeds with the simple average", () => {
    const e = ema([1, 2, 3, 4], 3);
    expect(e[1]).toBeNull();
    expect(e[2]).toBe(2);
    expect(e[3]).toBeCloseTo(3);
  });
  it("bias", () => expect(bias([10, 10, 12], 2)[2]).toBeCloseTo((12 - 11) / 11 * 100));
});

describe("kd", () => {
  it("smooths RSV from 50", () => {
    const x = [c("a", 0, 10, 0, 5), c("b", 0, 10, 0, 10)];
    const { k, d } = kd(x, 2);
    expect(k[0]).toBeNull();
    // RSV 100: K = 2/3·50 + 1/3·100
    expect(k[1]).toBeCloseTo(66.667, 2);
    expect(d[1]).toBeCloseTo((2 / 3) * 50 + 66.667 / 3, 2);
  });
});

describe("rsi", () => {
  it("is 100 when every move is up and 50 when flat", () => {
    expect(rsi([1, 2, 3, 4], 2)[3]).toBe(100);
    expect(rsi([1, 1, 1, 1], 2)[3]).toBe(50);
  });
  it("uses Wilder smoothing", () => {
    // moves +1, −1, +2: avg up (1+0)/2 = .5 → (.5·1+2)/2 = 1.25; avg down .5 → .25
    const r = rsi([10, 11, 10, 12], 2);
    expect(r[1]).toBeNull();
    expect(r[2]).toBeCloseTo(50);
    expect(r[3]).toBeCloseTo((1.25 / 1.5) * 100);
  });
});

describe("macd", () => {
  it("is zero on a flat series", () => {
    const m = macd(Array(40).fill(10));
    expect(m.dif[25]).toBe(0);
    expect(m.signal[33]).toBe(0);
    expect(m.hist[33]).toBe(0);
    expect(m.signal[32]).toBeNull();
  });
});

describe("dmi", () => {
  it("+DI dominates a steady rise", () => {
    const x = Array.from({ length: 40 }, (_, i) => c(String(i), i, i + 1, i - 1, i));
    const { plus, minus, adx } = dmi(x, 14);
    expect(plus[39]!).toBeGreaterThan(minus[39]!);
    expect(minus[39]).toBe(0);
    expect(adx[39]).toBeCloseTo(100);
  });
});

describe("obv", () => {
  it("adds up-day volume and subtracts down-day volume", () => {
    expect(obv([c("a", 0, 0, 0, 10, 5), c("b", 0, 0, 0, 11, 3), c("c", 0, 0, 0, 11, 4), c("d", 0, 0, 0, 9, 2)])).toEqual([0, 3, 3, 1]);
  });
});

describe("bollinger", () => {
  it("puts the bands k standard deviations around the average", () => {
    const b = bollinger([1, 2, 3, 4, 5], 5, 2);
    expect(b.mid[4]).toBe(3);
    expect(b.upper[4]).toBeCloseTo(3 + 2 * Math.SQRT2);
    expect(b.lower[4]).toBeCloseTo(3 - 2 * Math.SQRT2);
    expect(b.upper[3]).toBeNull();
  });
});

describe("williamsR", () => {
  it("reads 0 at the high and −100 at the low of the window", () => {
    const rows = [c("a", 0, 10, 5, 6), c("b", 0, 12, 6, 12), c("c", 0, 11, 4, 4)];
    expect(williamsR(rows, 2)).toEqual([null, -0, -100]);
  });
});

describe("cci", () => {
  it("is zero when the typical price equals its average", () => {
    const flat = [c("a", 0, 11, 9, 10), c("b", 0, 11, 9, 10), c("c", 0, 11, 9, 10)];
    expect(cci(flat, 3)).toEqual([null, null, 0]);
  });
  it("uses 0.015 × mean absolute deviation", () => {
    // typical prices 1, 2, 3: mean 2, mean deviation 2/3
    const rows = [c("a", 0, 1, 1, 1), c("b", 0, 2, 2, 2), c("c", 0, 3, 3, 3)];
    expect(cci(rows, 3)[2]).toBeCloseTo(1 / (0.015 * (2 / 3)));
  });
});

describe("momentum and psy", () => {
  it("momentum is the n-period close difference", () => {
    expect(momentum([10, 11, 13, 12], 2)).toEqual([null, null, 3, 1]);
  });
  it("psy counts up closes in the window", () => {
    expect(psy([10, 11, 10, 12, 13], 4)).toEqual([null, null, null, null, 75]);
  });
});

// Hand-computed reference values on short series.
describe("known values", () => {
  it("ema(3): seed 2, then halfway to each new close", () => {
    expect(ema([1, 2, 3, 4, 5, 6], 3)).toEqual([null, null, 2, 3, 4, 5]);
  });
  it("rsi(2): 50 after one up and one down, then Wilder-smoothed", () => {
    // ups 1,0,2 / downs 0,1,0: avg 0.5/0.5 → 50; then (0.5+2)/2=1.25 vs (0.5+0)/2=0.25 → 83.33
    const r = rsi([10, 11, 10, 12], 2);
    expect(r[0]).toBeNull();
    expect(r[1]).toBeNull();
    expect(r[2]).toBeCloseTo(50);
    expect(r[3]).toBeCloseTo(83.333, 2);
  });
  it("dmi(2): +DI, −DI and ADX", () => {
    // +DM 2,0,2  −DM 0,2,0  TR 3,4,5
    const r = dmi([c("d0", 9, 10, 8, 9), c("d1", 9, 12, 9, 11), c("d2", 11, 11, 7, 8), c("d3", 8, 13, 10, 12)], 2);
    expect(r.plus[1]).toBeNull();
    expect(r.plus[2]).toBeCloseTo(28.571, 2); // 1 / 3.5
    expect(r.minus[2]).toBeCloseTo(28.571, 2);
    expect(r.plus[3]).toBeCloseTo(35.294, 2); // 1.5 / 4.25
    expect(r.minus[3]).toBeCloseTo(11.765, 2); // 0.5 / 4.25
    expect(r.adx[2]).toBeNull();
    expect(r.adx[3]).toBeCloseTo(25); // mean of DX 0 and 50
  });
  it("direction compares with the previous value", () => {
    expect(direction([1, 2, 2, 1], 1)).toBe(1);
    expect(direction([1, 2, 2, 1], 2)).toBe(0);
    expect(direction([1, 2, 2, 1], 3)).toBe(-1);
    expect(direction([null, 2], 1)).toBeNull();
    expect(direction([2], 0)).toBeNull();
  });
});
