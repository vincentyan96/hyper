"""Draws the page backdrop (public/bg/silk-light.webp, silk-dark.webp): folds of fine fibres with a lit edge.

Run from web/: python3 tools/silk.py  (numpy, Pillow). Only needed again to change the picture.
"""
import numpy as np
from PIL import Image

N = 1600
rng = np.random.default_rng(7)
y, x = np.mgrid[0:N, 0:N] / N


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def noise(u, cells, seed):
    """1-D value noise: streaks that run along a fold because only the distance from its edge varies."""
    v = np.random.default_rng(seed).random(cells + 2)
    t = np.mod(u, 1) * cells
    i = t.astype(int)
    return v[i] + (v[i + 1] - v[i]) * smooth(t - i)


# the first fold hangs across the page like a cloth held at both ends, lowest left of the middle
edge1 = 0.40 - 0.95 * np.abs(x - 0.36) ** 1.45 * np.where(x < 0.36, 1.55, 0.72)
d1 = y - edge1 + 0.02 * np.sin(5 * x)
# the second comes up from the bottom left and turns away behind it
edge2 = 0.50 + 0.50 * np.clip(0.62 - x, 0, 1) ** 1.25 * 1.9
d2 = (edge2 - y) * np.where(x < 0.64, 1, 1 + 8 * (x - 0.64))

warp = 0.35 * x + 0.08 * np.sin(4 * x + 3 * y)
fib1 = 0.55 * noise(d1 * (1.9 + warp), 240, 1) + 0.45 * noise(d1 * (1.2 + warp), 70, 2)
fib2 = 0.55 * noise(d2 * (2.1 - warp), 260, 3) + 0.45 * noise(d2 * (1.3 - warp), 80, 4)


def fold(d, fib, rim, body):
    """(lit edge, lit fibres) of a fold below its edge"""
    inside = smooth(d / 0.004)
    lit = inside * np.exp(-np.clip(d, 0, None) / rim)
    fibres = inside * np.exp(-np.clip(d, 0, None) / body) * (0.35 + 0.65 * fib)
    return lit, fibres


l1, f1 = fold(d1, fib1, 0.012, 0.13)
l2, f2 = fold(d2, fib2, 0.014, 0.16)
# light comes from the two ends of the first fold and the foot of the second
g1 = 0.25 + 0.75 * np.clip(np.abs(x - 0.36) / 0.5, 0, 1)
g2 = np.clip((0.66 - x) / 0.5, 0, 1)
haze = np.exp(-np.clip(-d1, 0, None) / 0.07) * (d1 < 0) * np.clip((x - 0.55) / 0.45, 0, 1)
under = smooth(d1 / 0.05)


def save(name, rgb, quality):
    grain = rng.normal(0, 0.0035, (N, N, 1))  # keeps the long gradients from banding
    Image.fromarray((np.clip(rgb + grain, 0, 1) * 255 + 0.5).astype("uint8")).save(f"public/bg/{name}.webp", quality=quality, method=6)


def col(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)]) / 255


def over(base, colour, a):
    return base + (col(colour) - base) * np.clip(a, 0, 1)[..., None]


dark = np.broadcast_to(col("#0f0f0f"), (N, N, 3)).copy()
dark = over(dark, "#3a2f2b", 0.55 * haze)
for lit, fibres, g in ((l1, f1, g1), (l2, f2, g2)):
    dark = over(dark, "#96786a", 0.85 * fibres * g)
    dark = over(dark, "#f3c6a3", 0.95 * lit * g)
save("silk-dark", dark, 88)

light = np.broadcast_to(col("#f4eeec"), (N, N, 3)).copy()
light = over(light, "#dcd8d7", 0.7 * haze)
light = over(light, "#d3d2d3", 0.78 * under)
# the fibres are mist blue, as the lines of the light theme are
light = over(light, "#93bed8", 0.6 * np.clip(1.5 * (0.72 - fib1), 0, 1) * under)
for lit, fibres, g in ((l1, f1, g1), (l2, f2, g2)):
    light = over(light, "#dce9f1", 0.7 * fibres * g)
    light = over(light, "#86b5d1", 0.5 * np.exp(-((np.log(np.clip(lit, 1e-6, 1)) + 1.6) ** 2) / 0.5) * np.clip(1.6 * g, 0.15, 1))
    light = over(light, "#fff9f5", lit * np.clip(1.6 * g, 0, 1))
save("silk-light", light, 88)
