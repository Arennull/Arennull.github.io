"""The stonecutter's workshop, enterable, with its roof apart so the game can hide it.

    python scripts/assets/blender/workshop.py        (needs bpy and textures.py)
"""
import math

import bpy
import bmesh
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

from kit import chimney_stack, footing, sag, wall, woodpile
from lib import (beam, block, col_box, col_circle, export, lathe, place, put, reset, rng, rock,
                 rod, shade, sheet, vary, vine)

X, Y, H = 4.31, 3.31, 3.72
S = 'UnevenBrick'


def stone(kind=None, shutters=None):
    return (kind, S, shutters)


def shell():
    footing((-X, X, -Y, Y), out=0.16, top=0.06, gap=[(0, -Y, 1.25)])
    hs = H - 0.02
    wall('front', (-X, -2.99, -Y, Y), 0, hs, [stone()])
    wall('front', (-2.99, -0.99, -Y, Y), 0, hs, [stone('wide', 'Open')])
    wall('front', (0.99, 2.99, -Y, Y), 0, hs, [stone('wide', 'Open')])
    wall('front', (2.99, X, -Y, Y), 0, hs, [stone()])
    wall('back', (-X, X, -Y, Y), 0, hs, [stone(), stone('thin', 'Closed'), stone(), stone('thin')])
    wall('left', (-X, X, -Y, Y), 0, hs, [stone(), stone(), stone()])
    wall('right', (-X, X, -Y, Y), 0, hs, [stone(), stone('wide', 'Open'), stone()])
    for x in (-X, X):
        for y in (-Y, Y):
            block((0.46, 0.46, H), (x * 0.985, y * 0.98, H / 2), 'ashlar', bevel=0.06, rough=0.012, cuts=2)
    # Doorway: two posts, a heavy lintel and the panel above it. No leaf.
    for x in (-1.1, 1.1):
        beam((x, -Y + 0.11, 0), (x, -Y + 0.11, 2.75), 0.22, 0.46)
        block((0.36, 0.56, 0.28), (x, -Y + 0.11, 0.1), 'block', rough=0.015)
        beam((x * 0.98, -Y + 0.11, 2.2), (x * 0.55, -Y + 0.11, 2.72), 0.13, 0.3)
    beam((-1.45, -Y + 0.11, 2.86), (1.45, -Y + 0.11, 2.86), 0.52, 0.3)
    put('Wall_Plaster_Straight', (0, -Y, 3.0), 0, (1.0, 1, (H - 3.0) / 3))
    for x in (-0.66, 0, 0.66):
        beam((x, -Y - 0.11, 3.0), (x, -Y - 0.11, H), 0.11, 0.07)
    block((2.5, 0.75, 0.16), (0, -Y - 0.05, -0.065), 'block', bevel=0.04, cuts=2, rough=0.012)
    block((2.1, 0.45, 0.14), (0.1, -Y - 0.6, -0.1), 'block', bevel=0.04, cuts=2, rough=0.02)
    # Wall plates.
    for y in (-Y + 0.12, Y - 0.12):
        beam((-X, y, H), (X, y, H), 0.34, 0.2)
    for x in (-X + 0.12, X - 0.12):
        beam((x, -Y, H), (x, Y, H), 0.34, 0.2)
    # Floor: one sheet of cobbles, a little uneven in tone.
    n, m = 16, 12
    rows = [[(-X + 2 * X * i / n, -Y + 2 * Y * j / m, 0.012) for i in range(n + 1)] for j in range(m + 1)]
    ground = sheet(rows, 'stone', colour=shade(0.74), uv=2.6)
    layer = ground.data.color_attributes['Col']
    for loop, d in zip(ground.data.loops, layer.data):
        co = ground.data.vertices[loop.vertex_index].co
        k = 0.74 * (1 + 0.3 * noise.noise(co * 0.9))
        d.color = (k, k * 0.98, k * 0.94, 1)


def fireplace():
    wx = -4.0
    block((1.0, 2.1, 0.16), (wx + 0.45, 0, 0.08), 'block', bevel=0.04, cuts=2, rough=0.01)
    for y in (-0.82, 0.82):
        z = 0.16
        for h in (0.42, 0.36, 0.44):
            block((0.68 + rng.uniform(-0.03, 0.03), 0.4, h - 0.015), (wx + 0.32, y, z + h / 2), 'block', bevel=0.05,
                  rough=0.012)
            z += h
    beam((wx + 0.36, -1.18, 1.53), (wx + 0.36, 1.18, 1.53), 0.3, 0.76)
    block((0.72, 2.1, H - 1.68 + 0.1), (wx + 0.3, 0, (H + 1.68) / 2), 'ashlar', bevel=0.05, taper=(0.6, 0.62), cuts=3,
          rough=0.01, colour=shade(0.85))
    block((0.06, 1.24, 1.2), (wx + 0.03, 0, 0.77), 'ashlar', bevel=0, colour=shade(0.18))
    for k in range(5):
        y = rng.uniform(-0.3, 0.3)
        rod((wx + 0.12, y - 0.3, 0.24 + k * 0.03), (wx + 0.5, y + 0.25, 0.27 + k * 0.02), 0.06, 'wood', 6,
            colour=shade(0.45))
    for _ in range(14):
        p = (wx + rng.uniform(0.18, 0.55), rng.uniform(-0.4, 0.4), 0.19)
        ember = rock((0.11, 0.11, 0.07), p, 'block', rough=0.3)
        ember.data.materials[0] = bpy.data.materials.get('window_glow') or ember.data.materials[0]
    put('Cauldron', (wx + 0.42, 0.15, 0.42), 0, (0.55, 0.55, 0.55), ratio=0.3)
    rod((wx + 0.42, 0.15, 0.8), (wx + 0.42, 0.15, 1.45), 0.012, 'iron', 4)
    put('Candle_1', (wx + 0.55, -0.85, 1.68), 0, ratio=0.4)
    put('Vase_4', (wx + 0.5, 0.75, 1.68), 0, (0.75, 0.75, 0.75), ratio=0.35)
    # Outside: the breast and the stack.
    chimney_stack(-X - 0.34, 0, -0.95, 8.7, 0.62, 1.9, 'stone', waist=3.5)


def carved_block(at, size, turn=0, done=0.6, tilt=0):
    """A block half way to being something: a rosette emerges from the left of its face."""
    w, d, h = size
    body = block((w, d - 0.08, h), (0, 0.04, 0), 'block', bevel=0.02, cuts=4, rough=0.012, colour=shade(1.12))
    def soft(x):
        x = max(0.0, min(1.0, x * 0.5 + 0.5))
        return x * x * (3 - 2 * x)

    n = 30
    rows, depths = [], []
    for j in range(n + 1):
        v = j / n - 0.5
        row = []
        for i in range(n + 1):
            u = i / n - 0.5
            x, z = u * w * 0.94, v * h * 0.94
            r = math.hypot(x, z) / (min(w, h) * 0.42)
            a = math.atan2(z, x)
            # A frame, a ring, eight petals and a boss, all sunk into the face.
            frame = soft((max(abs(u), abs(v)) - 0.4) / 0.025)
            petal = soft((0.34 + 0.34 * abs(math.cos(a * 4)) ** 0.6 - r) / 0.09)
            ring = soft((0.07 - abs(r - 0.84)) / 0.05)
            boss = soft((0.2 - r) / 0.08)
            raised = max(frame, petal * 0.75, ring * 0.8, boss)
            depth = 0.055 * (1 - raised)
            rough = soft((u - (done - 0.5)) / 0.08)
            depth = depth * (1 - rough) + (0.02 + 0.05 * abs(noise.noise(Vector((x * 6, z * 6, w * 3))))) * rough
            if i in (0, n) or j in (0, n):
                depth = 0.025
            row.append((x, -d / 2 + depth - 0.012, z))
            depths.append(depth)
        rows.append(row)
    face = sheet(rows, 'block', colour=shade(1.3), smooth=True)
    # Shadow baked into the cuts, so that the figure reads in flat light.
    layer = face.data.color_attributes['Col']
    for loop, c in zip(face.data.loops, layer.data):
        k = max(0.5, min(1.35, 1.35 - depths[loop.vertex_index] * 13))
        c.color = (min(1, k), min(1, k), min(1, k * 0.96), 1)
    for ob in (body, face):
        place(ob, (0, 0, 0), (tilt, 0, 0))
        place(ob, at, (0, 0, turn))


def chips(x, y, n, spread):
    for _ in range(n):
        s = rng.uniform(0.04, 0.11)
        rock((s, s * 0.8, s * 0.5), (x + rng.uniform(-spread, spread), y + rng.uniform(-spread, spread), s * 0.22),
             'block', rot=(rng.uniform(-30, 30), rng.uniform(-30, 30), rng.uniform(0, 360)), colour=shade(1.25))


def hammer(x, y, z, turn, mallet=False):
    a = math.radians(turn)
    head = Vector((x + math.cos(a) * 0.3, y + math.sin(a) * 0.3, z + 0.045))
    rod((x, y, z + 0.025), head, 0.022, 'furniture', 6)
    side = Vector((-math.sin(a), math.cos(a), 0)) * 0.085
    rod(head - side, head + side, 0.065 if mallet else 0.04, 'furniture' if mallet else 'iron', 8)


def chisel(x, y, z, turn, length=0.24):
    a = math.radians(turn)
    d = Vector((math.cos(a), math.sin(a), 0))
    p = Vector((x, y, z + 0.015))
    rod(p, p + d * length * 0.55, 0.014, 'iron', 5)
    rod(p + d * length * 0.55, p + d * length, 0.022, 'furniture', 6)


def loaf(x, y, z, turn):
    lathe([(0, 0), (0.1, 0.0), (0.125, 0.035), (0.09, 0.085), (0, 0.1)], 9, (x, y, z), 'paint', (0, 0, turn),
          colour=(0.28, 0.13, 0.045), rough=0.008)


def furnish():
    # Bench and tools under the east window.
    put('Workbench', (3.47, 0.35, 0), -90, ratio=0.6)
    hammer(3.3, -0.25, 0.89, 70, True)
    hammer(3.55, 1.0, 0.89, 205)
    for k in range(4):
        chisel(3.2 + k * 0.02, 0.2 + k * 0.11, 0.89, 8 + k * 5, 0.22 + 0.03 * (k % 2))
    put('Mug', (3.75, -0.4, 0.89), 40, ratio=0.6)
    put('Peg_Rack', (3.99, -1.6, 1.75), -90, ratio=0.5)
    put('Pickaxe_Bronze', (3.9, -1.95, 1.25), -90, ratio=0.6)
    put('Axe_Bronze', (3.9, -1.3, 1.3), -90)
    put('Rope_1', (3.92, -1.62, 1.55), 0, tilt=(0, 90), ratio=0.2)
    put('Whetstone', (2.95, -2.2, 0), -35, ratio=0.6)
    put('Bucket_Wooden_1', (3.55, -2.6, 0), 0, ratio=0.5)
    # Table with supper on it, against the back wall.
    put('Table_Large', (2.25, 2.3, 0), 0, (0.72, 0.85, 1), ratio=0.8)
    loaf(1.75, 2.25, 0.81, 30)
    loaf(2.05, 2.45, 0.81, -50)
    put('Table_Plate', (2.55, 2.15, 0.81), 0, ratio=0.5)
    block((0.13, 0.1, 0.07), (2.55, 2.15, 0.865), 'paint', colour=(0.6, 0.38, 0.08), bevel=0.012)
    put('CandleStick', (2.95, 2.35, 0.81), 25, ratio=0.35)
    put('Candle_1', (1.45, 2.45, 0.81), 0, ratio=0.4)
    put('Mug', (2.85, 2.0, 0.81), -30, ratio=0.6)
    put('Stool', (1.7, 1.6, 0), 15)
    put('Stool', (2.85, 1.55, 0), -25)
    # Shelves.
    put('Shelf_Small_Bottles', (-0.1, 2.99, 1.55), 0, ratio=0.3)
    for x, z in [(2.2, 1.75), (2.2, 2.3), (-2.3, 1.7)]:
        put('Shelf_Simple', (x, 3.05, z), 0, ratio=0.7)
    for name, x, z, s in [('Vase_4', 1.85, 1.79, 0.7), ('Vase_2', 2.45, 1.79, 0.55), ('Pot_1', 2.2, 2.34, 0.7)]:
        put(name, (x, 2.84, z), rng.uniform(0, 90), (s, s, s), ratio=0.3)
    for k in range(3):
        hammer(-2.75 + k * 0.33, 2.82, 1.74, 95, k == 1)
    # The work: blocks in three states.
    block((0.9, 0.7, 0.34), (-1.75, 1.75, 0.17), 'wood', bevel=0.03, rough=0.012, colour=shade(0.8))
    carved_block((-1.75, 1.75, 0.82), (0.82, 0.52, 0.96), turn=18, done=0.6)
    chips(-1.7, 1.3, 26, 0.55)
    carved_block((-3.35, 2.5, 0.47), (0.9, 0.3, 0.9), turn=40, done=0.95, tilt=-9)
    block((0.95, 0.7, 0.62), (-3.3, -2.45, 0.31), 'block', cuts=5, rough=0.035, rot=(0, 0, 14))
    block((0.6, 0.5, 0.38), (-3.25, -2.45, 0.8), 'block', cuts=4, rough=0.03, rot=(0, 2, -8))
    block((0.55, 0.45, 0.4), (-2.35, -2.6, 0.2), 'block', cuts=4, rough=0.03, rot=(0, 0, -20))
    chips(-2.7, -2.0, 14, 0.4)
    hammer(-1.45, 1.25, 0.0, 20, True)
    chisel(-2.05, 1.2, 0.0, 130)
    # Forge corner and stores.
    put('Anvil_Log', (-2.55, -0.95, 0), 65, ratio=0.4)
    put('Bucket_Metal', (-3.45, -1.35, 0), 0, ratio=0.4)
    woodpile(-3.72, 1.55, 0.75, rows=4, length=0.5, turn=-90)
    put('Barrel', (-0.75, 2.62, 0), 0, ratio=0.6)
    put('Barrel', (0.0, 2.68, 0), 110, (0.85, 0.85, 0.85), ratio=0.6)
    put('Bag', (0.68, 2.65, 0), 30, (0.85, 0.85, 0.85), ratio=0.7)
    put('Crate_Wooden', (3.45, 2.55, 0.05), 8, (0.9, 0.9, 0.9), ratio=0.5)
    put('Lantern_Wall', (-1.5, -2.98, 1.85), 180, (0.45, 0.45, 0.55), ratio=0.2)
    put('Lantern_Wall', (-1.05, 2.98, 1.95), 0, (0.45, 0.45, 0.55), ratio=0.2)
    # Outside.
    for x, y, s in [(-3.0, -4.0, 1.0), (-2.2, -4.1, 0.7)]:
        block((0.7 * s, 0.55 * s, 0.5 * s), (x, y, 0.22 * s), 'block', cuts=4, rough=0.03, rot=(0, 0, rng.uniform(-25, 25)))
    chips(-2.6, -3.8, 14, 0.7)
    put('Barrel', (3.6, -3.75, 0), 40, ratio=0.6)
    woodpile(X + 0.42, 1.6, 2.2, rows=5, turn=90)
    for name, x, y, z, turn, s in [('Prop_Vine2', -3.6, -Y - 0.12, 3.6, 0, 1.2), ('Prop_Vine1', 3.75, -Y - 0.12, 3.4, 0, 1.2),
                                   ('Prop_Vine4', X + 0.12, -2.0, 3.5, 90, 1.1), ('Prop_Vine1', -1.8, Y + 0.12, 3.3, 180, 1.3),
                                   ('Prop_Vine2', -X - 0.12, -2.2, 3.2, -90, 1.2)]:
        vine(name, (x, y, z), turn, s)


def collisions():
    top = H
    for x0, x1 in [(-X, -0.98), (0.98, X)]:
        col_box((x0 + x1) / 2, -Y + 0.11, x1 - x0, 0.46, top)
    col_box(0, Y - 0.11, 2 * X, 0.46, top)
    for x in (-X + 0.11, X - 0.11):
        col_box(x, 0, 0.46, 2 * Y - 0.9, top)
    col_box(-3.6, 0, 0.9, 2.1, top)
    col_box(-X - 0.34, 0, 0.64, 1.9, 8.7)
    col_box(3.47, 0.35, 1.05, 2.05, 0.9)
    col_box(2.25, 2.3, 2.05, 0.95, 0.82)
    col_box(-1.75, 1.75, 0.95, 0.75, 1.3, 18)
    col_box(-3.35, 2.5, 0.95, 0.5, 0.95, 40)
    col_box(-3.3, -2.45, 1.0, 0.75, 1.0, 14)
    col_box(-2.35, -2.6, 0.6, 0.5, 0.42, -20)
    col_box(2.95, -2.2, 1.1, 0.8, 1.15, -35)
    col_box(3.45, 2.55, 0.8, 0.8, 0.85)
    col_box(-0.05, 2.68, 1.9, 0.7, 0.9)
    col_box(-3.7, 1.55, 0.55, 0.8, 0.75)
    col_box(X + 0.42, 1.6, 0.6, 2.2, 1.0)
    col_box(-2.65, -4.05, 1.45, 0.6, 0.5)
    col_circle(-2.55, -0.95, 0.42, 1.07)
    col_circle(1.7, 1.6, 0.26, 0.55)
    col_circle(2.85, 1.55, 0.26, 0.55)
    col_circle(3.6, -3.75, 0.36, 0.9)


def roof():
    rise = 0.9
    bend = sag(0, 0, 5.2, H, 4.4, 0.16, 0.03)
    put('Roof_RoundTiles_6x8', (0, 0, H), 90, (Y / 3, X / 4, rise), deform=bend)
    for x, turn in ((-X, -90), (X, 90)):
        put('Roof_Front_Brick6', (x, 0, H), turn, (Y / 3, 1, rise))
    trees = []
    for o in [o for o in bpy.context.scene.objects if o.name.startswith('Roof_RoundTiles')]:
        mesh = o.data
        trees.append(BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons]))

    def under(y):
        """Height of the underside of the tiles across the slope."""
        hits = []
        for tree in trees:
            for x in (-3.9, -1.3, 0.3, 1.4, 3.8):
                hit = tree.ray_cast(Vector((x, y, H - 1.5)), Vector((0, 0, 1)))[0]
                if hit:
                    hits.append(hit.z)
        return min(hits)

    ridge = min(under(0.12), under(-0.12)) - 0.28
    for x in (-2.55, 0.05, 2.6):
        beam((x, -Y, H + 0.04), (x, Y, H + 0.04), 0.24, 0.28)
        beam((x, 0, H), (x, 0, ridge), 0.2, 0.2)
        for side in (-1, 1):
            previous = (x, side * 3.0, min(under(side * 3.0) - 0.22, H + 0.6))
            beam((x, side * 3.05, H + 0.1), previous, 0.18, 0.22)
            for y in (2.0, 1.0, 0.0):
                point = (x, side * y, min(under(side * max(y, 0.12)) - 0.22, ridge))
                beam(previous, point, 0.18, 0.2)
                previous = point
            beam((x, 0, H + 0.6), (x, side * 1.55, under(side * 1.55) - 0.3), 0.15, 0.14)
    beam((-X, 0, ridge + 0.05), (X, 0, ridge + 0.05), 0.2, 0.22)
    for side in (-1, 1):
        for y in (1.0, 2.2):
            beam((-X, side * y, under(side * y) - 0.2), (X, side * y, under(side * y) - 0.2), 0.14, 0.16)
        # Boards under the tiles, so that from inside there is wood and not sky.
        ys = [3.45 - i * 0.29 for i in range(12)] + [0.05]
        points = [Vector((0, side * y, under(side * y) - 0.06)) for y in ys]
        for a, b in zip(points, points[1:]):
            run = b - a
            board = block((2 * X - 0.1, run.length * 1.02, 0.03), (0, 0, 0), 'wood', bevel=0, colour=vary(0.8, 0.3))
            place(board, (a + b) / 2, (math.degrees(math.atan2(run.z, run.y)), 0, 0))


def backs():
    """Panes seen from inside too."""
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
        names = [m.name for m in o.data.materials]
        if 'window_glow' not in names or not o.name.startswith('Window_'):
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        panes = [f for f in bm.faces if names[f.material_index] == 'window_glow']
        copies = bmesh.ops.duplicate(bm, geom=panes)['geom']
        bmesh.ops.reverse_faces(bm, faces=[f for f in copies if isinstance(f, bmesh.types.BMFace)])
        bm.to_mesh(o.data)
        bm.free()


reset(51)
shell()
backs()
fireplace()
furnish()
collisions()
export('workshop', texture=1024, moss=0.35, damp=0.7)
made = set(bpy.data.objects)
roof()
export('workshop_roof', part=[o for o in bpy.data.objects if o not in made], damp=0, collide=False)
