"""Company logos: the icon each company publishes on its own website (apple-touch-icon or
<link rel="icon">, else /favicon.ico; if those are tiny, the page's header logo image), saved as a
square PNG (or the site's own SVG) under web/public/logos/{code}.png|svg.
The website comes from the official company basic data (TWSE 網址, TPEx WebAddress)."""

from __future__ import annotations

import io
import logging
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin

import httpx
from PIL import Image

log = logging.getLogger(__name__)

OUT_DIR = Path(__file__).resolve().parent.parent.parent / "web" / "public" / "logos"
SIZE = 128
# icons smaller than this look blurry in a 44 px badge on a phone; the generated badge is used instead
MIN_SIZE = 48
HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"}


class _IconLinks(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.icons: list[tuple[int, str]] = []
        self.logos: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k: v or "" for k, v in attrs}
        if tag == "img":
            hint = " ".join(a.get(k, "") for k in ("src", "class", "id", "alt")).lower()
            if "logo" in hint and a.get("src"):
                self.logos.append(a["src"])
            return
        if tag != "link":
            return
        rel = a.get("rel", "").lower()
        if "icon" not in rel or not a.get("href"):
            return
        sizes = [int(n) for n in re.findall(r"(\d+)x\d+", a.get("sizes", ""))]
        # apple-touch-icon is 180 px unless it says otherwise
        size = max(sizes) if sizes else (180 if "apple" in rel else 16)
        self.icons.append((size, a["href"]))


def normalize_url(site: str) -> str | None:
    site = (site or "").strip()
    if not site or site in ("-", "無"):
        return None
    return site if site.startswith("http") else f"https://{site}"


def icon_candidates(html: str, base: str) -> list[str]:
    """Icon URLs from the page, largest declared size first, then the conventional paths, then
    header logo images (the first few <img> with "logo" in src, class, id or alt)."""
    p = _IconLinks()
    try:
        p.feed(html)
    except Exception:  # broken markup: fall back to the conventional paths
        pass
    urls = [urljoin(base, h) for _, h in sorted(p.icons, key=lambda x: -x[0]) if not h.startswith("data:")]
    for path in ("/apple-touch-icon.png", "/favicon.ico"):
        urls.append(urljoin(base, path))
    urls += [urljoin(base, src) for src in p.logos[:3] if not src.startswith("data:")]
    return list(dict.fromkeys(urls))


def is_svg(data: bytes) -> bool:
    head = data[:512].lstrip().lower()
    return head.startswith(b"<svg") or (head.startswith(b"<?xml") and b"<svg" in data[:2048].lower())


def is_blank(img: Image.Image) -> bool:
    """True for a white (or invisible) logo, made for a dark header, that vanishes on the white disc."""
    small = img.resize((32, 32))
    seen = [(r, g, b) for r, g, b, a in small.getdata() if a > 64]
    if len(seen) < 20:
        return True
    return sum(1 for r, g, b in seen if min(r, g, b) < 225) < len(seen) * 0.05


def to_square_png(data: bytes) -> bytes | None:
    """Largest frame of the image, padded to a square and scaled to SIZE; None if too small or not an image."""
    try:
        img = Image.open(io.BytesIO(data))
        if getattr(img, "format", "") == "ICO":
            img.size = max(img.ico.sizes())  # type: ignore[attr-defined]
        img.load()
    except Exception:
        return None
    img = img.convert("RGBA")
    w, h = img.size
    if min(w, h) < MIN_SIZE or is_blank(img):
        return None
    side = max(w, h)
    square = Image.new("RGBA", (side, side), (255, 255, 255, 0))
    square.paste(img, ((side - w) // 2, (side - h) // 2))
    out = io.BytesIO()
    square.resize((SIZE, SIZE), Image.LANCZOS).save(out, "PNG", optimize=True)
    return out.getvalue()


def fetch_logo(client: httpx.Client, site: str) -> tuple[str, bytes] | None:
    """("png" | "svg", file bytes) or None."""
    base = normalize_url(site)
    if not base:
        return None
    try:
        page = client.get(base)
        html, base = page.text, str(page.url)
    except httpx.HTTPError as exc:
        log.info("%s: %s", site, exc)
        html = ""
    for url in icon_candidates(html, base):
        try:
            r = client.get(url)
        except httpx.HTTPError:
            continue
        if r.status_code != 200:
            continue
        if is_svg(r.content):
            return "svg", r.content
        if png := to_square_png(r.content):
            return "png", png
    return None
