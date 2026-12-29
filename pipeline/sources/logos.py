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
from PIL import Image, ImageChops

log = logging.getLogger(__name__)

OUT_DIR = Path(__file__).resolve().parent.parent.parent / "web" / "public" / "logos"
SIZE = 160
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


def _border_colour(img: Image.Image) -> tuple[int, int, int] | None:
    """The image's own flat, opaque background (the colour of its four corners), else None."""
    w, h = img.size
    corners = [img.getpixel(p) for p in ((1, 1), (w - 2, 1), (1, h - 2), (w - 2, h - 2))]
    if any(c[3] < 250 for c in corners):
        return None
    if max(max(c[i] for c in corners) - min(c[i] for c in corners) for i in range(3)) > 12:
        return None
    return corners[0][:3]


def _content_mask(img: Image.Image, ground: tuple[int, int, int] | None) -> Image.Image:
    """White where the logo has ink: anything opaque that differs from its own background."""
    alpha = img.getchannel("A").point(lambda a: 255 if a > 40 else 0)
    if ground is None:
        return alpha
    diff = ImageChops.difference(img.convert("RGB"), Image.new("RGB", img.size, ground)).convert("L")
    return ImageChops.multiply(alpha, diff.point(lambda v: 255 if v > 14 else 0))


def _symbol_box(mask: Image.Image, which: str) -> tuple[int, int, int, int] | None:
    """The first (or last) block of a wide "symbol + name" logo, split at the clear column gaps."""
    box = mask.getbbox()
    if not box:
        return None
    x0, y0, x1, y1 = box
    row = mask.crop(box).resize((x1 - x0, 1), Image.BOX).getdata()
    gap_min = max(2, round((y1 - y0) * 0.1))
    blocks: list[list[int]] = []
    gap = gap_min
    for x, v in enumerate(row):
        if v > 0:
            if gap >= gap_min:
                blocks.append([x, x + 1])
            blocks[-1][1] = x + 1
            gap = 0
        else:
            gap += 1
    a, b = blocks[0] if which == "first" else blocks[-1]
    part = mask.crop((x0 + a, y0, x0 + b, y1)).getbbox()
    return (x0 + a + part[0], y0 + part[1], x0 + a + part[2], y0 + part[3]) if part else None


def to_tile(
    data: bytes,
    mark: str | None = None,
    box: tuple[float, float, float, float] | None = None,
    min_size: int = MIN_SIZE,
) -> bytes | None:
    """A square SIZE px tile like an app icon: a logo with its own colour ground fills the tile,
    any other sits centred on white with an even margin. `mark` keeps only the symbol of a wide
    "symbol + name" logo ("first" or "last" block); `box` crops by fractions first.
    None if the image is too small, invisible on white, or not an image."""
    try:
        img = Image.open(io.BytesIO(data))
        if getattr(img, "format", "") == "ICO":
            img.size = max(img.ico.sizes())  # type: ignore[attr-defined]
        img.load()
    except Exception:
        return None
    img = img.convert("RGBA")
    w, h = img.size
    if min(w, h) < min_size or is_blank(img):
        return None
    if box:
        img = img.crop((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)))
    ground = _border_colour(img)
    mask = _content_mask(img, ground)
    area = _symbol_box(mask, mark) if mark else mask.getbbox()
    if not area:
        return None
    img = img.crop(area)
    # an opaque logo cut to the edge of its own coloured shape (a square app icon) fills the tile
    w, h = img.size
    full = ground is None and w / h < 1.15 and h / w < 1.15 and _border_colour(img.crop((w // 8, 0, w - w // 8, h))) is not None
    colour = ground or (255, 255, 255)
    # near-white grounds are drawn as white, so tiles match each other
    if min(colour) > 238:
        colour = (255, 255, 255)
    room = SIZE if full else round(SIZE * (0.84 if w > h * 1.6 else 0.72))
    scale = min(room / w, room / h)
    img = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    tile = Image.new("RGBA", (SIZE, SIZE), (*colour, 255))
    tile.alpha_composite(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2))
    out = io.BytesIO()
    tile.convert("RGB").save(out, "PNG", optimize=True)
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
        if png := to_tile(r.content):
            return "png", png
    return None
