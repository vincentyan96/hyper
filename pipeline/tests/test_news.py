from compute.news import category, clean_title, pick, similarity
from sources.google_news import parse_rss

CFG = {"count": 2, "fresh_hours": 24, "max_age_hours": 48, "similar": 0.34, "stop_words": ["ai", "台股", "新台幣"],
       "categories": {"etf": {"keywords": ["ETF", "配息"]}, "fx": {"keywords": ["新台幣", "油價"]},
                      "macro": {"keywords": ["Fed", "通膨"]}, "markets": {"keywords": ["台股", "輝達"]}},
       "order": ["markets", "macro", "etf", "fx"],
       "sources": ["鉅亨網", "工商時報"], "banned_extra": ["暴賺"]}
NOW = "2026-10-21T12:00"


def item(title, source="鉅亨網", link=None, published="2026-10-21T10:00", market="markets"):
    return {"market": market, "title": f"{title} - {source}", "source": source,
            "link": link or f"https://x/{abs(hash(title))}", "published": published}


def test_clean_title_drops_outlet_and_section():
    assert clean_title("AI 需求強 台積電漲| 股市 - UDN", "UDN") == "AI 需求強 台積電漲"
    assert clean_title("AI 伺服器堆在倉庫- 國際 - 工商時報", "工商時報") == "AI 伺服器堆在倉庫"
    assert clean_title("AI-PC 出貨 - 鉅亨網", "鉅亨網") == "AI-PC 出貨"


def test_similarity_catches_reworded_copies():
    stop = ["新台幣", "台股"]
    assert similarity("新台幣連4升 收33.025元", "新台幣連4升收33.025元匯市成交量創新低", stop) > 0.8
    assert similarity("台股早盤跌逾370點", "台股封關日期公布", stop) < 0.34


def test_category_takes_the_first_match_in_order():
    c = CFG["categories"]
    assert category("台股 ETF 規模破兆", c) == "etf"
    assert category("fed 會議紀錄公布", c) == "macro"  # case-insensitive
    assert category("天氣轉涼", c) is None


def test_pick_ranks_by_outlets_and_counts_unlisted_ones():
    items = [
        item("台股收盤小漲", published="2026-10-21T11:30"),
        item("輝達財報優於預期 供應鏈齊漲", published="2026-10-21T10:00"),
        item("輝達財報優於預期，供應鏈齊漲", source="某部落格", published="2026-10-21T09:00"),
        item("台股成交量創今年新低", published="2026-10-21T09:30"),
    ]
    out = pick(items, NOW, CFG, banned=[])
    assert [(o["title"], o["outlets"]) for o in out["markets"]] == [("輝達財報優於預期 供應鏈齊漲", 2), ("台股收盤小漲", 1)]
    assert list(out) == CFG["order"] and out["fx"] == []


def test_older_headlines_only_fill_the_places_left():
    items = [
        item("油價大漲三元", published="2026-10-20T08:00"),
        item("油價大漲三元！", source="工商時報", published="2026-10-20T07:00"),
        item("新台幣開盤貶值", published="2026-10-21T09:00"),
        item("油價舊聞", published="2026-10-18T09:00"),  # over 48 hours
    ]
    assert [o["title"] for o in pick(items, NOW, CFG, banned=[])["fx"]] == ["新台幣開盤貶值", "油價大漲三元"]


def test_pick_drops_advice_tips_and_duplicate_links():
    items = [item("外資建議買進輝達"), item("台股暴賺名單"), item("台股走高", link="https://x/d"),
             item("台股午盤翻黑", link="https://x/d", published="2026-10-21T08:00")]
    assert [o["title"] for o in pick(items, NOW, CFG, banned=["買進"])["markets"]] == ["台股走高"]


def test_parse_rss_reads_items_in_taipei_time():
    xml = """<rss><channel><item><title>AI 新聞 - 鉅亨網</title><link>https://n/1</link>
    <pubDate>Wed, 21 Oct 2026 04:52:52 GMT</pubDate><source url="https://cnyes.com">鉅亨網</source></item></channel></rss>"""
    [i] = parse_rss(xml, "tw")
    assert i == {"market": "tw", "title": "AI 新聞 - 鉅亨網", "source": "鉅亨網", "link": "https://n/1",
                 "published": "2026-10-21T12:52"}
