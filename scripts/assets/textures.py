"""Recolours the free outfits to the palette of the game and writes them small, as WebP.

    python scripts/assets/textures.py        (needs Pillow and numpy)
"""
import glob
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

CACHE = ".cache/assets"
OUT = f"{CACHE}/build/textures"
OUTFITS = glob.escape(glob.glob(f"{CACHE}/quaternius-outfits/x/*/Textures")[0])
BASE = glob.escape(glob.glob(f"{CACHE}/quaternius-characters/x/*/Base Characters/Textures")[0])
NATURE = glob.escape(f"{CACHE}/quaternius-nature/x/Textures")


def find(folder, name):
    return glob.glob(f"{folder}/**/{name}", recursive=True)[0]


def tint(image, rules, gain=1.0):
    """Moves ranges of hue to another colour, keeping the painted light and shade.

    A rule is (from hue, to hue, colour, how much of the original saturation stays).
    """
    rgb = np.asarray(image.convert("RGB")).astype(np.float32) / 255
    top, low = rgb.max(-1), rgb.min(-1)
    span = np.maximum(top - low, 1e-5)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(top == r, (g - b) / span % 6, np.where(top == g, (b - r) / span + 2, (r - g) / span + 4)) * 60
    saturation = span / np.maximum(top, 1e-5)
    out = rgb.copy()
    for start, end, colour, keep in rules:
        edge = np.clip((hue - start) / 8, 0, 1) * np.clip((end - hue) / 8, 0, 1)
        mask = (edge * np.clip((saturation - 0.12) / 0.15, 0, 1))[..., None]
        light = (rgb @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
        target = np.array(colour, np.float32) / 255
        flat = light * target / max(target @ np.array([0.3, 0.59, 0.11]), 1e-3)
        out = out * (1 - mask) + (flat * (1 - keep) + rgb * keep) * mask
    return Image.fromarray((np.clip(out * gain, 0, 1) * 255).astype(np.uint8))


def wool(image):
    """The pale trousers of the pack look like bare skin from afar: they become grey wool."""
    rgb = np.asarray(image.convert("RGB")).astype(np.float32)
    light = rgb.mean(-1, keepdims=True)
    mask = np.clip((rgb[..., 2:] - 40) / 20, 0, 1) * np.clip((rgb[..., :1] - rgb[..., 2:]) / 20, 0, 1)
    return Image.fromarray(np.clip(rgb * (1 - mask) + light * np.array([0.5, 0.49, 0.47]) * mask, 0, 255).astype(np.uint8))


def save(image, name, size, quality=82):
    image.convert("RGB").resize((size, size), Image.LANCZOS).save(f"{OUT}/{name}.webp", quality=quality, method=6)
    print(name)


def save_leaves(source, name, size):
    """Leaves as a grey drawing with its cut-out: the game gives them the colour of the season."""
    image = Image.open(find(NATURE, source)).convert("RGBA")
    data = np.asarray(image).astype(np.float32)
    alpha = data[..., 3:] / 255
    light = data[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    solid = alpha[..., 0] > 0.5
    low, high = np.percentile(light[solid], (2, 98))
    grey = np.clip((light - low) / max(high - low, 1), 0, 1) * 150 + 95
    # Bleeds the inside colour outwards, so that far leaves do not get a dark rim.
    grey = np.where(solid, grey, grey[solid].mean())
    out = np.dstack([grey, grey, grey, alpha[..., 0] * 255]).astype(np.uint8)
    Image.fromarray(out, "RGBA").resize((size, size), Image.LANCZOS).save(f"{OUT}/{name}.webp", quality=80, method=6, exact=True)
    print(name)


def plain(source, name, size, gain=1.0, grey=0.0, quality=80):
    image = np.asarray(Image.open(find(NATURE, source)).convert("RGB")).astype(np.float32)
    light = (image @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    mixed = np.clip((image * (1 - grey) + light * grey) * gain, 0, 255).astype(np.uint8)
    save(Image.fromarray(mixed), name, size, quality)


def cut_out(source, name, size):
    Image.open(find(NATURE, source)).convert("RGBA").resize((size, size), Image.LANCZOS).save(f"{OUT}/{name}.webp", quality=80, method=6)
    print(name)


SLATE, BARK, MOSS = (62, 84, 92), (74, 60, 50), (88, 98, 70)

JOBS = {
    # The traveller: slate and bark, so the madder cloak is what the eye follows.
    "traveller": lambda: save(tint(Image.open(find(OUTFITS, "T_Ranger_BaseColor.png")), [(68, 118, SLATE, 0.1), (118, 175, BARK, 0.05)], 1.08), "traveller", 1024),
    "mara": lambda: save(tint(wool(Image.open(find(OUTFITS, "T_Peasant_3_BaseColor.png"))), [(185, 235, MOSS, 0.1)], 0.92), "mara", 1024),
    "edric": lambda: save(tint(Image.open(find(OUTFITS, "T_Peasant_BaseColor.png")), [], 1.02), "edric", 1024),
    "ranger_normal": lambda: save(Image.open(find(OUTFITS, "Ranger/T_Ranger_Normal.png")), "ranger_normal", 1024, 88),
    "peasant_normal": lambda: save(Image.open(find(OUTFITS, "Peasant/T_Peasant_Normal.png")), "peasant_normal", 1024, 88),
    "ranger_orm": lambda: save(Image.open(find(OUTFITS, "T_Ranger_ORM.png")), "ranger_orm", 512),
    "peasant_orm": lambda: save(Image.open(find(OUTFITS, "T_Peasant_ORM.png")), "peasant_orm", 512),
    "head_m": lambda: save(Image.open(find(BASE, "T_Superhero_Male_Dark.png")), "head_m", 1024),
    "head_f": lambda: save(Image.open(find(BASE, "T_Superhero_Female_Dark_BaseColor.png")), "head_f", 1024),
    "eyes": lambda: save(Image.open(find(BASE, "T_Eye_Brown.png")), "eyes", 256),
    "hair_1": lambda: save(Image.open(find(BASE, "T_Hair_1_BaseColor.png")), "hair_1", 512),
    "hair_2": lambda: save(Image.open(find(BASE, "T_Hair_2_BaseColor.png")), "hair_2", 512),
    "leaves_oak": lambda: save_leaves("Leaves_NormalTree_C.png", "leaves_oak", 512),
    "leaves_pine": lambda: save_leaves("Leaf_Pine_C.png", "leaves_pine", 256),
    "leaves_twisted": lambda: save_leaves("Leaves_TwistedTree_C.png", "leaves_twisted", 256),
    "herbs": lambda: cut_out("Leaves.png", "herbs", 512),
    "flowers": lambda: cut_out("Flowers.png", "flowers", 256),
    "bark": lambda: plain("Bark_NormalTree.png", "bark", 512, 0.8, 0.55),
    "bark_normal": lambda: plain("Bark_NormalTree_Normal.png", "bark_normal", 512, quality=86),
    "bark_twisted": lambda: plain("Bark_TwistedTree.png", "bark_twisted", 512, 0.85, 0.3),
    "bark_twisted_normal": lambda: plain("Bark_TwistedTree_Normal.png", "bark_twisted_normal", 512, quality=86),
    "bark_dead": lambda: plain("Bark_DeadTree.png", "bark_dead", 256, 1.0, 0.3),
    "rocks": lambda: plain("Rocks_Diffuse.png", "rocks", 1024, 0.95, 0.35),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    with ThreadPoolExecutor(6) as pool:
        for job in [pool.submit(work) for work in JOBS.values()]:
            job.result()
