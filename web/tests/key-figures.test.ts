import { describe, expect, it } from "vitest";

import { keyFigures, patents, rndRatio } from "@/lib/report/keyFigures";

describe("rndRatio", () => {
  it("reads the share of revenue from R&D statements", () => {
    expect(rndRatio(["114 年度研發費用為新台幣 20,171,647 千元，占營業收入比例 2.7%。"])?.value).toBe("2.7%");
    expect(rndRatio(["114年度研究發展費用24億元，占營業額1.4％，共完成38件研究開發案"])?.value).toBe("1.4%");
    expect(rndRatio(["2025年研究發展費用為新台幣1,110,514仟元，約當佔合併營業收入3.23%。"])?.value).toBe("3.23%");
  });
  it("skips forward-looking and unrelated statements", () => {
    expect(rndRatio(["公司預計2026年研究發展費用約當佔合併營業收入淨額的3%左右。"])).toBeNull();
    expect(rndRatio(["114 年度 5C 電子產品營業比重為 99.4%"])).toBeNull();
    expect(rndRatio(["114 年度研發費用為 91,503 仟元。"])).toBeNull();
  });
});

describe("patents", () => {
  it("takes the total, not the year's grants", () => {
    expect(patents(["114年專利獲證數共64件，截至114年底累積有效專利總數已達408件。"])?.value).toBe("408 件");
    expect(patents(["公司表示截至 2025 年 12 月 31 日於全球已取得專利 3,479 件，2025 年度新增申請 178 件"])?.value).toBe("3,479 件");
    expect(patents(["2025年提出專利申請77項，獲頒專利證書69項，累計有效專利1,942項"])?.value).toBe("1,942 項");
  });
  it("ignores applications only", () => {
    expect(patents(["年報指出台泥儲能EnergyArk®已申請全球26項專利。"])).toBeNull();
  });
});

describe("keyFigures", () => {
  it("collects both from every outlook field", () => {
    const out = keyFigures({ rnd: ["研發費用占營業收入比例 2.7%。"], plans: ["公司表示累計取得專利權達939件"] });
    expect(out.map((f) => [f.key, f.value])).toEqual([["rnd_ratio", "2.7%"], ["patents", "939 件"]]);
  });
});
