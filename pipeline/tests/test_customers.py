from datetime import UTC, datetime

from tools.customers import rows


def account(uid, day, methods):
    at = datetime(2027, 1, day, 20, tzinfo=UTC)
    return {"uid": uid, "email": f"{uid}@example.test", "name": uid, "methods": methods,
            "created": at, "last_login": at, "last_seen": None}


def test_rows_newest_first_in_taipei_time():
    got = rows([account("ann", 1, ["google.com"]), account("bob", 2, ["password", "emailLink"])])
    assert [(r[0], r[2], r[3]) for r in got] == [
        ("bob@example.test", "Email 連結", datetime(2027, 1, 3, 4)),
        ("ann@example.test", "Google", datetime(2027, 1, 2, 4)),
    ]
