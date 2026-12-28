"""Prepares the photographed surfaces: stone, wood, plaster, slate, and the ground.

    python scripts/assets/surfaces.py [name...]        (needs numpy and pillow)

Every surface leaves two pictures. The colour, brought to the palette of the game; and its
relief: slopes in red and green, roughness in blue. The ground is one image of 2 x 2 tiles
with its height in alpha, so that one kind can creep between the bumps of another.
"""
import os
import random
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

FROM = os.path.join(".cache", "assets")
OUT = os.path.join("public", "assets", "textures")
SIZE = 1024
TILE = 768
LUMA = np.array([0.2126, 0.7152, 0.0722])

# name: (source, mean colour, saturation left, contrast, turned)
SURFACES = {
    "block": ("rock_08", "#716f68", 0.35, 1.15, False),
    "wall": ("castle_wall_slates", "#67645c", 0.45, 1.0, False),
    "plaster": ("worn_mossy_plasterwall", "#827c6f", 0.7, 1.15, False),
    "wood": ("rough_wood", "#4c4239", 0.8, 1.25, True),
    "plank": ("weathered_planks", "#4a3d32", 0.9, 1.2, True),
    "slate": ("roof_slates_02", "#4d4c4a", 0.35, 1.0, False),
    "iron": ("metal_plate_02", "#3f3a37", 0.6, 1.1, False),
    "cloth": ("hessian_230", "#6d675e", 0.4, 1.0, False),
    "bark": ("pine_bark", "#4f473f", 0.35, 1.25, False),
}
GROUND = [("sparse_grass", 1.5), ("forest_ground_04", 1.1), ("quarry_wall", 1.2), ("dry_decay_leaves", 1.0)]


def photo(source, what):
    own = f"photo-{source}-{what}".lower().replace("_", "-")
    return Image.open(os.path.join(FROM, own, f"{source}-{what}.jpg"))


def read(source, what, mode="RGB"):
    return photo(source, what).convert(mode).resize((SIZE, SIZE), Image.LANCZOS)


def graded(image, mean, saturation, contrast):
    c = np.asarray(image).astype(np.float64) / 255
    grey = (c @ LUMA)[..., None]
    c = grey + (c - grey) * saturation
    # A photograph has light and dark regions of its own: evened out, it does not show its tiles.
    broad = np.asarray(Image.fromarray((np.tile(grey[..., 0], (3, 3)) * 255).astype(np.uint8))
                       .resize((384, 384), Image.BOX).filter(ImageFilter.GaussianBlur(22))
                       .resize((SIZE * 3, SIZE * 3), Image.BICUBIC)).astype(np.float64)[SIZE:SIZE * 2, SIZE:SIZE * 2] / 255
    c *= (broad.mean() / np.maximum(broad, 0.02))[..., None] ** 0.6
    want = np.array([int(mean[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    c = c / c.mean(axis=(0, 1)) * want
    c = want + (c - want) * contrast
    return Image.fromarray((np.clip(c, 0, 1) * 255).round().astype(np.uint8))


def surface(name, source, mean, saturation, contrast, turned):
    colour = graded(read(source, "Diffuse"), mean, saturation, contrast)
    normal = np.asarray(read(source, "nor_gl")).astype(np.float64)
    rough = np.asarray(read(source, "arm")).astype(np.float64)[..., 1]
    if turned:
        # The grain runs along the beam. A quarter turn also turns the slopes.
        colour = colour.transpose(Image.ROTATE_90)
        normal, rough = np.rot90(normal), np.rot90(rough)
        normal = np.dstack([255 - normal[..., 1], normal[..., 0], normal[..., 2]])
    # Some photographs lean to one side: on average a surface is flat.
    normal[..., :2] += 127.5 - normal[..., :2].mean(axis=(0, 1))
    normal = normal.clip(0, 255)
    relief = Image.fromarray(np.dstack([normal[..., 0], normal[..., 1], rough]).round().astype(np.uint8))
    colour.save(os.path.join(OUT, f"{name}.webp"), quality=80, method=6)
    relief.save(os.path.join(OUT, f"{name}_relief.webp"), quality=74, method=6)


def ground():
    sheet = Image.new("RGBA", (TILE * 2, TILE * 2))
    for i, (source, contrast) in enumerate(GROUND):
        picture = read(source, "Diffuse")
        c = np.asarray(picture).astype(np.float64) / 255
        colour = graded(picture, "#7a7a7a" if source != "dry_decay_leaves" else "#80756b", 0.35, contrast)
        # How high each spot is: what is lit and what is not in shade.
        grey = c @ LUMA
        shade = np.asarray(read(source, "arm")).astype(np.float64)[..., 0] / 255
        soft = np.asarray(Image.fromarray((grey * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(40))) / 255
        height = np.clip(0.5 + (grey - soft) * 1.7 + (shade - shade.mean()) * 0.8, 0.02, 1)
        height = Image.fromarray((height * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
        colour.putalpha(height)
        sheet.paste(colour.resize((TILE, TILE), Image.LANCZOS), ((i % 2) * TILE, (i // 2) * TILE))
    sheet.save(os.path.join(OUT, "ground.webp"), quality=72, alpha_quality=80, method=6, exact=True)


def bough():
    """One long bough of fir, from photographed twigs: the stem at the left, the tip at the right."""
    whole = photo("fir_tree_01", "twig_diff").convert("RGB")
    whole.putalpha(photo("fir_tree_01", "twig_alpha").convert("L"))
    # Where each twig is in the photograph; they all grow upwards.
    twigs = [whole.crop(box) for box in ((668, 40, 960, 380), (192, 48, 440, 320), (312, 408, 660, 796), (652, 464, 980, 780))]
    chance = random.Random(5)
    wide, tall = 1024, 512
    sheet = Image.new("RGBA", (wide, tall))
    for step in range(30):
        t = step / 29
        x = 40 + t * 850
        reach = (1 - t) ** 0.75 * 215 + 70
        for side in (-1, 1):
            twig = chance.choice(twigs)
            size = reach / twig.height * chance.uniform(0.85, 1.2)
            twig = twig.resize((max(8, int(twig.width * size)), max(8, int(twig.height * size))), Image.LANCZOS)
            # Turned round its foot, which stays on the stem.
            pad = Image.new("RGBA", (twig.height * 2 + 8,) * 2)
            pad.alpha_composite(twig, (pad.width // 2 - twig.width // 2, pad.height // 2 - twig.height))
            pad = pad.rotate(-90 + side * chance.uniform(34, 58) * (1 - t * 0.45), Image.BICUBIC)
            at = (int(x - pad.width / 2), int(tall / 2 + side * 2 - pad.height / 2))
            layer = Image.new("RGBA", sheet.size)
            layer.paste(pad, at)
            sheet.alpha_composite(layer)
    pen = ImageDraw.Draw(sheet)
    pen.polygon([(0, 249), (880, 254), (880, 258), (0, 263)], fill=(58, 47, 38, 255))
    # The colour goes on under what is cut out, or a pale line would show round every needle.
    data = np.asarray(sheet).astype(np.float64)
    seen = data[..., 3:] > 128
    mean = (data[..., :3] * seen).sum(axis=(0, 1)) / seen.sum()
    colour = np.where(seen, data[..., :3], mean)
    out = Image.fromarray(np.dstack([np.clip(colour, 0, 255), data[..., 3]]).astype(np.uint8))
    out.save(os.path.join(OUT, "bough.webp"), quality=82, alpha_quality=90, method=6, exact=True)


def work(name):
    if name == "ground":
        ground()
    elif name == "bough":
        bough()
    else:
        surface(name, *SURFACES[name])


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    # Without names it prepares them all; each one is independent of the rest.
    wanted = sys.argv[1:] or [*SURFACES, "ground", "bough"]
    with ProcessPoolExecutor(max_workers=6) as pool:
        list(pool.map(work, wanted))
    for file in sorted(os.listdir(OUT)):
        print(file.ljust(22), os.path.getsize(os.path.join(OUT, file)) // 1024, "KB")
