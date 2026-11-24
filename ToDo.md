# ToDo – Get the Food! Regensburg Edition (GTF)

Abgeleitet aus `GAME_DESIGN.md`. Abschnittsverweise (§) beziehen sich auf das Design-Dokument.
Reihenfolge: Meilenstein für Meilenstein – der nächste startet erst nach Freigabe des vorherigen.

**Stand (23.11.2026):** Meilenstein 0 freigegeben · Meilenstein 1 umgesetzt, Review auf dem Handy offen · Meilenstein 2 startet nach Freigabe von Meilenstein 1.

---

## Meilenstein 0 – Projekt-Setup & Karte: Altstadt-Ausschnitt (§9)

### Projekt-Setup (§2)
- [x] Projekt mit offiziellem Phaser Create-Game-App-Template anlegen (Phaser 4.2.x + TypeScript + Vite)
- [x] Projektname `gtf`, Fenster-/Seitentitel „Get the Food! Regensburg Edition“
- [x] Mobile-first-Skalierung (Hochformat + Querformat, auch Desktop)
- [x] Ordnerstruktur: `src/data/`, `public/maps/`, `docs/`
- [x] `src/data/balance.json` mit Startwerten aus §10 anlegen
- [x] Dev-/Build-Befehle in `CLAUDE.md` nachtragen

### Karte (Tiled-JSON)
- [x] Amtliche Geodaten Bayerns als Vorlage, per Skript stilisiert (`tools/build_map.py`; 1 Tile ≈ 5 m, 800 × 856 Tiles statt ca. 240 × 160)
- [x] Ausschnitt-Grenzen einhalten:
  - [x] Norden: Donau, Steinerne Brücke, Eiserne Brücke, Südspitze Stadtamhof, Rand Unterer Wöhrd
  - [x] Westen: Arnulfsplatz / Weißgerbergraben
  - [x] Süden: Alleengürtel (Fürst-Anselm-Allee / D.-Martin-Luther-Straße), Ansatz Maximilianstraße
  - [x] Osten: Ostentor/Ostenviertel bis zur Nibelungenbrücke (erweitert, siehe `docs/map-notes.md`)
- [x] Platzhalter-Tileset: Wasser blau, Straße grau, Gasse hellgrau, Gebäude braun/rot, Plätze beige, Landmarken gelb
- [x] Ebenen anlegen: `water`, `ground`, `buildings`, `bridges`, `objects`, `labels`
- [x] Landmarken: Dom, Steinerne Brücke, Brückturm, Porta Praetoria, Altes Rathaus
- [x] Plätze: Domplatz, Neupfarrplatz, Haidplatz, Kohlenmarkt, Arnulfsplatz
- [x] Straßen/Gassen: Thundorferstraße/Donaumarkt, Goliathstraße, Gesandtenstraße, Ludwigstraße, Keplerstraße, Obermünsterstraße, Maximilianstraße
- [x] Verwinkelte, unregelmäßige Gassen (1–2 Tiles); Hauptstraßen breiter; Sackgassen nur wo spielerisch sinnvoll
- [x] Steinerne Brücke als „nur Roller“ markieren, Eiserne Brücke für Autos
- [x] Objekt-Ebene mit beschrifteten Markern: Lokale (§6), Boss-Verstecke, Waschanlage, Spawnpunkte
- [x] Quellenhinweis „Bayerische Vermessungsverwaltung – CC BY 4.0“ im Viewer (statt OSM; OSM nicht verwendet)

### Lieferumfang
- [x] `public/maps/altstadt.json` + Platzhalter-Tileset
- [x] `MapViewerScene`: Karte anzeigen, Pan per Wischen/Ziehen, Zoom per Pinch/Mausrad, Labels ein/aus
- [x] Export `docs/map-preview.png` (Gesamtansicht mit Labels)
- [x] `docs/map-notes.md`: bewusste Vereinfachungen dokumentieren

### Review (durch dich)
- [x] Entscheidungen: Gesandten-/Ludwigstraße bleiben Polizei-Achsen · Parks für Autos befahrbar · Erweiterung Ost/Süd umgesetzt
- [x] Altstadt auf den ersten Blick erkennbar? (Donaubogen, Brücken, Dom)
- [x] Lagen der Plätze grob stimmig?
- [x] Gassen eng und verwinkelt genug für Verfolgungsjagden?
- [x] Genug befahrbare Hauptachsen für Streifenwagen?
- [x] Lokale (McDonau's, Porta Pizzetoria, Dom-Döner, Rußige Wurstkuchl, Eis-Eis-Brücke) sinnvoll platziert?
- [x] Ausschnitt groß genug für eine 90-Sekunden-Lieferung?
- [x] Karte auf dem Handy im Browser geprüft und freigegeben
- [x] Änderungswünsche aus dem Review eingearbeitet

---

## Meilenstein 1 – Fahrbarer Prototyp (§9)
- [x] Szenen-Grundgerüst: `BootScene`, `GameScene`, `UIScene` (Overlay); Karten-Betrachter weiter über `?viewer` (§2)
- [x] Freigegebene Karte laden, Kollision über Befahrbarkeits-Raster (`Passability`, Tile-Eigenschaft `car`)
- [x] Spielerauto (Klapperkiste) mit Arcade-Fahrphysik (Werte aus `balance.json` → `player`)
- [x] Kollision mit Gebäuden, Wasser, Gleisen; Entlanggleiten an Wänden
- [x] Review-Wünsche: Gassen fürs Auto befahrbar (Polizei nicht), Zoom träger, Kamera näher
- [x] Fahrgefühl überarbeitet: Start auf dem Domplatz, Ecken-Umrutschen, weiche Lenkung, Tempo 170 statt 220,
  Tempo-Faktor je Untergrund (Gasse 55 %, Gras 70 %, Fußweg 80 %, Platz 85 %), kleineres Auto (13 × 7 px)
- [x] Kamera folgt dem Spieler (Vorausschau in Fahrtrichtung, zoomt bei Tempo etwas heraus)
- [x] Touch: schwebender Joystick links – Richtung zeigen = dorthin fahren, Auslenkung = Gas (§8)
- [x] Desktop: WASD / Pfeiltasten, bildschirmbezogen wie der Joystick (← = nach links fahren, ↓ = nach unten) (§8)
- [x] Performance-Check Desktop: 60 FPS, JS-Heap ≈ 190 MB
- [ ] Performance-Check: 60 FPS auf Mittelklasse-Handy (FPS-Anzeige oben rechts)
- [ ] Fahrgefühl auf dem Handy abnehmen (Werte in `balance.json` → `player`, `camera`, `touch`)
- **Fertig, wenn:** man auf dem Handy flüssig durch die Karte fahren kann.

---

## Meilenstein 2 – Der Loop (§3, §7.1, §7.2, §9)
- [ ] `src/data/bosses.json` und Laden-Konfig in `src/data/`
- [ ] 3 Lokale: McDonau's, Porta Pizzetoria, Dom-Döner
- [ ] `RobberySystem`:
  - [ ] Auslöser: Speed < Schwelle in der Überfall-Zone
  - [ ] Balken füllt sich stufenweise (`secondsPerPortion`, `maxPortions`)
  - [ ] Wegfahren beendet Überfall, Beute bleibt
  - [ ] Laden-Cooldown mit Schild „Bin gleich zurück“
  - [ ] Hook für Fahndungsanstieg pro Stufe (für Meilenstein 3)
- [ ] 2 Bosse mit Verstecken: Don Fettucini (Stadtamhof, nur Pizza, ungeduldig), Mama Taco (Westenviertel/Prüfening, Tacos/Burger, hohes Trinkgeld)
- [ ] `OrderSystem`:
  - [ ] Bestellung `{ bossId, items: [{type, count}], timeLimitSec }`
  - [ ] Zeitlimit nach Boss und Entfernung
  - [ ] Anfangs 1 aktive Bestellung (später max. 2)
  - [ ] Lieferung, Abrechnung (pünktlich → Geld + Respekt; zu spät → Strike)
  - [ ] 3 Strikes = Game Over
- [ ] `UIScene` (HUD-Overlay):
  - [ ] Oben links: Geld, Strikes (3 wütende Smileys)
  - [ ] Oben Mitte: aktive Bestellung (Boss-Porträt, Items mit Häkchen, Countdown)
  - [ ] Handy-Popup für neue Bestellungen
  - [ ] Richtungspfeil zum Ziel
- [ ] `GameOverScene`
- **Fertig, wenn:** eine komplette Runde Bestellen → Überfallen → Liefern spielbar ist.

---

## Meilenstein 3 – Polizei (§7.3, §7.4, §7.6, §9)
- [ ] `WantedSystem` ★–★★★:
  - [ ] ★ 1 Streifenwagen, ★★ 2–3 aggressiver, ★★★ Straßensperren an Brücken
  - [ ] Fahndung sinkt, wenn man außer Sicht bleibt (`decayDelaySec`, `decayPerSec`)
  - [ ] Fahndungssterne im HUD oben rechts
- [ ] `PoliceAI`:
  - [ ] A*-Pfadfindung auf dem Tile-Grid / Straßengraph
  - [ ] Kein Zugang zu Altstadtgassen und Steinerner Brücke
  - [ ] Ketchup-Stun (2 s, Schleudern)
- [ ] Erwischt-Mechanik: Berührung X Sekunden (`catchSeconds`) → Beute weg, Fahndung 0, Zeitstrafe
- [ ] Ketchup-Bomben (Rico wirft nach hinten) – Leertaste / 🍅-Button
- [ ] Drift (Rosa) mit Speed-Boost danach – Shift / 💨-Button
- [ ] Hupe – H / 📯-Button
- [ ] Touch-Buttons rechts
- [ ] Roller (schnell, wendig, wenig Stauraum, darf Gassen + Steinerne Brücke)
- [ ] Garage für Fahrzeugwechsel
- **Fertig, wenn:** Verfolgungsjagden Spaß machen und man die Polizei abhängen kann.

---

## Meilenstein 4 – Würze (§7.3, §7.5, §6, §4, §9)
- [ ] `FoodHeatSystem`: Wärmebalken 100 % → 0 %, unter 40 % = kalt → halbes Geld
- [ ] Pünktlich + kalt → halbes Geld in der Abrechnung
- [ ] Mama Taco: pingelig (Essen muss warm sein)
- [ ] Tarnung: Waschanlage / Perücken-Laden → Fahndung −2 Sterne (Schnurrbart-Gag)
- [ ] Alle Lokale aus §6:
  - [ ] Burger Kaiser (Gurkenwurf → Lenk-Wackler)
  - [ ] Die Rußige Wurstkuchl (an der Steinernen Brücke)
  - [ ] Taco Taxis (fahrender Truck, Ort wechselt)
  - [ ] Salatwerk Wöhrd (einziger Laden für den Veganer-Boss)
  - [ ] Donau-Donuts (Überfall = sofort ★★★)
  - [ ] Eis-Eis-Brücke (Eis schmilzt doppelt so schnell)
- [ ] Veganer-Boss (Wöhrd-Inseln, selten, Salat/Bowls)
- [ ] Max. 2 aktive Bestellungen
- [ ] Sprechblasen-Gags für Rico & Rosa, Bosse, Polizei-Funk (Sprüche aus §4 und §11)
- [ ] `MenuScene`
- [ ] Option Steuerung: „Bildschirm“ (Standard, bevorzugt) oder „Klassisch“ (↑ Gas, ↓ Bremse/Rückwärts,
  ←/→ lenken relativ zum Auto) – für Tastatur und Joystick; Wahl in `localStorage` (mit try/catch)
- [ ] Highscore in `localStorage` (mit try/catch)
- [ ] ★★★★ Hubschrauber mit Suchkegel (Pilot isst Donut)
- [ ] ★★★★★ Polizei sperrt Altstadt-Ausgänge
- [ ] Optionale Minimap

---

## Später (§5, §7.6, §7.7, §9)
- [x] Straßen-/Stadt-Tileset im Stil früher Top-down-Crime-Spiele (prozedural, `tools/skin.py`)
- [ ] Pixel-Art-Sprites für Fahrzeuge, Figuren, Lokale
- [ ] Sound & Musik
- [ ] Lieferwagen (langsam, viel Stauraum)
- [ ] Upgrade-Shop: schnelleres Auto, Warmhaltebox, mehr Ketchup-Bomben, Roller (Speichern in `localStorage`)
- [ ] Respekt schaltet neue Bosse/Stadtteile frei
- [x] Karte erweitert: Ostentor/Ostenviertel, Hauptbahnhof mit Gleisfeld, Arcaden (McDonau's an echter Stelle)
- [x] Karte erweitert: Westenviertel, Kumpfmühl, Uni, A3, Jahnstadion (maßstabstreu, 800 × 856 Tiles)
- [x] Review der Erweiterung (Karte freigegeben; Speicher/FPS auf dem Handy siehe Meilenstein 1)
- [ ] Donau: Bootsflucht, Ausflugsdampfer stört die Verfolgung
- [ ] Touristengruppen blockieren Altstadtgassen
- [ ] Jahnstadion-Spieltag-Event (Dauerstau, Fans klauen Beute)
- [ ] Dult-Event-Level (Chaos, Bierzelt-Beute)
- [ ] Uni-Nebenjob (Studenten zahlen Höchstpreise)
