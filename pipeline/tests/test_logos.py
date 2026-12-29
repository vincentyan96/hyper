import io

from PIL import Image, ImageDraw

from sources.logos import SIZE, to_tile


def _png(img: Image.Image) -> bytes:
    out = io.BytesIO()
    img.save(out, "PNG")
    return out.getvalue()


def _tile(data: bytes, **kw) -> Image.Image:
    tile = to_tile(data, **kw)
    assert tile is not None
    return Image.open(io.BytesIO(tile))


def test_coloured_ground_fills_the_tile():
    img = Image.new("RGB", (200, 200), (200, 0, 0))
    ImageDraw.Draw(img).rectangle((60, 80, 140, 120), fill="white")
    tile = _tile(_png(img))
    assert tile.size == (SIZE, SIZE) and tile.getpixel((0, 0)) == (200, 0, 0)


def test_symbol_is_cut_from_a_wide_logo():
    img = Image.new("RGBA", (600, 100), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, 99, 99), fill=(0, 0, 200, 255))
    d.rectangle((150, 30, 590, 70), fill=(0, 200, 0, 255))
    colours = {c for _, c in _tile(_png(img), mark="first").getcolors(maxcolors=100000)}
    assert (0, 0, 200) in colours and (0, 200, 0) not in colours


def test_white_and_tiny_logos_are_refused():
    assert to_tile(_png(Image.new("RGBA", (100, 100), (255, 255, 255, 255)))) is None
    assert to_tile(_png(Image.new("RGB", (20, 20), "red"))) is None
