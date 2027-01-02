# /// script
# requires-python = ">=3.12"
# dependencies = ["firebase-admin>=6.5,<8", "openpyxl>=3.1,<4"]
# ///
"""Export the customer list to an Excel file, for the site keeper only.

    uv run pipeline/tools/customers.py

Reads Firebase Authentication and Firestore with the service account key secrets/firebase-admin.json
and writes customers/customers-<date>.xlsx. Both folders are ignored by git: the repository is public.
Holdings are left out on purpose.
"""
from __future__ import annotations

import os
import sys
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
KEY = ROOT / "secrets" / "firebase-admin.json"
OUT = ROOT / "customers"
TAIPEI = ZoneInfo("Asia/Taipei")

METHODS = {"google.com": "Google", "password": "Email 連結", "emailLink": "Email 連結", "custom": "LINE"}
HEAD = ["Email", "名稱", "登入方式", "註冊時間", "最近登入", "最近使用", "帳號代號"]


def method_name(raw: str) -> str:
    return METHODS.get(raw, raw)


def local(at: datetime | None) -> datetime | None:
    """Taipei wall-clock time without a zone, the only kind Excel stores."""
    return at.astimezone(TAIPEI).replace(tzinfo=None, microsecond=0) if at else None


def rows(accounts: list[dict]) -> list[list]:
    """One row per customer, newest first."""
    oldest = datetime.min.replace(tzinfo=UTC)
    return [
        [a["email"], a["name"], "、".join(dict.fromkeys(map(method_name, a["methods"]))), local(a["created"]),
         local(a["last_login"]), local(a["last_seen"]), a["uid"]]
        for a in sorted(accounts, key=lambda a: a["created"] or oldest, reverse=True)
    ]


def read_firebase() -> list[dict]:
    import firebase_admin
    from firebase_admin import auth, credentials, firestore

    firebase_admin.initialize_app(credentials.Certificate(str(KEY)))
    db = firestore.client()
    seen = {d.id: d.get("last_seen") for d in db.collection("users").select(["last_seen"]).stream()}
    ms = lambda v: datetime.fromtimestamp(v / 1000, UTC) if v else None  # noqa: E731
    accounts = [
        {
            "uid": u.uid,
            "email": u.email or "",
            "name": u.display_name or "",
            "methods": [p.provider_id for p in u.provider_data] or ["custom"],
            "created": ms(u.user_metadata.creation_timestamp),
            "last_login": ms(u.user_metadata.last_sign_in_timestamp),
            "last_seen": seen.get(u.uid),
        }
        for u in auth.list_users().iterate_all()
    ]
    return accounts


def write_xlsx(path: Path, customers: list[list]) -> None:
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter

    book = Workbook()
    sheet = book.active
    sheet.title = "客戶清單"
    for y, row in enumerate([HEAD, *customers], start=1):
        for x, value in enumerate(row, start=1):
            cell = sheet.cell(y, x, value)
            if isinstance(value, str):
                cell.data_type = "s"  # a name starting with "=" must stay text, not a formula
            elif isinstance(value, datetime):
                cell.number_format = "yyyy-mm-dd hh:mm"
    for x, name in enumerate(HEAD, start=1):
        sheet.cell(1, x).font = Font(bold=True)
        sheet.column_dimensions[get_column_letter(x)].width = 30 if name in ("Email", "帳號代號") else 18
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    path.parent.mkdir(mode=0o700, exist_ok=True)
    book.save(path)
    os.chmod(path, 0o600)


def main() -> int:
    if not KEY.exists():
        print(f"找不到 Firebase 金鑰：{KEY}\n做法見 docs/operations.md 第 6 節「匯出客戶清單」。", file=sys.stderr)
        return 1
    customers = rows(read_firebase())
    path = OUT / f"customers-{datetime.now(TAIPEI):%Y-%m-%d}.xlsx"
    write_xlsx(path, customers)
    print(f"{len(customers)} 位客戶：{path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
