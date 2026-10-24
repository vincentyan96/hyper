from compute.holders import holder_distribution
from sources.directors import board_holdings


def test_board_holdings_sums_each_name_once_over_board_titles():
    rows = [
        {"資料年月": "11509", "公司代號": "3037", "職稱": "董事本人", "姓名": "聯華電子", "目前持股": "200"},
        {"資料年月": "11509", "公司代號": "3037", "職稱": "董事本人", "姓名": "聯華電子", "目前持股": "200"},
        {"資料年月": "11509", "公司代號": "3037", "職稱": "大股東本人", "姓名": "聯華電子", "目前持股": "200"},
        {"資料年月": "11509", "公司代號": "3037", "職稱": "董事之法人代表人", "姓名": "甲", "目前持股": "10"},
        {"資料年月": "11509", "公司代號": "3037", "職稱": "總經理本人", "姓名": "甲", "目前持股": "10"},
        {"資料年月": "11509", "公司代號": "3037", "職稱": "副總經理本人", "姓名": "乙", "目前持股": "99"},
        {"資料年月": "11509", "公司代號": "1101", "職稱": "監察人本人", "姓名": "丙", "目前持股": "1,000"},
    ]
    month, h = board_holdings(rows)
    assert month == "2026-09"
    assert h == {"3037": 210, "1101": 1000}


def foreign_row(day, shares, issued=10_000_000):
    return {"date": day, "ForeignInvestmentShares": shares, "NumberOfSharesIssued": issued}


def test_distribution_ratios_changes_and_flows():
    rows = [foreign_row(f"2026-10-{d:02d}", 4_000_000 + d * 1000) for d in range(10, 17)]
    chips = {"date": "2026-10-16",
             "margin": {"balance": 500, "short": 50, "change": {"5": -20}, "short_change": {"5": 5}},
             "net": {"trust": {"5": 12}, "dealer": {"5": -3}, "foreign": {"5": 1}}}
    d = holder_distribution(rows, ("2026-09", {"3037": 1_000_000}), ("2026-08", {"3037": 900_000}), chips, "3037")
    s = {x["key"]: x for x in d["slices"]}
    assert d["issued_lots"] == 10_000
    assert s["foreign"]["lots"] == 4016 and abs(s["foreign"]["ratio"] - 0.4016) < 1e-9
    # five trading days before the 16th is the 11th
    assert s["foreign"]["change_lots"] == 5
    assert s["directors"]["ratio"] == 0.1 and s["directors"]["change_lots"] == 100
    assert s["margin"]["ratio"] == 0.05 and s["margin"]["change_lots"] == -20
    assert s["short"]["lots"] == 50
    assert abs(d["other_ratio"] - (1 - 0.4016 - 0.1 - 0.05 - 0.005)) < 1e-9
    assert d["flows"] == {"trust": 12, "dealer": -3}


def test_distribution_without_directors_or_history():
    d = holder_distribution([foreign_row("2026-10-16", 1_000_000)], None, None, None, "9999")
    assert [s["key"] for s in d["slices"]] == ["foreign"]
    assert d["slices"][0]["change_lots"] is None
    assert holder_distribution([], None, None, None, "9999") is None
