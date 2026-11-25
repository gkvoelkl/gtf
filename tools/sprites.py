#!/usr/bin/env python3
"""Zeichnet die Pixel-Art-Sprites (Fahrzeuge, Figuren, Lokale) als Atlas.

Eigene Grafiken, Pixel für Pixel per Code – keine fremden Vorlagen, keine echten Marken.
Fahrzeuge und Ladenfronten sind in doppelter Auflösung gezeichnet (im Spiel mit Maßstab 0,5),
damit beim starken Hineinzoomen Details erhalten bleiben.

Ergebnis: public/sprites/sprites.png + sprites.json (Phaser-Atlas, JSON-Hash)
          docs/sprites-preview.png (alle Sprites vergrößert)
Aufruf:   python3 tools/sprites.py
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "sprites"
PREVIEW = ROOT / "docs" / "sprites-preview.png"

T = (0, 0, 0, 0)
SHADOW = (0, 0, 0, 90)
OUTLINE = (24, 20, 28, 255)


def rgb(h: int, a: int = 255):
    return ((h >> 16) & 255, (h >> 8) & 255, h & 255, a)


def shade(c, f: float):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (c[3],)


class Canvas:
    def __init__(self, w: int, h: int):
        self.img = Image.new("RGBA", (w, h), T)
        self.d = ImageDraw.Draw(self.img)

    def rect(self, x, y, w, h, c):
        if w > 0 and h > 0:
            self.d.rectangle([x, y, x + w - 1, y + h - 1], fill=c)

    def px(self, x, y, c):
        if 0 <= x < self.img.width and 0 <= y < self.img.height:
            self.img.putpixel((x, y), c)

    def ellipse(self, x, y, w, h, c, outline=None):
        self.d.ellipse([x, y, x + w - 1, y + h - 1], fill=c, outline=outline)

    def poly(self, pts, c, outline=None):
        self.d.polygon(pts, fill=c, outline=outline)

    def outline(self, color=OUTLINE):
        """1-px-Umriss um alle nicht transparenten Pixel (Pixel-Art-Look)."""
        src = self.img.copy()
        w, h = src.size
        for y in range(h):
            for x in range(w):
                if src.getpixel((x, y))[3] > 0:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and src.getpixel((nx, ny))[3] > 200:
                        self.img.putpixel((x, y), color)
                        break


# ------------------------------------------------------------------ Essen (12 × 12, für Ladenschilder)

def food_icon(kind: str) -> Image.Image:
    c = Canvas(12, 12)
    if kind == "pizza":
        c.poly([(1, 1), (10, 1), (6, 11)], rgb(0xf6c945))
        c.rect(1, 1, 10, 2, rgb(0xc98a3a))
        for x, y in ((4, 4), (7, 4), (6, 7)):
            c.rect(x, y, 2, 2, rgb(0xd0342c))
    elif kind == "burger":
        c.ellipse(1, 1, 10, 5, rgb(0xe0a24c))
        c.px(4, 2, rgb(0xfff2c0)); c.px(7, 3, rgb(0xfff2c0))
        c.rect(1, 6, 10, 1, rgb(0x5cb85c))
        c.rect(1, 7, 10, 2, rgb(0x6b3a1e))
        c.rect(1, 9, 10, 2, rgb(0xd8964a))
    elif kind == "fries":
        for i, x in enumerate((3, 5, 7, 9)):
            c.rect(x - 1, 1 + (i % 2), 1, 6, rgb(0xffd84a))
        c.poly([(2, 5), (10, 5), (9, 11), (3, 11)], rgb(0xd0342c))
        c.rect(5, 7, 3, 2, rgb(0xffd84a))
    elif kind == "doener":
        c.poly([(2, 1), (10, 1), (7, 11), (5, 11)], rgb(0xe8c88a))
        c.rect(3, 2, 6, 2, rgb(0x8a4b25)); c.rect(4, 4, 4, 1, rgb(0x5cb85c)); c.rect(4, 5, 4, 2, rgb(0x8a4b25))
        c.rect(5, 7, 2, 1, rgb(0xd0342c))
    elif kind == "taco":
        c.ellipse(1, 3, 10, 12, rgb(0xf0c24a))
        c.rect(0, 9, 12, 3, T)
        c.rect(3, 3, 6, 2, rgb(0x5cb85c)); c.px(4, 2, rgb(0xd0342c)); c.px(7, 2, rgb(0xd0342c))
    elif kind == "wurst":
        c.ellipse(0, 4, 12, 5, rgb(0x9a4a28))
        for x in range(2, 10, 2):
            c.px(x, 5, rgb(0xffd23a)); c.px(x + 1, 6, rgb(0xffd23a))
    elif kind == "salad":
        c.ellipse(1, 5, 10, 6, rgb(0xf2f2f2))
        for x, y, col in ((3, 3, 0x5cb85c), (6, 2, 0x7ed957), (8, 4, 0x3f9a3f), (5, 4, 0xd0342c)):
            c.ellipse(x - 1, y, 4, 4, rgb(col))
    elif kind == "bowl":
        c.ellipse(1, 5, 10, 6, rgb(0x3f7fd0))
        c.rect(2, 4, 8, 2, rgb(0xf6e7c1))
        c.px(3, 3, rgb(0xff8a3a)); c.px(5, 3, rgb(0x5cb85c)); c.px(8, 3, rgb(0xd0342c)); c.px(6, 4, rgb(0x8a4b25))
    elif kind == "donut":
        c.ellipse(1, 2, 10, 9, rgb(0xd09a5a))
        c.ellipse(1, 2, 10, 7, rgb(0xff7ab8))
        c.ellipse(4, 5, 4, 3, T)
        for x, y, col in ((3, 4, 0xffffff), (7, 3, 0x3fa9ff), (8, 6, 0xffd23a)):
            c.px(x, y, rgb(col))
    elif kind == "ice":
        c.poly([(3, 6), (9, 6), (6, 11)], rgb(0xd9a35a))
        c.ellipse(2, 1, 5, 5, rgb(0xff9ac8)); c.ellipse(5, 1, 5, 5, rgb(0xfff3d6))
    c.outline()
    return c.img


# ------------------------------------------------------------------ Fahrzeuge (2-fach, Front nach Osten)

def car(body, roof, accent, police=False, light=0) -> Image.Image:
    """Karosserie 26 × 14 (Weltgröße 13 × 7), dazu 2 px Schatten nach Südosten -> 28 × 16."""
    c = Canvas(28, 16)
    c.rect(2, 2, 26, 14, SHADOW)
    c.rect(0, 1, 26, 12, body)                       # Karosserie
    c.rect(1, 0, 24, 14, body)
    c.rect(1, 0, 24, 1, shade(body, 1.2)); c.rect(1, 13, 24, 1, shade(body, 0.7))
    c.rect(3, 0, 3, 1, rgb(0x1a1a1a)); c.rect(19, 0, 3, 1, rgb(0x1a1a1a))       # Reifen (sichtbar)
    c.rect(3, 13, 3, 1, rgb(0x1a1a1a)); c.rect(19, 13, 3, 1, rgb(0x1a1a1a))
    c.rect(16, 2, 4, 10, rgb(0x2a3550)); c.rect(17, 3, 1, 3, rgb(0x6f8fc0))     # Windschutzscheibe
    c.rect(5, 2, 3, 10, rgb(0x2f3a58))                                           # Heckscheibe
    c.rect(8, 2, 8, 10, roof)                                                    # Dach
    c.rect(8, 2, 8, 1, shade(roof, 1.2))
    c.rect(25, 2, 1, 2, rgb(0xfff6b0)); c.rect(25, 10, 1, 2, rgb(0xfff6b0))      # Scheinwerfer
    c.rect(0, 2, 1, 2, rgb(0xd01818)); c.rect(0, 10, 1, 2, rgb(0xd01818))        # Rücklichter
    if police:
        c.rect(1, 6, 24, 2, accent)                                              # Streifen
        on_a, on_b = (rgb(0x3fa9ff), rgb(0x5a1010)) if light == 0 else (rgb(0x10305a), rgb(0xff4040))
        c.rect(11, 3, 2, 4, on_a); c.rect(11, 7, 2, 4, on_b)                     # Lichtbalken
        c.rect(13, 3, 1, 8, rgb(0xcfd5e0))
    else:
        c.rect(10, 4, 4, 6, rgb(0x8a5a2a)); c.rect(10, 4, 4, 1, rgb(0xb07a3a))   # Pizzakarton
        c.px(11, 6, rgb(0xd0342c)); c.px(12, 7, rgb(0xf6c945))
        c.rect(2, 11, 2, 1, rgb(0x8a4a2a)); c.rect(22, 1, 2, 1, rgb(0x8a4a2a))   # Rost (Klapperkiste)
        c.px(20, 12, rgb(0x8a4a2a))
    return c.img


def scooter() -> Image.Image:
    """Roller mit Rosa (pinker Helm) und Rico dahinter: 16 × 8 (Welt 8 × 4) + Schatten -> 18 × 10."""
    c = Canvas(18, 10)
    c.rect(2, 2, 16, 8, SHADOW)
    c.rect(1, 3, 14, 3, rgb(0x2ad4c4)); c.rect(1, 3, 14, 1, rgb(0x7af0e4))
    c.rect(0, 2, 3, 5, rgb(0x1a1a1a)); c.rect(13, 2, 3, 5, rgb(0x1a1a1a))     # Räder
    c.rect(12, 1, 1, 7, rgb(0x9aa3b5))                                        # Lenker
    c.ellipse(7, 1, 5, 6, rgb(0xff3ea5)); c.px(10, 3, rgb(0xffd0e8))          # Rosa (Helm)
    c.ellipse(3, 1, 5, 6, rgb(0x2b2b33)); c.px(5, 2, rgb(0x5a5a66))           # Rico (schwarzer Helm)
    c.rect(15, 4, 1, 1, rgb(0xfff6b0))
    return c.img


def taco_truck() -> Image.Image:
    """Taco-Truck (Welt 15 × 8) + Schatten -> 32 × 18."""
    c = Canvas(32, 18)
    c.rect(2, 2, 30, 16, SHADOW)
    c.rect(0, 0, 30, 16, rgb(0xf0c24a)); c.rect(0, 0, 30, 1, rgb(0xffe08a)); c.rect(0, 15, 30, 1, rgb(0xb08a2a))
    c.rect(22, 2, 6, 12, rgb(0xe0a83a)); c.rect(25, 3, 2, 10, rgb(0x2a3550))   # Fahrerhaus + Scheibe
    for x in range(1, 21, 4):                                                 # Markise (Dach von oben)
        c.rect(x, 1, 2, 14, rgb(0xd0342c))
    taco = food_icon("taco")
    c.img.alpha_composite(taco, (6, 2))
    c.rect(29, 3, 1, 2, rgb(0xfff6b0)); c.rect(29, 11, 1, 2, rgb(0xfff6b0))
    return c.img


def heli() -> Image.Image:
    """Polizei-Hubschrauber von oben (Welt 16 × 10) -> 32 × 20; der Rotor wird im Spiel gezeichnet."""
    c = Canvas(32, 20)
    c.ellipse(10, 3, 18, 14, rgb(0x1f3f8f))
    c.ellipse(20, 6, 8, 8, rgb(0x9fd3ff)); c.px(23, 8, rgb(0xffffff))        # Kanzel
    c.rect(0, 9, 12, 2, rgb(0xf4f6fb)); c.rect(0, 5, 3, 10, rgb(0xf4f6fb))   # Heckausleger
    c.rect(12, 9, 10, 2, rgb(0xf4f6fb))                                       # Streifen
    c.rect(14, 2, 2, 1, rgb(0x2a2a2a)); c.rect(14, 17, 2, 1, rgb(0x2a2a2a))  # Kufen
    c.rect(22, 2, 2, 1, rgb(0x2a2a2a)); c.rect(22, 17, 2, 1, rgb(0x2a2a2a))
    c.outline()
    return c.img


# ------------------------------------------------------------------ Ladenfronten (2-fach, 44 × 36)

def storefront(wall, awning_a, awning_b, icon: Image.Image | None, door=0x5a3a22) -> Image.Image:
    c = Canvas(44, 36)
    c.rect(2, 4, 42, 32, SHADOW)
    c.rect(0, 10, 42, 24, wall)                                   # Fassade
    c.rect(0, 10, 42, 1, shade(wall, 1.15))
    c.rect(3, 20, 18, 11, rgb(0x2a3550)); c.rect(4, 21, 6, 4, rgb(0x6f8fc0))   # Schaufenster
    c.rect(26, 18, 12, 16, rgb(door)); c.rect(35, 26, 1, 2, rgb(0xf6c945))     # Tür
    for i, x in enumerate(range(0, 42, 6)):                       # Markise mit Wellenkante
        c.rect(x, 12, 6, 5, awning_a if i % 2 == 0 else awning_b)
        c.ellipse(x, 15, 6, 4, awning_a if i % 2 == 0 else awning_b)
    c.rect(4, 0, 34, 11, rgb(0xfff3d6)); c.rect(4, 0, 34, 1, rgb(0xffffff))    # Schild
    c.rect(4, 10, 34, 1, shade(rgb(0xfff3d6), 0.7))
    if icon is not None:
        big = icon.resize((icon.width * 2 // 2, icon.height * 2 // 2), Image.NEAREST)
        c.img.alpha_composite(big, (15, 0)); c.img.alpha_composite(big, (27, 0))
    c.outline()
    return c.img


def hideout_door(color) -> Image.Image:
    """Versteck eines Bosses: unauffällige Tür mit farbiger Lampe (44 × 36)."""
    c = Canvas(44, 36)
    c.rect(2, 4, 42, 32, SHADOW)
    c.rect(0, 6, 42, 28, rgb(0x6a5a52)); c.rect(0, 6, 42, 1, rgb(0x8a7a70))
    for y in range(9, 33, 4):                                     # Mauerwerk
        for x in range((y // 4 % 2) * 5, 42, 10):
            c.rect(x, y, 9, 1, rgb(0x5a4a44))
    c.rect(15, 12, 12, 22, rgb(0x2a1e18)); c.rect(16, 13, 10, 20, rgb(0x4a3022))
    c.px(24, 23, rgb(0xf6c945))
    c.ellipse(18, 2, 6, 6, color); c.px(20, 3, rgb(0xffffff))     # Lampe in Boss-Farbe
    c.outline()
    return c.img


def garage() -> Image.Image:
    c = Canvas(44, 36)
    c.rect(2, 4, 42, 32, SHADOW)
    c.rect(0, 4, 42, 30, rgb(0x7a7f8a))
    c.rect(4, 10, 34, 24, rgb(0x9aa0ab))
    for y in range(12, 34, 3):
        c.rect(4, y, 34, 1, rgb(0x6a707a))                        # Rolltor
    c.rect(10, 0, 22, 8, rgb(0xffd23a)); c.rect(10, 0, 22, 1, rgb(0xffe88a))
    c.rect(14, 3, 3, 2, rgb(0x2a2a2a)); c.rect(19, 2, 4, 4, rgb(0x2a2a2a)); c.rect(25, 3, 3, 2, rgb(0x2a2a2a))  # Werkzeug
    c.outline()
    return c.img


def carwash() -> Image.Image:
    c = storefront(rgb(0x3f8fc0), rgb(0x00bedc), rgb(0xffffff), None, door=0x2a3550)
    cv = Canvas(44, 36); cv.img = c; cv.d = ImageDraw.Draw(c)
    for x, y, r in ((12, 3, 4), (20, 2, 5), (29, 3, 4)):          # Seifenblasen auf dem Schild
        cv.ellipse(x, y, r, r, rgb(0xbfeaff), outline=rgb(0x3fa9ff))
    return c


def wigshop() -> Image.Image:
    c = storefront(rgb(0xb06ab0), rgb(0xff3ea5), rgb(0xffd23a), None)
    cv = Canvas(44, 36); cv.img = c; cv.d = ImageDraw.Draw(c)
    cv.ellipse(13, 1, 8, 8, rgb(0xffd23a)); cv.ellipse(23, 1, 8, 8, rgb(0x8a4a2a))   # zwei Perücken
    cv.rect(15, 6, 4, 2, rgb(0xe8b89a)); cv.rect(25, 6, 4, 2, rgb(0xe8b89a))
    cv.rect(16, 8, 2, 1, rgb(0x2a1a1a)); cv.rect(26, 8, 2, 1, rgb(0x2a1a1a))          # Schnurrbart
    return c


# ------------------------------------------------------------------ Porträts (32 × 32)

def portrait(bg, skin, hair, style: str) -> Image.Image:
    c = Canvas(32, 32)
    c.ellipse(0, 0, 32, 32, bg)
    c.ellipse(2, 2, 28, 28, shade(bg, 1.15))
    c.rect(8, 25, 16, 7, shade(bg, 0.6))                          # Schultern
    c.ellipse(9, 7, 14, 17, skin)                                 # Kopf
    eye = rgb(0x1a1a1a)
    c.px(13, 14, eye); c.px(18, 14, eye)
    c.rect(14, 20, 4, 1, rgb(0x8a2a2a))                           # Mund
    if style == "rico":
        c.rect(9, 6, 14, 4, hair); c.rect(8, 8, 2, 6, hair)       # Tolle
        c.rect(10, 18, 12, 5, shade(skin, 0.85))                  # Bartschatten
        c.rect(14, 20, 4, 1, rgb(0x6a1a1a))
        c.rect(11, 25, 10, 2, rgb(0xf6c945))                      # Goldkette
        c.rect(8, 9, 16, 2, rgb(0xd0342c))                        # Stirnband
    elif style == "rosa":
        c.ellipse(7, 4, 18, 12, hair); c.rect(7, 10, 4, 12, hair); c.rect(21, 10, 4, 12, hair)
        c.rect(11, 13, 10, 3, rgb(0x1a1a1a)); c.rect(12, 13, 3, 1, rgb(0x6f8fc0))   # Sonnenbrille
        c.rect(14, 20, 4, 2, rgb(0xff3060))                       # Lippenstift
    elif style == "fettucini":
        c.rect(7, 4, 18, 5, rgb(0x1a1a1a)); c.rect(10, 1, 12, 4, rgb(0x1a1a1a))   # Hut
        c.rect(10, 4, 12, 1, rgb(0xd0342c))
        c.rect(11, 18, 10, 2, hair)                               # Schnurrbart
        c.rect(15, 25, 2, 6, rgb(0xd0342c))                       # Krawatte
    elif style == "mama":
        c.ellipse(6, 3, 20, 10, hair); c.ellipse(11, 0, 10, 6, hair)   # Dutt
        c.rect(8, 9, 16, 2, rgb(0xd0342c))                        # Kopftuch
        c.px(8, 18, rgb(0xf6c945)); c.px(23, 18, rgb(0xf6c945))  # Ohrringe
        c.rect(13, 20, 6, 1, rgb(0xd0342c))
    elif style == "vegan":
        c.ellipse(8, 3, 16, 8, rgb(0x3f9a3f)); c.rect(8, 8, 16, 2, rgb(0x2f7a2f))  # Mütze
        c.ellipse(10, 17, 12, 8, hair)                            # Vollbart
        c.rect(14, 20, 4, 1, rgb(0xd07070))
        c.ellipse(22, 1, 5, 4, rgb(0x7ed957))                     # Blatt
    elif style == "willi":
        c.rect(7, 4, 18, 5, rgb(0x3f5a3f)); c.rect(10, 1, 12, 4, rgb(0x3f5a3f))   # Trachtenhut
        c.rect(22, 0, 2, 5, rgb(0xd8d8d8))                        # Feder
        c.rect(9, 18, 14, 3, hair)                                # Schnauzer
        c.ellipse(10, 15, 3, 3, rgb(0xe88a8a)); c.ellipse(19, 15, 3, 3, rgb(0xe88a8a))   # rote Backen
    elif style == "eis":
        c.ellipse(7, 4, 18, 7, hair); c.rect(7, 8, 3, 15, hair); c.rect(22, 8, 3, 15, hair)
        c.poly([(10, 6), (12, 1), (14, 5), (16, 0), (18, 5), (20, 1), (22, 6)], rgb(0xbfeaff))   # Krone
        c.px(16, 2, rgb(0x3fa9ff))
        c.rect(14, 20, 4, 1, rgb(0x3f7fd0))
    c.outline()
    return c.img


# ------------------------------------------------------------------ Atlas

def build() -> dict[str, Image.Image]:
    sprites: dict[str, Image.Image] = {}
    sprites["car_player"] = car(rgb(0xff3ea5), rgb(0xe8508f), None)
    sprites["car_police_a"] = car(rgb(0xf4f6fb), rgb(0xe2e6ee), rgb(0x1f3f8f), police=True, light=0)
    sprites["car_police_b"] = car(rgb(0xf4f6fb), rgb(0xe2e6ee), rgb(0x1f3f8f), police=True, light=1)
    sprites["scooter"] = scooter()
    sprites["taco_truck"] = taco_truck()
    sprites["heli"] = heli()

    shops = {
        "mcdonaus": (0xd0342c, 0xffd23a, 0xd0342c, "burger"),
        "porta_pizzetoria": (0xe8d8b0, 0x3f9a3f, 0xffffff, "pizza"),
        "dom_doener": (0xc98a3a, 0xd0342c, 0xffffff, "doener"),
        "burger_kaiser": (0x6a3a8a, 0xffd23a, 0x6a3a8a, "burger"),
        "russige_wurstkuchl": (0x5a4a44, 0x2a2a2a, 0xb07a3a, "wurst"),
        "salatwerk_woehrd": (0xe8f2d8, 0x3f9a3f, 0x7ed957, "salad"),
        "donau_donuts": (0x3f7fd0, 0xff7ab8, 0xffffff, "donut"),
        "eis_eis_bruecke": (0xbfeaff, 0xff9ac8, 0xfff3d6, "ice"),
    }
    for sid, (wall, a, b, f) in shops.items():
        sprites[f"shop_{sid}"] = storefront(rgb(wall), rgb(a), rgb(b), food_icon(f))

    for boss, color in (("don_fettucini", 0xc0392b), ("mama_taco", 0xe67e22), ("veganer_boss", 0x27ae60),
                        ("wuerstl_willi", 0x8e5a2b), ("eiskoenigin", 0x5dade2)):
        sprites[f"hideout_{boss}"] = hideout_door(rgb(color))
    sprites["garage"] = garage()
    sprites["carwash"] = carwash()
    sprites["wigshop"] = wigshop()

    skin, skin2 = rgb(0xf0c8a0), rgb(0xd8a070)
    sprites["face_rico"] = portrait(rgb(0x3fa9ff), skin2, rgb(0x1a1a1a), "rico")
    sprites["face_rosa"] = portrait(rgb(0xff3ea5), skin, rgb(0xff7ab8), "rosa")
    sprites["face_don_fettucini"] = portrait(rgb(0xc0392b), skin, rgb(0x6a6a6a), "fettucini")
    sprites["face_mama_taco"] = portrait(rgb(0xe67e22), skin2, rgb(0x2a1a1a), "mama")
    sprites["face_veganer_boss"] = portrait(rgb(0x27ae60), skin, rgb(0x8a5a2a), "vegan")
    sprites["face_wuerstl_willi"] = portrait(rgb(0x8e5a2b), skin, rgb(0x5a3a22), "willi")
    sprites["face_eiskoenigin"] = portrait(rgb(0x5dade2), rgb(0xf4dcd0), rgb(0xf2f2ff), "eis")
    return sprites


def pack(sprites: dict[str, Image.Image]):
    """Einfaches Zeilen-Packen mit 2 px Abstand (extrudiert nicht – Sprites haben transparenten Rand)."""
    width = 256
    x = y = row = 0
    places = {}
    for name, im in sorted(sprites.items(), key=lambda kv: -kv[1].height):
        if x + im.width > width:
            x, y, row = 0, y + row + 2, 0
        places[name] = (x, y)
        x += im.width + 2
        row = max(row, im.height)
    sheet = Image.new("RGBA", (width, y + row), T)
    frames = {}
    for name, (px, py) in places.items():
        im = sprites[name]
        sheet.alpha_composite(im, (px, py))
        frames[name] = {
            "frame": {"x": px, "y": py, "w": im.width, "h": im.height}, "rotated": False, "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": im.width, "h": im.height},
            "sourceSize": {"w": im.width, "h": im.height}
        }
    return sheet, frames


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    sprites = build()
    sheet, frames = pack(sprites)
    sheet.save(OUT / "sprites.png")
    (OUT / "sprites.json").write_text(json.dumps({
        "frames": frames,
        "meta": {"image": "sprites.png", "size": {"w": sheet.width, "h": sheet.height}, "scale": "1"}
    }, indent=1), "utf-8")
    sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(PREVIEW)
    print(f"{len(frames)} Sprites, Atlas {sheet.width} × {sheet.height}")


if __name__ == "__main__":
    main()
