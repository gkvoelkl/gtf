# Karten-Notizen: Regensburg-Karte (Meilenstein 0 + Erweiterung)

Vorschau: `docs/map-preview.jpg` (gesamt), `docs/map-preview-detail.png` (Ausschnitt Dom/Brücke, 2×) · Karte: `public/maps/altstadt.json` · Generator: `tools/build_map.py` + `tools/skin.py`

## Wie die Karte entsteht

Die Karte wird nicht von Hand in Tiled gezeichnet. `tools/build_map.py` erzeugt sie aus amtlichen
Geodaten Bayerns und stilisiert sie dabei nach festen Regeln. Die Ergebnisse lassen sich danach in Tiled
nachbearbeiten. Ein neuer Lauf des Skripts überschreibt solche Handänderungen allerdings.
Dauerhafte Korrekturen deshalb besser als Regel ins Skript (Listen `PRIMARY`/`SECONDARY`, `MARKERS`,
`LANDMARKS`, `AREA_LABELS`).

| Quelle (Bayerische Vermessungsverwaltung) | Verwendet für |
|---|---|
| ALKIS Tatsächliche Nutzung (WMS) | Straßen- und Fußgängerflächen, Wasser, Grün |
| ALKIS Parzellarkarte (WMS) | Gebäudegrundrisse (Landmarken) |
| ATKIS Basis-DLM (WFS) | Straßenachsen und Wege samt Namen, Plätze |
| DOP20-Luftbild (WMS) | Referenz-Overlay im MapViewer (Button „Luftbild“) |

Lizenz: CC BY 4.0. Die Quellenangabe lautet:
„Geobasisdaten: Bayerische Vermessungsverwaltung – www.geodaten.bayern.de, Lizenz: CC BY 4.0 (Daten verändert)“.
Sie steht im MapViewer, in der Vorschau und als Map-Property `attribution`. Später muss sie auch in den
Credits stehen. OpenStreetMap-Daten werden nicht verwendet.

## Maßstab und Ausschnitt

- **Seit 12/2026: 1 Tile = 8 px = 2,5 m** (vorher 16 px ≈ 5 m). Der Weltmaßstab bleibt 3,2 px/m, damit
  Fahrzeuge, Tempo und alle Pixelwerte im Spiel gleich bleiben; nur das Raster ist doppelt so fein.
- Ausschnitt: UTM32 E 725030–727650 / N 5433130–5434880, also 2,62 × 1,75 km, **1048 × 700 Tiles**
  (≈ 730 000 Tiles, ungefähr so viele wie die frühere 5-m-Karte mit 800 × 856).
- Er umfasst Stadtamhof und die Wöhrde im Norden, die Altstadt, im Westen den Herzogspark und den
  Ostrand des Westenviertels, im Osten das Ostenviertel bis zur Nibelungenbrücke und im Süden
  Hauptbahnhof/Arcaden. Westenviertel-Westteil, Kumpfmühl, Uni, A3 und Jahnstadion sind seitdem
  nicht mehr dabei.
- Maßstabstreu, nicht gestaucht: Bei `maxSpeed` 170 px/s fährt man rund 53 m pro Sekunde.
- Feste Orte stehen im Skript in UTM bzw. lat/lon, nie in Tiles. Regeln, die früher in 5-m-Tiles
  angegeben waren (Mindestgrößen, Abstände), skalieren im Skript mit `F` (= Tiles je 5 m).
- **Fahrzeuggröße:** Die Hitbox ist 8 px = 1 Tile; ein Fahrzeug braucht praktisch einen freien
  2 × 2-Block. Deshalb wird jede amtliche Achse mindestens 5 m breit freigestempelt
  (`AXIS_RADIUS_M`), Polizei-Straßen ohne Platz für einen 2 × 2-Block werden zu Gassen, und Marker
  landen im größten zusammenhängenden 2 × 2-Netz der Polizei.
- Die Rohdaten des alten Ausschnitts lassen sich auf den neuen zuschneiden (gleiche 0,5-m-Raster); die
  Bauregeln bleiben dieselben.

## Bewusste Vereinfachungen

1. **Gebäudeblöcke:** Alles, was weder Verkehrsfläche noch Wasser oder Grün ist, wird ein massiver Block
   (Kollision). Splitter von 1–2 Tiles werden entfernt. Optisch wird jeder Block anhand der echten
   Hausgrundrisse in einzelne Dächer aufgeteilt; Block-Tiles ohne Haus werden als Hinterhof gezeichnet,
   sind aber genauso wenig befahrbar.
2. **Gassen sind 1 Tile breit:** Ist eine Verkehrs- oder Fußgängerfläche schmaler als 2 Tiles, wird sie zur
   **Gasse**. Gassen sind mit Auto und Roller befahrbar, für die Polizei sind sie gesperrt (Review-Entscheidung
   nach Meilenstein 1: so werden sie zum Fluchtweg). Die Netz-Logik im Build (Stichstraßen, Marker) richtet
   sich deshalb nach dem Polizei-Netz.
   Jede amtliche Straßenachse und jeder Weg wird mindestens 1 Tile breit durchgezogen, damit die Gassen
   zusammenhängen.
3. **Breitere Hauptachsen:** Diese Straßen sind auf etwa 3 Tiles (15 m) verbreitert und für Streifenwagen
   befahrbar, auch wenn sie in Wirklichkeit Fußgängerzone sind:
   - die Uferstraße (Holzländestraße – Am Weinmarkt – Keplerstraße – Goldene-Bären-Straße –
     Thundorferstraße)
   - Gesandtenstraße und Ludwigstraße
   - Maximilianstraße und Obermünsterstraße
   - Weißgerbergraben, D.-Martin-Luther-Straße, St.-Peters-Weg, Kumpfmühler Straße, Wöhrdstraße und
     Stadtamhof

   Nebenachsen sind 2 Tiles breit, zum Beispiel Goliathstraße, Unter den Schwibbögen, Domplatz und
   Residenzstraße. Die vollständige Liste steht im Skript.
4. **Plätze:** Plätze kommen aus den amtlichen Platzflächen (Domplatz, Neupfarrplatz, Haidplatz,
   Arnulfsplatz usw.) und aus breiten Fußgängerflächen. Sie sind für Auto und Polizei befahrbar.
5. **Fußwege und Grünflächen:** Fußwege (Uferpromenaden, Wege in Parks) und Grünflächen sind für Auto,
   Roller und Polizei befahrbar (Review-Entscheidung) – Parks wie Schlosspark und Allee taugen damit als
   Abkürzung. Gassen bleiben für die Polizei gesperrt.
6. **Ufer:** Der äußerste Wasser-Tile ist als Ufermauer markiert und blockiert wie Wasser.
7. **Brücken:**
   - Die **Steinerne Brücke** ist 2 Tiles breit und nur mit dem Roller befahrbar.
   - Die **Eiserne Brücke** ist 3 Tiles breit und für Autos befahrbar.
   - Eiserner Steg, Grieser Steg und Pfaffensteiner Steg sind Stege, also nur mit dem Roller befahrbar.
8. **Stilisierung „Wöhrd-Brücke“:** Der Fußgängersteg zwischen Unterer Wöhrd und Stadtamhof ist für Autos
   befahrbar gemacht. Er ersetzt die Protzenweiherbrücke, die außerhalb des Ausschnitts liegt. Ohne diese
   Brücke käme man mit dem Auto nicht zu Don Fettucini. Zusätzlich verbinden kurze Stichstraßen das
   Straßennetz von Stadtamhof mit dem Hauptnetz.
9. **Oberer Wöhrd ist eine Roller-Insel:** Sein Straßennetz ist für Autos nicht angebunden. Erreichbar ist
   er nur über den Eisernen Steg oder den Grieser Steg. Das ist gewollt und taugt als Fluchtweg.
10. **Landmarken (gelb):**
    - Dom und Altes Rathaus sind aus den echten Gebäudegrundrissen abgeleitet.
    - Die Porta Praetoria hat eine Mindestgröße von 2 × 2 Tiles.
    - Der Brückturm besteht aus zwei Torpfeilern links und rechts der Durchfahrt am Südende der
      Steinernen Brücke; beim Ostentor bleibt die Durchfahrt der Ostengasse ebenfalls frei.
    - Das Empfangsgebäude des Hauptbahnhofs ist gelb markiert.
    - Rund 30 weitere Sehenswürdigkeiten (Liste `SIGHTS`, u. a. St. Emmeram, Niedermünster, Alte Kapelle,
      Neupfarrkirche, Goliathhaus, Salzstadel, Goldener Turm, Historisches Museum, Haus der Bayerischen
      Geschichte, Herzogspark, Kartause Prüll) sind nur beschriftet, ohne Gebäude-Hervorhebung. Ihre
      Koordinaten stammen aus Wikidata (CC0, keine Namensnennung nötig); die IDs stehen im Skript.
      Bewusst ausgelassen: echte Gaststätten-Marken (dafür gibt es die Parodie-Lokale) und die Synagoge.
11. **Erweiterung Westenviertel / Uni / Jahnstadion:** Dieselben Regeln wie in der Altstadt. Die
    Wohnviertel bestehen überwiegend aus Gebäudeblöcken mit Gärten (als Hof gezeichnet, nicht befahrbar),
    die breiten Straßen werden automatisch zu Autostraßen. Zusätzliche Polizei-Hauptachsen: Prüfeninger,
    Dechbettener, Kirchmeier-, Augsburger, Universitäts-, Galgenberg-, Friedens-, Albert- und
    Bahnhofstraße sowie die Franz-Josef-Strauß-Allee.
    - **Felder** (ALKIS Landwirtschaft, Südrand) gelten wie Grünflächen als befahrbar.
    - **Autobahn A3 und Anschlussstellen** sind Straßenflächen und damit befahrbar (breite Fluchtroute).
    - **Jahnstadion:** Die Tribünen sind gelbe Landmarke, das Spielfeld bleibt Rasen und ist über die
      offenen Ecken erreichbar (Vorbereitung für das Spieltag-Event).
    - **Universität:** Das zentrale Gebäude an der Albertus-Magnus-Straße ist gelbe Landmarke.
    - **Straßenbrücken:** Straßenachsen (keine Fußgängerzone, kein „Steg“) über Wasser werden zu
      befahrbaren Brücken – neu ist so die Nibelungenbrücke am Ostrand. Die Pfaffensteiner Brücke (A93)
      liegt nördlich des Ausschnitts.
12. **Gleisfeld:** Die Bahnflächen aus ATKIS werden als Gleise gezeichnet und sind für alle Fahrzeuge
    gesperrt (Barriere im Süden). Straßen, die die Gleise kreuzen (z. B. D.-Martin-Luther-Straße,
    Kumpfmühler Straße), bleiben als Brücke/Unterführung befahrbar. Bahnsteige erscheinen als Pflaster.

## Lage der Marker (Objekt-Ebene `objects`)

Jeder Marker sitzt auf dem nächstgelegenen Tile des zusammenhängenden Auto-Netzes, damit man ihn später
anfahren kann.

| Marker | Ort | Hinweis |
|---|---|---|
| Porta Pizzetoria | Unter den Schwibbögen, nahe Porta Praetoria | |
| Dom-Döner | Domplatz, Südwestecke | |
| Die Rußige Wurstkuchl | Uferstraße am Südende der Steinernen Brücke | |
| Eis-Eis-Brücke | Donauufer an der Eisernen Brücke | |
| McDonau's | Arcaden, südlich der Gleise | |
| Burger Kaiser | Westrand des Ausschnitts, Richtung Westenviertel | |
| Salatwerk Wöhrd | Unterer Wöhrd | |
| Donau-Donuts | Minoritenweg, neben der Polizeiwache | |
| Taco Taxis | 4 Haltepunkte: Neupfarrplatz, Bismarckplatz, Obermünsterplatz, nahe Hauptbahnhof | |
| Versteck Don Fettucini | Stadtamhof | |
| Versteck Mama Taco | Südwesten, zwischen Altstadt und Bahn | |
| Versteck Die Eiskönigin | Ostenviertel, Ostrand | |
| Versteck Veganer-Boss | Unterer Wöhrd | |
| Waschanlage | Ostrand bei Fahrbeckgasse | |
| Spawnpunkte | Spieler auf dem Domplatz vor der Westfassade des Doms (breite Fläche zum Anfahren), 4 Streifen (Polizeiwache, Ernst-Reuter-Platz, Jakobstraße, Südwesten) | |

Die Position der echten Polizeiwache am Minoritenweg ist nur eine Annäherung. Sie dient als Gag für
Donau-Donuts.

## Netz-Kennzahlen (aus dem Build)

| Netz | Befahrbare Tiles | Davon zusammenhängend |
|---|---|---|
| Auto (inkl. Gassen) | 286,482 | 281,739 |
| Polizei | 266,544 | 262,231 |
| Roller | 286,578 | 281,469 |

Die übrigen Polizei-Teilnetze sind kleine Inseln (v. a. Oberer Wöhrd, abgeschlossene Höfe und Parkplätze);
Streifenwagen erreichen sie nicht. Alle Marker liegen im größten Polizei-Netz.

## Grafikstil (Tileset)

Das Tileset `public/maps/tiles-altstadt.png` wird von `tools/skin.py` prozedural gezeichnet – ein eigener
Pixel-Art-Stil, angelehnt an frühe Top-down-Crime-Spiele, ohne fremde Grafiken:

- **Straßen:** dunkler Asphalt, Gehsteige mit Plattenfugen und Bordstein an Gebäuden, Grün und Wasser,
  gestrichelter Mittelstreifen auf Hauptachsen, Zebrastreifen vor Kreuzungen der Hauptachsen.
- **Gebäude:** Dach je Haus (Ziegel rot/dunkel/ocker/braun, Kies-Flachdach) mit Kaminen, Lüftern und
  Dachfenstern; Fassade mit Fenstern an der Süd- und Ostseite (Pseudo-3D), Schlagschatten nach Südosten.
- **Gassen:** Kopfsteinpflaster · **Plätze:** Steinplatten · **Fußwege:** Kies · **Grün:** Rasen mit Büschen.
- **Wasser/Ufer:** Wellen, Ufermauern zur Landseite · **Brücken:** Steinerne Brücke mit Pflaster und
  Brüstung, Eiserne Brücke mit Stahlgeländer, Stege aus Holzplanken.
- Landmarken bleiben gelb, damit sie im Review auffallen.

Jede Kachel wird passend zu ihren Nachbarn gewählt (Autotiling); gleiche Kombinationen teilen sich ein
Tile (etwa 1000 Tiles à 8 px). Der Atlas ist extrudiert (Rand 1 px, Abstand 2 px), damit beim Zoomen keine
Nähte entstehen. Gameplay-Code liest weiterhin nur die Tile-Eigenschaften (`kind`, `car`, `scooter`,
`police`, `collides`), nie die Tile-Nummern.

## Review-Entscheidungen

- Gesandtenstraße/Ludwigstraße bleiben Polizei-Hauptachsen.
- Grünflächen und Fußwege sind für Autos (und Polizei) befahrbar.
- Erweiterung um Ostentor, Bahnhof und Arcaden: umgesetzt.
- Erweiterung um Westenviertel, Kumpfmühl, Uni und Jahnstadion: umgesetzt, im 12/2026 wieder
  zurückgenommen zugunsten von 2,5-m-Tiles auf kleinerem Gebiet (Stadtamhof bis Hauptbahnhof).
- Straßen im Stil früher Top-down-Crime-Spiele (siehe Grafikstil).
- Gassen (Kopfsteinpflaster) sind für das Auto befahrbar, für die Polizei weiterhin nicht (nach Meilenstein 1).

## Technik

- Der MapViewer nutzt `TilemapLayer` statt `TilemapGPULayer`. Der GPU-Layer stellte die Karte in Phaser
  4.2.1 nur einfarbig dar. Mit `?gpu` in der URL lässt er sich zum Testen einschalten.
- **Übersichtsbild:** Die ganze Karte als Tiles zu zeichnen kostete in der Gesamtansicht zu viele FPS
  (≈ 13 fps am Desktop). Der Build schreibt deshalb `altstadt-uebersicht.jpg` (4 px pro Tile); der Viewer
  zeigt es unterhalb von Zoom 0,3 statt der Tile-Ebenen (60 fps). Das Spiel selbst zoomt nah heran und
  braucht das nicht.
- Leere Zellen werden mit `insertNull` als `null` geladen (spart Tile-Objekte). Der JS-Heap liegt am
  Desktop trotzdem bei ≈ 450 MB – auf dem Handy prüfen.
- Die Rasterdienste liefern höchstens 6000 px je Anfrage; das Skript lädt größere Raster in Kacheln.
- Neu bauen mit `python3 tools/build_map.py`. Rohdaten werden je Ausschnitt in
  `tools/.cache/<E0>_<N0>_<E1>_<N1>/` zwischengespeichert. Fehlt der Ordner, lädt das Skript sie neu.
