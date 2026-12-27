"""The three village houses.

    python scripts/assets/blender/houses.py [a b c]        (needs bpy and textures.py)
"""
import math
import sys

from kit import (canopy, chimney_stack, corners, door, footing, rail, rocks_at_foot, sag, wall, woodpile)
from lib import (beam, block, col_box, col_circle, export, put, reset, rng, rod, sheet, vary, vine)

UNEVEN, PLASTER = 'UnevenBrick', 'Plaster'


def stone(kind=None, shutters=None):
    return (kind, UNEVEN, shutters)


def lime(kind=None, shutters=None):
    return (kind, PLASTER, shutters)


def house_a():
    """Two storeys, the upper one jutting over the street."""
    reset(11)
    low, up = (-3, 3, -3, 3), (-3.2, 3.2, -3.85, 3.05)
    footing(low, gap=[(0, -3, 1.0)])
    wall('front', low, 0, 3, [stone('thin', 'Closed'), stone('door'), stone('wide', 'Open')])
    wall('back', low, 0, 3, [stone(), stone('thin'), stone()])
    wall('left', low, 0, 3, [stone(), stone('wide', 'Closed'), stone()])
    wall('right', low, 0, 3, [stone('thin'), stone(), stone()])
    door((0, -3, 0.05))
    corners(low, 0, 3)
    wall('front', up, 3.05, 2.95, [lime('wide', 'Open'), ('grid',), lime('wide', 'Open')])
    wall('back', up, 3.05, 2.95, [lime(), lime('wide', 'Closed'), ('grid',)])
    wall('left', up, 3.05, 2.95, [('grid',), lime('thin', 'Open'), lime()])
    wall('right', up, 3.05, 2.95, [lime('wide', 'Closed'), ('grid',), lime('thin')])
    corners(up, 3.05, 2.95)
    # The jetty: floor, breastsummer, joist ends and braces.
    block((6.4, 6.9, 0.16), (0, -0.4, 3.0), 'wood', bevel=0.02, colour=vary(0.8))
    for y in (-3.93, 3.1):
        beam((-3.38, y, 3.04), (3.38, y, 3.04), 0.2, 0.22)
    for x in (-3.3, 3.3):
        beam((x, -3.9, 3.04), (x, 3.1, 3.04), 0.2, 0.22)
    for i in range(9):
        x = -3.0 + i * 0.75
        beam((x, -2.9, 2.9), (x, -4.08, 2.9), 0.13, 0.15)
    for x in (-2.93, -1.0, 1.0, 2.93):
        beam((x, -3.12, 2.0), (x, -3.78, 2.88), 0.12, 0.14)
        beam((x, -3.13, 1.9), (x, -3.13, 2.95), 0.14, 0.12)

    bend = sag(1, -0.4, 4.1, 6.0, 4.9, 0.2)
    put('Roof_RoundTiles_6x8', (0, -0.4, 6.0), 0, (1.067, 0.862, 1), deform=bend)
    put('Roof_Front_Brick6', (0, -3.85, 6.0), 0, (1.067, 1, 1))
    put('Roof_Front_Brick6', (0, 3.05, 6.0), 180, (1.067, 1, 1))
    put('Window_Thin_Round1', (0, -3.93, 5.55), 0, (0.85, 0.7, 0.9))
    put('Roof_Dormer_RoundTile', (1.45, -1.5, 6.5), 0, (1, 0.85, 1))
    put('Roof_Dormer_RoundTile', (-1.45, 1.2, 6.9), 180, (0.85, 0.72, 0.85))
    put('Prop_Chimney', (-1.9, 1.5, 7.0), 4, (1.05, 1.05, 1.25), tilt=(0, -1.5), ratio=0.55)
    # The ridge beam pokes out under a hoist.
    beam((0, -3.8, 9.25), (0, -4.75, 9.25), 0.16, 0.18)
    rod((0, -4.6, 9.2), (0, -4.6, 8.2), 0.015, 'furniture', 4)

    canopy(-3.2, 0.9, 2.55, 2.0, 0.7, turn=-90)
    woodpile(-3.45, 0.9, 1.7, rows=5, turn=-90)
    put('Barrel', (-1.25, -3.45, 0.0), 20, ratio=0.6)
    put('Barrel', (2.7, -3.42, 0.0), 70, (0.9, 0.9, 0.9), ratio=0.6)
    put('Crate_Wooden', (3.45, -1.9, 0.05), 12, (0.8, 0.8, 0.8), ratio=0.5)
    put('Lantern_Wall', (0.98, -3.12, 1.0), 0, (0.6, 0.6, 0.8), ratio=0.25)
    put('Bench', (2.0, -3.45, 0.0), 0, (0.55, 0.9, 0.9))
    for name, x, y, z, turn in [('Prop_Vine1', -2.6, -4.0, 5.4, 0), ('Prop_Vine2', -3.34, -2.4, 5.7, -90),
                                ('Prop_Vine4', -3.14, -2.0, 2.6, -90), ('Prop_Vine2', 3.14, 2.2, 2.5, 90),
                                ('Prop_Vine1', 1.9, 3.14, 2.4, 180)]:
        vine(name, (x, y, z), turn, 1.1)
    rocks_at_foot([(-3.3, -3.3), (3.4, 2.9), (3.45, 1.8), (-3.2, 3.3)])

    col_box(0, 0, 6.3, 6.3, 10.5)
    col_box(-3.5, 0.9, 0.7, 1.8, 1.0)
    col_box(2.0, -3.45, 1.6, 0.5, 0.55)
    col_circle(-1.25, -3.45, 0.36, 0.9)
    col_circle(2.7, -3.42, 0.33, 0.8)
    export('house_a')


def house_b():
    """Long and low under a mossy roof, with an outside chimney and a lean-to."""
    reset(23)
    x0, x1, o = -5.0, 5.0, -1.0
    rect = (x0 + o, x1 + o, -2.8, 2.8)
    h = 2.65
    footing(rect, gap=[(-2 + o, -2.8, 0.9)])
    wall('front', rect, 0, h, [stone('wide', 'Open'), stone('door'), stone('flat', 'Closed'), ('grid',),
                              lime('wide', 'Open')])
    wall('back', rect, 0, h, [lime(), stone('thin'), lime(), lime('wide', 'Closed'), stone()])
    wall('left', rect, 0, h, [stone(), stone('solid'), stone('thin')])
    wall('right', rect, 0, h, [stone('thin', 'Closed'), stone(), stone()])
    corners(rect, 0, h)
    door((-2 + o, -2.8, 0.02), style='Door_4_Round', scale=(1, 1, 0.9))
    for y in (-2.93, 2.93):
        beam((x0 + o - 0.1, y, h), (x1 + o + 0.1, y, h), 0.18, 0.2)

    z = h - 0.02
    bend = sag(0, o, 6.0, z, 4.2, 0.34, 0.05)
    put('Roof_RoundTiles_6x10', (o, 0, z), 90, (0.933, 1, 0.86), deform=bend, material={'roof': 'roof_moss'})
    put('Roof_Front_Brick6', (x0 + o, 0, z), -90, (0.933, 1, 0.86))
    put('Roof_Front_Brick6', (x1 + o, 0, z), 90, (0.933, 1, 0.86))
    put('Window_Thin_Round1', (x1 + o + 0.08, 0, z - 0.6), 90, (0.8, 0.7, 0.8))
    put('Roof_Dormer_RoundTile', (1.6 + o, -1.15, z + 0.75), -90, (0.95, 0.8, 0.85), material={'roof': 'roof_moss'})

    chimney_stack(x0 + o - 0.5, 0.5, -0.9, 7.6, 1.05, 1.7, 'stone', waist=3.2)
    canopy(-2 + o, -2.9, 2.62, 1.9, 0.95, drop=0.32, material='roof_moss')

    # Lean-to on the right gable.
    lx0, lx1 = x1 + o, x1 + o + 2.45
    for i in range(16):
        y = -2.55 + i * 0.335
        dz = rng.uniform(0, 0.04)
        beam((lx0 + 0.05, y, 2.52 + dz), (lx1 + 0.3 + rng.uniform(-0.08, 0.08), y, 1.86 + dz), 0.32, 0.06,
             'roof_moss', colour=vary(0.95, 0.3))
    for y in (-2.45, 0.1, 2.6):
        beam((lx1, y, -0.3), (lx1 + rng.uniform(-0.03, 0.03), y, 1.85), 0.16, 0.16)
        beam((lx0, y, 2.4), (lx1, y, 1.82), 0.11, 0.13)
    beam((lx1, -2.6, 1.82), (lx1, 2.75, 1.82), 0.15, 0.16)
    y = lx0 + 0.15
    while y < lx1:
        beam((y, 2.62, -0.2), (y, 2.62, 1.75 + rng.uniform(-0.1, 0.25) + (lx1 - y) * 0.2), 0.24, 0.06)
        y += 0.26
    block((2.5, 5.3, 0.9), ((lx0 + lx1) / 2, 0.05, -0.46), 'ashlar', colour=vary(0.7))
    woodpile(lx0 + 0.45, 1.15, 2.4, rows=7, turn=90)
    put('Barrel', (lx0 + 1.55, 2.05, 0), 10, ratio=0.6)
    put('Barrel', (lx0 + 1.0, -1.9, 0), 50, (0.85, 0.85, 0.85), ratio=0.6)
    put('Crate_Wooden', (lx0 + 1.6, 0.9, 0.04), -20, (0.75, 0.75, 0.75), ratio=0.5)
    rod((lx0 + 1.5, -0.6, 0), (lx0 + 1.5, -0.6, 0.45), 0.28, 'wood', 10, smooth=False)
    put('Axe_Bronze', (lx0 + 1.5, -0.6, 0.78), 35, tilt=(0, 155))

    put('Bench', (1.9 + o, -3.2, 0.0), 0, (0.8, 0.9, 0.9))
    put('Bucket_Wooden_1', (-0.7 + o, -3.15, 0), 20, ratio=0.5)
    for name, x, y, zz, turn, s in [('Prop_Vine2', x0 + o + 0.5, -2.95, 2.6, 0, 1.1),
                                    ('Prop_Vine1', 4.6 + o, -2.95, 2.55, 0, 0.9),
                                    ('Prop_Vine4', 0.6 + o, 2.95, 2.5, 180, 1.0),
                                    ('Prop_Vine9', 3.0 + o, -3.0, 2.72, 0, 0.7)]:
        vine(name, (x, y, zz), turn, s)
    rocks_at_foot([(x0 + o - 0.7, -0.8), (x0 + o - 0.4, -3.0), (lx1 + 0.2, -2.8), (3.2 + o, 3.1)], 0.55)

    col_box(o, 0, 10.3, 5.9, 7.0)
    col_box(x0 + o - 0.55, 0.5, 1.1, 1.75, 7.8)
    col_box((lx0 + lx1) / 2, 0.55, 2.5, 4.3, 2.4)
    col_box((lx0 + lx1) / 2, -2.45, 2.5, 0.2, 1.9)
    col_box(1.9 + o, -3.2, 2.25, 0.5, 0.55)
    export('house_b')


def house_c():
    """Narrow and tall, with an outside stair to the upper door."""
    reset(37)
    o = -0.55
    low, up = (-2 + o, 2 + o, -3, 3), (-2.12 + o, 2.05 + o, -3.4, 3.05)
    footing(low, gap=[(o - 0.6, -3, 0.9)])
    wall('front', low, 0, 3, [stone('door'), stone('wide', 'Closed')])
    wall('back', low, 0, 3, [stone(), stone('thin')])
    wall('left', low, 0, 3, [stone(), stone('thin', 'Open'), stone()])
    wall('right', low, 0, 3, [stone(), stone(), stone()])
    door((o - 1, -3, 0.05))
    corners(low, 0, 3)
    wall('front', up, 3.05, 2.95, [lime('thin', 'Open'), lime('wide', 'Open')])
    wall('back', up, 3.05, 2.95, [('grid',), lime('wide', 'Closed')])
    wall('left', up, 3.05, 2.95, [lime('wide', 'Closed'), ('grid',), lime('thin', 'Open')])
    wall('right', up, 3.05, 2.95, [lime('thin', 'Open'), ('grid',), lime('door')])
    corners(up, 3.05, 2.95)
    door((2.05 + o, 1.9, 3.05), 90)
    cx = (up[0] + up[1]) / 2
    block((4.2, 6.45, 0.16), (cx, -0.18, 3.0), 'wood', colour=vary(0.8))
    for y in (-3.47, 3.1):
        beam((up[0] - 0.15, y, 3.05), (up[1] + 0.15, y, 3.05), 0.2, 0.22)
    for x in (up[0] - 0.05, up[1] + 0.05):
        beam((x, -3.45, 3.05), (x, 3.1, 3.05), 0.18, 0.22)
    for i in range(7):
        x = up[0] + 0.3 + i * 0.6
        beam((x, -2.9, 2.91), (x, -3.62, 2.91), 0.12, 0.14)

    bend = sag(1, -0.18, 3.8, 6.0, 4.3, 0.14)
    put('Roof_RoundTiles_4x6', (cx, -0.18, 6.0), 0, (1.04, 1.075, 1.2), deform=bend)
    put('Roof_Front_Brick4', (cx, -3.4, 6.0), 0, (1.04, 1, 1.2))
    put('Roof_Front_Brick4', (cx, 3.05, 6.0), 180, (1.04, 1, 1.2))
    put('Window_Wide_Flat1', (cx, -3.48, 5.2), 0, (0.8, 0.7, 0.85))
    put('Roof_Dormer_RoundTile', (cx - 1.0, 0.5, 7.0), 180, (0.85, 0.8, 0.9))
    chimney_stack(cx + 0.85, 1.6, 7.0, 10.9, 0.95, 0.95, 'ashlar', waist=8.2)
    beam((cx, -3.4, 8.75), (cx, -4.3, 8.75), 0.15, 0.17)

    # Stone stair along the right side, climbing towards the back.
    sx0, sx1 = 2.12 + o, 3.3 + o
    mid = (sx0 + sx1) / 2
    steps, rise, run = 15, 3.05 / 15, 0.26
    for i in range(steps):
        top = (i + 1) * rise
        y = -2.95 + i * run + run / 2
        block((sx1 - sx0 - 0.12, run, top + 0.9), (mid - 0.05, y, (top - 0.9) / 2 - 0.03), 'ashlar', bevel=0.015)
        block((sx1 - sx0 + 0.02 + rng.uniform(0, 0.05), run + 0.04, 0.1), (mid + rng.uniform(-0.02, 0.02), y - 0.015,
              top - 0.04), 'block', bevel=0.03, rough=0.01)
    end = -2.95 + steps * run
    block((sx1 - sx0, 2.95 - end, 3.9), (mid, (end + 2.95) / 2, 3.0 - 1.95), 'stone', bevel=0.05)
    block((sx1 - sx0 + 0.1, 2.95 - end + 0.08, 0.14), (mid + 0.02, (end + 2.95) / 2, 3.0), 'block', rough=0.01)
    put('Window_Thin_Round1', (sx1 + 0.02, 2.0, 0.0), 90, (1, 0.6, 0.75))
    rail([(sx1 - 0.08, -2.85, 0.1), (sx1 - 0.08, end, 3.02), (sx1 - 0.08, 2.88, 3.02), (sx0 + 0.15, 2.88, 3.02)])
    canopy(2.05 + o, 1.9, 5.75, 2.0, 1.15, turn=90, drop=0.4)
    for y in (1.05, 2.85):
        beam((sx1 - 0.08, y, 3.0), (sx1 - 0.08, y, 5.3), 0.12, 0.12)
    put('Lantern_Wall', (2.14 + o, 0.85, 3.55), 90, (0.55, 0.55, 0.75), ratio=0.35)

    put('Barrel', (o + 1.6, -3.45, 0), 30, ratio=0.6)
    put('Vase_4', (sx1 - 0.3, 2.5, 3.06), 0, ratio=0.6)
    put('Vase_2', (sx1 - 0.3, 1.3, 3.06), 0, (0.7, 0.7, 0.7), ratio=0.3)
    woodpile(o - 2.35, 1.4, 1.8, rows=4, turn=-90)
    for name, x, y, z, turn, s in [('Prop_Vine1', o - 2.27, -2.2, 5.3, -90, 1.2),
                                   ('Prop_Vine2', o - 2.27, -1.0, 3.9, -90, 1.0),
                                   ('Prop_Vine4', o - 2.14, -2.3, 2.3, -90, 1.0),
                                   ('Prop_Vine2', o + 1.5, -3.55, 5.6, 0, 0.9),
                                   ('Prop_Vine9', sx1 + 0.05, 1.8, 2.6, 90, 0.55),
                                   ('Prop_Vine1', o - 0.6, 3.14, 2.6, 180, 1.1)]:
        vine(name, (x, y, z), turn, s)
    rocks_at_foot([(o - 2.3, -3.2), (sx1 + 0.15, 2.7), (sx1 + 0.1, -0.4), (o + 0.6, -3.35)])

    col_box(o, 0, 4.3, 6.3, 10.5)
    col_box(mid, 0.0, sx1 - sx0 + 0.05, 5.95, 4.0)
    col_box(o - 2.35, 1.4, 0.65, 1.9, 0.8)
    col_circle(o + 1.6, -3.45, 0.36, 0.9)
    export('house_c')


for which in (sys.argv[1:] or ['a', 'b', 'c']):
    {'a': house_a, 'b': house_b, 'c': house_c}[which]()
