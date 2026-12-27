"""Bits of building shared by the houses and the workshop."""
import math

import bpy  # noqa: F401  (must load before mathutils)
from mathutils import Vector, noise

from lib import beam, block, put, rng, rock, rod, vary

# side: (turn of the pieces, axis they run along, direction of travel)
SIDES = {'front': (0, 0, 1), 'back': (180, 0, -1), 'right': (90, 1, 1), 'left': (-90, 1, -1)}

WINDOWS = {
    'wide': ('Wall_{}_Window_Wide_Round', 'Window_Wide_Round1', 'WindowShutters_Wide_Round'),
    'thin': ('Wall_{}_Window_Thin_Round', 'Window_Thin_Round1', 'WindowShutters_Thin_Round'),
    'flat': ('Wall_{}_Window_Wide_Flat', 'Window_Wide_Flat1', 'WindowShutters_Wide_Flat'),
}


def wall(side, rect, z, height, cells, lift=0.0):
    """One side of a floor. `cells` are (kind, material, shutters), left to right seen from outside."""
    x0, x1, y0, y1 = rect
    turn, axis, way = SIDES[side]
    length = (x1 - x0) if axis == 0 else (y1 - y0)
    width = length / len(cells)
    for i, cell in enumerate(cells):
        kind, material, shutters = (tuple(cell) + (None, None, None))[:3]
        u = -length / 2 + width * (i + 0.5)
        if side == 'front':
            at = ((x0 + x1) / 2 + u, y0, z)
        elif side == 'back':
            at = ((x0 + x1) / 2 - u, y1, z)
        elif side == 'right':
            at = (x1, (y0 + y1) / 2 + u, z)
        else:
            at = (x0, (y0 + y1) / 2 - u, z)
        scale = (width / 2, 1, height / 3)
        material = material or 'Plaster'
        if kind is None or kind == 'solid':
            put(f'Wall_{material}_Straight', at, turn, scale)
        elif kind == 'grid':
            put('Wall_Plaster_Straight', at, turn, scale)
            braces(at, turn, width, height, i)
        elif kind == 'door':
            put(f'Wall_{material}_Door_Round', at, turn, scale)
        else:
            frame, window, shutter = WINDOWS[kind]
            put(frame.format(material), at, turn, scale)
            put(window, at, turn, (1, 1, height / 3))
            if shutters:
                put(f'{shutter}_{shutters}', at, turn, (1, 1, height / 3),
                    tilt=(0, rng.uniform(-2.5, 2.5) if shutters == 'Open' else 0), colour=vary(0.9))


def braces(at, turn, width, height, style):
    """Timber framing laid over a plaster panel."""
    a = math.radians(turn)

    def point(u, z):
        return (at[0] + math.cos(a) * u + math.sin(a) * 0.1, at[1] + math.sin(a) * u - math.cos(a) * 0.1, at[2] + z)

    w, low, high = width / 2 - 0.08, 0.28, height - 0.2
    beam(point(0, low - 0.2), point(0, high + 0.1), 0.13, 0.09)
    if style % 2:
        beam(point(-w, low), point(0, high), 0.11, 0.07)
        beam(point(w, low), point(0, high), 0.11, 0.07)
    else:
        beam(point(-w, high), point(0, low), 0.11, 0.07)
        beam(point(w, high), point(0, low), 0.11, 0.07)


def door(at, turn=0, style='Door_1_Round', frame=True, scale=(1, 1, 1)):
    """A closed door centred at `at`, with its stone frame."""
    a = math.radians(turn)
    offset = Vector((-0.52 * math.cos(a), -0.52 * math.sin(a), 0))
    put(style, Vector(at) + offset, turn, scale, colour=vary(0.85))
    if frame:
        put('DoorFrame_Round_Brick', at, turn, scale, ratio=0.4)


def corners(rect, z, height):
    x0, x1, y0, y1 = rect
    for x, y in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        x += -0.06 if x == x0 else 0.06
        y += -0.06 if y == y0 else 0.06
        block((0.24, 0.24, height), (x, y, z + height / 2), 'wood', bevel=0.035, rough=0.012, uv=2.0)


def footing(rect, out=0.14, top=0.22, stones=True, gap=()):
    """The stone base that reaches 1 m underground, with loose stones along its foot."""
    x0, x1, y0, y1 = rect
    w, d = x1 - x0 + 2 * out, y1 - y0 + 2 * out
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    block((w, d, 1.0 + top - 0.07), (cx, cy, (top - 0.07 - 1.0) / 2), 'ashlar', bevel=0.05, colour=vary(0.82))
    if not stones:
        return
    for side in range(4):
        along, fixed = (w, d) if side < 2 else (d, w)
        u = -along / 2
        while u < along / 2 - 0.15:
            size = min(rng.uniform(0.35, 0.7), along / 2 - u)
            mid = u + size / 2
            u += size
            off = fixed / 2 * (1 if side % 2 else -1)
            x, y = (cx + mid, cy + off) if side < 2 else (cx + off, cy + mid)
            if any((x - gx) ** 2 + (y - gy) ** 2 < r * r for gx, gy, r in gap):
                continue
            h = rng.uniform(0.2, 0.34)
            rock((size * 0.98, 0.26, h) if side < 2 else (0.26, size * 0.98, h),
                 (x, y, top - h / 2 + rng.uniform(-0.03, 0.04)), 'block', rot=(0, 0, rng.uniform(-6, 6)))


def sag(axis, centre, half, eave, rise, amount=0.16, wobble=0.035):
    """A tired roof: the ridge dips between the gables and no line stays straight."""
    def bend(co):
        t = max(-1.0, min(1.0, (co[axis] - centre) / half))
        h = max(0.0, min(1.0, (co.z - eave) / rise))
        n = noise.noise_vector(co * 0.9 + Vector((3, 9, 4)))
        co.z -= amount * (1 - t * t) * h
        co += n * wobble
        return co
    return bend


def chimney_stack(x, y, z0, z1, w=1.0, d=1.0, material='ashlar', waist=None):
    """A stone chimney: wide breast, narrower flue, cap and pots."""
    waist = waist if waist is not None else z0 + (z1 - z0) * 0.4
    block((w, d, waist - z0), (x, y, (z0 + waist) / 2), material, bevel=0.06, rough=0.015, cuts=2)
    block((w * 0.9, d * 0.9, 0.22), (x, y, waist + 0.08), 'block', bevel=0.07, taper=(0.75, 0.75), rough=0.02)
    block((w * 0.62, d * 0.62, z1 - waist), (x, y, (waist + z1) / 2), material, bevel=0.05, rough=0.015, cuts=2,
          rot=(0, rng.uniform(-1.2, 1.2), rng.uniform(-3, 3)))
    block((w * 0.8, d * 0.8, 0.18), (x, y, z1 + 0.05), 'block', bevel=0.05, rough=0.02)
    for k in (-0.15, 0.17):
        block((0.2, 0.2, 0.32), (x + k * w, y, z1 + 0.28), 'block', bevel=0.04, taper=(0.75, 0.75),
              colour=vary(0.6))


def rocks_at_foot(points, size=0.5):
    for x, y in points:
        s = size * rng.uniform(0.6, 1.2)
        rock((s, s * 0.8, s * 0.6), (x, y, s * 0.12), 'block', detail=2, smooth=True)


def woodpile(x, y, width, rows=4, length=0.55, turn=0, z=0.0):
    """Split logs stacked with their ends to the front."""
    a = math.radians(turn)
    ux, uy = math.cos(a), math.sin(a)
    for row in range(rows):
        u = -width / 2 + (row % 2) * 0.09
        while u < width / 2:
            r = rng.uniform(0.07, 0.11)
            cx, cy, cz = x + ux * (u + r), y + uy * (u + r), z + 0.1 + row * 0.17
            reach = length / 2 + rng.uniform(-0.05, 0.05)
            rod((cx + uy * reach, cy - ux * reach, cz), (cx - uy * reach, cy + ux * reach, cz), r, 'wood', 6,
                colour=vary(1.15, 0.3, 0.1), smooth=False)
            u += 2 * r


def canopy(x, y, z, width, depth, turn=0, drop=0.35, material='roof'):
    """A small sloped roof on two braces over a door; (x, y) is on the wall."""
    a = math.radians(turn)
    ux, uy, ox, oy = math.cos(a), math.sin(a), math.sin(a), -math.cos(a)

    def at(u, out, h):
        return (x + ux * u + ox * out, y + uy * u + oy * out, h)

    rows = 4
    for i in range(rows):
        t0, t1 = i / rows, (i + 1.25) / rows
        u = -width / 2
        while u < width / 2 - 0.02:
            w = min(rng.uniform(0.28, 0.4), width / 2 - u)
            lift = rng.uniform(0.0, 0.025)
            beam(at(u + w / 2, depth * t0, z - drop * t0 + 0.04 + lift), at(u + w / 2, depth * t1, z - drop * t1 + lift),
                 w * 0.96, 0.05, material, colour=vary(1.0, 0.25), bevel=0.012, rough=0.004)
            u += w
    for u in (-width / 2 + 0.12, width / 2 - 0.12):
        beam(at(u, 0.0, z - 0.06), at(u, depth, z - drop - 0.06), 0.09, 0.11, 'wood')
        beam(at(u, 0.02, z - 0.75), at(u, depth * 0.75, z - drop * 0.75 - 0.1), 0.08, 0.08, 'wood')


def rail(points, height=0.95, posts=1.0, material='wood'):
    """Posts and a handrail along a polyline."""
    for a, b in zip(points, points[1:]):
        a, b = Vector(a), Vector(b)
        n = max(1, round((b - a).length / posts))
        for i in range(n + 1):
            p = a.lerp(b, i / n)
            beam(p, p + Vector((0, 0, height)), 0.09, 0.09, material)
        up = Vector((0, 0, height))
        beam(a + up, b + up, 0.1, 0.08, material)
        beam(a + up * 0.55, b + up * 0.55, 0.05, 0.06, material)
