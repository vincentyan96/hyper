"""ROC years in running text to western years: 民國一百一十四年 / 民國114年 -> 2025年.

Annual reports count years from 1911 and often spell them out, and the summaries copy that. Pure
functions, for the site's own sentences only; quotations and announcement titles stay as published.
"""

import re

_DIGIT = {c: i for i, c in enumerate("零一二三四五六七八九")} | {"〇": 0, "○": 0}
_CN = "零〇○一二三四五六七八九十百"
_NUM = rf"(?:[0-9]{{2,3}}|[{_CN}]{{2,6}})"

# 民國…年
_NAMED = re.compile(rf"民國\s*({_NUM})\s*年")
# a spelled-out hundred-and-something year on its own: 一百一十四年整體晶圓銷售金額
_SPELLED = re.compile(rf"(?<![{_CN}])(一百[{_CN}]{{1,4}})年")
# the reports' plain figures: 114年度, 113 至 118 年. A length of time (超過115年, 115年來) is left alone.
_BEFORE = r"(?<!\d)(?<!\d[.,/])(?<!超過)(?<!逾)(?<!約)(?<!近)(?<!達)(?<!滿)(?<!第)(?<!有)(?<!長)"
_AFTER = r"(?!\s*(?:來|以上|之久|歷史|經驗|老|間|期))"
_FIRST = re.compile(rf"{_BEFORE}(1[0-3]\d)(?=\s*年?(?:度)?\s*(?:[、及和與至到~～\-–]|以及)\s*1[0-3]\d\s*年{_AFTER})")
_SECOND = re.compile(rf"((?:19|20)\d\d\s*年?(?:度)?\s*(?:[、及和與至到~～\-–]|以及)\s*)(1[0-3]\d)(?=\s*年{_AFTER})")
# two digits only where a date is plain to see: 自98年起, 於92年
_NINETIES = re.compile(rf"(?<=[自於])([6-9]\d)(?=\s*年{_AFTER})")
_BARE = re.compile(rf"{_BEFORE}(1[0-3]\d)(?=\s*年{_AFTER})")


def chinese_number(text: str) -> int | None:
    """一百一十四 / 一百十四 / 一一四 / 九十五 as a number; None when it does not read as one."""
    if text.isdigit() and text.isascii():
        return int(text)
    if "百" not in text and "十" not in text:
        return int("".join(str(_DIGIT[c]) for c in text)) if all(c in _DIGIT for c in text) else None
    total, digit = 0, None
    for c in text:
        if c in "百十":
            total += (1 if digit is None else digit) * (100 if c == "百" else 10)
            digit = None
        elif c in _DIGIT:
            digit = _DIGIT[c] or None
        else:
            return None
    return total + (digit or 0)


def western_years(text: str) -> str:
    """The same sentence with its ROC years in western ones."""

    def convert(m: re.Match[str]) -> str:
        n = chinese_number(m.group(1))
        return m.group(0) if n is None or not 1 <= n <= 200 else f"{n + 1911}年"

    text = _NAMED.sub(convert, text)
    text = _SPELLED.sub(convert, text)
    text = _FIRST.sub(lambda m: str(int(m.group(1)) + 1911), text)
    # each pass turns one more year of a list, whose neighbour is western by then
    while (after := _SECOND.sub(lambda m: f"{m.group(1)}{int(m.group(2)) + 1911}", text)) != text:
        text = after
    text = _NINETIES.sub(lambda m: str(int(m.group(1)) + 1911), text)
    return _BARE.sub(lambda m: str(int(m.group(1)) + 1911), text)


def western_report(report: dict) -> dict:
    """Every statement of an annual-report summary: {section: {topic: [line]}}."""
    return {
        sec: {k: [western_years(x) for x in lines] if isinstance(lines, list) else lines for k, lines in topics.items()}
        if isinstance(topics, dict) else topics
        for sec, topics in report.items()
    }
