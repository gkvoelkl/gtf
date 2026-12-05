"""Prozedurales Pixel-Art-Tileset im Stil früher Top-down-Crime-Spiele.

Jede Zelle bekommt ein Bild passend zu ihren Nachbarn (Gehsteige, Schatten, Dachkanten,
Ufermauern, Brückengeländer, Fahrbahnmarkierungen). Gleiche Kombinationen teilen sich ein
Tile; das Ergebnis ist ein Atlas mit 1 px Rand + 2 px Abstand (extrudiert gegen Nähte).

Ein Tile ist 8 px = 2,5 m (3,2 px/m). Gehsteige, Mauern und Dachkanten behalten ihre Pixelbreite aus der
16-px-Zeit, sind also in Metern gleich groß; ein Tile zeigt nur noch die Hälfte davon.
"""
from __future__ import annotations

import hashlib
import math

import numpy as np
from PIL import Image, ImageDraw

TS = 8
MARGIN, SPACING = 1, 2

N, E, S, W = 1, 2, 4, 8
NE, SE, SW, NW = 16, 32, 64, 128

ASPHALT = (56, 58, 64)
SIDEWALK = (148, 146, 138)
SIDEWALK_JOINT = (126, 124, 117)
CURB = (196, 194, 184)
MARK_WHITE = (232, 232, 220)
MARK_YELLOW = (236, 196, 64)
COBBLE = (146, 140, 132)
PLAZA = (206, 190, 158)
FOOTPATH = (178, 164, 128)
GRASS = (72, 128, 60)
WATER = (32, 74, 122)
WALL_STONE = (128, 120, 106)
LANDMARK = (226, 186, 52)

ROOF_PALETTES = [
    ("tiles", (154, 74, 52)),     # Ziegel rot
    ("tiles", (126, 62, 46)),     # Ziegel dunkel
    ("tiles", (166, 104, 62)),    # Ziegel ocker
    ("flat", (170, 156, 128)),    # Flachdach Kies
    ("tiles", (112, 78, 58)),     # Ziegel braun
]
YARD = (84, 92, 64)


def shade(rgb, d):
    return tuple(max(0, min(255, c + d)) for c in rgb)


def rng_for(key) -> np.random.Generator:
    h = hashlib.md5(repr(key).encode()).digest()
    return np.random.default_rng(int.from_bytes(h[:8], "little"))


def noise_fill(rgb, amount: int, rng) -> np.ndarray:
    base = np.empty((TS, TS, 4), dtype=np.int16)
    base[..., :3] = rgb
    base[..., 3] = 255
    base[..., :3] += rng.integers(-amount, amount + 1, size=(TS, TS, 1))
    return base


def to_img(a: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")


def darken(a: np.ndarray, x0, y0, x1, y1, factor: float):
    a[y0:y1, x0:x1, :3] = (a[y0:y1, x0:x1, :3] * factor).astype(np.int16)


def apply_shadow(a: np.ndarray, shadow: int):
    """Schlagschatten von Gebäuden im Norden/Westen (Licht von Südosten)."""
    w = 3
    if shadow & N:
        darken(a, 0, 0, TS, w, 0.62)
    if shadow & W:
        darken(a, 0, 0 if not shadow & N else w, w, TS, 0.62)
    if shadow & NW and not shadow & (N | W):
        darken(a, 0, 0, w, w, 0.62)


# ---------------------------------------------------------------- Painter
def paint_road(key) -> np.ndarray:
    _k, edges, corners, shadow, mark, variant = key
    rng = rng_for(key)
    a = noise_fill(ASPHALT, 4, rng)
    # Flickstellen/Risse
    if rng.random() < 0.35:
        x, y = rng.integers(1, TS - 2, size=2)
        a[y, x:x + 2, :3] -= 10
    img = to_img(a)
    d = ImageDraw.Draw(img)
    sw = 3  # Gehsteigbreite in px (≈ 0,95 m je Tile-Kante)
    rects = []
    if edges & N:
        rects.append((0, 0, TS - 1, sw - 1, "h", sw - 1))
    if edges & S:
        rects.append((0, TS - sw, TS - 1, TS - 1, "h", TS - sw))
    if edges & W:
        rects.append((0, 0, sw - 1, TS - 1, "v", sw - 1))
    if edges & E:
        rects.append((TS - sw, 0, TS - 1, TS - 1, "v", TS - sw))
    corner_rects = []
    if corners & NW:
        corner_rects.append((0, 0, sw - 1, sw - 1))
    if corners & NE:
        corner_rects.append((TS - sw, 0, TS - 1, sw - 1))
    if corners & SW:
        corner_rects.append((0, TS - sw, sw - 1, TS - 1))
    if corners & SE:
        corner_rects.append((TS - sw, TS - sw, TS - 1, TS - 1))
    for x0, y0, x1, y1, *_ in rects:
        d.rectangle([x0, y0, x1, y1], fill=SIDEWALK)
    for x0, y0, x1, y1 in corner_rects:
        d.rectangle([x0, y0, x1, y1], fill=SIDEWALK)
    # Plattenfugen
    for x0, y0, x1, y1, ori, _c in rects:
        if ori == "h":
            for x in range(x0 + 3, x1, 4):
                d.line([x, y0, x, y1], fill=SIDEWALK_JOINT)
        else:
            for y in range(y0 + 3, y1, 4):
                d.line([x0, y, x1, y], fill=SIDEWALK_JOINT)
    # Bordsteinkante zur Fahrbahn
    for x0, y0, x1, y1, ori, c in rects:
        if ori == "h":
            d.line([x0 if not edges & W else sw - 1, c, x1 if not edges & E else TS - sw, c], fill=CURB)
        else:
            d.line([c, y0 if not edges & N else sw - 1, c, y1 if not edges & S else TS - sw], fill=CURB)
    for x0, y0, x1, y1 in corner_rects:
        cx = x1 if x0 == 0 else x0
        cy = y1 if y0 == 0 else y0
        d.line([x0, cy, x1, cy], fill=CURB)
        d.line([cx, y0, cx, y1], fill=CURB)
    # Markierungen
    if mark in ("h", "v", "d1", "d2"):
        col = MARK_YELLOW if variant >= 10 else MARK_WHITE
        # Mittelstreifen: Strich 4 px, Lücke 4 px (wie bisher 8/8 auf 16 px, hier je Tile halbiert)
        c = TS // 2 - 1
        if mark == "h":
            d.rectangle([2, c, 5, c + 1], fill=col)
        elif mark == "v":
            d.rectangle([c, 2, c + 1, 5], fill=col)
        elif mark == "d1":  # von links unten nach rechts oben
            for i in range(2, 6):
                d.rectangle([i, TS - 1 - i, i + 1, TS - i], fill=col)
        else:
            for i in range(2, 6):
                d.rectangle([i, i, i + 1, i + 1], fill=col)
    elif mark in ("zh", "zv"):
        # Zebrastreifen: Balken parallel zur Fahrtrichtung
        for k in range(1, TS, 4):
            if mark == "zh":
                d.rectangle([0, k, TS - 1, k + 1], fill=MARK_WHITE)
            else:
                d.rectangle([k, 0, k + 1, TS - 1], fill=MARK_WHITE)
    a = np.array(img).astype(np.int16)
    apply_shadow(a, shadow)
    return a


def paint_cobble(key) -> np.ndarray:
    _k, shadow, variant = key
    rng = rng_for(key)
    a = np.empty((TS, TS, 4), dtype=np.int16)
    a[..., :3] = shade(COBBLE, -38)
    a[..., 3] = 255
    off = variant % 2
    for row in range(0, TS, 4):
        shift = 2 if (row // 4 + off) % 2 else 0
        for col in range(-2, TS, 4):
            x0 = col + shift
            j = int(rng.integers(-12, 13))
            x_a, x_b = max(0, x0), min(TS, x0 + 3)
            if x_b > x_a:
                a[row:row + 3, x_a:x_b, :3] = shade(COBBLE, j)
                a[row, x_a:x_b, :3] = shade(COBBLE, j + 14)
    apply_shadow(a, shadow)
    return a


def paint_plaza(key) -> np.ndarray:
    _k, shadow, variant = key
    rng = rng_for(key)
    a = noise_fill(PLAZA, 3, rng)
    joint = shade(PLAZA, -26)
    o = 4 * (variant % 2)
    for k in range(o, TS, 8):
        a[k, :, :3] = joint
    for k in range(0, TS, 8):
        a[:, k, :3] = joint
    apply_shadow(a, shadow)
    return a


def paint_footpath(key) -> np.ndarray:
    _k, shadow, _v = key
    rng = rng_for(key)
    a = noise_fill(FOOTPATH, 3, rng)
    pts = rng.integers(0, TS, size=(4, 2))
    for y, x in pts:
        a[y, x, :3] = shade(FOOTPATH, int(rng.choice([-24, 18])))
    apply_shadow(a, shadow)
    return a


def paint_grass(key) -> np.ndarray:
    _k, shadow, variant = key
    rng = rng_for(key)
    a = noise_fill(GRASS, 3, rng)
    for y, x in rng.integers(0, TS, size=(3, 2)):
        a[y, x, :3] = shade(GRASS, 22)
        if y + 1 < TS:
            a[y + 1, x, :3] = shade(GRASS, -14)
    if variant == 3:  # Busch
        img = to_img(a)
        d = ImageDraw.Draw(img)
        cx, cy = rng.integers(3, 5, size=2)
        d.ellipse([cx - 3, cy - 2, cx + 2, cy + 3], fill=(34, 70, 36))
        d.ellipse([cx - 3, cy - 3, cx + 1, cy + 1], fill=(52, 104, 46))
        d.point([(cx - 1, cy - 1)], fill=(84, 140, 70))
        a = np.array(img).astype(np.int16)
    apply_shadow(a, shadow)
    return a


def paint_rail(key) -> np.ndarray:
    """Gleisbett: Schotter, Schwellen, zwei Schienen (Ost-West)."""
    _k, shadow, variant = key
    rng = rng_for(key)
    a = noise_fill((112, 104, 94), 8, rng)
    for x in range(1 + variant, TS, 4):
        a[0:7, x:x + 2, :3] = (92, 66, 44)
    for y in (1, 5):
        a[y, :, :3] = (196, 198, 204)
        a[y + 1, :, :3] = (90, 92, 98)
    apply_shadow(a, shadow)
    return a


def paint_water(key) -> np.ndarray:
    _k, variant = key
    rng = rng_for(key)
    a = noise_fill(WATER, 2, rng)
    if rng.random() < 0.5:
        x, y = rng.integers(0, TS - 4), rng.integers(1, TS - 1)
        a[y, x:x + 4, :3] = shade(WATER, 26)
        a[y + 1, x + 1:x + 3, :3] = shade(WATER, -10)
    _ = variant
    return a


def paint_shore(key) -> np.ndarray:
    """Wasser mit Ufermauer auf den Landseiten."""
    _k, land, variant = key
    a = paint_water(("water", variant))
    img = to_img(a)
    d = ImageDraw.Draw(img)
    wd = 3
    stone_dark = shade(WALL_STONE, -40)
    if land & N:
        d.rectangle([0, 0, TS - 1, wd - 1], fill=WALL_STONE)
        d.line([0, wd - 1, TS - 1, wd - 1], fill=stone_dark)
        for x in range(2, TS, 5):
            d.line([x, 0, x, wd - 2], fill=stone_dark)
    if land & S:
        d.rectangle([0, TS - wd, TS - 1, TS - 1], fill=WALL_STONE)
        d.line([0, TS - wd, TS - 1, TS - wd], fill=stone_dark)
        for x in range(2, TS, 5):
            d.line([x, TS - wd + 1, x, TS - 1], fill=stone_dark)
    if land & W:
        d.rectangle([0, 0, wd - 1, TS - 1], fill=WALL_STONE)
        d.line([wd - 1, 0, wd - 1, TS - 1], fill=stone_dark)
    if land & E:
        d.rectangle([TS - wd, 0, TS - 1, TS - 1], fill=WALL_STONE)
        d.line([TS - wd, 0, TS - wd, TS - 1], fill=stone_dark)
    if not land & (N | S | E | W):
        # nur diagonal Land: kleiner Mauerpfeiler
        for bit, (x, y) in ((NW, (0, 0)), (NE, (TS - wd, 0)), (SW, (0, TS - wd)), (SE, (TS - wd, TS - wd))):
            if land & bit:
                d.rectangle([x, y, x + wd - 1, y + wd - 1], fill=WALL_STONE)
    return np.array(img).astype(np.int16)


def paint_yard(key) -> np.ndarray:
    """Hinterhof innerhalb eines Blocks (nicht befahrbar)."""
    _k, open_sides, variant = key
    rng = rng_for(key)
    a = noise_fill(YARD, 5, rng)
    for y, x in rng.integers(0, TS, size=(2, 2)):
        a[y, x, :3] = shade(YARD, 20)
    _ = variant
    apply_shadow(a, open_sides)
    return a


def paint_roof(key) -> np.ndarray:
    kind, palette, open_sides, seams, detail = key
    rng = rng_for(key)
    if kind == "landmark":
        style, base = "landmark", LANDMARK
    else:
        style, base = ROOF_PALETTES[palette]
    a = noise_fill(base, 3, rng)
    if style == "tiles":
        for y in range(1, TS, 3):
            a[y, :, :3] = shade(base, -22)
    elif style == "landmark":
        for k in range(0, TS, 4):
            a[k, :, :3] = shade(base, -30)
            a[:, k, :3] = shade(base, -18)
    img = to_img(a)
    d = ImageDraw.Draw(img)
    if detail == 1 and style == "flat":
        x, y = rng.integers(1, 3, size=2)
        d.rectangle([x, y, x + 4, y + 3], fill=(150, 152, 158), outline=(70, 72, 78))
        d.line([x + 1, y + 1, x + 3, y + 1], fill=(110, 112, 118))
    elif detail == 1 and style == "tiles":
        x, y = rng.integers(2, 4, size=2)
        d.rectangle([x, y, x + 2, y + 2], fill=(90, 84, 80))  # Kamin
        d.point([(x + 1, y + 1)], fill=(40, 36, 34))
    elif detail == 2 and style != "landmark":
        x, y = rng.integers(1, 3, size=2)
        d.rectangle([x, y, x + 3, y + 3], fill=(120, 150, 170), outline=(60, 70, 80))  # Dachfenster
    hi = shade(base, 40)
    lo = shade(base, -70)
    wall = shade(base, -95)
    # Fassaden (Pseudo-3D) unten und rechts, Brüstungskanten oben und links
    if open_sides & S:
        d.rectangle([0, TS - 3, TS - 1, TS - 1], fill=wall)
        for x in range(1, TS, 4):
            d.rectangle([x, TS - 2, x + 1, TS - 2], fill=(200, 180, 110) if rng.random() < 0.35 else (40, 44, 52))
    if open_sides & E:
        d.rectangle([TS - 2, 0, TS - 1, TS - 1 if not open_sides & S else TS - 4], fill=wall)
    if open_sides & N:
        d.line([0, 0, TS - 1, 0], fill=lo)
        d.line([0, 1, TS - 1, 1], fill=hi)
    if open_sides & W:
        d.line([0, 0, 0, TS - 1], fill=lo)
        d.line([1, 0, 1, TS - 1], fill=hi)
    # Grenze zum Nachbarhaus: Brandwand als dunkle Fuge mit heller Kante
    if seams & N:
        d.line([0, 0, TS - 1, 0], fill=(52, 44, 40))
        d.line([0, 1, TS - 1, 1], fill=hi)
    if seams & W:
        d.line([0, 0, 0, TS - 1], fill=(52, 44, 40))
        d.line([1, 0, 1, TS - 1], fill=hi)
    return np.array(img).astype(np.int16)


def paint_bridge(key) -> np.ndarray:
    kind, along, sides, variant = key
    rng = rng_for(key)
    if kind == "bridge_stone":
        a = paint_cobble(("alley", 0, variant))
        rail, rail_dark = (206, 196, 172), (110, 100, 84)
    elif kind == "bridge_iron":
        a = noise_fill(ASPHALT, 4, rng)
        rail, rail_dark = (92, 108, 132), (40, 48, 62)
    else:
        a = noise_fill((150, 110, 70), 4, rng)
        for k in range(0, TS, 3):
            if along == "v":
                a[k, :, :3] = (110, 78, 48)
            else:
                a[:, k, :3] = (110, 78, 48)
        rail, rail_dark = (120, 86, 54), (70, 48, 30)
    img = to_img(a)
    d = ImageDraw.Draw(img)
    for bit, box in ((W, (0, 0, 1, TS - 1)), (E, (TS - 2, 0, TS - 1, TS - 1)),
                     (N, (0, 0, TS - 1, 1)), (S, (0, TS - 2, TS - 1, TS - 1))):
        if sides & bit:
            d.rectangle(box, fill=rail, outline=rail_dark)
            if kind == "bridge_iron":
                x0, y0, x1, y1 = box
                for k in range(0, TS, 4):
                    if x1 - x0 < y1 - y0:
                        d.point([(x0, k + 1)], fill=(170, 180, 196))
                    else:
                        d.point([(k + 1, y0)], fill=(170, 180, 196))
    return np.array(img).astype(np.int16)


PAINTERS = {
    "road": paint_road,
    "alley": paint_cobble,
    "plaza": paint_plaza,
    "footpath": paint_footpath,
    "grass": paint_grass,
    "water": paint_water,
    "shore": paint_shore,
    "building": paint_roof,
    "landmark": paint_roof,
    "yard": paint_yard,
    "rail": paint_rail,
    "bridge_stone": paint_bridge,
    "bridge_iron": paint_bridge,
    "footbridge": paint_bridge,
}


class Atlas:
    """Sammelt eindeutige Tile-Bilder; liefert Tiled-gid (firstgid 1) je Schlüssel."""

    def __init__(self):
        self.keys: list[tuple] = []
        self.kinds: list[str] = []
        self.index: dict[tuple, int] = {}
        self.images: list[np.ndarray] = []

    def gid(self, key: tuple, kind: str) -> int:
        if key not in self.index:
            painter = PAINTERS[key[0]]
            self.index[key] = len(self.keys)
            self.keys.append(key)
            self.kinds.append(kind)
            self.images.append(painter(key))
        return self.index[key] + 1

    def tile_image(self, gid: int) -> np.ndarray:
        return self.images[gid - 1]

    def save(self, path, columns: int = 64) -> tuple[int, int, int]:
        n = len(self.images)
        rows = math.ceil(n / columns)
        step = TS + SPACING
        w = MARGIN * 2 + columns * step - SPACING
        h = MARGIN * 2 + rows * step - SPACING
        sheet = np.zeros((h, w, 4), dtype=np.uint8)
        for i, im in enumerate(self.images):
            x = MARGIN + (i % columns) * step
            y = MARGIN + (i // columns) * step
            tile = np.clip(im, 0, 255).astype(np.uint8)
            # extrudieren: Randpixel 1 px nach außen kopieren
            padded = np.pad(tile, ((1, 1), (1, 1), (0, 0)), mode="edge")
            sheet[y - 1:y + TS + 1, x - 1:x + TS + 1] = padded
        Image.fromarray(sheet, "RGBA").save(path, optimize=True)
        return w, h, columns
