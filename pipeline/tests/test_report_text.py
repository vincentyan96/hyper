from sources.annual_report import parse_list, pick_report
from transform.report_text import footer_number, normalize, readable, toc_range

TOC = """目錄
壹、致股东報告書.
肆、营運概况.
-58 -
業務内容，
58
二、
市場及產銷概况
.-61-
七、
重要契约...
.-70-
伍、财務状况及财務效之检讨分析奥风险事项
- 71 -
"""


def test_toc_range_reads_ocr_text():
    assert toc_range(TOC) == (58, 71)
    assert toc_range("目錄\n壹、致股東報告書 1") is None


def test_toc_range_without_next_chapter():
    assert toc_range("肆、營運概況 ..... 40") == (40, 55)


def test_footer_and_normalize():
    assert footer_number("本公司...\n內容\n- 58 -") == 58
    assert footer_number("本公司\n第 3 季營收成長") is None
    assert normalize("营運概况") == "營運概況"


def test_readable():
    assert readable("本公司主要營業項目為印刷電路板之製造與銷售，產品應用於伺服器及網通設備，113年度營業收入" * 2)
    assert not readable("ҁϦљϐᖒၗൔၿہ঩཮ہ঩ी 3 ΓǶ" * 5)


HTML = """<table><tr><td>3037</td><td>113 年</td><td>股東會相關資料</td><td>&nbsp;</td><td>常會</td><td>股東會年報(尚未適用永續揭露準則)</td><td>&nbsp;</td><td><a href="#">2024_3037_20250617F04.pdf</a></td></tr>
<tr><td>3037</td><td>113 年</td><td>股東會相關資料</td><td>&nbsp;</td><td>常會</td><td>英文版-股東會年報(尚未適用永續揭露準則)</td><td>&nbsp;</td><td><a>2024_3037_20250617FE4.pdf</a></td></tr>
<tr><td>3037</td><td>112 年</td><td>股東會相關資料</td><td>&nbsp;</td><td>常會</td><td>股東會年報</td><td>&nbsp;</td><td><a>2023_3037_20240611F04.pdf</a></td></tr>
<tr><td>3037</td><td>114 年</td><td>股東會相關資料</td><td>&nbsp;</td><td>常會</td><td>開會通知</td><td>&nbsp;</td><td><a>2025_3037_20250617F01.pdf</a></td></tr></table>"""


def test_pick_newest_chinese_annual_report():
    rows = parse_list(HTML)
    assert len(rows) == 4
    assert pick_report(rows)["filename"] == "2024_3037_20250617F04.pdf"
    assert pick_report([r for r in rows if "F01" in r["filename"]]) is None
