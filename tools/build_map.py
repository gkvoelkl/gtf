#!/usr/bin/env python3
"""Baut die Regensburg-Karte (Altstadt, Stadtamhof, Wöhrde, Hauptbahnhof) aus amtlichen Geodaten Bayerns.

Quellen (Bayerische Vermessungsverwaltung, CC BY 4.0):
  - ALKIS Tatsächliche Nutzung (WMS)   -> Verkehrsflächen, Wasser, Vegetation
  - ALKIS Parzellarkarte (WMS)          -> Gebäude (für Landmarken)
  - ATKIS Basis-DLM (WFS)               -> Straßenachsen, Wege, Plätze, Namen
  - DOP20 Luftbild (WMS)                -> Referenz-Overlay im MapViewer

Die Rohdaten werden in tools/.cache/<Ausschnitt>/ zwischengespeichert. Ergebnis:
  public/maps/altstadt.json, public/maps/tiles-altstadt.png (prozedurales Tileset, siehe skin.py),
  public/maps/altstadt-luftbild.jpg, public/maps/altstadt-uebersicht.jpg, docs/map-preview.jpg, docs/map-preview-detail.png

Aufruf:  python3 tools/build_map.py   (Abhängigkeiten: tools/requirements.txt)
"""
from __future__ import annotations

import json
import math
import re
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer
from scipy import ndimage

from skin import Atlas, N as NB_N, E as NB_E, S as NB_S, W as NB_W, NE as NB_NE, SE as NB_SE, SW as NB_SW, NW as NB_NW

ROOT = Path(__file__).resolve().parent.parent
OUT_MAPS = ROOT / "public" / "maps"
OUT_DOCS = ROOT / "docs"

# Ausschnitt in ETRS89 / UTM32 (EPSG:25832): Stadtamhof bis Hauptbahnhof/Arcaden, 2,62 × 1,75 km.
# 1 Tile = 2,5 m. Alle Bauregeln stehen in Metern bzw. m² (m_tiles()/m2_tiles() rechnen in Tiles um), feste Orte
# in UTM oder lat/lon – so bleibt das Skript unabhängig von der Tile-Größe.
E0, N0, E1, N1 = 725030, 5433130, 727650, 5434880
M_PER_TILE = 2.5
# 8 px je Tile = 3,2 px/m: der Weltmaßstab, auf den Fahrzeuge, Tempo und alle Pixelwerte im Spiel abgestimmt sind
TILE_PX = 8
W = round((E1 - E0) / M_PER_TILE)  # 1048
H = round((N1 - N0) / M_PER_TILE)  # 700


def m_tiles(m: float) -> int:
    """Strecke in Metern -> ganze Tiles."""
    return round(m / M_PER_TILE)


def m2_tiles(m2: float) -> int:
    """Fläche in m² -> Anzahl Tiles."""
    return round(m2 / M_PER_TILE ** 2)

RASTER_M_PER_PX = 0.5
SUB = round(M_PER_TILE / RASTER_M_PER_PX)  # Rasterpixel pro Tile-Kante
WMS_MAX_PX = 6000  # Obergrenze der Dienste je Anfrage -> größere Raster in Kacheln laden
PREVIEW_PX = 4  # px pro Tile beim Zeichnen von docs/map-preview.jpg (danach auf PREVIEW_MAX_PX verkleinert)
PREVIEW_MAX_PX = 2400
OVERVIEW_PX = 3  # px pro Tile im Übersichtsbild altstadt-uebersicht.jpg (3144 × 2100, unter 4096)
AERIAL_M_PER_PX = 1.25  # Luftbild-Overlay: max. 4096 px Kantenlänge (Textur-Limit auf Handys)

ATTRIBUTION_BY = "Geobasisdaten: Bayerische Vermessungsverwaltung – www.geodaten.bayern.de, Lizenz: CC BY 4.0 (Daten verändert)"

TO_UTM = Transformer.from_crs(4326, 25832, always_xy=True)
# Rohdaten je Ausschnitt getrennt zwischenspeichern, damit ein neuer Ausschnitt nichts Altes mischt
CACHE = ROOT / "tools" / ".cache" / f"{E0}_{N0}_{E1}_{N1}"

# ---------------------------------------------------------------- Semantik
# Semantische Tile-Typen (intern, gid = Index + 1). Das sichtbare Tileset entsteht
# danach in skin.py; jedes Bild-Tile trägt die Eigenschaften seines Typs.
TILES = [
    # name, farbe, car, scooter, police, collides, extra
    ("water", (64, 120, 200), False, False, False, True),
    ("shore", (40, 85, 150), False, False, False, True),
    ("road", (110, 110, 118), True, True, True, False),
    # Gassen: Auto und Roller ja, Polizei nein (Review-Entscheidung nach Meilenstein 1)
    ("alley", (185, 185, 190), True, True, False, False),
    ("plaza", (226, 208, 166), True, True, True, False),
    ("footpath", (200, 190, 160), True, True, True, False),
    ("grass", (96, 160, 80), True, True, True, False),
    ("building_a", (140, 90, 60), False, False, False, True),
    ("building_b", (165, 70, 55), False, False, False, True),
    ("landmark", (235, 200, 40), False, False, False, True),
    ("bridge_stone", (150, 140, 120), False, True, False, False),
    ("bridge_iron", (90, 95, 110), True, True, True, False),
    ("footbridge", (170, 150, 110), False, True, False, False),
    ("rail", (110, 100, 90), False, False, False, True),
]
T = {name: i + 1 for i, (name, *_rest) in enumerate(TILES)}  # gid je Name


# ---------------------------------------------------------------- Download
def fetch(url: str, dest: Path) -> Path:
    if not dest.exists():
        print("  lade", dest.name)
        dest.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "gtf-map-builder/0.1"})
        dest.write_bytes(urllib.request.urlopen(req, timeout=300).read())
    return dest


def wms(base: str, layer: str, fmt: str, name: str, m_per_px: float = RASTER_M_PER_PX) -> Path:
    """GetMap für den ganzen Ausschnitt; größer als WMS_MAX_PX -> in Kacheln laden und zusammensetzen."""
    dest = CACHE / name
    if dest.exists():
        return dest
    width, height = int((E1 - E0) / m_per_px), int((N1 - N0) / m_per_px)
    nx, ny = math.ceil(width / WMS_MAX_PX), math.ceil(height / WMS_MAX_PX)
    xs = [round(width * i / nx) for i in range(nx + 1)]
    ys = [round(height * j / ny) for j in range(ny + 1)]
    sheet = Image.new("RGBA" if fmt == "image/png" else "RGB", (width, height))
    for j in range(ny):
        for i in range(nx):
            px0, px1, py0, py1 = xs[i], xs[i + 1], ys[j], ys[j + 1]
            q = urllib.parse.urlencode({
                "SERVICE": "WMS", "REQUEST": "GetMap", "VERSION": "1.3.0", "CRS": "EPSG:25832",
                "BBOX": f"{E0 + px0 * m_per_px},{N1 - py1 * m_per_px},{E0 + px1 * m_per_px},{N1 - py0 * m_per_px}",
                "WIDTH": px1 - px0, "HEIGHT": py1 - py0, "FORMAT": fmt, "TRANSPARENT": "TRUE",
                "STYLES": "", "LAYERS": layer,
            })
            part = fetch(f"{base}?{q}", CACHE / "parts" / f"{dest.stem}_{j}_{i}{dest.suffix}")
            sheet.paste(Image.open(part).convert(sheet.mode), (px0, py0))
    sheet.save(dest)
    return dest


ATKIS = "https://geoservices.bayern.de/wfs/v1/ogc_atkis_basisdlm.cgi"
ADV_NS = "http://www.adv-online.de/namespaces/adv/gid/7.1"


def wfs_bbox(typename: str) -> str:
    q = urllib.parse.urlencode({
        "SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature",
        "TYPENAMES": f"adv:{typename}", "NAMESPACES": f"xmlns(adv,{ADV_NS})",
        "BBOX": f"{E0},{N0},{E1},{N1},urn:ogc:def:crs:EPSG::25832",
        "SRSNAME": "urn:ogc:def:crs:EPSG::25832",
    })
    return fetch(f"{ATKIS}?{q}", CACHE / f"{typename}.xml").read_text("utf-8")


def wfs_street_names(ids: list[str]) -> dict[str, str]:
    dest = CACHE / "AX_Strasse.xml"
    if not dest.exists():
        parts = []
        for i in range(0, len(ids), 30):
            flt = ('<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0">'
                   + "".join(f'<fes:ResourceId rid="{x}"/>' for x in ids[i:i + 30]) + "</fes:Filter>")
            q = urllib.parse.urlencode({
                "SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature",
                "TYPENAMES": "adv:AX_Strasse", "NAMESPACES": f"xmlns(adv,{ADV_NS})", "FILTER": flt,
            })
            parts.append(urllib.request.urlopen(f"{ATKIS}?{q}", timeout=300).read().decode("utf-8"))
        dest.write_text("\n".join(parts), "utf-8")
    names = {}
    for gid, body in re.findall(r'<AX_Strasse gml:id="([^"]+)"(.*?)</AX_Strasse>', dest.read_text("utf-8"), re.S):
        m = re.search(r"<name>([^<]+)</name>", body)
        if m:
            names[gid] = m.group(1)
    return names


def parse_poslists(body: str) -> list[list[tuple[float, float]]]:
    out = []
    for pl in re.findall(r"<gml:posList>([^<]+)</gml:posList>", body):
        v = list(map(float, pl.split()))
        out.append(list(zip(v[::2], v[1::2])))
    return out


def load_lines(typename: str):
    """-> Liste von (strassen-id|None, attribute, polyline)."""
    xml = wfs_bbox(typename)
    feats = []
    for body in xml.split("<wfs:member")[1:]:
        ref = re.search(r'istTeilVon xlink:href="urn:adv:oid:([^"]+)"', body)
        width = re.search(r'<breite(?:DerFahrbahn|DesVerkehrsweges) uom="m">([^<]+)<', body)
        fz = re.search(r"<funktion>([^<]+)<", body)
        attrs = {"width": float(width.group(1)) if width else None,
                 "pedestrian": bool(fz and fz.group(1) == "1808"), "kind": typename}
        for line in parse_poslists(body):
            feats.append((ref.group(1) if ref else None, attrs, line))
    return feats


def load_areas(typename: str) -> list[np.ndarray]:
    """Flächen (mit Löchern) als Tile-Masken."""
    xml = wfs_bbox(typename)
    out = []
    for body in xml.split("<wfs:member")[1:]:
        ext = re.search(r"<gml:exterior>(.*?)</gml:exterior>", body, re.S)
        if not ext:
            continue
        m = polygon_mask(parse_poslists(ext.group(1))[0])
        for hole in re.findall(r"<gml:interior>(.*?)</gml:interior>", body, re.S):
            m &= ~polygon_mask(parse_poslists(hole)[0])
        out.append(m)
    return out


def load_plazas():
    xml = wfs_bbox("AX_Platz")
    out = []
    for body in xml.split("<wfs:member")[1:]:
        name = re.search(r"<unverschluesselt>([^<]+)<", body)
        rings = parse_poslists(body)
        if name and rings:
            out.append((name.group(1), rings[0]))
    return out


# ---------------------------------------------------------------- Raster-Helfer
def rgba(path: Path) -> np.ndarray:
    return np.array(Image.open(path).convert("RGBA"))


def tile_fraction(mask: np.ndarray) -> np.ndarray:
    """Anteil True-Pixel je Tile (H x W)."""
    return mask.reshape(H, SUB, W, SUB).mean(axis=(1, 3))


def color_mask(img: np.ndarray, rgb: tuple[int, int, int], tol: int = 6) -> np.ndarray:
    m = img[..., 3] > 128
    for c in range(3):  # kanalweise, damit große Raster keinen int64-Zwischenspeicher brauchen
        m &= np.abs(img[..., c].astype(np.int16) - rgb[c]) <= tol
    return m


def to_tile(e: float, n: float) -> tuple[float, float]:
    return (e - E0) / M_PER_TILE, (N1 - n) / M_PER_TILE


def latlon_tile(lat: float, lon: float) -> tuple[float, float]:
    return to_tile(*TO_UTM.transform(lon, lat))


def utm_tile(e: float, n: float) -> tuple[int, int]:
    """Ganzzahlige Tile-Koordinate einer UTM-Position (für feste Orte in den Listen unten)."""
    tx, ty = to_tile(e, n)
    return int(tx), int(ty)


def stamp_line(grid: np.ndarray, line, radius_m: float, value, where=None) -> None:
    """Setzt alle Tiles, deren Mittelpunkt <= radius_m von der Linie entfernt ist."""
    r = radius_m / M_PER_TILE
    for (e1, n1), (e2, n2) in zip(line, line[1:]):
        x1, y1 = to_tile(e1, n1)
        x2, y2 = to_tile(e2, n2)
        steps = max(1, int(math.hypot(x2 - x1, y2 - y1) * 4))
        for s in range(steps + 1):
            t = s / steps
            px, py = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
            for ty in range(int(py - r - 1), int(py + r + 2)):
                for tx in range(int(px - r - 1), int(px + r + 2)):
                    if 0 <= tx < W and 0 <= ty < H and math.hypot(tx + 0.5 - px, ty + 0.5 - py) <= max(r, 0.5):
                        if where is None or where[ty, tx]:
                            grid[ty, tx] = value


def polygon_mask(ring) -> np.ndarray:
    img = Image.new("L", (W, H), 0)
    ImageDraw.Draw(img).polygon([to_tile(e, n) for e, n in ring], fill=1)
    return np.array(img, dtype=bool)


# ---------------------------------------------------------------- Stilisierung
# Hauptachsen für Streifenwagen: Radius in Metern um die Achse (7 m -> ca. 14 m breit).
PRIMARY = {
    "Holzländestraße", "Am Weinmarkt", "Keplerstraße", "Goldene-Bären-Straße", "Fischmarkt",
    "Thundorferstraße", "St.-Georgen-Platz", "Eiserne Brücke", "D.-Martin-Luther-Straße",
    "Maximilianstraße", "Ernst-Reuter-Platz", "St.-Peters-Weg", "Kumpfmühler Straße",
    "Weißgerbergraben", "Arnulfsplatz", "Gesandtenstraße", "Ludwigstraße", "Obermünsterstraße",
    "Dachauplatz", "Wöhrdstraße", "Emmeramsplatz", "Stadtamhof",
    # Westen und Süden (teils außerhalb des Ausschnitts; dann ohne Wirkung)
    "Prüfeninger Straße", "Dechbettener Straße", "Kirchmeierstraße", "Augsburger Straße",
    "Universitätsstraße", "Galgenbergstraße", "Franz-Josef-Strauß-Allee", "Friedenstraße",
    "Albertstraße", "Bahnhofstraße",
}
SECONDARY = {
    "Goliathstraße", "Unter den Schwibbögen", "Domplatz", "Residenzstraße", "Neupfarrplatz",
    "Schwanenplatz", "Ostengasse", "Königsstraße", "Minoritenweg", "Dr.-Wunderle-Straße",
    "Von-der-Tann-Straße", "Jakobstraße", "Bismarckplatz", "Marschallstraße", "Am Ölberg",
    "Pfauengasse", "Alter Kornmarkt", "Speichergasse", "Kreuzgasse", "Badstraße", "Lieblstraße",
    "Werftstraße", "Landshuter Straße", "Luitpoldstraße", "Andreasstraße", "Am Peterstor",
    "Fröhliche-Türken-Straße", "Haidplatz", "Rathausplatz", "Kohlenmarkt", "Brückstraße",
    "Ziegetsdorfer Straße", "Dr.-Gessler-Straße", "Clermont-Ferrand-Allee", "Hermann-Geib-Straße",
    "Furtmayrstraße", "Lessingstraße", "Ladehofstraße", "Bischof-Wittmann-Straße", "Albertus-Magnus-Straße",
    "Johann-Hösl-Straße", "Unterislinger Weg", "Theodor-Storm-Straße", "Graßer Weg", "Ludwig-Thoma-Straße",
}

# Halbbreite, mit der jede Achse/jeder Weg mindestens freigestempelt wird
AXIS_RADIUS_M = 2.5

# UTM-Bereich (E von, E bis, N größer als) des Stegs Unterer Wöhrd <-> Stadtamhof
WOEHRD_LINK = (726680, 726790, 5434600)

# Landmarken: (Name, lat, lon, max. Radius in m). Bei Toren bleibt die Durchfahrt frei.
LANDMARKS = [
    ("Dom", 49.01944, 12.09848, 55),
    ("Brückturm", 49.02129, 12.09710, 9),
    ("Porta Praetoria", 49.02055, 12.09955, 10),
    ("Altes Rathaus", 49.01972, 12.09472, 25),
    ("Ostentor", 49.01720, 12.10780, 12),
    ("Hauptbahnhof", 49.01205, 12.09945, 45),
]
GATES = {"Brückturm", "Ostentor"}
# Stadien: Tribünen liegen im Kataster als Nebengebäude auf einer Sportfläche -> alle Gebäudepixel
# im Radius werden Landmarke, das Spielfeld bleibt Rasen (über die offenen Ecken erreichbar).
STANDS: set[str] = set()

# Weitere Sehenswürdigkeiten – nur beschriftet (gelb), ohne eigene Gebäude-Hervorhebung.
# (Anzeigename, lat, lon); Koordinaten aus Wikidata (CC0), Stand 11/2026, in Klammern die Wikidata-ID.
SIGHTS = [
    ("St. Emmeram", 49.01538, 12.09269),                # Q19309358
    ("Schloss St. Emmeram", 49.01489, 12.09283),        # Q872592
    ("Emmeramer Tor", 49.01438, 12.09144),              # Q15110337
    ("Niedermünster", 49.01981, 12.10132),              # Q457320
    ("Obermünster", 49.01590, 12.09530),                # Q458092
    ("Alte Kapelle", 49.01833, 12.10000),               # Q28805444
    ("Neupfarrkirche", 49.01830, 12.09640),             # Q1981121
    ("Dreieinigkeitskirche", 49.01841, 12.09181),       # Q1257533
    ("Dominikanerkirche", 49.01810, 12.09080),          # Q1237970
    ("Schottenkirche St. Jakob", 49.01861, 12.08833),   # Q315413
    ("Jakobstor", 49.01870, 12.08710),                  # Q41276288
    ("Römerturm", 49.01920, 12.09970),                  # Q2179665
    ("Goldener Turm", 49.01924, 12.09526),              # Q679796
    ("Baumburger Turm", 49.01994, 12.09604),            # Q41277872
    ("Goliathhaus", 49.02020, 12.09660),                # Q1536516
    ("Salzstadel", 49.02100, 12.09736),                 # Q1698539
    ("Kepler-Gedächtnishaus", 49.02111, 12.09344),      # Q1609301
    ("Thon-Dittmer-Palais", 49.02023, 12.09326),        # Q18560078
    ("Historisches Museum", 49.01775, 12.10237),        # Q179573
    ("Haus der Bayerischen Geschichte", 49.01990, 12.10320),  # Q1709513
    ("Schifffahrtsmuseum", 49.02090, 12.10060),         # Q1240801
    ("Leerer Beutel", 49.01840, 12.10320),              # Q1708054
    ("Theater", 49.01920, 12.08970),                    # Q1609618
    ("Velodrom", 49.01992, 12.08744),                   # Q41276709
    ("Ostdeutsche Galerie", 49.01980, 12.08220),        # Q1328893
    ("Herzogspark", 49.02310, 12.08220),                # Q873982
]
# Seit dem kleineren Ausschnitt (12/2026) außerhalb: Kartause Prüll, OTH, Botanischer Garten, Universität, Jahnstadion

# Straßennamen: Abstand der Beschriftungen entlang einer Straße und Mindestabstand gleicher Namen
STREET_LABEL_SPACING_M = 70
STREET_LABEL_MIN_GAP_M = 50
# Wiederholte Beschriftung großer Sehenswürdigkeiten: Rasterabstand in Tiles
LANDMARK_LABEL_SPACING_TILES = m_tiles(40)

# Marker der Objekt-Ebene: (typ, id, Anzeigename, lat, lon, snap, notiz)
# snap: "car" = auf befahrbare Tile, "scooter" = auch Gasse erlaubt
MARKERS = [
    ("shop", "porta_pizzetoria", "Porta Pizzetoria", 49.02040, 12.09905, "car", "Pizza – nahe Römertor"),
    ("shop", "dom_doener", "Dom-Döner", 49.01925, 12.09760, "car", "Döner – Touristen-Gedränge am Dom"),
    ("shop", "russige_wurstkuchl", "Die Rußige Wurstkuchl", 49.02165, 12.09765, "car", "Würstl – an der Steinernen Brücke"),
    ("shop", "eis_eis_bruecke", "Eis-Eis-Brücke", 49.02110, 12.10180, "car", "Eis – am Donauufer, schmilzt doppelt"),
    ("shop", "mcdonaus", "McDonau's", 49.01080, 12.10400, "car", "Burger, Pommes – Arcaden am Bahnhof"),
    ("shop", "burger_kaiser", "Burger Kaiser", 49.01740, 12.08000, "car", "Burger – Westrand, Richtung Westenviertel"),
    ("shop", "salatwerk_woehrd", "Salatwerk Wöhrd", 49.02260, 12.10330, "car", "Salat, Bowls – Unterer Wöhrd"),
    ("shop", "donau_donuts", "Donau-Donuts", 49.01845, 12.10170, "car", "Donuts – neben der Polizeiwache"),
    ("taco_spawn", "taco_taxis_1", "Taco Taxis (Halt 1)", 49.01860, 12.09640, "car", "Taco-Truck, wechselnder Ort"),
    ("taco_spawn", "taco_taxis_2", "Taco Taxis (Halt 2)", 49.01840, 12.08950, "car", "Taco-Truck, wechselnder Ort"),
    ("taco_spawn", "taco_taxis_3", "Taco Taxis (Halt 3)", 49.01580, 12.09560, "car", "Taco-Truck, wechselnder Ort"),
    ("taco_spawn", "taco_taxis_4", "Taco Taxis (Halt 4)", 49.01330, 12.09750, "car", "Taco-Truck nahe Hauptbahnhof"),
    ("boss", "don_fettucini", "Versteck Don Fettucini", 49.02467, 12.09764, "car", "Stadtamhof"),
    ("boss", "mama_taco", "Versteck Mama Taco", 49.01330, 12.08400, "car", "Südwesten, zwischen Altstadt und Bahn"),
    ("boss", "veganer_boss", "Versteck Veganer-Boss", 49.02200, 12.10345, "car", "Wöhrd-Inseln"),
    ("boss", "wuerstl_willi", "Versteck Würstl-Willi", 49.01518, 12.10879, "car", "Ostenviertel"),
    ("boss", "eiskoenigin", "Versteck Die Eiskönigin", 49.01830, 12.11200, "car", "Ostenviertel, Ostrand"),
    ("carwash", "waschanlage", "Waschanlage", 49.01780, 12.10390, "car", "Tarnung: Fahndung −2"),
    ("disguise", "perueckenparadies", "Perücken-Paradies", 49.01760, 12.09000, "car", "Tarnung: Fahndung −2"),
    ("garage", "garage_kornmarkt", "Garage Alter Kornmarkt", 49.01893, 12.10021, "car", "Fahrzeugwechsel Auto/Roller"),
    ("garage", "garage_arnulfsplatz", "Garage Arnulfsplatz", 49.01983, 12.08960, "car", "Fahrzeugwechsel Auto/Roller"),
    ("police_station", "polizei", "Polizeiwache", 49.01870, 12.10230, "car", "Spawn Streifenwagen"),
    ("spawn_player", "start", "Start Rico & Rosa", 49.01937, 12.09739, "car", "Domplatz, vor dem Dom"),
    ("spawn_police", "police_1", "Streife 1", 49.01860, 12.10260, "car", ""),
    ("spawn_police", "police_2", "Streife 2", 49.01450, 12.09940, "car", ""),
    ("spawn_police", "police_3", "Streife 3", 49.01890, 12.08850, "car", ""),
    ("spawn_police", "police_4", "Streife 4", 49.01480, 12.08550, "car", "Südwesten"),
]

# Gebietsnamen in UTM (Mittelpunkt)
AREA_LABELS = [
    ("DONAU", 725905, 5434565),
    ("DONAU", 726735, 5434505),
    ("Stadtamhof", 726470, 5434750),
    ("Oberer Wöhrd", 725905, 5434625),
    ("Unterer Wöhrd", 726625, 5434620),
    ("ALTSTADT", 726065, 5433950),
    ("Gleise", 726130, 5433380),
    ("Arcaden", 726970, 5433270),
    ("Ostenviertel", 727240, 5433880),
    ("Steinerne Brücke", 726460, 5434580),
    ("Westenviertel", 725240, 5434080),
]


def main() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT_MAPS.mkdir(parents=True, exist_ok=True)
    OUT_DOCS.mkdir(parents=True, exist_ok=True)

    print("Daten laden …")
    tn_base = "https://geoservices.bayern.de/od/wms/alkis/v1/tn"
    verkehr = rgba(wms(tn_base, "by_alkis_tn_verkehr", "image/png", "tn_verkehr.png"))
    gewaesser = rgba(wms(tn_base, "by_alkis_tn_gewaesser", "image/png", "tn_gewaesser.png"))
    komplett = rgba(wms(tn_base, "by_alkis_tn_komplett", "image/png", "tn_komplett.png"))
    parz = rgba(wms("https://geoservices.bayern.de/od/wms/alkis/v1/parzellarkarte",
                    "by_alkis_parzellarkarte_farbe", "image/png", "parzellarkarte.png"))
    dop = wms("https://geoservices.bayern.de/od/wms/dop/v1/dop20", "by_dop20c", "image/jpeg", "dop20.jpg",
              AERIAL_M_PER_PX)

    axes = load_lines("AX_Strassenachse")
    paths = load_lines("AX_WegPfadSteig")
    plazas = load_plazas()
    ids = sorted({r for r, _a, _l in axes + paths if r})
    names = wfs_street_names(ids)

    print("Klassifizieren …")
    f_water = tile_fraction(gewaesser[..., 3] > 128)
    f_road = tile_fraction(color_mask(verkehr, (255, 255, 255), 8))
    f_ped = tile_fraction(color_mask(verkehr, (207, 232, 217), 8))
    # Grün: Vegetation + Grünanlagen/Sport (Siedlung) aus der Gesamtdarstellung
    # Landwirtschaft (Felder am Südrand) zählt wie Grün: befahrbar, keine Gebäudeblöcke
    f_veg = tile_fraction(color_mask(komplett, (220, 230, 194)) | color_mask(komplett, (243, 245, 204))
                          | color_mask(komplett, (255, 248, 220)))
    f_bld = tile_fraction(color_mask(parz, (178, 178, 178)) | color_mask(parz, (244, 132, 127))
                          | color_mask(parz, (229, 229, 229)))

    # Basisklassen: 0 Gebäudeblock, 1 Wasser, 2 Straße, 3 Fußgängerbereich, 4 Grün
    BLD, WAT, ROAD, PED, VEG = 0, 1, 2, 3, 4
    cls = np.full((H, W), BLD, dtype=np.int8)
    cls[f_veg >= 0.5] = VEG
    open_f = f_road + f_ped
    cls[(open_f >= 0.45) & (f_ped > f_road)] = PED
    cls[(open_f >= 0.45) & (f_road >= f_ped)] = ROAD
    cls[f_water >= 0.5] = WAT
    # Bahnanlagen (Hauptbahnhof): ATKIS-Bahnverkehrsflächen; Straßenachsen überschreiben sie später
    RAIL = 5
    rail_mask = np.zeros((H, W), dtype=bool)
    for m in load_areas("AX_Bahnverkehr"):
        rail_mask |= m
    # Gebäude auf dem Bahngelände (Empfangsgebäude) bleiben Gebäude
    cls[rail_mask & (cls != WAT) & (f_bld < 0.4)] = RAIL

    land = cls != WAT
    # Jede amtliche Achse mindestens 5 m (2 Tiles) breit durchziehen (Gassen-Durchgängigkeit;
    # die Hitbox des Autos ist 2,5 m, in 1 Tile breiten Gassen bliebe es hängen).
    for ref, attrs, line in axes:
        stamp_line(cls, line, AXIS_RADIUS_M, PED if attrs["pedestrian"] else ROAD, where=land)
    for ref, attrs, line in paths:
        ok = land & ((open_f > 0.15) | (cls == VEG) | (cls == PED))
        stamp_line(cls, line, AXIS_RADIUS_M, PED, where=ok)

    # Hauptachsen verbreitern (Stilisierung für Streifenwagen).
    main_road = np.zeros((H, W), dtype=bool)
    for ref, attrs, line in axes:
        n = names.get(ref or "", "")
        if n in PRIMARY:
            stamp_line(main_road, line, 7.0, True, where=land)
        elif n in SECONDARY:
            stamp_line(main_road, line, 4.6, True, where=land)
    cls[main_road] = ROAD

    # Achsverlauf benannter Autostraßen je Tile (für Mittelstreifen und Zebrastreifen)
    axis_names = defaultdict(set)
    axis_vec = np.zeros((H, W, 2))
    primary_axis = np.zeros((H, W), dtype=bool)
    for ref, attrs, line in axes:
        n = names.get(ref or "", "")
        if n not in PRIMARY and n not in SECONDARY:
            continue
        for tx, ty, ang in sample_line(line):
            axis_names[(ty, tx)].add(n)
            axis_vec[ty, tx] += (math.cos(2 * ang), math.sin(2 * ang))
            if n in PRIMARY:
                primary_axis[ty, tx] = True

    # Finale Tile-Typen für ground
    ground = np.zeros((H, W), dtype=np.int32)
    is_open = (cls == ROAD) | (cls == PED)
    # Straße statt Gasse ab ca. 7,5 m freier Breite, Platz ab ca. 20 m
    wide = ndimage.binary_opening(is_open, structure=np.ones((3, 3)))
    very_wide = ndimage.binary_opening(is_open, structure=np.ones((m_tiles(20), m_tiles(20))))
    plaza_mask = np.zeros((H, W), dtype=bool)
    for name, ring in plazas:
        plaza_mask |= polygon_mask(ring)
    plaza_mask &= is_open & ~main_road

    ground[(cls == ROAD) & wide] = T["road"]
    ground[(cls == ROAD) & ~wide] = T["alley"]
    ground[(cls == PED) & ~very_wide] = T["alley"]
    ground[(cls == PED) & very_wide] = T["plaza"]
    ground[plaza_mask & wide] = T["plaza"]
    ground[main_road] = T["road"]
    ground[cls == VEG] = T["grass"]
    ground[cls == RAIL] = T["rail"]
    # Uferpromenaden / Wege im Grün -> Fußweg
    near_veg = ndimage.binary_dilation(cls == VEG, iterations=1)
    ground[(cls == PED) & near_veg & ~very_wide & ~main_road] = T["footpath"]

    # Gebäudeblöcke: kleine Splitter entfernen, abgeschnittene Höfe schließen
    bld = (cls == BLD)
    lab, n = ndimage.label(bld)
    sizes = ndimage.sum(bld, lab, range(1, n + 1))
    for i, s in enumerate(sizes, start=1):
        if s <= m2_tiles(50):
            region = lab == i
            ring = ndimage.binary_dilation(region) & ~region
            vals = ground[ring]
            vals = vals[vals > 0]
            if len(vals):
                ground[region] = np.bincount(vals).argmax()
                bld[region] = False

    walk = ground > 0
    lab, n = ndimage.label(walk & (ground != T["grass"]) & (ground != T["rail"]))
    sizes = ndimage.sum(walk, lab, range(1, n + 1))
    biggest = sizes.argmax() + 1 if n else 0
    for i, s in enumerate(sizes, start=1):
        if i != biggest and s < m2_tiles(300):
            region = lab == i
            touches_edge = region[0].any() or region[-1].any() or region[:, 0].any() or region[:, -1].any()
            if not touches_edge:
                ground[region] = 0
                bld[region] = True

    # buildings-Ebene
    buildings = np.zeros((H, W), dtype=np.int32)
    yy, xx = np.mgrid[0:H, 0:W]
    buildings[bld] = T["building_a"]
    blocks, nblocks = ndimage.label(bld)
    variant = np.random.default_rng(7).random(nblocks + 1) < 0.35
    buildings[bld & variant[blocks]] = T["building_b"]
    ground[bld] = 0

    bld_px = color_mask(parz, (178, 178, 178)) | color_mask(parz, (244, 132, 127))
    lab_px, _ = ndimage.label(bld_px)
    house = house_ids(lab_px, bld)
    landmark_info = []
    landmark_tiles = {}
    for name, lat, lon, radius in LANDMARKS:
        tx, ty = latlon_tile(lat, lon)
        if not (0 <= tx < W and 0 <= ty < H):
            continue
        px, py = int(tx * SUB), int(ty * SUB)
        win = lab_px[max(0, py - 20):py + 20, max(0, px - 20):px + 20]
        ids_near = [v for v in np.unique(win) if v]
        comp = np.isin(lab_px, ids_near)
        f = tile_fraction(comp)
        dist = np.hypot(xx + 0.5 - tx, yy + 0.5 - ty) * M_PER_TILE
        sel = (f >= 0.35) & (dist <= radius)
        if name in STANDS:
            sel = (f_bld >= 0.35) & (dist <= radius)
        if name in GATES:
            sel &= bld
        if name == "Brückturm":
            # Tor: Durchfahrt in Achse der Steinernen Brücke frei lassen
            passage = np.abs(xx + 0.5 - latlon_tile(49.0225, 12.0972)[0]) < 8 / M_PER_TILE
            sel = (dist <= radius) & ~passage & (cls != WAT)
        if sel.sum() < m2_tiles(100):
            # Mindestgröße 10 × 10 m, damit die Landmarke erkennbar ist
            near = np.argsort(np.where(bld, dist, 1e9), axis=None)[:m2_tiles(100)]
            sel.flat[near] = True
        ground[sel] = 0
        buildings[sel] = T["landmark"]
        landmark_info.append((name, tx, ty))
        landmark_tiles[name] = np.argwhere(sel)

    # water-Ebene + Ufer
    water = np.zeros((H, W), dtype=np.int32)
    wat = cls == WAT
    water[wat] = T["water"]
    shore = wat & ndimage.binary_dilation(~wat, structure=np.ones((3, 3)))
    water[shore] = T["shore"]
    ground[wat] = 0
    buildings[wat] = 0

    # bridges-Ebene: alle Achsen/Wege, die das Wasser queren
    bridges = np.zeros((H, W), dtype=np.int32)
    st_x, st_y = latlon_tile(49.0225, 12.0972)
    link_x0, link_y = utm_tile(WOEHRD_LINK[0], WOEHRD_LINK[2])
    link_x1, _ = utm_tile(WOEHRD_LINK[1], WOEHRD_LINK[2])
    bridge_log = []
    for ref, attrs, line in axes + paths:
        crosses = np.zeros((H, W), dtype=bool)
        stamp_line(crosses, line, 2.0, True, where=wat)
        if crosses.sum() < 2:
            continue
        name = names.get(ref or "", "")
        cy, cx = np.argwhere(crosses).mean(axis=0)
        if abs(cx - st_x) < m_tiles(30) and attrs["kind"] == "AX_WegPfadSteig" or name == "Steinerne Brücke":
            kind, radius, label = "bridge_stone", 4.5, "Steinerne Brücke"
        elif name == "Eiserne Brücke":
            kind, radius, label = "bridge_iron", 7.0, name
        elif link_x0 <= cx <= link_x1 and cy < link_y:
            # Stilisierung: Steg Unterer Wöhrd <-> Stadtamhof wird befahrbar,
            # Ersatz für die Protzenweiherbrücke außerhalb des Ausschnitts.
            kind, radius, label = "bridge_iron", 6.5, "Wöhrd-Brücke (stilisiert)"
        elif attrs["kind"] == "AX_Strassenachse" and not attrs["pedestrian"] and "Steg" not in name:
            # Straßenbrücken der Erweiterung (z. B. Pfaffensteiner Brücke) sind für Autos befahrbar
            kind, radius, label = "bridge_iron", 6.5, name or "Straßenbrücke"
        else:
            kind, radius, label = "footbridge", 3.6, name or "Steg"
        stamp_line(bridges, line, radius, T[kind], where=wat)
        bridge_log.append((label, kind))

    # Fehltreffer entfernen: echte Brücken überspannen den Fluss (Nord-Süd-Ausdehnung)
    blab, bn = ndimage.label(bridges > 0, structure=np.ones((3, 3)))
    for i in range(1, bn + 1):
        ys, _xs = np.where(blab == i)
        if ys.max() - ys.min() < m_tiles(15):
            bridges[blab == i] = 0

    # Ufer-Anschlüsse: Land-Tiles an Brückenenden befahrbar machen
    bridge_any = bridges > 0
    touch = ndimage.binary_dilation(bridge_any, structure=np.ones((3, 3))) & ~wat
    fix = touch & (buildings > 0) & (buildings != T["landmark"])
    buildings[fix] = 0
    ground[fix & (ground == 0)] = T["alley"]

    # ---------------------------------------------------------- Netz-Check
    def passable(flag: int) -> np.ndarray:
        g = np.zeros((H, W), dtype=bool)
        for i, (_n, _c, car, scooter, police, _col) in enumerate(TILES):
            ok = (car, scooter, police)[flag]
            if ok:
                g |= (ground == i + 1) | (bridges == i + 1)
        return g

    stats = {}
    for flag, label in ((0, "car"), (1, "scooter"), (2, "police")):
        g = passable(flag)
        lab, n = ndimage.label(g)
        sizes = ndimage.sum(g, lab, range(1, n + 1)) if n else []
        stats[label] = {"tiles": int(g.sum()), "components": int(n),
                        "largest": int(max(sizes)) if n else 0}
    print("Netz:", stats)

    # Größere abgehängte Straßennetze (z. B. Stadtamhof) mit kurzer Stichstraße anbinden
    connectors = []
    for _round in range(4):
        new = connect_components(passable(2), wat & (bridges != T["bridge_iron"]), max_len=m_tiles(300), min_size=m2_tiles(7500))
        if not new:
            break
        connectors += new
        for y, x in new:
            if not wat[y, x]:
                buildings[y, x] = 0
                ground[y, x] = T["road"]
    for y, x in connectors:
        for dy, dx in ((a, b) for a in range(m_tiles(10)) for b in range(m_tiles(10))):
            yy2, xx2 = min(H - 1, y + dy), min(W - 1, x + dx)
            if not wat[yy2, xx2] and buildings[yy2, xx2] != T["landmark"]:
                buildings[yy2, xx2] = 0
                ground[yy2, xx2] = T["road"]
    print("Stichstraßen:", len(connectors), "Tiles")

    # Straßenstücke ohne Anschluss ans Hauptnetz werden zu Gassen. Netz-Logik und Marker richten sich
    # nach dem Polizei-Netz (ohne Gassen), damit alle Ziele auch für Streifenwagen erreichbar sind.
    car = passable(2)
    lab, n = ndimage.label(car)
    if n:
        sizes = ndimage.sum(car, lab, range(1, n + 1))
        keep = np.zeros(n + 1, dtype=bool)
        keep[1:] = sizes >= m2_tiles(3750)
        stub = car & ~keep[lab] & (ground == T["road"])
        ground[stub] = T["alley"]
        for flag, label in ((0, "car"), (2, "police")):
            g = passable(flag)
            lab2, n2 = ndimage.label(g)
            sz = ndimage.sum(g, lab2, range(1, n2 + 1)) if n2 else []
            stats[label] = {"tiles": int(g.sum()), "components": int(n2),
                            "largest": int(max(sz)) if n2 else 0,
                            "sizes": sorted((int(v) for v in sz), reverse=True)[:5]}
        print("Netz nach Bereinigung:", stats)

    # ---------------------------------------------------------- Objekte
    # Fahrzeuge sind 8 px = 1 Tile groß und stehen fast nie genau auf einem Tile: maßgeblich ist, wo
    # ein 2 × 2-Block frei ist. Polizei-Straßen, auf die kein solcher Block passt, werden zu Gassen
    # (Auto ja, Polizei nein); Marker kommen in das größte zusammenhängende Netz solcher Blöcke.
    def box_net(g: np.ndarray):
        box = g[:-1, :-1] & g[1:, :-1] & g[:-1, 1:] & g[1:, 1:]
        lab_b, nb = ndimage.label(box)
        cover = np.zeros((H, W), dtype=bool)
        main = np.zeros((H, W), dtype=bool)
        big = lab_b == (np.bincount(lab_b.flat)[1:].argmax() + 1) if nb else box
        for dy in (0, 1):
            for dx in (0, 1):
                cover[dy:H - 1 + dy, dx:W - 1 + dx] |= box
                main[dy:H - 1 + dy, dx:W - 1 + dx] |= big
        return cover, main

    cover, _main = box_net(passable(2))
    narrow = passable(2) & ~cover & (ground == T["road"]) & (bridges == 0)
    ground[narrow] = T["alley"]
    print("Zu enge Polizei-Straßen -> Gasse:", int(narrow.sum()), "Tiles")
    _cover, car_ok = box_net(passable(2))
    _cover, scooter_ok = box_net(passable(1))
    objects = []
    oid = 1
    marker_log = []
    for typ, mid, label, lat, lon, snap, note in MARKERS:
        tx, ty = latlon_tile(lat, lon)
        okmask = car_ok if snap == "car" else scooter_ok
        cand = np.argwhere(okmask)
        d = np.hypot(cand[:, 1] + 0.5 - tx, cand[:, 0] + 0.5 - ty)
        j = d.argmin()
        sy, sx = cand[j]
        moved = float(d[j]) * M_PER_TILE
        objects.append({
            "id": oid, "name": label, "type": typ, "point": True, "visible": True,
            "x": (sx + 0.5) * TILE_PX, "y": (sy + 0.5) * TILE_PX, "width": 0, "height": 0, "rotation": 0,
            "properties": [
                {"name": "key", "type": "string", "value": mid},
                {"name": "note", "type": "string", "value": note},
            ],
        })
        marker_log.append((label, round(moved)))
        oid += 1
    for name, lat, lon in SIGHTS:
        tx, ty = latlon_tile(lat, lon)
        if not (0 <= tx < W and 0 <= ty < H):
            continue
        objects.append({
            "id": oid, "name": name, "type": "landmark", "point": True, "visible": True,
            "x": tx * TILE_PX, "y": ty * TILE_PX, "width": 0, "height": 0, "rotation": 0,
            "properties": [{"name": "key", "type": "string", "value": slug(name)}],
        })
        oid += 1
    for name, tx, ty in landmark_info:
        objects.append({
            "id": oid, "name": name, "type": "landmark", "point": True, "visible": True,
            "x": tx * TILE_PX, "y": ty * TILE_PX, "width": 0, "height": 0, "rotation": 0,
            "properties": [{"name": "key", "type": "string", "value": slug(name)}],
        })
        oid += 1

    # ---------------------------------------------------------- Labels
    labels = []
    by_name = defaultdict(list)
    for ref, attrs, line in axes:
        n = names.get(ref or "")
        if n:
            by_name[n].append(line)
    plaza_names = {n for n, _r in plazas}
    for n, lines in by_name.items():
        if n in plaza_names:
            continue
        # Lange Straßen mehrfach beschriften (etwa alle STREET_LABEL_SPACING_M), damit man den Namen
        # auch unterwegs sieht; Beschriftungen derselben Straße halten Mindestabstand.
        placed = []
        min_gap_px = STREET_LABEL_MIN_GAP_M / M_PER_TILE * TILE_PX
        for line in sorted(lines, key=line_len, reverse=True):
            length = line_len(line)
            if length < 35:
                continue
            count = max(1, int(length // STREET_LABEL_SPACING_M))
            for k in range(count):
                (cx, cy), ang = line_point(line, (k + 0.5) / count)
                inside = 0 < cx < W * TILE_PX and 0 < cy < H * TILE_PX
                if not inside or any(math.hypot(cx - px, cy - py) < min_gap_px for px, py in placed):
                    continue
                placed.append((cx, cy))
                labels.append(make_label(oid, n, cx, cy, ang, "street", 9, repeat=bool(placed[:-1])))
                oid += 1
    largest = {}
    for n, ring in plazas:
        if n not in largest or polygon_mask(ring).sum() > polygon_mask(largest[n]).sum():
            largest[n] = ring
    for n, ring in largest.items():
        xs, ys = zip(*[to_tile(e, nn) for e, nn in ring])
        cx, cy = sum(xs) / len(xs) * TILE_PX, sum(ys) / len(ys) * TILE_PX
        if 0 < cx < W * TILE_PX and 0 < cy < H * TILE_PX:
            labels.append(make_label(oid, n, cx, cy, 0, "plaza", 11))
            oid += 1
    for n, e, nn in AREA_LABELS:
        tx, ty = to_tile(e, nn)
        labels.append(make_label(oid, n, tx * TILE_PX, ty * TILE_PX, 0, "area", 16))
        oid += 1
    for name, lat, lon in SIGHTS:
        tx, ty = latlon_tile(lat, lon)
        if not (0 <= tx < W and 0 <= ty < H):
            continue
        labels.append(make_label(oid, name, tx * TILE_PX, ty * TILE_PX, 0, "landmark", 11))
        oid += 1
    for name, tx, ty in landmark_info:
        labels.append(make_label(oid, name, tx * TILE_PX, ty * TILE_PX - 14, 0, "landmark", 11))
        oid += 1
        # Große Sehenswürdigkeiten (Dom, Bahnhof) zusätzlich über die Fläche verteilt
        # beschriften – die Spielkamera zeigt nur wenige Tiles, die Mitte ist oft nicht im Bild.
        tiles = landmark_tiles[name]
        spots = [(tx, ty)]
        g = LANDMARK_LABEL_SPACING_TILES
        for gy in range(int(tiles[:, 0].min()) + g // 2, int(tiles[:, 0].max()) + 1, g):
            for gx in range(int(tiles[:, 1].min()) + g // 2, int(tiles[:, 1].max()) + 1, g):
                d = np.hypot(tiles[:, 1] - gx, tiles[:, 0] - gy)
                ty2, tx2 = tiles[d.argmin()]
                if d.min() <= m_tiles(15) and all(math.hypot(tx2 + 0.5 - sx, ty2 + 0.5 - sy) >= g * 0.6 for sx, sy in spots):
                    spots.append((tx2 + 0.5, ty2 + 0.5))
                    labels.append(make_label(oid, name, (tx2 + 0.5) * TILE_PX, (ty2 + 0.5) * TILE_PX, 0,
                                             "landmark", 11, repeat=True))
                    oid += 1

    # ---------------------------------------------------------- Straßennamen je Tile (Navi-Ansagen)
    write_street_names(axes, names, plazas, ground, bridges)

    # ---------------------------------------------------------- Optik (Autotiles)
    print("Tileset zeichnen …")
    marks = road_markings(ground == T["road"], axis_names, axis_vec, primary_axis)
    atlas = Atlas()
    v_water, v_ground, v_buildings, v_bridges = skin_layers(atlas, water, ground, buildings, bridges, marks, house)
    sheet = OUT_MAPS / "tiles-altstadt.png"
    sheet_w, sheet_h, sheet_cols = atlas.save(sheet)
    print(f"  {len(atlas.keys)} Tiles im Atlas ({sheet_w}x{sheet_h})")
    props = {name: (car, scooter, police, col) for name, _rgb, car, scooter, police, col in TILES}
    tileset = {
        "firstgid": 1, "name": "altstadt", "image": sheet.name,
        "imagewidth": sheet_w, "imageheight": sheet_h,
        "tilewidth": TILE_PX, "tileheight": TILE_PX, "margin": 1, "spacing": 2,
        "columns": sheet_cols, "tilecount": len(atlas.keys),
        "tiles": [{
            "id": i, "type": kind,
            "properties": [
                {"name": "kind", "type": "string", "value": kind},
                {"name": "car", "type": "bool", "value": props[kind][0]},
                {"name": "scooter", "type": "bool", "value": props[kind][1]},
                {"name": "police", "type": "bool", "value": props[kind][2]},
                {"name": "collides", "type": "bool", "value": props[kind][3]},
            ],
        } for i, kind in enumerate(atlas.kinds)],
    }

    def tile_layer(lid: int, name: str, data: np.ndarray) -> dict:
        return {"id": lid, "name": name, "type": "tilelayer", "x": 0, "y": 0, "width": W, "height": H,
                "opacity": 1, "visible": True, "data": data.astype(int).flatten().tolist()}

    tmj = {
        "type": "map", "version": "1.10", "tiledversion": "1.11.2", "orientation": "orthogonal",
        "renderorder": "right-down", "infinite": False, "compressionlevel": -1,
        "width": W, "height": H, "tilewidth": TILE_PX, "tileheight": TILE_PX,
        "nextlayerid": 7, "nextobjectid": oid,
        "properties": [
            {"name": "metersPerTile", "type": "float", "value": M_PER_TILE},
            {"name": "crs", "type": "string", "value": "EPSG:25832"},
            {"name": "originE", "type": "int", "value": E0},
            {"name": "originN", "type": "int", "value": N1},
            {"name": "attribution", "type": "string", "value": ATTRIBUTION_BY},
        ],
        "tilesets": [tileset],
        "layers": [
            tile_layer(1, "water", v_water),
            tile_layer(2, "ground", v_ground),
            tile_layer(3, "buildings", v_buildings),
            tile_layer(4, "bridges", v_bridges),
            {"id": 5, "name": "objects", "type": "objectgroup", "draworder": "topdown",
             "opacity": 1, "visible": True, "x": 0, "y": 0, "objects": objects},
            {"id": 6, "name": "labels", "type": "objectgroup", "draworder": "topdown",
             "opacity": 1, "visible": True, "x": 0, "y": 0, "objects": labels},
        ],
    }
    (OUT_MAPS / "altstadt.json").write_text(json.dumps(tmj, ensure_ascii=False, separators=(",", ":")), "utf-8")
    old = OUT_MAPS / "tiles-placeholder.png"
    if old.exists():
        old.unlink()
    Image.open(dop).convert("RGB").save(OUT_MAPS / "altstadt-luftbild.jpg", quality=75)

    print("Vorschau rendern …")
    v_layers = (v_water, v_ground, v_buildings, v_bridges)
    render_preview(compose(atlas, v_layers, PREVIEW_PX), objects, labels, OUT_DOCS / "map-preview.jpg")
    render_detail(atlas, v_layers, OUT_DOCS / "map-preview-detail.png")
    # Übersichtsbild für den Viewer: ersetzt beim Herauszoomen die Tile-Ebenen (sonst ~730k Tiles je Frame)
    Image.fromarray(compose(atlas, v_layers, OVERVIEW_PX)).save(OUT_MAPS / "altstadt-uebersicht.jpg", quality=85)

    print("Brücken:", sorted(set(bridge_log)))
    print("Marker-Verschiebung (m):", marker_log)
    (CACHE / "build-report.json").write_text(json.dumps(
        {"net": stats, "bridges": sorted(set(bridge_log)), "markers": marker_log}, ensure_ascii=False, indent=1))
    print("Fertig:", OUT_MAPS / "altstadt.json")


def write_street_names(axes, names, plazas, ground, bridges) -> None:
    """Straßen-/Platzname je befahrbarem Tile -> public/maps/altstadt-strassen.json (lauflängenkodiert).

    Erst Nebenstraßen, dann Nebenachsen, dann Hauptachsen (die Wichtigeren überschreiben an Kreuzungen),
    zuletzt Plätze innerhalb ihrer Fläche. Das Navi sagt damit „rechts · Goliathstraße“ an.
    """
    open_tiles = (ground > 0) | (bridges > 0)
    grid = np.zeros((H, W), dtype=np.int32)
    index = {"": 0}

    def idx(n):
        if n not in index:
            index[n] = len(index)
        return index[n]

    for rank, radius in ((0, 3.5), (1, 5.0), (2, 7.5)):
        for ref, _attrs, line in axes:
            n = names.get(ref or "", "")
            if not n:
                continue
            r = 2 if n in PRIMARY else 1 if n in SECONDARY else 0
            if r == rank:
                stamp_line(grid, line, radius, idx(n), where=open_tiles)
    for n, ring in plazas:
        grid[polygon_mask(ring) & open_tiles & (ground == T["plaza"])] = idx(n)

    flat = grid.flatten()
    rle = []
    start = 0
    for i in range(1, len(flat) + 1):
        if i == len(flat) or flat[i] != flat[start]:
            rle += [int(flat[start]), i - start]
            start = i
    names_list = [n for n, _i in sorted(index.items(), key=lambda kv: kv[1])]
    (OUT_MAPS / "altstadt-strassen.json").write_text(
        json.dumps({"width": W, "height": H, "names": names_list, "rle": rle}, ensure_ascii=False, separators=(",", ":")),
        "utf-8")
    print(f"  Straßennamen: {len(names_list) - 1} Namen, {int((flat > 0).sum())} Tiles")


def sample_line(line):
    """Tiles, durch die eine Linie läuft, mit Richtungswinkel (Radiant, 0 = Ost, 90° = Nord)."""
    for (e1, n1), (e2, n2) in zip(line, line[1:]):
        ang = math.atan2(n2 - n1, e2 - e1)
        steps = max(1, int(math.hypot(e2 - e1, n2 - n1)))
        for s in range(steps + 1):
            t = s / steps
            tx, ty = to_tile(e1 + (e2 - e1) * t, n1 + (n2 - n1) * t)
            if 0 <= tx < W and 0 <= ty < H:
                yield int(tx), int(ty), ang


def road_markings(road: np.ndarray, axis_names, axis_vec, primary_axis) -> np.ndarray:
    """Markierung je Straßen-Tile: '', h, v, d1, d2 (Mittelstreifen) oder zh, zv (Zebrastreifen)."""
    marks = np.full((H, W), "", dtype=object)
    junction = np.zeros((H, W), dtype=bool)
    for y in range(H):
        for x in range(W):
            if not road[y, x]:
                continue
            seen = set()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    seen |= axis_names.get((y + dy, x + dx), set())
            junction[y, x] = len(seen) >= 2
    dist = ndimage.distance_transform_cdt(~junction, metric="chessboard")

    def direction(y, x):
        vx, vy = axis_vec[y, x]
        a = (math.degrees(math.atan2(vy, vx)) / 2) % 180
        if a < 22.5 or a >= 157.5:
            return "h"
        if a < 67.5:
            return "d1"
        if a < 112.5:
            return "v"
        return "d2"

    for y in range(H):
        for x in range(W):
            if not (road[y, x] and primary_axis[y, x]) or len(axis_names.get((y, x), ())) != 1:
                continue
            d = direction(y, x)
            # Mittelstreifen ab 15 m vor der Kreuzung, Zebrastreifen 7,5–10 m davor quer über die Fahrbahn
            if dist[y, x] >= m_tiles(15):
                if marks[y, x] == "":
                    marks[y, x] = d
            elif m_tiles(7.5) <= dist[y, x] <= m_tiles(10) and d in ("h", "v"):
                z = "zh" if d == "h" else "zv"
                marks[y, x] = z
                for k in [*range(1, m_tiles(10) + 1), *range(-m_tiles(10), 0)]:
                    yy, xx = (y + k, x) if d == "h" else (y, x + k)
                    if 0 <= yy < H and 0 <= xx < W and road[yy, xx]:
                        marks[yy, xx] = z
    return marks


def neighbor_bits(mask: np.ndarray, outside: bool) -> np.ndarray:
    """8-Bit-Nachbarschaft (skin.N/E/S/W/NE/SE/SW/NW) einer Bool-Maske."""
    pad = np.pad(mask, 1, constant_values=outside)
    bits = np.zeros(mask.shape, dtype=np.int32)
    for bit, (dy, dx) in ((NB_N, (-1, 0)), (NB_E, (0, 1)), (NB_S, (1, 0)), (NB_W, (0, -1)),
                          (NB_NE, (-1, 1)), (NB_SE, (1, 1)), (NB_SW, (1, -1)), (NB_NW, (-1, -1))):
        bits |= np.where(pad[1 + dy:1 + dy + H, 1 + dx:1 + dx + W], bit, 0)
    return bits


def house_ids(lab_px: np.ndarray, bld: np.ndarray) -> np.ndarray:
    """Je Gebäude-Tile die ID des echten Hauses (häufigster Grundriss im Tile), 0 = Hof."""
    blocks = lab_px.reshape(H, SUB, W, SUB).transpose(0, 2, 1, 3).reshape(H, W, SUB * SUB)
    out = np.zeros((H, W), dtype=np.int64)
    for y, x in np.argwhere(bld):
        v = blocks[y, x]
        v = v[v > 0]
        if len(v) >= SUB * SUB * 0.2:
            vals, counts = np.unique(v, return_counts=True)
            out[y, x] = vals[counts.argmax()]
    return out


def skin_layers(atlas: Atlas, water, ground, buildings, bridges, marks, house):
    """Semantische Ebenen -> sichtbare Autotile-gids."""
    yy, xx = np.mgrid[0:H, 0:W]
    var2 = (xx * 7 + yy * 13) % 2
    var3 = (xx * 5 + yy * 11) % 3
    var8 = (xx * 37 + yy * 91 + (xx * yy) % 7) % 8

    is_bld = buildings > 0
    is_bridge = bridges > 0
    is_water = (water > 0) & ~is_bridge
    is_grass = ground == T["grass"]
    is_rail = ground == T["rail"]
    solid = is_bld | is_grass | is_water | is_rail
    open_road = ~solid

    shadow = neighbor_bits(is_bld, False) & (NB_N | NB_W | NB_NW)
    solid_nb = neighbor_bits(solid, False)
    open_nb = neighbor_bits(open_road, True)
    land_nb = neighbor_bits(water == 0, False)
    bld_nb = neighbor_bits(is_bld, True)
    bridge_nb = neighbor_bits(is_bridge, False)
    water_nb = neighbor_bits(water > 0, False)

    palette_rng = np.random.default_rng(7)
    palette_of: dict[int, int] = {}
    detail_roll = np.random.default_rng(11).random((H, W))
    hp = np.pad(house, 1, constant_values=-1)
    bp = np.pad(is_bld, 1, constant_values=True)

    v_water = np.zeros((H, W), dtype=np.int32)
    v_ground = np.zeros((H, W), dtype=np.int32)
    v_buildings = np.zeros((H, W), dtype=np.int32)
    v_bridges = np.zeros((H, W), dtype=np.int32)
    kind_of = {i + 1: name for i, (name, *_r) in enumerate(TILES)}

    for y in range(H):
        for x in range(W):
            w = water[y, x]
            if w:
                if kind_of[w] == "shore":
                    land = int(land_nb[y, x])
                    v_water[y, x] = atlas.gid(("shore", land, int(var3[y, x])), "shore")
                else:
                    v_water[y, x] = atlas.gid(("water", int(var3[y, x])), "water")

            g = ground[y, x]
            if g:
                k = kind_of[g]
                sh = int(shadow[y, x])
                if k == "road":
                    edges = int(solid_nb[y, x]) & (NB_N | NB_E | NB_S | NB_W)
                    o = int(open_nb[y, x])
                    corners = 0
                    for diag, a, b in ((NB_NE, NB_N, NB_E), (NB_SE, NB_S, NB_E),
                                       (NB_SW, NB_S, NB_W), (NB_NW, NB_N, NB_W)):
                        if solid_nb[y, x] & diag and o & a and o & b:
                            corners |= diag
                    key = ("road", edges, corners, sh, marks[y, x] or None, int(var2[y, x]))
                elif k == "alley":
                    key = ("alley", sh, int(var2[y, x]))
                elif k == "plaza":
                    key = ("plaza", sh, int(var2[y, x]))
                elif k == "footpath":
                    key = ("footpath", sh, 0)
                elif k == "rail":
                    key = ("rail", sh, int(var2[y, x]))
                else:
                    key = ("grass", sh, int(var8[y, x]))
                v_ground[y, x] = atlas.gid(key, k)

            b = buildings[y, x]
            if b:
                open_sides = (~int(bld_nb[y, x])) & (NB_N | NB_E | NB_S | NB_W)
                r = detail_roll[y, x]
                detail = 1 if r < 0.08 else 2 if r < 0.12 else 0
                hid = int(house[y, x])
                seams = 0
                for bit, (dy, dx) in ((NB_N, (-1, 0)), (NB_W, (0, -1))):
                    nh = hp[1 + y + dy, 1 + x + dx]
                    if bp[1 + y + dy, 1 + x + dx] and nh != hid and nh > 0 and hid > 0:
                        seams |= bit
                if kind_of[b] == "landmark":
                    key = ("landmark", 0, open_sides, 0, 0)
                    v_buildings[y, x] = atlas.gid(key, "landmark")
                elif hid == 0:
                    # Hof: Schatten von Häusern im Norden/Westen
                    yard_sh = 0
                    for bit, (dy, dx) in ((NB_N, (-1, 0)), (NB_W, (0, -1)), (NB_NW, (-1, -1))):
                        if hp[1 + y + dy, 1 + x + dx] > 0:
                            yard_sh |= bit
                    v_buildings[y, x] = atlas.gid(("yard", yard_sh, 0), kind_of[b])
                else:
                    if hid not in palette_of:
                        palette_of[hid] = int(palette_rng.integers(0, 5))
                    # Hof-Kanten wie offene Seiten behandeln (Fassade zum Hof)
                    for bit, (dy, dx) in ((NB_N, (-1, 0)), (NB_E, (0, 1)), (NB_S, (1, 0)), (NB_W, (0, -1))):
                        if bp[1 + y + dy, 1 + x + dx] and hp[1 + y + dy, 1 + x + dx] == 0:
                            open_sides |= bit
                    key = ("building", palette_of[hid], open_sides, seams, detail)
                    v_buildings[y, x] = atlas.gid(key, kind_of[b])

            br = bridges[y, x]
            if br:
                k = kind_of[br]
                nb = int(bridge_nb[y, x])
                along = "v" if nb & (NB_N | NB_S) and not nb & (NB_E | NB_W) else "h"
                sides = (int(water_nb[y, x]) & ~nb) & (NB_N | NB_E | NB_S | NB_W)
                v_bridges[y, x] = atlas.gid((k, along, sides, int(var2[y, x])), k)
    return v_water, v_ground, v_buildings, v_bridges


def compose(atlas: Atlas, layers, px: int = TILE_PX, region=(0, 0, W, H)) -> np.ndarray:
    """Ebenen als Bild; px = Pixel pro Tile (kleiner als TILE_PX -> verkleinerte Tiles), region in Tiles."""
    x0, y0, tw, th = region
    img = np.zeros((th * px, tw * px, 3), dtype=np.float32)
    img[...] = (15, 15, 20)
    scaled: dict[int, np.ndarray] = {}
    for layer in layers:
        sub = layer[y0:y0 + th, x0:x0 + tw]
        for y, x in np.argwhere(sub > 0):
            gid = int(sub[y, x])
            if gid not in scaled:
                t = atlas.tile_image(gid)
                if px != TILE_PX:
                    t = np.array(Image.fromarray(t.astype(np.uint8)).resize((px, px), Image.BOX))
                scaled[gid] = t.astype(np.float32)
            t = scaled[gid]
            a = t[..., 3:4] / 255.0
            sl = img[y * px:(y + 1) * px, x * px:(x + 1) * px]
            sl[...] = sl * (1 - a) + t[..., :3] * a
    return np.clip(img, 0, 255).astype(np.uint8)


def render_detail(atlas: Atlas, layers, path: Path) -> None:
    """Ausschnitt Dom / Steinerne Brücke in doppelter Größe (Stil-Review)."""
    x0, y0 = utm_tile(726280, 5434530)
    tw, th = m_tiles(320), m_tiles(200)
    crop = compose(atlas, layers, region=(x0, y0, tw, th))
    Image.fromarray(crop).resize((tw * TILE_PX * 2, th * TILE_PX * 2), Image.NEAREST).save(path, optimize=True)


def connect_components(car: np.ndarray, blocked: np.ndarray, max_len: int, min_size: int):
    """Kürzeste Landverbindungen (BFS) von großen Nebennetzen zum Hauptnetz."""
    from collections import deque
    lab, n = ndimage.label(car)
    if n < 2:
        return []
    sizes = np.bincount(lab.flat)
    sizes[0] = 0
    main = sizes.argmax()
    path_tiles = []
    for comp in range(1, n + 1):
        if comp == main or sizes[comp] < min_size:
            continue
        prev = {}
        q = deque()
        for y, x in np.argwhere(lab == comp):
            prev[(y, x)] = None
            q.append((y, x, 0))
        hit = None
        while q and hit is None:
            y, x, d = q.popleft()
            if d >= max_len:
                continue
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < H and 0 <= nx < W and (ny, nx) not in prev and not blocked[ny, nx]:
                    prev[(ny, nx)] = (y, x)
                    if lab[ny, nx] == main:
                        hit = (ny, nx)
                        break
                    q.append((ny, nx, d + 1))
        node = hit
        while node is not None and lab[node] != comp:
            path_tiles.append(node)
            node = prev[node]
    return path_tiles


def slug(s: str) -> str:
    s = s.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")


def line_len(line) -> float:
    return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(line, line[1:]))


def line_point(line, frac: float):
    """Punkt bei Anteil `frac` der Linienlänge (Weltpixel) und Schreibwinkel (Grad, immer lesbar)."""
    total = line_len(line)
    acc = 0.0
    for a, b in zip(line, line[1:]):
        seg = math.hypot(b[0] - a[0], b[1] - a[1])
        if acc + seg >= total * frac and seg > 0:
            t = (total * frac - acc) / seg
            e, n = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            tx, ty = to_tile(e, n)
            ang = math.degrees(math.atan2(-(b[1] - a[1]), b[0] - a[0]))
            if ang > 90:
                ang -= 180
            if ang < -90:
                ang += 180
            return (tx * TILE_PX, ty * TILE_PX), ang
        acc += seg
    tx, ty = to_tile(*line[0])
    return (tx * TILE_PX, ty * TILE_PX), 0.0


def make_label(oid: int, text: str, cx: float, cy: float, angle: float, kind: str, size: int,
               repeat: bool = False) -> dict:
    """Tiled-Textobjekt. Tiled dreht um die linke obere Ecke -> aus dem Mittelpunkt zurückrechnen."""
    w = max(16, round(len(text) * size * 0.58))
    h = round(size * 1.4)
    a = math.radians(angle)
    ox = math.cos(a) * w / 2 - math.sin(a) * h / 2
    oy = math.sin(a) * w / 2 + math.cos(a) * h / 2
    return {
        "id": oid, "name": text, "type": kind, "visible": True,
        "x": round(cx - ox, 1), "y": round(cy - oy, 1), "width": w, "height": h, "rotation": round(angle, 1),
        "text": {"text": text, "pixelsize": size, "halign": "center", "valign": "center", "wrap": False},
        # repeat = Wiederholung derselben Beschriftung (für das Spiel); der Viewer zeigt sie erst beim Hineinzoomen
        "properties": [{"name": "repeat", "type": "bool", "value": repeat}],
    }


def render_preview(full: np.ndarray, objects, labels, path: Path) -> None:
    S = PREVIEW_PX
    im = Image.fromarray(full).convert("RGBA")
    over = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    font_path = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
    k = S / TILE_PX

    def font(sz):
        try:
            return ImageFont.truetype(font_path, sz)
        except OSError:
            return ImageFont.load_default()

    for lab in labels:
        size = lab["text"]["pixelsize"]
        fs = {"street": 10, "plaza": 13, "area": 22, "landmark": 13}[lab["type"]]
        a = math.radians(lab["rotation"])
        cx = lab["x"] + math.cos(a) * lab["width"] / 2 - math.sin(a) * lab["height"] / 2
        cy = lab["y"] + math.sin(a) * lab["width"] / 2 + math.cos(a) * lab["height"] / 2
        f = font(fs)
        tb = d.textbbox((0, 0), lab["text"]["text"], font=f)
        tw, th = tb[2] - tb[0] + 6, tb[3] - tb[1] + 6
        t = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        td = ImageDraw.Draw(t)
        fill = {"street": (20, 20, 20), "plaza": (90, 50, 0), "area": (255, 255, 255), "landmark": (120, 70, 0)}[lab["type"]]
        stroke = (0, 30, 80) if lab["type"] == "area" else (255, 255, 255)
        td.text((3, 3 - tb[1]), lab["text"]["text"], font=f, fill=fill, stroke_width=2, stroke_fill=stroke)
        t = t.rotate(-lab["rotation"], expand=True, resample=Image.BICUBIC)
        over.alpha_composite(t, (int(cx * k - t.width / 2), int(cy * k - t.height / 2)))
        _ = size
    mcol = {"shop": (230, 30, 140), "boss": (140, 40, 220), "taco_spawn": (255, 140, 0), "carwash": (0, 190, 220), "disguise": (0, 190, 220), "garage": (90, 90, 90),
            "police_station": (20, 60, 220), "spawn_player": (0, 200, 60), "spawn_police": (20, 60, 220),
            "landmark": None}
    for o in objects:
        c = mcol.get(o["type"])
        if not c:
            continue
        x, y = o["x"] * k, o["y"] * k
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=c + (255,), outline=(255, 255, 255, 255), width=2)
        d.text((x + 9, y - 8), o["name"], font=font(12), fill=c + (255,), stroke_width=2, stroke_fill=(255, 255, 255))
    im.alpha_composite(over)
    d = ImageDraw.Draw(im)
    d.text((8, im.height - 22), ATTRIBUTION_BY, font=font(12), fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
    #  als JPEG und verkleinert: die volle Auflösung wären ~10 MB im Repository
    im = im.convert("RGB")
    im.thumbnail((PREVIEW_MAX_PX, PREVIEW_MAX_PX * 2), Image.LANCZOS)
    im.save(path, quality=82, optimize=True)


if __name__ == "__main__":
    main()
