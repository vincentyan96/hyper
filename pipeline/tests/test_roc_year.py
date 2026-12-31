import pytest

from transform.roc_year import chinese_number, western_report, western_years


@pytest.mark.parametrize(("text", "n"), [("一百一十四", 114), ("一百十四", 114), ("一一四", 114), ("九十五", 95), ("一百零五", 105), ("一○四", 104), ("115", 115), ("百貨", None)])
def test_chinese_number(text, n):
    assert chinese_number(text) == n


@pytest.mark.parametrize(
    ("text", "out"),
    [
        ("公司表示2奈米於民國一百一十四年第四季進入量產", "公司表示2奈米於2025年第四季進入量產"),
        ("占台積公司一百一十四年整體晶圓銷售金額的24%", "占台積公司2025年整體晶圓銷售金額的24%"),
        ("民國 114 年度營收", "2025年度營收"),
        ("民國114年及115年分別成長", "2025年及2026年分別成長"),
        ("民國95年成立", "2006年成立"),
        ("公司成立超過115年，提供305種製程", "公司成立超過115年，提供305種製程"),
        ("114年度研發費用6.5%，113年度為5%", "2025年度研發費用6.5%，2024年度為5%"),
        ("113 至 118 年複合成長率", "2024 至 2029 年複合成長率"),
        ("112年、113年及114年", "2023年、2024年及2025年"),
        ("累積115年來的經驗", "累積115年來的經驗"),
        ("客戶534個、產品1,115年", "客戶534個、產品1,115年"),
        ("2050年實現淨零排放", "2050年實現淨零排放"),
    ],
)
def test_western_years(text, out):
    assert western_years(text) == out


def test_report_keeps_its_shape():
    r = {"position": {"business": ["民國115年"], "products": []}, "outlook": {}}
    assert western_report(r) == {"position": {"business": ["2026年"], "products": []}, "outlook": {}}
