from compute.ai_news import clean_title, pick, similarity
from sources.google_news import parse_rss

CFG = {"count": 2, "max_age_hours": 48, "similar": 0.2, "stop_bigrams": ["ai"], "keywords": ["AI", "輝達"],
       "sources": ["鉅亨網", "工商時報"], "banned_extra": ["暴賺"]}
NOW = "2026-10-21T12:00"


def item(title, source="鉅亨網", link=None, published="2026-10-21T10:00", market="tw"):
    return {"market": market, "title": f"{title} - {source}", "source": source,
            "link": link or f"https://x/{abs(hash(title))}", "published": published}


def test_clean_title_drops_outlet_and_section():
    assert clean_title("AI 需求強 台積電漲| 股市 - UDN", "UDN") == "AI 需求強 台積電漲"
    assert clean_title("AI 伺服器堆在倉庫- 國際 - 工商時報", "工商時報") == "AI 伺服器堆在倉庫"
    assert clean_title("AI-PC 出貨 - 鉅亨網", "鉅亨網") == "AI-PC 出貨"


def test_similarity_catches_reworded_copies():
    stop = ["ai", "美股"]
    assert similarity("輝達財報優於預期 AI 供應鏈齊漲", "輝達財報優於預期，AI供應鏈齊漲", stop) > 0.8
    # real pair from 2026-10-21: one story, two outlets
    assert similarity("美股道瓊大漲530點！資金轉進醫療保健股，AI投資疑慮拖累科技股",
                      "AI題材降溫資金轉向 美股道瓊指數收盤漲逾500點", stop) >= 0.2
    assert similarity("輝達財報優於預期 AI 供應鏈齊漲", "日月光擴產先進封裝", stop) == 0
    assert similarity("Meta Q3財報考驗華爾街對AI支出的承受度", "輝達續挺AI新創！傳擬掏數億美元", stop) < 0.2


def test_pick_dedupes_filters_and_limits():
    items = [
        item("輝達財報優於預期 AI 供應鏈齊漲", published="2026-10-21T11:00"),
        item("輝達財報優於預期，AI供應鏈齊漲", source="工商時報", published="2026-10-21T10:30"),  # same story
        item("AI 伺服器出貨創新高", link="https://x/dup", published="2026-10-21T10:00"),
        item("AI 伺服器出貨創新高（更新）", link="https://x/dup", published="2026-10-21T09:00"),  # same link
        item("AI 概念股暴賺名單", published="2026-10-21T09:30"),        # tip word
        item("台股收盤小漲", published="2026-10-21T09:20"),            # not AI
        item("AI 晶片新品", source="某部落格", published="2026-10-21T09:10"),  # outlet not allowed
        item("美股 AI 股走高", market="us", published="2026-10-21T09:00"),  # other tab
        item("AI 舊聞", published="2026-10-18T09:00"),                # too old
    ]
    out = pick(items, "tw", NOW, CFG, banned=["買進"])
    assert [o["title"] for o in out] == ["輝達財報優於預期 AI 供應鏈齊漲", "AI 伺服器出貨創新高"]
    assert out[0]["source"] == "鉅亨網"


def test_pick_drops_advice_words():
    out = pick([item("外資建議買進 AI 股")], "tw", NOW, CFG, banned=["買進"])
    assert out == []


def test_parse_rss_reads_items_in_taipei_time():
    xml = """<rss><channel><item><title>AI 新聞 - 鉅亨網</title><link>https://n/1</link>
    <pubDate>Wed, 21 Oct 2026 04:52:52 GMT</pubDate><source url="https://cnyes.com">鉅亨網</source></item></channel></rss>"""
    [i] = parse_rss(xml, "tw")
    assert i == {"market": "tw", "title": "AI 新聞 - 鉅亨網", "source": "鉅亨網", "link": "https://n/1",
                 "published": "2026-10-21T12:52"}
