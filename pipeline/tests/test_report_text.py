from sources.annual_report import parse_list, pick_report
from transform.report_text import footer_number, heading_page, is_toc, letter_page, normalize, readable, toc_range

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


def test_toc_with_leading_page_numbers():
    toc = "45 七、資金運用計畫執行情形\n肆、營運概況\n46 一、業務內容\n67 二、市場及產銷概況\n伍、財務狀況及財務績效之檢討分析\n82 一、財務狀況"
    assert toc_range(toc) == (46, 82)


def test_page_kinds():
    assert is_toc("目 錄\n壹、致股東報告書 …… 1")
    assert heading_page("肆、營運概況\n一、業務內容\n(一)業務範圍")
    # a divider page, the sections on the next page; section numbers are not page numbers
    assert heading_page("OPERATION\nHIGHLIGHTS\n營運概況\n肆\n102", "104\n106\n一、業務內容")
    assert heading_page("04 營運概況\n098\n4-1 業務內容\n4-1-1 業務範圍\n4-1-2 產品\n4-2 市場\n4-2-1 a\n4-2-2 b\n4-3 c\n4-4 d")
    assert not heading_page("肆、營運概況 ………… 46\n一、業務內容 …… 46")
    contents = "肆 營運概況\n" + "\n".join(f"{100 + i} 第{i}節" for i in range(10)) + "\n一、業務內容"
    assert not heading_page(contents)
    assert letter_page("壹、致股東報告書\n各位股東")
    assert not letter_page("壹、致股東報告書 ……………… 1")


def test_section_page_finds_chapters_without_a_readable_heading():
    from transform.report_text import section_page
    assert section_page("\nㄧ、業務內容\n（一）業務範圍")            # 2615: bopomofo ㄧ
    assert section_page("098 099\n5.1 業務內容\n5.1.1 業務範圍")   # 2330: decimal numbering
    assert not section_page("肆、營運概況\n一、業務內容 ........ 98")  # contents page
    assert not section_page("詳年報「業務內容」一節")


def test_the_sustainability_only_file_is_not_the_annual_report():
    from sources.annual_report import pick_report
    rows = [{"filename": "2025_2412_20260529F18.pdf", "detail": "股東會年報(適用永續揭露準則)"},
            {"filename": "2025_2412_20260529F19.pdf", "detail": "股東會年報(僅永續專章)"}]
    assert pick_report(rows)["filename"].endswith("F18.pdf")


def test_a_chapter_must_open_with_its_first_section():
    from transform.report_text import opens_chapter
    assert opens_chapter("一、業 務\n範 圍" + "字" * 5000)
    assert not opens_chapter("推動永續發展執行情形" + "字" * 9000 + "業務範圍")
    assert not opens_chapter("業務範圍")


def test_kangxi_radicals_read_as_plain_characters():
    from transform.report_text import section_page
    assert section_page("41 聯強國際 2025 年度年報\n\u2f00、業務內容")
