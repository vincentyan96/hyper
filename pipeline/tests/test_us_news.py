import yaml

from compute.us_news import describe, fed_kind, first_month, meeting_dates, recent, to_taipei
from pathlib import Path

COPY = yaml.safe_load((Path(__file__).resolve().parent.parent / "config" / "copy_zh_tw.yaml").read_text(encoding="utf-8"))


def test_fed_kinds():
    assert fed_kind("Federal Reserve issues FOMC statement") == "fomc_statement"
    assert fed_kind("Minutes of the Federal Open Market Committee, July 28–29, 2026") == "fomc_minutes"
    assert fed_kind("Federal Reserve Board and Federal Open Market Committee release economic projections from the June 16-17 FOMC meeting") == "fomc_projections"
    assert fed_kind("Minutes of the Board's discount rate meetings on June 8 and June 17, 2026") == "discount_minutes"
    assert fed_kind("Federal Reserve announces task forces") == "fed_other"


def test_meeting_dates():
    assert meeting_dates("Minutes of the Federal Open Market Committee, September 15-16, 2026") == "9/15–16"
    assert meeting_dates("Minutes of the Federal Open Market Committee, July 28–29, 2026") == "7/28–29"
    assert meeting_dates("Federal Reserve issues FOMC statement") is None


def test_describe():
    assert describe("fed", "Minutes of the Federal Open Market Committee, September 15-16, 2026", "", COPY) == "美國聯準會公布 FOMC 9/15–16 會議紀錄。"
    assert describe("cpi", "CPI for all items increases 0.6% in September; gasoline rises", "", COPY) == "美國勞工統計局公布 9 月消費者物價指數（CPI）。"
    # month from the content when the title has none
    assert describe("empsit", "Both payroll employment (+29,000) and unemployment rate (4.2%) change", "In September, total nonfarm", COPY).startswith("美國勞工統計局公布 9 月")
    assert describe("ppi", "PPI release", "", COPY) == "美國勞工統計局公布生產者物價指數（PPI）。"
    assert first_month("nothing") is None


def test_time_and_window():
    assert to_taipei("2026-10-14T07:50:31.2-04:00") == "2026-10-14T19:50"
    items = [{"published": p} for p in ["2026-10-01T10:00", "2026-10-15T10:00", "2026-10-19T10:00", "2026-10-21T10:00"]]
    got = recent(items, "2026-10-20T07:30", 14, 10)
    assert [i["published"] for i in got] == ["2026-10-19T10:00", "2026-10-15T10:00"]
    assert len(recent(items, "2026-10-20T07:30", 30, 1)) == 1


def test_closed_days():
    from sources.holidays import closed_days
    rows = [{"Name": "中華民國開國紀念日", "Date": "1150101"}, {"Name": "國曆新年開始交易日", "Date": "1150102"},
            {"Name": "農曆春節前最後交易日", "Date": "1150211"}, {"Name": "臺灣光復暨金門古寧頭大捷紀念日", "Date": "1151026"}]
    assert closed_days(rows) == ["2026-01-01", "2026-10-26"]
