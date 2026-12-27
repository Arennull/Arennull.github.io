"""Shared, muted textures of every structure, recoloured from the CC0 packs.

    python scripts/assets/blender/textures.py        (needs Pillow and numpy)
"""
import glob
import os

import numpy as np
from PIL import Image

CACHE = os.path.join(os.path.dirname(__file__), '..', '..', '..', '.cache', 'assets')
OUT = os.path.join(CACHE, 'build', 'structures', 'textures')
LUMA = np.array([0.3, 0.59, 0.11], np.float32)


def load(pack, name, size=1024):
    found = glob.glob(os.path.join(glob.escape(os.path.join(CACHE, pack, 'x')), '**', name), recursive=True)
    image = Image.open(sorted(found)[0]).convert('RGBA').resize((size, size), Image.LANCZOS)
    return np.asarray(image).astype(np.float32) / 255


def save(name, rgb, alpha=None):
    data = np.clip(rgb * 255, 0, 255).astype(np.uint8)
    if alpha is not None:
        data = np.dstack([data, np.clip(alpha * 255, 0, 255).astype(np.uint8)])
    Image.fromarray(data).save(os.path.join(OUT, name + '.png'))


def remap(rgb, colour, keep=0.2, contrast=1.0):
    """Moves a picture to one colour, keeping the painted light and shade."""
    light = rgb @ LUMA
    mean = light.mean()
    light = np.clip(mean + (light - mean) * contrast, 0, 1)
    target = np.array(colour, np.float32) / 255
    flat = light[..., None] / max(mean, 1e-3) * target
    chroma = rgb - (rgb @ LUMA)[..., None]
    return flat + chroma * keep


def noise(size, cells, seed):
    """Tileable value noise in 0..1."""
    grid = np.random.default_rng(seed).random((cells, cells)).astype(np.float32)
    at = np.arange(size) * cells / size
    i = at.astype(int)
    f = at - i
    f = f * f * (3 - 2 * f)
    a, b = i % cells, (i + 1) % cells
    top = grid[a][:, a] * (1 - f) + grid[a][:, b] * f
    low = grid[b][:, a] * (1 - f) + grid[b][:, b] * f
    return top * (1 - f[:, None]) + low * f[:, None]


def fbm(size, cells, seed, octaves=4):
    total, weight = 0, 0
    for k in range(octaves):
        total = total + noise(size, cells * 2 ** k, seed + k) * 0.55 ** k
        weight += 0.55 ** k
    return total / weight


def blend(rgb, colour, mask):
    target = np.array(colour, np.float32) / 255
    return rgb * (1 - mask[..., None]) + target * mask[..., None]


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def main():
    os.makedirs(OUT, exist_ok=True)
    village = 'quaternius-village'
    props = 'quaternius-props'

    for name, source, colour, contrast in [
        ('stone', 'T_UnevenBrick_BaseColor.png', (122, 116, 105), 1.1),
        ('ashlar', 'T_Brick_BaseColor.png', (122, 117, 107), 1.15),
        ('rocktrim', 'T_RockTrim_BaseColor.png', (128, 122, 112), 1.05),
    ]:
        rgb = remap(load(village, source)[..., :3], colour, 0.3, contrast)
        rgb = rgb * (0.86 + 0.28 * fbm(1024, 5, 3))[..., None]
        rgb = blend(rgb, (78, 84, 52), step(0.62, 0.8, fbm(1024, 7, 11)) * 0.45)
        save(name, rgb)

    plaster = remap(load(village, 'T_Plaster_BaseColor.png')[..., :3], (158, 148, 132), 0.25, 1.3)
    plaster = plaster * (0.82 + 0.34 * fbm(1024, 4, 21))[..., None]
    plaster = blend(plaster, (104, 92, 74), step(0.58, 0.82, fbm(1024, 9, 31)) * 0.5)
    save('plaster', plaster)

    wood = remap(load(village, 'T_WoodTrim_BaseColor.png')[..., :3], (86, 70, 56), 0.15, 1.35)
    wood = blend(wood, (104, 100, 92), step(0.55, 0.85, fbm(1024, 6, 41)) * 0.35)
    save('wood', wood)

    tiles = load(village, 'T_RoundTiles_BaseColor.png')[..., :3]
    green = step(0.0, 0.12, tiles[..., 1] - tiles[..., 0])
    light = (tiles @ LUMA)[..., None]
    base = np.where(green[..., None] > 0.5, light, tiles)
    for name, colour, moss_from in [('roof', (78, 80, 84), 0.62), ('roof_moss', (80, 79, 73), 0.5)]:
        rgb = remap(base, colour, 0.05, 1.45)
        # Every tile weathered a bit differently.
        rgb = rgb * (0.72 + 0.56 * noise(1024, 12, 5))[..., None]
        rgb = blend(rgb, (112, 108, 98), step(0.6, 0.85, fbm(1024, 8, 51)) * 0.3)
        moss = np.maximum(step(moss_from, moss_from + 0.14, fbm(1024, 6, 61)), green)
        grain = 0.7 + 0.6 * noise(1024, 160, 8)
        rgb = rgb * (1 - moss[..., None] * 0.85) + (np.array((80, 83, 56)) / 255 * grain[..., None]
                                                    * (light / light.mean()) ** 0.6) * moss[..., None] * 0.85
        save(name, rgb)

    leaf = load(village, 'T_VineLeaf_png.png', 256)
    vine = np.array((94, 108, 64), np.float32) / 255 * (0.65 + 0.7 * fbm(256, 6, 71))[..., None]
    save('vine', vine, leaf[..., 3])

    ornaments = load(village, 'T_MetalOrnaments_BaseColor.png', 256)[..., :3]
    save('iron_orn', remap(ornaments, (62, 58, 56), 0.2))
    save('iron', remap(load(props, 'T_Trim_Metal_BaseColor.png', 512)[..., :3], (72, 68, 66), 0.25, 1.2))
    save('furniture', remap(load(props, 'T_Trim_Furniture_BaseColor.png')[..., :3], (96, 76, 58), 0.2, 1.2))
    trim = load(props, 'T_Trim_Props_BaseColor.png', 512)[..., :3]
    save('props', (trim * 0.45 + (trim @ LUMA)[..., None] * 0.55) * np.array((0.74, 0.7, 0.64)))

    # Plain stone for single blocks: no mortar lines, speckle, veins and lichen.
    size = 1024
    grain = fbm(size, 4, 81, 6)
    rock = np.array((124, 118, 108), np.float32) / 255 * (0.6 + 0.8 * grain)[..., None]
    rock = rock * (0.9 + 0.2 * noise(size, 200, 82))[..., None]
    vein = 1 - step(0.0, 0.018, np.abs(fbm(size, 3, 83, 5) - 0.5))
    rock = rock * (1 - 0.28 * vein * step(0.45, 0.7, fbm(size, 4, 84)))[..., None]
    rock = blend(rock, (158, 156, 134), step(0.63, 0.74, fbm(size, 11, 85)) * 0.4)
    rock = blend(rock, (80, 86, 52), step(0.6, 0.76, fbm(size, 5, 86)) * 0.5)
    save('block', rock)

    smooth = np.array((110, 106, 99), np.float32) / 255 * (0.84 + 0.32 * fbm(512, 3, 91, 6))[..., None]
    smooth = smooth * (0.95 + 0.1 * noise(512, 128, 92))[..., None]
    save('rune', smooth)


if __name__ == '__main__':
    main()
