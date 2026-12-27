"""The stone bridge: 24 m along Y, its deck following the formula the game walks on.

    python scripts/assets/blender/bridge.py        (needs bpy and textures.py)
"""
import math

import bpy  # noqa: F401  (must load before bmesh)
import bmesh

from lib import (block, col_box, col_circle, export, mesh_object, reset, rng, rock, shade, sheet, vary, vine)

HALF = 12.0
FACE = 2.12
# centre, half span, rise
ARCHES = [(-6.4, 2.3, 1.7), (0.0, 3.0, 2.3), (6.4, 2.3, 1.7)]
SPRING, BED = 0.15, -3.0


def deck(y):
    return 2.05 + 1.05 * (1 - (y / HALF) ** 2)


def profile():
    """The underside seen from the side: (y, z) from one end of the bridge to the other."""
    line = [(-HALF, BED)]
    for c, a, rise in ARCHES:
        line += [(c - a, BED), (c - a, SPRING)]
        for i in range(1, 16):
            t = math.pi * (1 - i / 16)
            line.append((c + a * math.cos(t), SPRING + rise * math.sin(t)))
        line += [(c + a, SPRING), (c + a, BED)]
    line.append((HALF, BED))
    return line


def body():
    # Sides: from the underside up to just below the deck.
    samples = []
    for (y0, z0), (y1, z1) in zip(profile(), profile()[1:]):
        steps = max(1, math.ceil((y1 - y0) / 0.8))
        for i in range(steps + 1):
            t = i / steps
            samples.append((y0 + (y1 - y0) * t, z0 + (z1 - z0) * t))
    for side in (-1, 1):
        bm = bmesh.new()
        pairs = [(bm.verts.new((side * FACE, y, z)), bm.verts.new((side * FACE, y, deck(y) - 0.04)), y)
                 for y, z in samples]
        for (a, b, ya), (c, d, yb) in zip(pairs, pairs[1:]):
            if yb - ya > 1e-4:
                bm.faces.new((a, c, d, b) if side > 0 else (b, d, c, a))
        mesh_object(bm, 'ashlar', uv=2.4, shift=(0, 0), colour=shade(0.9))
    # Vaults and pier faces.
    line = profile()
    under = [[(FACE, y, z) for y, z in line], [(-FACE, y, z) for y, z in line]]
    sheet(under, 'ashlar', colour=shade(0.62), uv=2.4)
    for y in (-HALF, HALF):
        rows = [[(-FACE, y, BED), (FACE, y, BED)], [(-FACE, y, deck(y)), (FACE, y, deck(y))]]
        sheet(rows if y < 0 else rows[::-1], 'ashlar', colour=shade(0.8))


def cobbles():
    ys = [-HALF + i * 0.5 for i in range(49)]
    xs = [-1.95, -1.2, -0.4, 0.4, 1.2, 1.95]
    sheet([[(x, y, deck(y)) for x in xs] for y in ys], 'stone', colour=shade(0.92), uv=2.2)


def slope(y):
    return math.degrees(math.atan(-2 * 1.05 * y / HALF ** 2))


def arch_stones():
    for c, a, rise in ARCHES:
        n = int(math.pi * (a + rise) / 2 / 0.42) | 1
        for side in (-1, 1):
            for i in range(n):
                t = math.pi * (i + 0.5) / n
                y, z = c + (a + 0.14) * math.cos(t), SPRING + (rise + 0.14) * math.sin(t)
                angle = math.degrees(math.atan2(math.sin(t) / (rise + 0.14), math.cos(t) / (a + 0.14)))
                length = math.pi * (a + rise + 0.28) / 2 / n
                block((0.2, 0.44 if i == n // 2 else 0.34 + rng.uniform(-0.03, 0.04), length * 0.93),
                      (side * (FACE + 0.02 + rng.uniform(0, 0.03)), y, z), 'block', rot=(angle, 0, 0), bevel=0.035,
                      colour=vary(1.08, 0.2))


def cutwaters():
    for y in (-3.55, 3.55):
        for side in (-1, 1):
            for z0, z1, reach, w, k in [(BED, 0.95, 1.05, 0.62, 0.8), (0.95, 1.4, 1.05, 0.66, 1.0)]:
                bm = bmesh.new()
                tip = z0 < 0
                base = [(FACE - 0.1, -w, z0), (FACE + reach, 0, z0), (FACE - 0.1, w, z0)]
                top = [(x, yy, z1) for x, yy, _ in base] if tip else [(FACE - 0.1, -w * 0.7, z1), (FACE + 0.1, 0, z1),
                                                                      (FACE - 0.1, w * 0.7, z1)]
                v = [bm.verts.new((side * x, y + yy, z)) for x, yy, z in base + top]
                for f in [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 5)]:
                    bm.faces.new([v[i] for i in (f if side > 0 else f[::-1])])
                mesh_object(bm, 'ashlar' if tip else 'block', colour=shade(k), uv=2.0)


def courses():
    """The band under the parapet, and the parapet itself: three courses of uneven stones."""
    for side in (-1, 1):
        y = -HALF
        while y < HALF - 0.05:
            length = min(rng.uniform(0.9, 1.4), HALF - y)
            mid = y + length / 2
            block((0.22, length * 0.98, 0.2), (side * (FACE + 0.03), mid, deck(mid) - 0.12), 'block',
                  rot=(slope(mid), 0, 0), bevel=0.04, colour=vary(1.0, 0.2))
            y += length
        for level, (z, height, width) in enumerate([(0.2, 0.42, 0.4), (0.575, 0.34, 0.36), (0.83, 0.17, 0.5)]):
            y = -HALF + 0.3
            while y < HALF - 0.35:
                length = min(rng.uniform(0.55, 1.0) * (1.3 if level == 2 else 1), HALF - 0.3 - y)
                mid = y + length / 2
                y += length
                broken = side == 1 and 1.4 < mid < 4.8
                if broken and level:
                    continue
                tilt = (rng.uniform(-13, 13), rng.uniform(-14, 14)) if broken else (0, rng.uniform(-1.5, 1.5))
                h = height * (rng.uniform(0.3, 1.1) if broken else rng.uniform(0.92, 1.05))
                x = side * (1.93 + rng.uniform(-0.012, 0.02) + (0.01 if level == 2 else 0))
                block((width, length * 0.975, h), (x, mid, deck(mid) + z - (height - h) / 2), 'block',
                      rot=(slope(mid) + tilt[0], tilt[1], rng.uniform(-1.2, 1.2)), bevel=0.05, rough=0.012,
                      colour=vary(1.08 if level == 2 else 0.98, 0.25))
        for end in (-HALF + 0.05, HALF - 0.05):
            x = side * 2.0
            block((0.56, 0.6, 1.55), (x, end, deck(end) + 0.5), 'block', bevel=0.07, rough=0.012, cuts=2)
            block((0.68, 0.72, 0.18), (x, end, deck(end) + 1.34), 'block', bevel=0.06, rough=0.012)
            block((0.4, 0.42, 0.2), (x, end, deck(end) + 1.52), 'block', taper=(0.35, 0.35), bevel=0.04)
            col_circle(x, end, 0.36, deck(end) + 1.55)
    # What fell from the broken stretch, lying along the outer edge and in the river.
    for y, s in [(2.4, 0.3), (3.0, 0.22), (3.7, 0.34), (4.1, 0.2)]:
        rock((s * 0.8, s * 1.2, s * 0.7), (1.98 + rng.uniform(0, 0.12), y, deck(y) + 0.45), 'block')
    for x, y, s in [(3.0, 2.1, 0.8), (3.4, 2.7, 0.5)]:
        rock((s, s, s * 0.7), (x, y, -0.05), 'block', detail=2)


def collisions():
    for side in (-1, 1):
        for i in range(12):
            y0 = -HALF + i * 2
            low, high = sorted((deck(y0), deck(y0 + 2)))
            broken = side == 1 and y0 == 2
            col_box(side * 1.93, y0 + 1, 0.46, 2.0, (high + 0.55) if broken else low + 0.95)


reset(61)
body()
cobbles()
arch_stones()
cutwaters()
courses()
collisions()
for name, x, y, z, turn, s in [('Prop_Vine1', -2.3, -3.6, 2.3, -90, 1.1), ('Prop_Vine2', 2.3, -8.9, 2.1, 90, 1.0),
                               ('Prop_Vine4', -2.3, 7.9, 2.4, -90, 0.9), ('Prop_Vine2', 2.3, 4.0, 2.4, 90, 0.9)]:
    vine(name, (x, y, z), turn, s)
export('bridge', moss=0.7, damp=1.3)
