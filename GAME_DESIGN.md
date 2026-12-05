# Get the Food! Regensburg Edition (GTF)

> Game-Design-Dokument und Startbriefing für die Umsetzung mit Claude Code.
> Lege diese Datei ins Projektverzeichnis und starte z. B. mit:
> „Lies GAME_DESIGN.md und setze Meilenstein 0 um.“

---

## 1. Pitch

**Titel:** „Get the Food! Regensburg Edition“ · **Kurzform:** GTF (bewusste Anspielung auf GTA)
Im Code/Projekt: Projektname `gtf`, Fenster-/Seitentitel „Get the Food! Regensburg Edition“, Logo-Kürzel „GTF“.

Ein witziges 2D-Top-Down-Arcade-Spiel (Stil: frühe GTA-Teile, Pixel-Art, Neonfarben).
Das Gangster-Pärchen **Rico & Rosa** ist der Lieferdienst der Unterwelt von **Regensburg**.
Die Bosse wollen Essen – bezahlt wird nicht, also werden Imbissbuden überfallen.
Mit der Beute geht es unter Zeitdruck und mit der Polizei im Nacken zum Versteck des Bosses.

**Ton:** Parodie, harmloser Slapstick, kein Blut. Waffen sind Ketchup-Bomben, Gurken und Hupe.
**Rechtliches:** Keine echten Marken, Logos oder echten Personen. Alle Lokale sind Parodie-Namen.

---

## 2. Plattform & Technik

| Thema | Vorgabe |
|---|---|
| Plattform | Browser, **Mobile first** (Hochformat + Querformat), auch Desktop |
| Engine | **Phaser 4** (aktuell 4.2.x) + **TypeScript** + **Vite** · Projekt-Setup mit dem offiziellen Create-Game-App-Template; die mitgelieferten `skills/` im Phaser-Paket als Referenz nutzen |
| Karte | Tilemap im **Tiled**-Format (JSON), stilisiert von Hand nach Regensburg |
| Grafik | Pixel-Art 16×16 Tiles, zunächst Platzhalter (farbige Rechtecke/einfache Sprites) |
| Steuerung | Touch: virtueller Joystick links, Buttons rechts · Desktop: WASD/Pfeile, Leertaste, Shift |
| Daten | Läden, Bosse, Bestellungen, Balancing in **JSON-Konfig** (`src/data/`), nicht im Code |
| Speichern | `localStorage` für Highscore/Upgrades (mit try/catch) |
| Audio | Später; Platzhalter-Sounds optional |

**Code-Prinzipien**
- Szenen: `BootScene`, `MenuScene`, `GameScene`, `UIScene` (HUD als Overlay), `GameOverScene`.
- Systeme getrennt: `OrderSystem`, `RobberySystem`, `WantedSystem`, `PoliceAI`, `FoodHeatSystem`.
- Alle Zahlen (Zeiten, Geschwindigkeiten, Belohnungen) in `src/data/balance.json`.
- 60 FPS auf Mittelklasse-Handy als Ziel.

---

## 3. Kern-Gameplay-Loop

1. **Bestellung kommt rein** (Handy-Popup im HUD):
   *„Don Fettucini will 3× Pizza. 90 Sekunden.“*
2. **Zum passenden Laden fahren** (Pfeil/Minimap zeigt Richtung).
3. **Überfall:** Vor dem Laden anhalten → Überfall-Balken füllt sich.
   Länger bleiben = mehr Beute, aber höhere Fahndung.
4. **Flucht & Lieferung:** Zum Versteck des Bosses fahren, Polizei abhängen.
5. **Abrechnung:**
   - Pünktlich + warm → volles Geld + Respekt
   - Pünktlich + kalt → halbes Geld
   - Zu spät → Boss wird **wütend** (1 Strike)
6. **3 Strikes = Game Over.** Ziel: möglichst viel Geld / längste Serie.

---

## 4. Figuren

### Rico & Rosa (Spieler, gemeinsam in einem Fahrzeug)
- **Rosa fährt** – kann driften (Drift-Button, enge Kurven, kleiner Speed-Boost danach).
- **Rico wirft** – Ketchup-Bomben nach hinten: Polizeiautos schlittern/drehen sich.
- Funk-Sprüche/Gezanke als Sprechblasen, z. B.:
  - „Du hast die Soße vergessen!“
  - „Rechts! Nein, das andere Rechts!“
  - „Die Pommes werden kalt, Rosa!“

### Bosse (Kunden)

| Boss | Will | Eigenschaft | Versteck (Regensburg) |
|---|---|---|---|
| **Don Fettucini** | nur Pizza | sehr ungeduldig (kürzeste Zeitlimits) | Stadtamhof |
| **Mama Taco** | Tacos, Burger | pingelig (Essen muss warm sein), aber **hohes Trinkgeld** | Südwesten (zwischen Altstadt und Bahn) |
| **Der Veganer-Boss** | Salat, Bowls | Überraschungsboss: taucht selten auf, schickt dich in den einzigen Salatladen | Wöhrd-Inseln |

Weitere Bosse später erweiterbar über `src/data/bosses.json`.

---

## 5. Schauplatz: Regensburg (stilisiert)

Die Karte bildet die **grobe echte Geografie** nach, aber spieltauglich vereinfacht.
Keine importierten Kartendaten – von Hand in Tiled gebaut.

**Zonen**
- **Donau** quer durch die Mitte (Ost–West), **Regen** mündet von Norden.
- **Wöhrd-Inseln** (Oberer/Unterer Wöhrd) zwischen den Armen.
- **Altstadt** südlich der Donau: enges Gassenlabyrinth, Dom als Landmarke.
- **Stadtamhof** nördlich der Steinernen Brücke.
- **Hauptbahnhof & Arcaden** südlich der Altstadt.
- **Uni** und **Jahnstadion** weiter im Süden/Südosten – seit 12/2026 außerhalb der Karte (siehe Maßstab).

**Regensburg als Mechanik**
| Ort | Mechanik |
|---|---|
| **Steinerne Brücke** | Keine Autos – nur mit Roller passierbar. Abkürzung auf der Flucht. |
| **Altstadtgassen** | Zu eng für Streifenwagen → Polizei abhängen. Touristengruppen blockieren. |
| **Brücken allgemein** | Engpässe; ab ★★★ baut die Polizei dort Sperren. |
| **Donau** | (später) Bootsflucht; Ausflugsdampfer stört die Verfolgung. |
| **Jahnstadion** | (später, braucht Kartenerweiterung) Spieltag-Event: Dauerstau, Fans klauen Beute. |
| **Dult** | (später) Event-Level mit Chaos und Bierzelt-Beute. |
| **Uni** | (später, braucht Kartenerweiterung) Nebenjob: Studenten zahlen Höchstpreise. |

---

## 6. Lokale (Parodie-Namen)

| Lokal | Essen | Besonderheit | Ort |
|---|---|---|---|
| **McDonau's** | Burger, Pommes | Standard, schneller Überfall | Arcaden/Bahnhof |
| **Burger Kaiser** | Burger | Kassierer wirft mit Gurken (Lenk-Wackler) | Westrand (Richtung Westenviertel) |
| **Porta Pizzetoria** | Pizza | Nahe Römertor, Altstadt | Altstadt |
| **Dom-Döner** | Döner | Viel Beute, aber Touristen-Gedränge | Altstadt am Dom |
| **Die Rußige Wurstkuchl** | Würstl | Donaublick, „legendärer Senf“ | an der Steinernen Brücke |
| **Taco Taxis** | Tacos | Fahrender Taco-Truck – Ort wechselt! | wechselnd |
| **Salatwerk Wöhrd** | Salat, Bowls | Einziger Laden für den Veganer-Boss | Unterer Wöhrd |
| **Donau-Donuts** | Donuts | Stammlokal der Polizei: Überfall = sofort ★★★ | nahe Polizeiwache |
| **Eis-Eis-Brücke** | Eis | Schmilzt doppelt so schnell | am Donauufer |

---

## 7. Systeme im Detail

### 7.1 Bestellungen (`OrderSystem`)
- Max. **2 aktive Bestellungen** gleichzeitig (anfangs 1).
- Bestellung = `{ bossId, items: [{type, count}], timeLimitSec }`.
- Zeitlimit abhängig von Boss und Entfernung (Balance-Konfig).
- HUD: Boss-Porträt, Items mit Häkchen, Countdown.

### 7.2 Überfall (`RobberySystem`)
- Auslöser: Fahrzeug steht (Speed < Schwelle) in der Überfall-Zone vor dem Laden.
- Balken füllt sich in Stufen (z. B. alle 1,5 s +1 Portion), max. Beute pro Laden.
- Jede Stufe erhöht die Fahndung.
- Wegfahren beendet den Überfall, Beute bleibt.
- Laden hat danach einen Cooldown (geschlossen-Schild „Bin gleich zurück“).

### 7.3 Fahndung (`WantedSystem`) ★–★★★★★
| Stufe | Reaktion |
|---|---|
| ★ | 1 Streifenwagen folgt |
| ★★ | 2–3 Streifenwagen, aggressiver |
| ★★★ | Straßensperren an Brücken |
| ★★★★ | Hubschrauber (Suchkegel; Pilot isst Donut) |
| ★★★★★ | Alles + Polizei sperrt Altstadt-Ausgänge |

- Fahndung sinkt, wenn man eine Zeit lang **außer Sicht** bleibt.
- **Tarnung:** Waschanlage oder Perücken-Laden → Fahndung −2 Sterne.
  Gag: Die Polizei erkennt dich mit Schnurrbart nicht mehr.
- **Erwischt** (Polizeiauto berührt dich X Sekunden lang): Beute weg, Fahndung auf 0, Zeitstrafe.

### 7.4 Polizei-KI (`PoliceAI`)
- Pfadfindung auf dem Straßengraph (A* auf Tile-Grid).
- Kann Altstadtgassen und Steinerne Brücke **nicht** befahren.
- Wird von Ketchup-Pfützen ins Schleudern gebracht (Stun 2 s).

### 7.5 Wärme (`FoodHeatSystem`)
- Jede Beute hat einen Wärmebalken (100 % → 0 %).
- Unter 40 % = „kalt“ → halbes Geld. Eis schmilzt doppelt so schnell.
- Upgrade **Warmhaltebox** verlangsamt das Abkühlen.

### 7.6 Fahrzeuge
- **Klapperkiste** (Start): ok Speed, ok Lenkung.
- **Roller**: schnell, wendig, darf über die Steinerne Brücke und durch Gassen, wenig Stauraum.
- **Lieferwagen**: langsam, viel Stauraum.
- Wechsel an der Garage (Meilenstein 3).

### 7.7 Fortschritt & Upgrades
- Geld kaufen: schnelleres Auto, Warmhaltebox, mehr Ketchup-Bomben, Roller.
- Respekt schaltet neue Bosse/Stadtteile frei.

---

## 8. HUD & Steuerung

**HUD (UIScene)**
- Oben links: Geld, Strikes (3 wütende Smileys)
- Oben rechts: Fahndungssterne
- Oben Mitte: aktive Bestellung(en) mit Countdown
- Rand: Richtungspfeil zum Ziel · optionale Minimap
- Sprechblasen für Rico & Rosa

**Touch**
- Links: virtueller Joystick (Lenken + Gas)
- Rechts: 🍅 Ketchup · 💨 Drift · 📯 Hupe

**Desktop**
- WASD / Pfeile, Leertaste = Ketchup, Shift = Drift, H = Hupe

---

## 9. Meilensteine (für Claude Code)

### Meilenstein 0 – Projekt-Setup & Karte: Altstadt-Ausschnitt (Review durch mich)

- [ ] Projekt-Setup: Vite + TypeScript + Phaser 4

Ziel: Ein erster, spieltauglicher Kartenausschnitt der Regensburger Altstadt, den ich prüfe,
**bevor** Gameplay gebaut wird. Noch kein Fahren, keine Polizei – nur Karte + Betrachter.

**Ausschnitt (ungefähre Grenzen)**
- **Norden:** Donau inkl. **Steinerne Brücke** und **Eiserne Brücke**, Südspitze von **Stadtamhof** und Rand des **Unteren Wöhrd** sichtbar
- **Westen:** Arnulfsplatz / Weißgerbergraben
- **Süden:** Alleengürtel (Fürst-Anselm-Allee / D.-Martin-Luther-Straße), Ansatz der Maximilianstraße Richtung Bahnhof
- **Osten:** Ostengasse / Ostentor bzw. bis Höhe Eiserne Brücke

**Muss erkennbar sein**
- Landmarken: Dom, Steinerne Brücke, Brückturm, Porta Praetoria, Altes Rathaus
- Plätze: Domplatz, Neupfarrplatz, Haidplatz, Kohlenmarkt, Arnulfsplatz
- Straßen/Gassen (Auswahl): Thundorferstraße/Donaumarkt (Uferstraße), Goliathstraße, Gesandtenstraße, Ludwigstraße, Keplerstraße, Obermünsterstraße, Maximilianstraße
- Typisch Altstadt: verwinkelte, unregelmäßige Gassen statt Raster

**Vorgehen**
- Echte Geografie als **Vorlage** nehmen (z. B. OpenStreetMap-Ansicht/-Export), dann **von Hand stilisieren**:
  Hauptstraßen etwas breiter, Gassen auf 1–2 Tiles, Sackgassen nur wo sie spielerisch sinnvoll sind.
- Falls OSM-Daten direkt verwendet werden: Quellenhinweis „© OpenStreetMap-Mitwirkende (ODbL)“ im Credits-Bereich.
- Maßstab: **1 Tile (8 px) = 2,5 m**, Karte **1048 × 700 Tiles** (2,62 × 1,75 km: Stadtamhof bis Hauptbahnhof/Arcaden, Herzogspark bis Ostenviertel). Bis 12/2026 waren es 16-px-Tiles à 5 m auf einem größeren Gebiet. Abweichungen zugunsten der Spielbarkeit erlaubt.

**Tiled-Ebenen**
| Ebene | Inhalt |
|---|---|
| `water` | Donau, Ufer |
| `ground` | Straßen (befahrbar), Plätze, Gassen (nur Roller), Fußgängerbereiche |
| `buildings` | Gebäudeblöcke (Kollision), Dom & Landmarken hervorgehoben |
| `bridges` | Steinerne Brücke (nur Roller), Eiserne Brücke (Autos) |
| `objects` | Objekt-Ebene: Lokale (Abschnitt 6), Boss-Verstecke, Waschanlage, Spawnpunkte – vorerst als beschriftete Marker |
| `labels` | Straßen- und Platznamen (für das Review, später ausblendbar) |

Platzhalter-Tiles reichen: Wasser blau, Straße grau, Gasse hellgrau, Gebäude braun/rot, Plätze beige, Landmarken gelb.

**Lieferumfang**
- [ ] `public/maps/altstadt.json` (Tiled-Format) + Platzhalter-Tileset
- [ ] `MapViewerScene`: Karte anzeigen, **Pan per Wischen/Ziehen, Zoom per Pinch/Mausrad**, Labels ein/aus
- [ ] Export `docs/map-preview.jpg` (Gesamtansicht mit Labels)
- [ ] Kurze Notiz `docs/map-notes.md`: welche Vereinfachungen bewusst gemacht wurden

**Review-Checkliste (für mich)**
- [ ] Erkenne ich die Altstadt auf den ersten Blick? (Donaubogen, Brücken, Dom)
- [ ] Stimmen die Lagen der Plätze grob zueinander?
- [ ] Sind die Gassen eng und verwinkelt genug für Verfolgungsjagden?
- [ ] Gibt es genug befahrbare Hauptachsen für Streifenwagen?
- [ ] Liegen die Lokale (McDonau's, Porta Pizzetoria, Dom-Döner, Rußige Wurstkuchl, Eis-Eis-Brücke) an sinnvollen Stellen?
- [ ] Ist der Ausschnitt groß genug für eine 90-Sekunden-Lieferung?

**Fertig, wenn:** Ich die Karte im Browser auf dem Handy anschauen und freigeben kann.
Änderungswünsche aus dem Review werden eingearbeitet, bevor Meilenstein 1 startet.

### Meilenstein 1 – Fahrbarer Prototyp
- [ ] Freigegebene Altstadt-Karte aus Meilenstein 0 laden, Kollisionen aus `buildings`/`water`
- [ ] Spielerauto mit Arcade-Fahrphysik, Kollision mit Gebäuden/Wasser
- [ ] Kamera folgt dem Spieler
- [ ] Touch-Joystick + Tastatur
- **Fertig, wenn:** Man auf dem Handy flüssig durch die Karte fahren kann.

### Meilenstein 2 – Der Loop
- [ ] 3 Lokale (McDonau's, Porta Pizzetoria, Dom-Döner) mit Überfall-Zone + Balken
- [ ] 2 Bosse (Don Fettucini, Mama Taco) mit Verstecken
- [ ] OrderSystem mit Countdown, Lieferung, Geld, Strikes, Game Over
- [ ] HUD + Richtungspfeil
- **Fertig, wenn:** Eine komplette Runde Bestellen → Überfallen → Liefern spielbar ist.

### Meilenstein 3 – Polizei
- [ ] WantedSystem ★–★★★
- [ ] Polizeiautos mit Verfolgungs-KI (A*), kein Zugang zu Gassen/Steinerner Brücke
- [ ] Erwischt-Mechanik
- [ ] Ketchup-Bomben, Drift
- [ ] Roller + Steinerne Brücke als Abkürzung
- **Fertig, wenn:** Verfolgungsjagden Spaß machen und man die Polizei abhängen kann.

### Meilenstein 4 – Würze
- [ ] Wärme-System, Tarnung (Waschanlage)
- [ ] Alle Lokale aus Abschnitt 6, Veganer-Boss
- [ ] Sprechblasen-Gags, Menü, Highscore
- [ ] ★★★★–★★★★★ (Hubschrauber, Sperren)

### Meilenstein 5 – Veröffentlichung
- [ ] Erst, wenn das Projekt fertig ist: öffentliches GitHub-Repository, Lizenz, README, Credits-Seite im Spiel
- [ ] Automatischer Build und Bereitstellung über GitHub Pages (GitHub Actions)
- **Fertig, wenn:** Man das Spiel über einen Link direkt im Browser spielen kann.

### Später
- Pixel-Art-Grafiken, Sound & Musik, Donau-Boot, Dult- und Stadion-Events, Uni-Nebenjob, Upgrade-Shop.

---

## 10. Balancing-Startwerte (`balance.json`)

```json
{
  "player": { "maxSpeed": 220, "accel": 300, "turnRate": 3.2, "driftBoost": 1.3 },
  "police": { "maxSpeed": 200, "catchSeconds": 2.0, "ketchupStunSec": 2.0 },
  "robbery": { "secondsPerPortion": 1.5, "maxPortions": 4, "wantedPerPortion": 0.5, "shopCooldownSec": 45 },
  "wanted": { "decayDelaySec": 6, "decayPerSec": 0.15, "disguiseReduction": 2 },
  "heat": { "coolPerSec": 1.2, "coldThreshold": 40, "iceMultiplier": 2 },
  "orders": { "baseTimeSec": 90, "maxActive": 1, "strikesToLose": 3 },
  "rewards": { "perPortion": 25, "coldMultiplier": 0.5, "mamaTacoTipBonus": 0.5 }
}
```

---

## 11. Sprüche-Sammlung (Startpaket)

- Rosa: „Anschnallen, die Pizza nicht!“
- Rico: „Ich hab Senf auf der Rückbank verschüttet.“
- Don Fettucini: „Neunzig Sekunden. Keine Sekunde mehr. Und keine Ananas!“
- Mama Taco: „Lauwarm? Lauwarm ist für Feiglinge.“
- Veganer-Boss: „Wenn da Speck drin ist, sind wir geschiedene Leute.“
- Polizei-Funk: „Verdächtige riechen nach Pommes. Ich wiederhole: nach Pommes.“
- Kassierer: „Möchten Sie den Überfall als Menü?“
