"""Village furniture: well, signpost, lookout bench, market stall, fence, dry-stone wall and cart.

    python scripts/assets/blender/small.py [name ...]        (needs bpy and textures.py)
"""
import math
import sys

from kit import woodpile  # noqa: F401  (kit loads bpy before mathutils)
from lib import (beam, block, col_box, col_circle, export, lathe, put, reset, rng, rock, rod, shade, sheet, vary,
                 vine)


def well():
    reset(101)
    lathe([(0.9, -1.0), (0.9, 0.05), (0.62, 0.05), (0.62, -0.2), (0, -0.2)], 14, (0, 0, 0), 'ashlar',
          colour=shade(0.7), smooth=False)
    for level in range(3):
        n = 11
        for i in range(n):
            a = math.tau * (i + level * 0.5 + rng.uniform(-0.1, 0.1)) / n
            block((0.27, math.tau * 0.78 / n * 0.96, 0.25), (math.cos(a) * 0.77, math.sin(a) * 0.77,
                  0.12 + level * 0.25), 'block', rot=(0, 0, math.degrees(a)), bevel=0.05, rough=0.015,
                  colour=vary(1.0, 0.3))
    for i in range(10):
        a = math.tau * (i + 0.3) / 10
        block((0.37, math.tau * 0.79 / 10 * 0.95, 0.12), (math.cos(a) * 0.78, math.sin(a) * 0.78, 0.81), 'block',
              rot=(0, 0, math.degrees(a)), bevel=0.04, rough=0.012, colour=vary(1.15, 0.2))
    lathe([(0.66, 0.34), (0, 0.34)], 14, (0, 0, 0), 'paint', colour=(0.008, 0.014, 0.016))
    for x in (-0.82, 0.82):
        beam((x, 0, 0.1), (x * 1.02, 0, 2.35), 0.15, 0.15)
        beam((x, 0, 1.75), (x * 0.55, 0, 2.2), 0.09, 0.09)
    beam((-1.05, 0, 2.2), (1.05, 0, 2.2), 0.13, 0.15)
    rod((-0.95, 0, 1.5), (0.95, 0, 1.5), 0.07, 'wood', 8)
    for k in range(6):
        rod((-0.2 + k * 0.035, 0, 1.5), (-0.17 + k * 0.035, 0, 1.5), 0.092, 'paint', 8, colour=(0.2, 0.15, 0.08))
    rod((0.95, 0, 1.5), (1.05, 0, 1.5), 0.02, 'iron', 4)
    rod((1.05, 0, 1.5), (1.05, -0.2, 1.3), 0.02, 'iron', 4)
    rod((1.05, -0.2, 1.3), (1.22, -0.2, 1.3), 0.025, 'wood', 6)
    rod((0, 0, 1.45), (0, -0.02, 1.2), 0.012, 'paint', 4, colour=(0.2, 0.15, 0.08))
    put('Bucket_Wooden_1', (0, -0.02, 0.9), 15, ratio=0.6)
    for side in (-1, 1):
        for row in range(3):
            x = -1.12
            while x < 1.1:
                w = min(rng.uniform(0.24, 0.36), 1.12 - x)
                t0, t1 = row / 3, (row + 1.22) / 3
                beam((x + w / 2, side * 0.72 * t0, 2.82 - 0.55 * t0 + rng.uniform(0, 0.02)),
                     (x + w / 2, side * 0.72 * t1, 2.82 - 0.55 * t1), w * 0.95, 0.04,
                     'roof_moss' if rng.random() < 0.3 else 'roof', vary(1.0, 0.3), bevel=0.01)
                x += w
        for x in (-0.95, 0.95):
            beam((x, 0, 2.77), (x, side * 0.7, 2.23), 0.07, 0.08)
    beam((-1.18, 0, 2.86), (1.18, 0, 2.86), 0.11, 0.09)
    for x in (-0.95, 0.95):
        beam((x, 0, 2.2), (x, 0, 2.8), 0.09, 0.09)
    for x, y, s in [(0.95, -0.45, 0.3), (-0.9, 0.55, 0.38), (-0.5, -0.9, 0.22), (0.4, 0.95, 0.26)]:
        rock((s, s, s * 0.6), (x, y, s * 0.12), 'block', detail=2, smooth=True)
    vine('Prop_Vine1', (-0.45, -0.95, 0.85), 0, 0.42)
    col_circle(0, 0, 0.95, 0.9)
    for x in (-0.83, 0.83):
        col_circle(x, 0, 0.1, 2.3)
    export('well', texture=512)


def arm(x0, x1, y, z, tilt):
    """A blank board with a pointed end, running from the post towards x1."""
    way = 1 if x1 > x0 else -1
    pts = [(x0, z - 0.13), (x1 - way * 0.22, z - 0.13 + tilt), (x1, z + tilt), (x1 - way * 0.22, z + 0.13 + tilt),
           (x0, z + 0.13)]
    import bmesh
    from lib import mesh_object
    bm = bmesh.new()
    front = [bm.verts.new((px, y - 0.03, pz)) for px, pz in pts]
    back = [bm.verts.new((px, y + 0.03, pz)) for px, pz in pts]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    for i in range(5):
        j = (i + 1) % 5
        bm.faces.new((front[j], front[i], back[i], back[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh_object(bm, 'wood', colour=shade(1.2))
    for dx in (0.06, 0.16):
        rod((x0 + way * dx, y - 0.045, z), (x0 + way * dx, y - 0.02, z), 0.016, 'iron', 6)


def signpost():
    reset(103)
    beam((0, 0, -0.6), (0.06, 0, 2.55), 0.17, 0.17, rough=0.015)
    block((0.19, 0.19, 0.16), (0.063, 0, 2.62), 'wood', taper=(0.2, 0.2), bevel=0.02)
    arm(-0.06, 1.05, -0.11, 2.22, 0.05)
    arm(0.14, -0.95, -0.11, 1.88, -0.04)
    beam((0.04, 0, 1.3), (0.3, 0, 1.75), 0.06, 0.07)
    for x, y, s in [(-0.22, -0.1, 0.34), (0.2, 0.08, 0.42), (0.05, -0.27, 0.22), (-0.12, 0.25, 0.26)]:
        rock((s, s, s * 0.65), (x, y, s * 0.14), 'block', detail=2, smooth=True)
    col_circle(0.02, 0, 0.22, 2.6)
    export('signpost', texture=512)


def bench_lookout():
    reset(107)
    for x in (-0.82, 0.82):
        block((0.34, 0.5, 0.75), (x, 0, 0.02), 'block', bevel=0.07, rough=0.025, cuts=3, rot=(0, 0, rng.uniform(-6, 6)))
    for y, w in [(-0.14, 0.25), (0.13, 0.24)]:
        block((2.25, w, 0.1), (rng.uniform(-0.03, 0.03), y, 0.45), 'wood', bevel=0.025, rough=0.012, cuts=4,
              colour=vary(1.15, 0.2))
    for x in (-0.85, 0.85):
        beam((x, 0.26, 0.2), (x, 0.38, 1.02), 0.1, 0.09)
    block((2.15, 0.07, 0.2), (0, 0.33, 0.83), 'wood', rot=(-8, 0.7, 0), bevel=0.022, rough=0.01, cuts=4,
          colour=vary(1.15, 0.2))
    for x, s in [(-1.15, 0.36), (1.08, 0.28), (0.2, 0.18)]:
        rock((s, s * 0.8, s * 0.6), (x, 0.22, s * 0.14), 'block', detail=2, smooth=True)
    col_box(0, 0.06, 2.25, 0.65, 0.55)
    export('bench_lookout', texture=512)


def produce(x, y, z, kind):
    """A heap of one kind of food."""
    if kind == 'bread':
        for i in range(5):
            lathe([(0, 0), (0.09, 0.0), (0.11, 0.035), (0.075, 0.085), (0, 0.095)], 8,
                  (x + (i % 3 - 1) * 0.17, y + (i // 3) * 0.18 - 0.08, z), 'paint', (0, 0, rng.uniform(0, 90)),
                  colour=(0.3 + rng.uniform(-0.05, 0.05), 0.14, 0.045), rough=0.008)
        return
    if kind == 'cheese':
        for i, (dx, dz) in enumerate([(-0.13, 0), (0.14, 0), (-0.11, 0.1)]):
            lathe([(0, 0), (0.13, 0), (0.145, 0.045), (0.13, 0.095), (0, 0.095)], 10, (x + dx, y, z + dz), 'paint',
                  colour=(0.55, 0.36, 0.09))
        return
    colour = {'apple': (0.25, 0.035, 0.02), 'cabbage': (0.13, 0.2, 0.07), 'turnip': (0.42, 0.3, 0.27)}[kind]
    size = {'apple': 0.095, 'cabbage': 0.19, 'turnip': 0.12}[kind]
    w, d = 0.56, 0.42
    for u in (-d / 2, d / 2):
        block((w, 0.035, 0.14), (x, y + u, z + 0.07), 'wood', bevel=0.008)
    for u in (-w / 2, w / 2):
        block((0.035, d, 0.14), (x + u, y, z + 0.07), 'wood', bevel=0.008)
    step = size * 0.95
    nx, ny = int((w - 0.05) / step), int((d - 0.04) / step)
    for level in range(2):
        for i in range(nx - level):
            for j in range(ny - level):
                k = rng.uniform(0.8, 1.2)
                rock((size, size, size), (x + (i - (nx - level - 1) / 2) * step + rng.uniform(-0.012, 0.012),
                     y + (j - (ny - level - 1) / 2) * step, z + 0.09 + level * size * 0.65), 'paint', rough=0.08,
                     colour=(colour[0] * k, colour[1] * k, colour[2] * k), smooth=True)


def stall():
    reset(109)
    for x in (-1.15, 1.15):
        beam((x, -0.55, -0.4), (x * 1.01, -0.56, 1.98), 0.11, 0.11)
        beam((x, 0.55, -0.4), (x, 0.55, 2.42), 0.11, 0.11)
        beam((x, -0.62, 1.95), (x, 0.62, 2.41), 0.08, 0.08)
        beam((x, -0.55, 0.3), (x, 0.55, 0.3), 0.07, 0.08)
    beam((-1.24, -0.56, 1.96), (1.24, -0.56, 1.96), 0.08, 0.09)
    beam((-1.24, 0.55, 2.4), (1.24, 0.55, 2.4), 0.08, 0.09)
    # Counter and apron.
    for i in range(4):
        block((2.42, 0.22, 0.06), (rng.uniform(-0.02, 0.02), -0.5 + i * 0.23, 0.88), 'wood', bevel=0.012,
              rough=0.006, cuts=3, colour=vary(1.15, 0.25))
    x = -1.13
    while x < 1.1:
        w = min(0.21, 1.13 - x)
        block((w * 0.95, 0.035, 0.66 + rng.uniform(-0.05, 0.02)), (x + w / 2, -0.57, 0.52), 'wood', bevel=0.008,
              rot=(0, rng.uniform(-1.5, 1.5), 0), colour=vary(0.95, 0.3))
        x += w
    block((2.3, 0.9, 0.05), (0, 0, 0.3), 'wood', bevel=0.012)
    # Awning: sagging striped cloth with a ragged valance.
    n, m = 12, 6
    def cloth(u, v):
        x = -1.32 + 2.64 * u
        y = -0.86 + 1.5 * v
        z = 2.12 + 0.48 * v - 0.11 * math.sin(math.pi * v) * (0.4 + abs(math.sin(math.pi * u * 2)))
        return (x, y, z + 0.015 * math.sin(u * 37) * math.sin(v * 9))
    reds = [(0.2, 0.028, 0.022), (0.27, 0.19, 0.12)]
    for i in range(n):
        colour = reds[1 if i % 4 in (2,) else 0]
        u0, u1 = i / n, (i + 1) / n
        rows = [[cloth(u0, j / m), cloth(u1, j / m)] for j in range(m + 1)]
        sheet(rows, 'paint', colour=colour, smooth=True, thick=0.012)
        drop = 0.2 + rng.uniform(-0.03, 0.05)
        a, b, c = cloth(u0, 0), cloth((u0 + u1) / 2, 0), cloth(u1, 0)
        sheet([[(a[0], a[1], a[2] - drop * 0.6), (b[0], b[1], b[2] - drop), (c[0], c[1], c[2] - drop * 0.6)], [a, b, c]],
              'paint', colour=tuple(k * 0.85 for k in colour), thick=0.012)
    produce(-0.82, -0.28, 0.91, 'apple')
    produce(-0.17, -0.3, 0.91, 'cabbage')
    produce(0.45, -0.25, 0.91, 'bread')
    produce(0.95, -0.2, 0.91, 'cheese')
    produce(-0.7, 0.18, 0.91, 'turnip')
    for x in (-0.6, -0.5, 0.55, 0.66, 0.75):
        rod((x, 0.2, 2.2), (x, 0.2, 1.9), 0.008, 'paint', 4, colour=(0.2, 0.15, 0.08))
        lathe([(0, 1.62), (0.045, 1.7), (0.035, 1.86), (0, 1.9)], 6, (x, 0.2, 0), 'paint', colour=(0.22, 0.07, 0.04))
    beam((-1.15, 0.2, 2.22), (1.15, 0.2, 2.22), 0.05, 0.05)
    put('Barrel', (1.55, -0.15, 0), 30, (0.85, 0.85, 0.85), ratio=0.35)
    put('Bag', (-1.5, -0.3, 0), 60, (0.9, 0.9, 0.9), ratio=0.4)
    col_box(0, -0.02, 2.5, 1.25, 1.0)
    col_circle(1.55, -0.15, 0.31, 0.8)
    col_circle(-1.5, -0.3, 0.3, 0.7)
    export('stall', texture=512, damp=0.6)


def fence():
    reset(113)
    for x, h in [(-1.0, 1.08), (0.0, 0.96)]:
        beam((x, 0, -0.5), (x + rng.uniform(-0.04, 0.04), rng.uniform(-0.03, 0.03), h), 0.13, 0.12, rough=0.018,
             colour=vary(1.1, 0.2))
    for z, y in [(0.42, -0.085), (0.76, -0.085)]:
        a = (-1.0, y, z + rng.uniform(-0.04, 0.04))
        mid = (0.0, y, z - 0.02 + rng.uniform(-0.04, 0.03))
        beam(a, mid, 0.05, 0.11, colour=vary(1.2, 0.25), rough=0.012)
        beam(mid, (1.0, y, a[2]), 0.05, 0.11, colour=vary(1.2, 0.25), rough=0.012)
    col_box(0, -0.03, 2.0, 0.18, 1.0)
    export('fence', texture=512)


def wall_low():
    reset(127)
    z = -0.35
    for level, (height, depth) in enumerate([(0.42, 0.58), (0.3, 0.52), (0.27, 0.46), (0.22, 0.42)]):
        x = -1.5
        while x < 1.45:
            w = min(rng.uniform(0.28, 0.66), 1.5 - x)
            if 1.5 - x - w < 0.2:
                w = 1.5 - x
            h = height * rng.uniform(0.85, 1.15)
            rock((w * 1.04, depth * rng.uniform(0.85, 1.08), h * 1.08), (x + w / 2, rng.uniform(-0.03, 0.03),
                 z + h / 2), 'block', detail=2 if level else 1, rough=0.12, colour=vary(1.0, 0.35))
            x += w
        z += height * 0.93
    for _ in range(5):
        s = rng.uniform(0.14, 0.24)
        rock((s, s, s * 0.6), (rng.uniform(-1.3, 1.3), rng.choice([-0.36, 0.34]), s * 0.14), 'block')
    col_box(0, 0, 3.0, 0.56, 0.85)
    export('wall_low', texture=512)


def cart():
    reset(131)
    put('Prop_Wagon', (0, 1.14, 0), 180, ratio=1.0)
    put('Bag', (-0.22, 0.95, 0.62), 20, (0.8, 0.8, 0.8), ratio=0.6)
    put('Bag', (0.2, 0.6, 0.62), 110, (0.7, 0.7, 0.75), ratio=0.6, tilt=(16, 0))
    put('Barrel', (0.22, 1.35, 0.62), 0, (0.7, 0.7, 0.7), ratio=0.6)
    block((0.5, 0.4, 0.32), (-0.25, 1.4, 0.8), 'block', bevel=0.04, rough=0.02, cuts=2, rot=(0, 0, 12))
    col_box(0, 0.85, 1.9, 2.1, 1.25)
    col_box(0, -1.1, 1.2, 1.9, 0.8)
    export('cart', texture=512, damp=0.5)


BUILDERS = {f.__name__: f for f in (well, signpost, bench_lookout, stall, fence, wall_low, cart)}
for which in (sys.argv[1:] or BUILDERS):
    BUILDERS[which]()
