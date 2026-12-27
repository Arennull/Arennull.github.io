"""The ruined cloister on the hilltop, its beacon, the standing stones and the lost keystone.

    python scripts/assets/blender/ruins.py [ruins beacon stones keystone]     (needs bpy and textures.py)
"""
import math
import sys

import bpy  # noqa: F401  (must load before bmesh)
import bmesh
from mathutils import Matrix, Vector, noise

from lib import (beam, block, box_uv, col_box, col_circle, export, lathe, link, mat, mesh_object, panel_uv, reset, rng,
                 rock, rod, set_colour, shade, vary, vine)

RING = 10.6
COUNT = 16
FIRST = -76.0
STEP = 332.0 / (COUNT - 1)
# Height of the shaft left standing; FULL ones carry a capital and may carry arches.
FULL = 3.95
SHAFTS = [FULL, FULL, FULL, 2.3, 0.9, FULL, 3.1, FULL, FULL, 0.6, FULL, FULL, FULL, 1.5, 3.4, FULL]
ARCHES = {0: (0, 1), 1: (0, 1), 5: (0.42, 0), 7: (0.3, 0), 8: (0.34, 0), 10: (0, 1), 11: (0, 1)}
SPRING = 4.68


def spot(k):
    a = math.radians(FIRST + STEP * k)
    return Vector((math.cos(a) * RING, math.sin(a) * RING, 0))


def jagged(ob, top, amount):
    """Breaks the upper face of a drum."""
    seed = Vector((rng.random() * 9, rng.random() * 9, rng.random() * 9))
    for v in ob.data.vertices:
        if v.co.z > top - 0.05:
            v.co.z += amount * noise.noise(v.co * 2.3 + seed) * 1.6 - amount * 0.3


def column(k, height):
    p = spot(k)
    turn = FIRST + STEP * k
    block((1.06, 1.06, 0.5), (p.x, p.y, 0.08), 'block', rot=(0, 0, turn), bevel=0.07, rough=0.012)
    lathe([(0.56, 0.3), (0.58, 0.4), (0.47, 0.52), (0.0, 0.52)], 12, (p.x, p.y, 0), 'block')
    full = height >= FULL
    z = 0.5
    top = (FULL if full else height) + 0.2
    while z < top - 0.12:
        h = min(rng.uniform(0.7, 1.05), top - z)
        if top - z - h < 0.25:
            h = top - z
        r = 0.43 - 0.05 * z / 5
        ob = lathe([(0, z + 0.008), (r - 0.04, z + 0.008), (r, z + 0.05), (r, z + h - 0.05), (r - 0.04, z + h - 0.008),
                    (0, z + h - 0.008)], 12, (p.x + rng.uniform(-0.025, 0.025), p.y + rng.uniform(-0.025, 0.025), 0),
                   'block', rot=(0, 0, rng.uniform(0, 30)), rough=0.022, smooth=True, colour=vary(1.05, 0.25))
        z += h
    if full:
        lathe([(0, z - 0.04), (0.39, z - 0.04), (0.4, z + 0.08), (0.56, z + 0.3), (0.0, z + 0.3)], 12, (p.x, p.y, 0), 'block', rough=0.015)
        block((1.1, 1.1, 0.26), (p.x, p.y, z + 0.42), 'block', rot=(0, 0, turn), bevel=0.06, rough=0.015)
        z += 0.55
    else:
        jagged(ob, z - 0.03, 0.3)
    col_circle(p.x, p.y, 0.53, z)


def wedge(size, centre, radial, normal, colour=None):
    """A voussoir: size is (across the ring, through the wall, along the curve)."""
    ob = block(size, (0, 0, 0), 'block', bevel=0.045, rough=0.014, cuts=1, colour=colour or vary(1.05, 0.25))
    tangent = radial.cross(normal)
    frame = Matrix((radial, normal, tangent)).transposed().to_4x4()
    frame.translation = centre
    ob.data.transform(frame)


def arch(k, left, right):
    """An arch between columns k and k+1. `left` and `right` say how much of each half survives."""
    # A broken arch only springs from a capital that is still standing.
    other = (k + 1) % COUNT
    left = left if SHAFTS[k] >= FULL else 0
    right = right if SHAFTS[other] >= FULL else 0
    a, b = spot(k), spot(other)
    mid = (a + b) / 2 + Vector((0, 0, SPRING))
    along = (b - a).normalized()
    normal = along.cross(Vector((0, 0, 1))).normalized()
    radius = (b - a).length / 2 - 0.02
    n = 13
    whole = right == 1
    for i in range(n):
        t = math.pi * (i + 0.5) / n
        from_a, from_b = (math.pi - t) / math.pi * 2, t / math.pi * 2
        if not whole and not (from_a <= left * 2 or from_b <= right * 2):
            continue
        radial = along * math.cos(t) + Vector((0, 0, math.sin(t)))
        sag = 0.09 * math.sin(t) ** 3 if whole else 0
        key = whole and i == n // 2
        wedge((0.58 if key else 0.46, 0.68, math.pi * radius / n * 0.965),
              mid + radial * radius - Vector((0, 0, sag + (0.07 if key else rng.uniform(0, 0.02)))), radial, normal)
    if whole:
        # What is left of the wall that rode on the arches.
        for end, sign in ((a, 1), (b, -1)):
            for level in range(rng.choice([3, 4])):
                size = 0.95 - level * 0.17
                c = end + along * sign * (size / 2 - 0.35) + Vector((0, 0, SPRING + 0.2 + level * 0.36))
                block((size, 0.6, 0.34), c, 'block', rot=(0, 0, math.degrees(math.atan2(along.y, along.x))),
                      bevel=0.05, rough=0.015)


def paving():
    """Worn flagstones in rings, with grass showing through."""
    inner = 0.0
    while inner < 11.6:
        outer = inner + rng.uniform(0.95, 1.25)
        mean = (inner + outer) / 2
        n = max(3, int(2 * math.pi * mean / 1.35))
        start = rng.random()
        cuts = [start + (i + rng.uniform(-0.22, 0.22)) / n for i in range(n)]
        cuts.append(cuts[0] + 1)
        for u0, u1 in zip(cuts, cuts[1:]):
            gone = 0.05 + max(0.0, noise.noise(Vector((math.cos(u0 * 6.283) * mean * 0.3,
                                                       math.sin(u0 * 6.283) * mean * 0.3, 2)))) * 0.7
            if rng.random() < gone and mean > 1:
                continue
            g = 0.05
            corners = []
            steps = 2 if mean < 3 else 1
            for r, us in ((inner + g, (u0, u1)), (outer - g, (u1, u0))):
                for i in range(steps + 1):
                    u = us[0] + (us[1] - us[0]) * i / steps
                    u += (g / max(r, 0.4) / 6.283) * (1 if (us[1] > us[0]) == (i == 0) else -1 if i == steps else 0)
                    rr = max(0.02, r + rng.uniform(-0.07, 0.07))
                    corners.append(Vector((math.cos(u * 6.283) * rr, math.sin(u * 6.283) * rr, 0)))
            z = 0.028 + rng.uniform(-0.012, 0.018)
            bm = bmesh.new()
            top = [bm.verts.new(c + Vector((0, 0, z + rng.uniform(-0.006, 0.006)))) for c in corners]
            low = [bm.verts.new(c * 1.0 + Vector((0, 0, -0.1))) for c in corners]
            bm.faces.new(top)
            for i in range(len(top)):
                j = (i + 1) % len(top)
                bm.faces.new((top[i], low[i], low[j], top[j]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            tone = 0.62 if 3.6 < mean < 4.7 else 0.9
            mesh_object(bm, 'block', uv=2.6, colour=vary(tone, 0.3))
        inner = outer


def low_wall():
    """Stretches of the outer wall of the cloister."""
    for a0, a1, high in [(-60, -20, 1.5), (8, 52, 0.9), (122, 165, 1.9), (188, 215, 0.8), (228, 250, 1.3)]:
        r = 12.35
        a = a0
        while a < a1:
            step = math.degrees(rng.uniform(0.7, 1.15) / r)
            m = math.radians(a + step / 2)
            edge = min(1.0, min(a - a0, a1 - a) / 9 + 0.25)
            h = max(0.3, high * edge * rng.uniform(0.7, 1.15))
            z = -0.35
            while z < h:
                course = min(rng.uniform(0.34, 0.48), max(0.24, h - z))
                block((0.62 + rng.uniform(-0.06, 0.05), math.radians(step) * r * 0.97, course * 0.95),
                      (math.cos(m) * r, math.sin(m) * r, z + course / 2), 'block',
                      rot=(0, 0, math.degrees(m) + rng.uniform(-3, 3)), bevel=0.05, rough=0.016, colour=vary(0.95, 0.3))
                z += course
            a += step
        pieces = max(1, int((a1 - a0) / 11))
        for i in range(pieces):
            m = a0 + (a1 - a0) * (i + 0.5) / pieces
            length = math.radians((a1 - a0) / pieces) * r
            col_box(math.cos(math.radians(m)) * r, math.sin(math.radians(m)) * r, 0.65, length, high, m)


def drum(x, y, turn, length=0.85, r=0.41, sink=0.06):
    ob = lathe([(0, -length / 2), (r - 0.05, -length / 2), (r, -length / 2 + 0.06), (r, length / 2 - 0.06),
                (r - 0.05, length / 2), (0, length / 2)], 12, (0, 0, 0), 'block', rough=0.025, colour=vary(1.0, 0.25))
    ob.data.transform(Matrix.LocRotScale(Vector((x, y, r - sink)),
                                         Matrix.Rotation(math.radians(turn), 3, 'Z')
                                         @ Matrix.Rotation(math.radians(90), 3, 'Y'), None))
    col_box(x, y, length, 2 * r, 2 * r - sink, turn)


def fallen():
    for k, out, turn in [(4, -1.0, 25), (4, -0.9, 80), (3, 1.5, -10), (9, -0.8, 140), (9, 1.4, 60), (13, -0.95, 200),
                         (13, 1.6, 170), (6, 1.5, 95)]:
        p = spot(k + rng.uniform(-0.45, 0.45))
        d = p.normalized()
        at = d * (RING + out)
        drum(at.x, at.y, turn, rng.uniform(0.7, 1.0))
    for k in (4.5, 9.3, 13.5, 6.4, 3.4, 14.2, 8.5):
        for _ in range(5):
            p = spot(k + rng.uniform(-0.3, 0.3))
            d = p.normalized()
            at = d * (RING + rng.uniform(-0.9, 1.3))
            s = rng.uniform(0.18, 0.55)
            rock((s * 1.4, s, s * 0.8), (at.x, at.y, s * 0.2), 'block',
                 rot=(rng.uniform(-20, 20), rng.uniform(-20, 20), rng.uniform(0, 360)))


def steps():
    for i, (y, z, w) in enumerate([(-11.95, 0.07, 4.6), (-12.65, -0.11, 5.2), (-13.35, -0.29, 5.8)]):
        x = -w / 2
        while x < w / 2 - 0.1:
            length = min(rng.uniform(0.9, 1.7), w / 2 - x)
            block((length * 0.97, 0.76, 0.5), (x + length / 2, y + rng.uniform(-0.04, 0.04), z - 0.25), 'block',
                  bevel=0.06, rough=0.018, cuts=1, rot=(0, 0, rng.uniform(-1.5, 1.5)), colour=vary(0.95, 0.25))
            x += length


def ruins():
    reset(71)
    paving()
    for k, height in enumerate(SHAFTS):
        column(k, height)
    for k, (left, right) in ARCHES.items():
        arch(k, left, right)
    # The broken gate over the way in: two stubs that no longer meet.
    arch(COUNT - 1, 0.4, 0.24)
    low_wall()
    fallen()
    steps()
    for name, k, z, s in [('Prop_Vine1', 1, 4.9, 1.5), ('Prop_Vine2', 7, 4.6, 1.4), ('Prop_Vine4', 11, 5.2, 1.5),
                          ('Prop_Vine1', 14, 3.7, 1.2), ('Prop_Vine2', 0, 3.6, 1.1)]:
        p = spot(k)
        d = p.normalized()
        at = p - d * 0.46
        vine(name, (at.x, at.y, z), FIRST + STEP * k - 90, s)
    export('ruins', damp=0.6, moss=1.1)


# How much the shaft grows, so that the fire is seen from the whole valley.
RISE = 5.2


def beacon():
    reset(83)
    block((3.2, 3.2, 1.3), (0, 0, -0.35), 'block', bevel=0.09, rough=0.015, cuts=3, colour=shade(0.85))
    block((2.5, 2.5, 0.36), (0, 0, 0.46), 'block', bevel=0.08, rough=0.012, cuts=3)
    # Plinth built round the empty socket (0.44 m square, centred at z = 1.25).
    front, niche, depth = -0.85, 0.22, 0.26
    block((1.7, 1.7 - depth, 1.26), (0, depth / 2, 1.27), 'block', bevel=0.03)
    side = 0.85 - niche
    for x in (-1, 1):
        block((side, depth, 1.26), (x * (niche + side / 2), front + depth / 2, 1.27), 'block', bevel=0.02)
    block((2 * niche, depth, 1.03 - 0.64), (0, front + depth / 2, (0.64 + 1.03) / 2), 'block', bevel=0.015)
    block((2 * niche, depth, 1.9 - 1.47), (0, front + depth / 2, (1.47 + 1.9) / 2), 'block', bevel=0.015)
    block((2 * niche, 0.02, 2 * niche), (0, front + depth, 1.25), 'block', bevel=0, colour=shade(0.3))
    for x in (-1, 1):
        block((0.07, 0.06, 0.58), (x * 0.265, front - 0.015, 1.25), 'block', bevel=0.02, colour=shade(1.2))
    for z in (0.975, 1.525):
        block((0.6, 0.06, 0.07), (0, front - 0.015, z), 'block', bevel=0.02, colour=shade(1.2))
    block((1.98, 1.98, 0.22), (0, 0, 1.99), 'block', bevel=0.09, rough=0.008, cuts=2, colour=shade(1.1))

    # Shaft: the front stays plumb for the runes, the other sides draw in.
    z, top, k = 2.1, 7.25 + RISE, 0
    width = lambda h: 1.32 - 0.4 * (h - 2.1) / (top - 2.1)
    face = -0.56
    while z < top - 0.05:
        h = min(0.64, top - z)
        w = width(z)
        block((w, w * 0.95, h - 0.012), (0, face + w * 0.95 / 2, z + h / 2), 'block', bevel=0.03,
              taper=(width(z + h) / w, 1), colour=vary(0.98, 0.2))
        z += h
        k += 1
    for x in (-1, 1):
        beam((x * (width(2.1) / 2), face, 2.1), (x * (width(top) / 2), face, top), 0.17, 0.2, 'block', vary(0.82))
        beam((x * (width(2.1) / 2), face + 1.2, 2.1), (x * (width(top) / 2), face + 0.86, top), 0.17, 0.2, 'block',
             vary(0.82))
    for z0, z1 in [(2.42 + 2.1 * i, 4.12 + 2.1 * i) for i in range(5)]:
        w0, w1 = width(z0) - 0.42, width(z1) - 0.42
        bm = bmesh.new()
        v = [bm.verts.new(p) for p in [(-w0 / 2, face - 0.045, z0), (w0 / 2, face - 0.045, z0),
                                       (w1 / 2, face - 0.045, z1), (-w1 / 2, face - 0.045, z1)]]
        bm.faces.new(v)
        mesh_object(bm, 'rune_panel', uv=1.4)
        for za, wa in ((z0 - 0.07, w0), (z1 + 0.07, w1)):
            block((wa + 0.22, 0.12, 0.12), (0, face - 0.03, za), 'block', bevel=0.03, colour=shade(1.15))
        for x in (-1, 1):
            beam((x * (w0 / 2 + 0.055), face - 0.035, z0), (x * (w1 / 2 + 0.055), face - 0.035, z1), 0.1, 0.09,
                 'block', shade(1.15))

    centre = face + 0.45
    block((0.96, 0.96, 0.4), (0, centre, 7.45 + RISE), 'block', taper=(1.55, 1.55), bevel=0.04)
    block((1.62, 1.62, 0.24), (0, centre, 7.76 + RISE), 'block', bevel=0.07, rough=0.012, cuts=2, colour=shade(1.1))
    for x in (-1, 1):
        for y in (-1, 1):
            p = (x * 0.63, centre + y * 0.63)
            block((0.3, 0.3, 0.55), (*p, 8.14 + RISE), 'block', taper=(0.8, 0.8), bevel=0.04)
            block((0.36, 0.36, 0.1), (*p, 8.45 + RISE), 'block', bevel=0.03)
            block((0.27, 0.27, 0.62), (*p, 8.8 + RISE), 'block', taper=(0.08, 0.08), bevel=0.02)
    # Brazier.
    lathe([(0, 7.88), (0.3, 7.88), (0.12, 8.0), (0.1, 8.25), (0.2, 8.3), (0.52, 8.55), (0.6, 8.78), (0.53, 8.78),
           (0.46, 8.6), (0, 8.5)], 12, (0, centre, RISE), 'iron', smooth=True)
    for i in range(8):
        a = i * math.tau / 8
        rod((math.cos(a) * 0.55, centre + math.sin(a) * 0.55, 8.6 + RISE),
            (math.cos(a) * 0.68, centre + math.sin(a) * 0.68, 9.12 + RISE), 0.035, 'iron', 4, end=0.008)
    for _ in range(14):
        a, r = rng.random() * math.tau, rng.random() * 0.36
        rock((0.22, 0.2, 0.16), (math.cos(a) * r, centre + math.sin(a) * r, 8.64 + RISE), 'block', colour=shade(0.22))
    for name, x, y, zz, turn in [('Prop_Vine2', -0.88, 0.3, 2.0, -90), ('Prop_Vine1', 0.4, 0.88, 2.0, 180)]:
        vine(name, (x, y, zz), turn, 0.85)
    col_box(0, 0, 2.5, 2.5, 9.1 + RISE)
    export('beacon', damp=0.6)


def standing_stone(tag, seed, width, outline, lean):
    """`outline` gives (height, half width, x offset) from foot to tip; the face looks to -Y."""
    reset(seed)
    face, back = -0.2, 0.2
    levels = []
    for (z0, w0, x0), (z1, w1, x1) in zip(outline, outline[1:]):
        steps = max(1, round((z1 - z0) / 0.22))
        for i in range(steps):
            t = i / steps
            levels.append((z0 + (z1 - z0) * t, w0 + (w1 - w0) * t, x0 + (x1 - x0) * t))
    levels.append(outline[-1])
    offset = Vector((seed, seed * 2, seed * 3))

    def rough(p, k):
        return noise.noise_vector(p * 2.4 + offset) * k + noise.noise_vector(p * 6 + offset) * k * 0.35

    bm = bmesh.new()
    rings = []
    for z, w, x in levels:
        w *= width
        flat = [(x - w * 0.74, face), (x - w * 0.25, face), (x + w * 0.25, face), (x + w * 0.74, face)]
        ring = []
        for px, py in flat:
            edge = abs(px - x) > w * 0.5
            p = Vector((px, py, z))
            if edge:
                n = rough(p, 0.035)
                p += Vector((n.x, 0, n.z))
            ring.append(bm.verts.new(p))
        round_part = [(w * 1.02, face + 0.09), (w, 0.05), (w * 0.72, back), (w * 0.22, back + 0.05),
                      (-w * 0.3, back + 0.03), (-w * 0.74, back - 0.02), (-w, 0.04), (-w * 1.02, face + 0.09)]
        for px, py in round_part:
            p = Vector((x + px, py, z))
            ring.append(bm.verts.new(p + rough(p, 0.07)))
        rings.append(ring)
    stone, panel = 0, 1
    n = len(rings[0])
    for i, (low, high) in enumerate(zip(rings, rings[1:])):
        for j in range(n):
            f = bm.faces.new((low[j], low[(j + 1) % n], high[(j + 1) % n], high[j]))
            inside = j < 3 and 0.3 < levels[i][0] and levels[i + 1][0] < 1.75
            f.material_index = panel if inside else stone
    bm.faces.new(rings[-1]).material_index = stone
    mesh = bpy.data.meshes.new('stone')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat('block'))
    mesh.materials.append(mat('rune_panel'))
    box_uv(mesh, 1.5)
    panel_uv(mesh, [p for p in mesh.polygons if p.material_index == panel])
    set_colour(mesh, (0.9, 0.9, 0.9))
    ob = link(mesh)
    ob.data.transform(Matrix.Rotation(math.radians(lean), 4, 'Y'))
    for x, y, s in [(-0.45, -0.18, 0.3), (0.42, 0.12, 0.38), (0.2, -0.3, 0.2), (-0.3, 0.3, 0.24)]:
        rock((s, s * 0.8, s * 0.6), (x * width / 0.45, y, s * 0.12), 'block', detail=2, smooth=True)
    col_circle(0, 0.02, 0.46, 2.15)
    export('standing_stone_' + tag, texture=512)


def stones():
    standing_stone('a', 3, 0.44, [(-0.6, 1.0, 0), (0.2, 1.05, 0), (1.2, 0.95, 0.0), (1.8, 0.86, 0.01),
                                  (2.08, 0.6, 0.02), (2.2, 0.2, 0.03)], 5)
    standing_stone('b', 5, 0.4, [(-0.6, 1.1, 0), (0.3, 1.1, 0), (1.4, 0.98, -0.01), (1.85, 0.82, 0.02),
                                 (2.05, 0.45, 0.1), (2.3, 0.07, 0.17)], -7)
    standing_stone('c', 9, 0.52, [(-0.6, 0.95, 0), (0.1, 1.0, 0), (0.9, 1.08, 0.01), (1.75, 0.96, -0.02),
                                  (1.95, 0.8, -0.06), (2.16, 0.25, -0.25)], 3.5)


def keystone():
    reset(97)
    h, low, high, t = 0.35, 0.25, 0.35, 0.2
    bm = bmesh.new()
    front = [(-low / 2, -t / 2, 0), (low / 2, -t / 2, 0), (high / 2, -t / 2, h), (-high / 2, -t / 2, h)]
    v = [bm.verts.new(p) for p in front] + [bm.verts.new((x * 0.92, t / 2, z)) for x, _, z in front]
    for f in [(0, 1, 2, 3), (5, 4, 7, 6), (1, 0, 4, 5), (2, 1, 5, 6), (3, 2, 6, 7), (0, 3, 7, 4)]:
        bm.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.014, segments=2, affect='EDGES', profile=0.6)
    mesh_object(bm, 'block', uv=0.7, colour=shade(1.2, 0.04))
    # The smooth face, inside a raised lip.
    inner = [(-low / 2 + 0.035, 0.035), (low / 2 - 0.035, 0.035), (high / 2 - 0.042, h - 0.035),
             (-high / 2 + 0.042, h - 0.035)]
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, -t / 2 - 0.003, z)) for x, z in inner])
    mesh_object(bm, 'rune_panel', uv=0.7)
    for (x0, z0), (x1, z1) in zip(inner, inner[1:] + inner[:1]):
        beam((x0, -t / 2 - 0.002, z0), (x1, -t / 2 - 0.002, z1), 0.016, 0.014, 'block', shade(1.1, 0.04))
    export('keystone', texture=256, damp=0, moss=0, collide=False)


BUILDERS = {'ruins': ruins, 'beacon': beacon, 'stones': stones, 'keystone': keystone}
for which in (sys.argv[1:] or BUILDERS):
    BUILDERS[which]()
