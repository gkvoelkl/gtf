# ToDo – Get the Food! Regensburg Edition (GTF)

Abgeleitet aus `GAME_DESIGN.md`. Abschnittsverweise (§) beziehen sich auf das Design-Dokument.
Reihenfolge: Meilenstein für Meilenstein – der nächste startet erst nach Freigabe des vorherigen.

**Stand (24.11.2026):** Meilenstein 0–3 freigegeben · Meilenstein 4 umgesetzt (Etappen A–D), Review offen · danach Meilenstein 5 (Veröffentlichung).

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
- [x] Amtliche Geodaten Bayerns als Vorlage, per Skript stilisiert (`tools/build_map.py`; heute 1 Tile = 2,5 m, 1048 × 700 Tiles)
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
- [x] Export `docs/map-preview.jpg` (Gesamtansicht mit Labels)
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
- [x] Performance-Check auf dem Handy / Fahrgefühl abgenommen (Meilenstein 1 freigegeben)
- **Fertig, wenn:** man auf dem Handy flüssig durch die Karte fahren kann.

---

## Meilenstein 2 – Der Loop (§3, §7.1, §7.2, §9)
- [x] `src/data/bosses.json`, `shops.json` (alle Lokale aus §6, aktiv per `enabled`), `foods.json`
- [x] 3 Lokale: McDonau's, Porta Pizzetoria, Dom-Döner
- [x] `RobberySystem`:
  - [x] Auslöser: Speed < Schwelle (`robbery.stopSpeed`) in der Überfall-Zone (`zoneRadiusPx`)
  - [x] Balken füllt sich stufenweise (`secondsPerPortion`, `maxPortions`); Beute = was der Bestellung fehlt
  - [x] Wegfahren beendet Überfall, Beute bleibt; Kofferraum begrenzt (`player.capacity`)
  - [x] Laden-Cooldown mit Schild „Bin gleich zurück“
  - [x] Hook für Fahndungsanstieg pro Stufe: Ereignis `robbery-portion` mit `wantedPerPortion` (für Meilenstein 3)
- [x] 2 Bosse mit Verstecken: Don Fettucini (Stadtamhof, nur Pizza, ungeduldig), Mama Taco (Westenviertel, Tacos/Burger, +50 % Trinkgeld; Tacos erst mit Taco Taxis in Meilenstein 4)
- [x] `OrderSystem`:
  - [x] Bestellung `{ boss, items: [{type, count}], timeLimitSec }`
  - [x] Zeitlimit nach Boss (`timeFactor`) und geschätzter Strecke (Auto → Lokale → Versteck)
  - [x] 1 aktive Bestellung (später max. 2)
  - [x] Lieferung: am Versteck anhalten; Abrechnung (pünktlich → Geld + Respekt; zu spät → Strike)
  - [x] 3 Strikes = Game Over
- [x] `UIScene` (HUD-Overlay):
  - [x] Oben links: Geld, Strikes (3 Smileys, 😡 je Strike), Kofferraum
  - [x] Oben Mitte: aktive Bestellung (Boss-Porträt, Items mit Häkchen, Countdown)
  - [x] Handy-Popup für neue Bestellungen (Boss-Spruch, Essen, Zeitlimit)
  - [x] Richtungspfeil zum Ziel (nächstes passendes Lokal bzw. Versteck) mit Entfernung
  - [x] Meldungen: Überfall, Kassierer-Spruch, +1 Portion, Kofferraum voll, Lieferung, Strike
- [x] `GameOverScene` (Bilanz, „Nochmal“)
- [x] Spielschleife per Simulation geprüft (Überfall, Lieferung, verpasste Bestellungen bis Game Over)
- [x] Review-Wünsche Einstieg: erste Bestellungen nur mit kurzer Strecke (wächst pro Lieferung), 3,5-fache Zeit
  für die ersten 4 Lieferungen (mind. 150 s) zum Eingewöhnen, Hinweiszeile „was als Nächstes?“ für die ersten 3 Lieferungen
- [x] Beschriftung in der Spielwelt: Straßennamen (etwa alle 70 m, entlang der Straße), Plätze, Gebiete und
  Sehenswürdigkeiten (gelb, große mehrfach; „Dom“ statt „Dom St. Peter“); nur in Kameranähe erzeugt
- [x] Rund 30 weitere Sehenswürdigkeiten beschriftet (Koordinaten aus Wikidata, Liste `SIGHTS`)
- [x] Kamera: Auto etwas unter der Bildmitte (Hochformat tiefer), damit das HUD die Strecke nicht verdeckt
- [x] HUD größer: gemeinsamer UI-Maßstab `balance.ui.scale` (1,4), auf schmalen Bildschirmen automatisch begrenzt
- [x] Navi: Ziel automatisch (Bestellung) oder selbst wählen (Antippen / Taste N, Spiel pausiert),
  Ansagen links/rechts/geradeaus/wenden mit Entfernung, Neuberechnung beim Abkommen von der Route
  (`src/game/nav/`: `RouteField` = Distanzfeld per Dial-Algorithmus, `Navigator` = Route + Manöver)
- [x] Im Browser/auf dem Handy durchspielen und abnehmen (Meilenstein 2 freigegeben)
- **Fertig, wenn:** eine komplette Runde Bestellen → Überfallen → Liefern spielbar ist.

---

## Meilenstein 3 – Polizei (§7.3, §7.4, §7.6, §9)
- [x] `WantedSystem` ★–★★★ (`balance.wanted.maxStars` = 3; ★★★★/★★★★★ in Meilenstein 4):
  - [x] Überfall-Portion → +`wantedPerPortion`; ★ 1 Streife, ★★ 3 schnellere (+12 %), ★★★ 4 + Straßensperren
    auf allen Autobrücken (Eiserne, Wöhrd-, Nibelungenbrücke; für Auto und Roller gesperrt, Navi weicht aus)
  - [x] Fahndung sinkt, wenn keine Streife freie Sicht hat (Sichtlinie, Häuser verdecken) – `decayDelaySec`, `decayPerSec`
  - [x] Fahndungssterne im HUD oben rechts (blinken, wenn sie gleich sinken)
- [x] `PoliceSystem` (Polizei-KI):
  - [x] Wegsuche über das Polizei-Straßennetz zur zuletzt gesehenen Position (Distanzfeld, `RouteField`
    mit frühem Abbruch, sobald alle Streifen erreicht sind; < 3 ms pro Frame)
  - [x] Kein Zugang zu Gassen, Steinerner Brücke, Stegen – Streifen warten am Gasseneingang
  - [x] Ketchup-Stun (2 s, Schleudern), Hupe: Streifen bremsen erschrocken; Festfahren -> zurücksetzen
  - [x] Streifen rücken außerhalb des Bildes von Wache/Spawnpunkten nach; ziehen ab, wenn die Fahndung sinkt
- [x] Erwischt-Mechanik: 2 s Berührung (`catchSeconds`, Balken unter den Sternen) → Beute weg, Fahndung 0,
  20 s Zeitstrafe, Polizei zieht ab
- [x] Ketchup-Bomben (Rico wirft nach hinten) – Leertaste / 🍅-Button; 3 Stück, max. 5, alle 15 s eine nach
- [x] Drift (Rosa) – Shift / 💨-Button halten: rutscht, lenkt enger; danach 1 s Schub auf 130 %
- [x] Hupe – H / 📯-Button
- [x] Touch-Buttons rechts (nur auf Touch-Geräten)
- [x] Roller (195 statt 170 px/s, wendiger, 3 Plätze, darf Gassen + Steinerne Brücke + Stege)
- [x] Garage für Fahrzeugwechsel: Alter Kornmarkt und Arnulfsplatz (Marker-Typ `garage`), anhalten = wechseln
- [x] Per Simulation geprüft: Polizei kommt und erwischt, Drift/Schub, Roller; im Browser: Überfall → ★★ → erwischt
- [x] Auf dem Handy durchspielen (Meilenstein 3 freigegeben); Erwischt groß angezeigt (Warnung + Einblendung)
- **Fertig, wenn:** Verfolgungsjagden Spaß machen und man die Polizei abhängen kann.

---

## Meilenstein 4 – Würze (§7.3, §7.5, §6, §4, §9)
**Etappe A – Spielmechanik (fertig)**
- [x] `FoodHeatSystem`: jede Portion kühlt von 100 % ab (`heat.coolPerSec`), unter 40 % = kalt;
  Wärmebalken im Bestell-Panel, Wärme im Kofferraum
- [x] Pünktlich + kalt → halbes Geld je kalter Portion
- [x] Mama Taco: pingelig – kalte Portionen zahlen nichts, Trinkgeld nur, wenn alles warm ist
- [x] Tarnung: Waschanlage (Osten) und Perücken-Paradies (Westen, Marker-Typ `disguise`) → Fahndung −2 Sterne,
  Polizei verliert die Spur, 🥸-Schnurrbart über dem Auto; 60 s Abklingzeit je Ort
- [x] Alle Lokale aus §6 aktiv (`shops.json`, Besonderheit über `special`):
  - [x] Burger Kaiser (Gurkenwurf → 2,5 s Lenk-Wackler)
  - [x] Die Rußige Wurstkuchl (an der Steinernen Brücke)
  - [x] Taco Taxis (fahrender Truck: wechselt alle 50 s zwischen 4 Haltepunkten)
  - [x] Salatwerk Wöhrd (einziger Laden für den Veganer-Boss)
  - [x] Donau-Donuts (Überfall = sofort ★★★)
  - [x] Eis-Eis-Brücke (Eis schmilzt doppelt so schnell)
- [x] Veganer-Boss (Unterer Wöhrd, selten, Salat/Bowls)
- [x] Zwei neue Bosse (Entscheidung von dir): Würstl-Willi (Ostenviertel: Würstl, Döner, Pommes) und
  Die Eiskönigin (Ostenviertel, Ostrand: Eis, Donuts) – damit hat jedes Lokal einen Abnehmer
- [x] Max. 2 aktive Bestellungen (ab der 5. Lieferung; zwei Bestell-Panels übereinander)

**Etappe B – Menü und Komfort (fertig)**
- [x] Sprechblasen über dem Auto für Rico & Rosa (`src/data/lines.json`: Zankereien, Überfall, Ketchup,
  Polizei, Erwischt, kaltes Essen); Bosse sprechen im Handy-Popup und bei der Abrechnung, Polizei-Funk als Meldung
- [x] `MenuScene`: Spielen, Optionen, Rekord, Credits (Quellenhinweise); Game Over führt zurück ins Menü
- [x] Option Hilfen: Navi und Hinweiszeile ein/aus (der Richtungspfeil bleibt)
- [x] Option Steuerung: „Bildschirm“ (Standard) oder „Klassisch“ (↑ Gas, ↓ Bremse/Rückwärts, ←/→ lenken) –
  für Tastatur und Joystick; Einstellungen in `localStorage` (`src/game/settings.ts`, mit try/catch)
- [x] Highscore (Geld, Lieferungen) in `localStorage`, „Neuer Rekord!“ im Game Over

**Etappe C – Polizei ★★★★/★★★★★ (fertig)**
- [x] Fahndung bis ★★★★★ (`wanted.maxStars` = 5); Streifen je Stern 0/1/3/4/5/6
- [x] ★★★★ Hubschrauber (`Helicopter.ts`): fliegt über Häuser, Lichtkegel am Boden = gesehen (Fahndung sinkt
  nicht, Streifen bekommen die Position); ohne Sicht kreist er um den letzten bekannten Ort; alle 20 s
  4 s Donut-Pause (Licht aus); Tarnung lässt auch ihn die Spur verlieren
- [x] ★★★★★ Altstadt-Ausgänge gesperrt: alle Straßen/Plätze/Grünflächen auf West-, Süd- und Ostkante des
  Altstadt-Rechtecks (`police.altstadtUtm`), zusätzlich zu den Brückensperren ab ★★★ – Gassen bleiben frei

**Etappe D – Extras (fertig)**
- [x] Navi mit Straßennamen: Karten-Build schreibt den Namen je Tile (`public/maps/altstadt-strassen.json`,
  lauflängenkodiert); Navi zeigt „→ Goliathstraße“ bzw. „auf: Keplerstraße“
- [x] Minimap oben rechts (Ausschnitt ≈ 700 m, Norden oben): Ziel gelb, Streifen blinkend, Hubschrauber;
  im Menü abschaltbar
- [ ] Meilenstein 4 auf dem Handy durchspielen und abnehmen

---

## Meilenstein 5 – Veröffentlichung auf GitHub (§9)
Erst, wenn das Projekt fertig ist (Entscheidung von dir) – bis dahin bleibt alles lokal.
**Vorbereitet (lokal, noch nichts veröffentlicht):**
- [x] Lizenz: MIT, © 2026 gkvoelkl (`LICENSE`, mit Hinweisen auf Geodaten CC BY 4.0, Wikidata CC0, Phaser MIT)
- [x] README mit Beschreibung, Spielprinzip, Steuerung, Entwicklung, Veröffentlichung, Quellen
- [x] Credits-Seite im Spiel (Menü → Credits): Geobasisdaten Bayern, Wikidata, Phaser, Lizenz
- [x] Repo verschlankt: Kartenvorschau als JPEG (1,6 MB statt 10 MB), Build-Skript schreibt künftig `map-preview.jpg`
- [x] GitHub-Actions-Workflow `.github/workflows/deploy.yml`: bei jedem Push auf `main` `npm ci` + `npm run build`,
  `dist/` per GitHub Pages bereitstellen
- [x] Build unter Unterordner geprüft (wie `https://<name>.github.io/<repo>/`): Spiel und `?viewer` laufen

**Deine Schritte zum Veröffentlichen:**
- [x] Öffentliches Repository `gkvoelkl/gtf` angelegt (Commit-Adresse vorher auf GitHub-noreply umgeschrieben)
- [x] Remote eingetragen und `main` hochgeladen
- [x] GitHub Pages mit Quelle „GitHub Actions“ aktiviert
- [x] Spiel-Link im README: https://gkvoelkl.github.io/gtf/
- [ ] Auf Handy und Desktop prüfen (Ladezeit, Touch)
- **Fertig, wenn:** man das Spiel über einen Link direkt im Browser spielen kann.

---

## Später (§5, §7.6, §7.7, §9)
- [x] Straßen-/Stadt-Tileset im Stil früher Top-down-Crime-Spiele (prozedural, `tools/skin.py`)
- [x] Pixel-Art-Sprites für Fahrzeuge, Figuren, Lokale (`tools/sprites.py` → `public/sprites/`; Vorschau `docs/sprites-preview.png`)
- [ ] Sound & Musik
- [ ] Lieferwagen (langsam, viel Stauraum)
- [ ] Upgrade-Shop: schnelleres Auto, Warmhaltebox, mehr Ketchup-Bomben, Roller (Speichern in `localStorage`)
- [ ] Respekt schaltet neue Bosse/Stadtteile frei
- [x] Karte erweitert: Ostentor/Ostenviertel, Hauptbahnhof mit Gleisfeld, Arcaden (McDonau's an echter Stelle)
- [x] Karte erweitert: Westenviertel, Kumpfmühl, Uni, A3, Jahnstadion (5-m-Tiles; 12/2026 wieder verkleinert)
- [x] Gebiet verkleinert (Stadtamhof bis Hauptbahnhof, 2,62 × 1,75 km) und Tiles auf 2,5 m verfeinert
  (1048 × 700 Tiles à 8 px); Burger Kaiser, Mama Taco, Eiskönigin, Taco-Halt 4 und Streife 4 verlegt
- [x] Build-Skript komplett auf Meter umgestellt (Regeln unabhängig von der Tile-Größe), Doku und README angepasst
- [x] 2,5-m-Karte veröffentlicht
- [ ] 2,5-m-Karte auf dem Handy testen (Fahrgefühl in Gassen, FPS, Speicher)
- [x] Review der Erweiterung (Karte freigegeben; Speicher/FPS auf dem Handy siehe Meilenstein 1)
- [ ] Donau: Bootsflucht, Ausflugsdampfer stört die Verfolgung
- [ ] Touristengruppen blockieren Altstadtgassen
- [ ] Jahnstadion-Spieltag-Event (Dauerstau, Fans klauen Beute) – Stadion liegt außerhalb der aktuellen Karte
- [ ] Dult-Event-Level (Chaos, Bierzelt-Beute)
- [ ] Uni-Nebenjob (Studenten zahlen Höchstpreise) – Uni liegt außerhalb der aktuellen Karte
