# Get the Food! Regensburg Edition (GTF)

Ein witziges 2D-Top-down-Arcade-Spiel im Browser – eine Parodie mit harmlosem Slapstick.
Das Gangster-Pärchen **Rico & Rosa** ist der Lieferdienst der Unterwelt von **Regensburg**:
Bestellung annehmen, Imbiss „überfallen“, die Beute warm beim Boss abliefern – und dabei die Polizei abhängen.
Gespielt wird auf einer maßstabsgetreuen Karte der Regensburger Innenstadt, erzeugt aus amtlichen Geodaten.

**▶ Jetzt spielen: [gkvoelkl.github.io/gtf](https://gkvoelkl.github.io/gtf/)** – im Browser, am besten auf dem Handy

![Rico & Rosa in der pinken Klapperkiste beim Überfall auf den Dom-Döner](docs/screenshot.jpg)

*Überfall am Dom-Döner – rechts biegt schon die erste Streife um die Ecke. Oben Bestellung, Navi mit
Straßennamen, Fahndungssterne und Minimap.*

## Die Karte

Das Spielgebiet reicht von **Stadtamhof** und den **Wöhrden** im Norden über die **Altstadt** bis zu
**Hauptbahnhof** und **Arcaden** im Süden, vom Herzogspark bis ins Ostenviertel: 2,62 × 1,75 km,
**1048 × 700 Kacheln à 2,5 m**. Die Karte ist nicht gezeichnet, sondern wird per Skript aus offenen
Geodaten der Bayerischen Vermessungsverwaltung erzeugt (ALKIS-Nutzung und Flurkarte, ATKIS-Straßenachsen
mit Namen, DOP20-Luftbild, Koordinatensystem UTM32). Die echten Straßennamen tauchen im Navi auf, die
Steinerne Brücke ist wie im echten Leben nur ohne Auto passierbar.

![Übersicht des Spielgebiets mit Läden, Boss-Verstecken und Sperrzone](docs/stadtgebiet.jpg)

## Spielprinzip

- **Bestellung** kommt aufs Handy: Boss, Essen, Zeitlimit.
- **Überfall:** im Kreis vor dem passenden Lokal anhalten, die Beute wird Stück für Stück eingepackt.
- **Liefern:** am Versteck des Bosses anhalten. Pünktlich und warm gibt es Geld und Respekt,
  kaltes Essen bringt weniger, zu spät gibt einen Strike – drei Strikes, Game Over.
- **Polizei:** jeder Überfall erhöht die Fahndung (★ bis ★★★★★). Streifen verfolgen dich über die
  Straßen, ab ★★★ sind die Brücken gesperrt, ab ★★★★ sucht ein Hubschrauber, ab ★★★★★ ist die Altstadt dicht.
  In die engen **Gassen** kommen Streifenwagen nicht hinterher.
- **Hilfsmittel:** Ketchup-Bomben (Streifen schleudern), Drift mit Schub, Hupe, Tarnung in Waschanlage oder
  Perücken-Paradies, ein Roller (Garage) für Gassen und die Steinerne Brücke, Navi mit Straßennamen und Minimap.

Alle Lokale, Bosse und Figuren sind erfunden (z. B. McDonau's, Porta Pizzetoria, Don Fettucini, Mama Taco).

## Steuerung

| | Handy / Tablet | Tastatur |
|---|---|---|
| Fahren | Daumen links: in die gewünschte Richtung ziehen | Pfeiltasten / WASD (Richtung auf dem Bildschirm) |
| Ketchup | 🍅 | Leertaste |
| Drift (halten) | 💨 | Shift |
| Hupe | 📯 | H |
| Navi-Ziel wählen | Navi antippen | N |

Im Menü lässt sich auf **klassische Steuerung** umstellen (↑ Gas, ↓ Bremse, ←/→ lenken), dazu Navi/Hinweise und Minimap ein- und ausschalten.

## Entwicklung

Voraussetzungen: Node.js 20+ (für die Karten- und Sprite-Skripte zusätzlich Python 3).

```bash
npm install
npm run dev        # Entwicklungsserver auf http://localhost:8080
npm run build      # Produktions-Build nach dist/
```

Zum Testen auf dem Handy im WLAN: `npx vite --config vite/config.dev.mjs --host`.
Der Karten-Betrachter ist unter `?viewer` erreichbar.

Karte und Grafiken werden per Skript erzeugt (die Ergebnisse sind eingecheckt):

```bash
pip install -r tools/requirements.txt
python3 tools/build_map.py   # Karte aus den Geodaten Bayerns, 2,5-m-Kacheln (lädt Rohdaten beim ersten Mal herunter)
python3 tools/sprites.py     # Pixel-Art-Sprites
```

Technik: [Phaser 4](https://phaser.io) · TypeScript · Vite. Details zu Aufbau und Entscheidungen stehen in
[`CLAUDE.md`](CLAUDE.md), [`GAME_DESIGN.md`](GAME_DESIGN.md) und [`docs/map-notes.md`](docs/map-notes.md).

## Veröffentlichung (GitHub Pages)

Der Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) baut das Spiel bei jedem Push auf
`main` und stellt es über GitHub Pages bereit. Einmalig in den Repository-Einstellungen unter
**Settings → Pages → Build and deployment → Source** „GitHub Actions“ auswählen.

## Lizenz und Quellen

- Code und Grafiken: [MIT-Lizenz](LICENSE), © 2026 gkvoelkl
- **Kartendaten:** Geobasisdaten: Bayerische Vermessungsverwaltung – [www.geodaten.bayern.de](https://www.geodaten.bayern.de),
  Lizenz: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (Daten verändert)
- Koordinaten der Sehenswürdigkeiten: [Wikidata](https://www.wikidata.org) (CC0)
- Spiel-Engine: Phaser (MIT-Lizenz)
