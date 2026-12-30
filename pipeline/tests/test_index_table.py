"""The saved index table never goes back to an older day (TAIEX attribution lost on 2026-12-28 and 12-29)."""

import json

import httpx
import pytest

from sources import http as shared
from sources import twse_market as tm


@pytest.fixture
def cache(tmp_path, monkeypatch):
    monkeypatch.setattr(tm, "INDEX_CACHE", tmp_path / "index.json")
    monkeypatch.setattr(tm, "index_date", lambda rows: rows[0]["day"] if rows else None)
    return tmp_path / "index.json"


def feed(monkeypatch, web, api):
    import sources.exchange_web as web_module
    monkeypatch.setattr(web_module, "fetch_index", lambda *a, **k: web, raising=False)
    monkeypatch.setattr(web_module, "fetch_index_table", lambda *a, **k: web, raising=False)
    def get(*_a, **_k):
        if isinstance(api, Exception):
            raise api
        return api
    monkeypatch.setattr(tm, "_get", get)


def test_older_openapi_table_keeps_the_saved_day(cache, monkeypatch):
    cache.write_text(json.dumps([{"day": "2026-12-29"}]))
    feed(monkeypatch, [], [{"day": "2026-12-28"}])
    assert tm.fetch_index() == "2026-12-29"
    assert json.loads(cache.read_text()) == [{"day": "2026-12-29"}]


def test_newer_table_replaces_the_saved_one(cache, monkeypatch):
    cache.write_text(json.dumps([{"day": "2026-12-28"}]))
    feed(monkeypatch, [], [{"day": "2026-12-29"}])
    assert tm.fetch_index() == "2026-12-29"
    assert json.loads(cache.read_text())[0]["day"] == "2026-12-29"


def test_openapi_failure_keeps_the_saved_table(cache, monkeypatch):
    cache.write_text(json.dumps([{"day": "2026-12-29"}]))
    feed(monkeypatch, [], httpx.ReadError("reset"))
    assert tm.fetch_index() == "2026-12-29"


def client(answers):
    def handler(_request):
        a = answers.pop(0)
        if isinstance(a, Exception):
            raise a
        return a
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_get_json_retries_dropped_connections_and_bad_answers(monkeypatch):
    monkeypatch.setattr(shared.time, "sleep", lambda _s: None)
    answers = [httpx.ReadError("reset"), httpx.Response(522), httpx.Response(200, json={"ok": 1})]
    assert shared.get_json(client(answers), "https://x") == {"ok": 1}
    with pytest.raises(httpx.HTTPStatusError):
        shared.get_json(client([httpx.Response(525)] * 3), "https://x")


def test_one_announcement_feed_down_keeps_the_other(tmp_path, monkeypatch):
    from sources import announcements as an
    monkeypatch.setattr(an, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(an.time, "sleep", lambda _s: None)
    calls = []
    def get(_client, url, *a, **k):
        calls.append(url)
        if len(calls) == 1:
            raise httpx.ReadError("reset")
        return []
    monkeypatch.setattr(an, "get_json", get)
    assert an.fetch_announcements() == 0 and len(calls) == len(an.URLS)
    monkeypatch.setattr(an, "get_json", lambda *a, **k: (_ for _ in ()).throw(httpx.ReadError("reset")))
    with pytest.raises(httpx.ReadError):
        an.fetch_announcements()
