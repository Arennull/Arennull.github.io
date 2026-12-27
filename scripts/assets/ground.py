"""Paints the ground: grass, earth, rock and fallen leaves, as seamless brush strokes.

    python scripts/assets/ground.py        (needs numpy and pillow)

One image of 2 x 2 tiles. Colour in RGB, around a mean of its own, and height in alpha, so
that one kind of ground can creep between the bumps of another.
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE = 512
BIG = SIZE * 2
OUT = os.path.join("public", "assets", "textures")


def wrapped(draw_one, image):
    """Draws the same thing on the nine neighbours, so the edges meet."""
    for ox in (-BIG, 0, BIG):
        for oy in (-BIG, 0, BIG):
            draw_one(image, ox, oy)


def shade(colour, k):
    return tuple(max(0, min(255, round(c * k))) for c in colour)


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def noise(rng, cells, octaves=3):
    """Seamless value noise from 0 to 1."""
    total, weight, out = 0, 1.0, np.zeros((BIG, BIG))
    for _ in range(octaves):
        grid = rng.random((cells, cells))
        t = np.arange(BIG) / BIG * cells
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        j = (i + 1) % cells
        a = grid[np.ix_(i, i)] * (1 - f) + grid[np.ix_(i, j)] * f
        b = grid[np.ix_(j, i)] * (1 - f) + grid[np.ix_(j, j)] * f
        out += (a * (1 - f)[:, None] + b * f[:, None]) * weight
        total += weight
        weight *= 0.5
        cells *= 2
    return out / total


class Tile:
    def __init__(self, base, seed, height=90):
        self.random = random.Random(seed)
        self.rng = np.random.default_rng(seed)
        self.colour = Image.new("RGB", (BIG, BIG), base)
        self.height = Image.new("L", (BIG, BIG), height)

    def polygon(self, points, colour, height):
        reach = [(min(p[i] for p in points), max(p[i] for p in points)) for i in (0, 1)]
        for image, fill in ((self.colour, shade(colour, 1)), (self.height, round(max(0, min(255, height))))):
            pen = ImageDraw.Draw(image)
            for ox in (-BIG, 0, BIG):
                for oy in (-BIG, 0, BIG):
                    if reach[0][1] + ox < 0 or reach[0][0] + ox > BIG or reach[1][1] + oy < 0 or reach[1][0] + oy > BIG:
                        continue
                    pen.polygon([(x + ox, y + oy) for x, y in points], fill=fill)

    def blade(self, x, y, angle, long, wide, colour, height):
        bend = self.random.uniform(-0.5, 0.5)
        left, right = [], []
        px, py, a = x, y, angle
        for k in range(5):
            w = wide * (1 - (k / 4) ** 1.6) * 0.5
            left.append((px - math.sin(a) * w, py + math.cos(a) * w))
            right.append((px + math.sin(a) * w, py - math.cos(a) * w))
            px += math.cos(a) * long / 4
            py += math.sin(a) * long / 4
            a += bend / 4
        self.polygon(left + right[::-1], colour, height)

    def stone(self, x, y, r, colour, height, sides=7):
        turn = self.random.uniform(0, 7)
        flat = self.random.uniform(0.65, 1)
        shape = []
        for k in range(sides):
            a = turn + k / sides * math.tau
            d = r * self.random.uniform(0.8, 1.12)
            shape.append((x + math.cos(a) * d, y + math.sin(a) * d * flat))
        self.polygon([(px + r * 0.12, py + r * 0.16) for px, py in shape], shade(colour, 0.5), height - 50)
        self.polygon(shape, colour, height)
        self.polygon([(x + (px - x) * 0.72 - r * 0.1, y + (py - y) * 0.72 - r * 0.13) for px, py in shape], shade(colour, 1.16), height + 22)

    def save(self, soft=0.7):
        # Padded before blurring: the blur must see what is across the edge.
        def smooth(image, radius):
            data = np.asarray(image)
            pad = 16
            grown = np.pad(data, ((pad, pad), (pad, pad)) + ((0, 0),) * (data.ndim - 2), mode="wrap")
            return np.asarray(Image.fromarray(grown).filter(ImageFilter.GaussianBlur(radius)))[pad:-pad, pad:-pad]

        colour, height = smooth(self.colour, soft), smooth(self.height, 1.4)
        image = Image.fromarray(np.dstack([colour, height]), "RGBA")
        return image.resize((SIZE, SIZE), Image.BOX)


def grass():
    t = Tile((62, 72, 42), 11, 40)
    dark, light, straw = (58, 72, 40), (122, 132, 74), (150, 142, 88)
    patches = noise(t.rng, 4)
    for i in range(9000):
        x, y = t.random.uniform(0, BIG), t.random.uniform(0, BIG)
        here = patches[int(y) % BIG, int(x) % BIG]
        up = i / 9000
        colour = lerp(dark, light, min(1, max(0, up * 0.75 + (here - 0.5) * 0.9 + t.random.uniform(-0.12, 0.12))))
        if t.random.random() < 0.05 + here * 0.05:
            colour = lerp(colour, straw, 0.7)
        t.blade(x, y, -math.pi / 2 + t.random.gauss(0, 0.75), t.random.uniform(34, 74), t.random.uniform(5, 9), colour, 50 + up * 170)
    return t.save()


def earth():
    t = Tile((104, 84, 62), 23, 100)
    data = np.asarray(t.colour).astype(np.float32)
    big, fine = noise(t.rng, 5), noise(t.rng, 24)
    # Dabs of a flat brush, not a smooth cloud.
    steps = np.floor((big * 0.65 + fine * 0.35) * 9) / 9
    data *= (0.72 + steps * 0.56)[..., None]
    t.colour = Image.fromarray(np.clip(data, 0, 255).astype(np.uint8))
    t.height = Image.fromarray((60 + (big * 0.5 + fine * 0.5) * 90).astype(np.uint8))
    for _ in range(900):
        x, y = t.random.uniform(0, BIG), t.random.uniform(0, BIG)
        k = t.random.uniform(0.7, 1.25)
        t.blade(x, y, t.random.uniform(0, 7), t.random.uniform(20, 70), t.random.uniform(6, 16), shade((106, 86, 63), k), 80 + k * 30)
    for _ in range(420):
        r = min(24, t.random.paretovariate(1.6) * 4)
        t.stone(t.random.uniform(0, BIG), t.random.uniform(0, BIG), r, lerp((128, 116, 98), (96, 92, 88), t.random.random()), 170)
    for _ in range(110):
        t.blade(t.random.uniform(0, BIG), t.random.uniform(0, BIG), t.random.uniform(0, 7), t.random.uniform(20, 44), 4, (140, 128, 84), 190)
    return t.save()


def rock():
    """Broken slabs: each point belongs to its nearest seed, and each slab leans its own way."""
    t = Tile((120, 118, 112), 37)
    seeds = t.rng.random((70, 2)) * BIG
    lean = t.rng.normal(0, 1, (70, 2))
    tone = t.rng.random(70)
    y, x = np.mgrid[0:BIG, 0:BIG].astype(np.float32)
    warp = 46
    x2 = x + (noise(t.rng, 7) - 0.5) * warp * 2
    y2 = (y + (noise(t.rng, 7) - 0.5) * warp * 2) * 1.0
    first, second = np.full((BIG, BIG), 1e9, np.float32), np.full((BIG, BIG), 1e9, np.float32)
    owner = np.zeros((BIG, BIG), int)
    dx0, dy0 = np.zeros((BIG, BIG), np.float32), np.zeros((BIG, BIG), np.float32)
    for k, (sx, sy) in enumerate(seeds):
        dx = (x2 - sx + BIG / 2) % BIG - BIG / 2
        dy = ((y2 - sy + BIG / 2) % BIG - BIG / 2) * 1.7
        d = np.hypot(dx, dy)
        near = d < first
        second = np.where(near, first, np.minimum(second, d))
        owner = np.where(near, k, owner)
        dx0, dy0 = np.where(near, dx, dx0), np.where(near, dy, dy0)
        first = np.where(near, d, first)
    edge = np.clip((second - first) / 20, 0, 1)
    slope = (dx0 * lean[owner, 0] + dy0 * lean[owner, 1]) / 130
    strokes = np.floor((noise(t.rng, 9) * 0.6 + noise(t.rng, 34) * 0.4) * 8) / 8
    light = (0.74 + tone[owner] * 0.24 + np.clip(slope, -1, 1) * 0.13 + strokes * 0.24 - 0.1) * (0.5 + edge * 0.5)
    warm = noise(t.rng, 5)[..., None]
    colour = np.array([124, 121, 114]) * (1 - warm) + np.array([132, 122, 102]) * warm
    moss = np.clip((noise(t.rng, 6) - 0.56) * 5, 0, 1)[..., None] * 0.5
    colour = colour * (1 - moss) + np.array([96, 104, 62]) * moss
    t.colour = Image.fromarray(np.clip(colour * light[..., None] * 1.08, 0, 255).astype(np.uint8))
    t.height = Image.fromarray(np.clip(edge * 150 + tone[owner] * 60 + slope * 24 + 20, 0, 255).astype(np.uint8))
    return t.save()


def litter():
    t = Tile((64, 56, 40), 53, 50)
    tones = [(124, 88, 50), (104, 78, 48), (142, 112, 62), (86, 80, 48), (96, 64, 42)]
    for i in range(3600):
        x, y = t.random.uniform(0, BIG), t.random.uniform(0, BIG)
        up = i / 3600
        colour = shade(t.random.choice(tones), 0.45 + up * 0.62 + t.random.uniform(-0.08, 0.08))
        a, long, wide = t.random.uniform(0, 7), t.random.uniform(22, 44), t.random.uniform(10, 19)
        shape = []
        for k in range(8):
            u = k / 8 * math.tau
            px, py = math.cos(u) * long / 2, math.sin(u) * wide / 2 * (1 - 0.35 * math.cos(u))
            shape.append((x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a)))
        t.polygon(shape, colour, 40 + up * 170)
        if up > 0.6:
            t.blade(x - math.cos(a) * long / 2, y - math.sin(a) * long / 2, a, long, 2.4, shade(colour, 0.66), 40 + up * 160)
    for _ in range(260):
        t.blade(t.random.uniform(0, BIG), t.random.uniform(0, BIG), t.random.uniform(0, 7), t.random.uniform(30, 90), 5, (92, 74, 54), 225)
    return t.save()


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.new("RGBA", (SIZE * 2, SIZE * 2))
    for i, make in enumerate((grass, earth, rock, litter)):
        sheet.paste(make(), (i % 2 * SIZE, i // 2 * SIZE))
        print(make.__name__)
    sheet.save(f"{OUT}/ground.webp", quality=84, alpha_quality=80, method=6, exact=True)
    print(os.path.getsize(f"{OUT}/ground.webp") // 1024, "KB")
