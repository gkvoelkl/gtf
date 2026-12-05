# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

`GAME_DESIGN.md` (German) is the source of truth for scope, mechanics, milestones and balancing; `ToDo.md` tracks the task list. Work goes milestone by milestone (section 9). Milestones 0–2 (map, driving, order loop) are approved. Milestone 3 is approved. **Milestone 4 (heat, all shops and bosses, disguise, menu/options, ★★★★–★★★★★, street names, minimap) is built and waits for the user's review — Milestone 5: published as public repo `gkvoelkl/gtf`, game at https://gkvoelkl.github.io/gtf/ (GitHub Pages via `.github/workflows/deploy.yml` on every push to `main`). Commit email is the GitHub noreply address (local `user.email`); never commit the personal address.**

The game is "Get the Food! Regensburg Edition" (GTF): project/package name `gtf`, page title "Get the Food! Regensburg Edition", parody 2D top-down arcade game in a stylized Regensburg.

## Commands

- `npm run dev` — Vite dev server on port 8080 (`npx vite --config vite/config.dev.mjs --host` to test on a phone in the LAN)
- `npm run build` — `tsc` + production build into `dist/`
- `npm run typecheck` — TypeScript only
- `python3 tools/sprites.py` — regenerate the pixel-art sprite atlas (`public/sprites/sprites.png` + `.json`, vehicles/portraits/storefronts, original art drawn in code; vehicles and storefronts are 2× resolution, shown with `SPRITE_SCALE` 0.5 via `src/game/gfx/sprites.ts`)
- `python3 tools/build_map.py` — regenerate the map (deps in `tools/requirements.txt`: numpy, pillow, scipy, pyproj). Raw data is cached per extent in `tools/.cache/<E0>_<N0>_<E1>_<N1>/` (gitignored); delete it to re-download.

There is no test runner or linter yet.

## Tech stack

- **Phaser 4.2.1**, TypeScript, Vite (from the official template; its telemetry `log.js` was dropped). The Phaser package ships reference skills in `node_modules/phaser/skills/` — read them for API questions; Phaser 4 differs from Phaser 3.
- Import Phaser runtime values from `'phaser'` (e.g. `import { Math as PMath, Scene } from 'phaser'`). The global `Phaser` namespace is only available for **types**; using `Phaser.Math.*` etc. at runtime throws `Phaser is not defined`.
- Scale mode `RESIZE`, `pixelArt: true`, 3 active pointers (pinch). Mobile first.

## The map pipeline

`public/maps/altstadt.json` is **generated** by `tools/build_map.py` from Bavarian open geodata (ALKIS land use + parcel map via WMS, ATKIS street axes/names via WFS, DOP20 aerial photo). Do not hand-edit the JSON for lasting changes — change the rules/lists in the script (`PRIMARY`/`SECONDARY` roads, `MARKERS`, `LANDMARKS`, `SIGHTS` (label-only sights, coordinates from Wikidata/CC0), `AREA_LABELS`) and rebuild. The script also writes `altstadt-strassen.json` (street/plaza name per tile, run-length encoded, used by the navi via `src/game/nav/StreetNames.ts`), `altstadt-luftbild.jpg`, `altstadt-uebersicht.jpg` (pre-rendered overview the viewer shows below zoom 0.3 instead of the tile layers), `docs/map-preview.jpg` and `docs/map-preview-detail.png`. Fixed places in the script are given in UTM or lat/lon, never in tile coordinates. The tileset `tiles-altstadt.png` is drawn procedurally by `tools/skin.py` (original pixel art, autotiled per neighbour combination; extruded atlas, margin 1 / spacing 2): the build first produces *semantic* layers (`TILES` in `build_map.py`), then `skin_layers()` maps each cell to a visual tile whose properties carry the semantic kind. Decisions and simplifications are documented in `docs/map-notes.md`.

Required attribution (CC BY 4.0), shown in the viewer and to be kept in credits: "Geobasisdaten: Bayerische Vermessungsverwaltung – www.geodaten.bayern.de, Lizenz: CC BY 4.0 (Daten verändert)".

Map facts: 1048×700 tiles at true scale (Stadtamhof and the Wöhrde in the north to Hauptbahnhof/Arcaden in the south, east edge of Westenviertel to Ostenviertel; 2.62 × 1.75 km), 8 px tiles, 1 tile = 2.5 m, origin = UTM32 (EPSG:25832) E 725030 / N 5434880 (map properties `originE`, `originN`, `metersPerTile`). World scale is 3.2 px/m as before the 12/2026 switch from 5 m/16 px tiles, so vehicle sizes, speeds and all `*Px` values are unchanged; values in tiles (`*Tiles` in balance.json) were doubled. Vehicles (8 px hitbox) need a free 2×2-tile block: the build stamps every street axis at least 5 m wide, turns police roads where no 2×2 block fits into alleys, and snaps markers into the largest 2×2-feasible police network. Load the tilemap with `insertNull: true`.

## Architecture (as specified in the design doc)

- **Scenes (planned):** `BootScene`, `MenuScene`, `GameScene`, `UIScene` (an HUD overlay that runs in parallel with `GameScene`) and `GameOverScene`. Currently implemented: `BootScene` (loads map assets) → `MenuScene` (play, options, record, credits) → `GameScene` + `UIScene` (HUD overlay: money, strikes, trunk, order panel, phone popup, target arrow, toasts, touch joystick, FPS, attribution; widgets in `src/game/ui/`) → `GameOverScene` (restart stops `UIScene` and restarts `GameScene`; the scene instance is reused, so reset per-run fields in `create`). `?viewer` in the URL starts `MapViewerScene` + `MapViewerUIScene` instead (only then are the aerial/overview images loaded). Tiled object/label parsing lives in `src/game/map/tiled.ts`.
- **Driving and collision:** `src/game/vehicles/Car.ts` (heading + speed, full grip, axis-separated movement against the grid) and `src/game/map/Passability.ts` (one byte per tile and vehicle type, from the topmost occupied layer's `car`/`scooter`/`police` property). Vehicle collision does **not** use Arcade tile colliders: bridges sit over water tiles and alleys block police, which per-layer colliders can't express. `Car` also smooths steering, limits speed per surface (`player.surfaceSpeed` by tile `kind`) and slips the box around corners within `cornerNudgePx`. `GameScene` points the car at spawn in the most open of 8 directions. Reuse `Passability` for A* and the scooter. `DriveInput` merges keyboard and joystick; both are **screen-relative** (user decision: arrow keys/joystick give the direction on screen, `Car.commandToward` turns, brakes or reverses toward it). `DriveCommand` (throttle/steer) stays the low-level interface for AI vehicles.
- **Systems** are separate modules, not logic inside scenes: `OrderSystem`, `RobberySystem`, `WantedSystem`, `PoliceAI` (A* on the tile grid) and `FoodHeatSystem`. Implemented in `src/game/systems/`: `RobberySystem`, `OrderSystem`, `Inventory` (trunk), `RunState` (money/respect/strikes), `WantedSystem`, `PoliceSystem` (spawning, chase AI on a police `RouteField` with early exit, line of sight via `Passability.hasLineOfSight`, catch, stun/startle, roadblocks via `Passability.setBlocked` which only affects car/scooter: bridges from ★★★, Altstadt exits from ★★★★★ using `police.altstadtUtm`), `GadgetSystem` (ketchup puddles, horn), `Helicopter` (★★★★, light cone counts as seen), `FoodHeatSystem` (per-portion heat in `Inventory.portions`; cold pays less, picky bosses nothing). `OrderSystem` holds up to `orders.maxActive` orders (`orders` array; `order` = most urgent); `ORDER_DONE` carries a `Delivery` object. Shop specials via `special` in shops.json (pickles, moving truck with `stops`, copShop). Vehicle tunings: `balance.player` = car; `balance.scooter` and `balance.police.car` override it (merged in `GameScene`). They are Phaser-free apart from type imports and talk to the HUD through `GameScene.bus` (event names exported as constants, e.g. `ORDER_NEW`, `ROBBERY_PORTION` — the latter carries `wantedPerPortion` for the future `WantedSystem`). Shop/boss world visuals: `src/game/view/PoiView.ts`. Map names in the game world: `src/game/view/WorldLabels.ts` renders the `labels` layer at constant screen size and only creates text objects near the camera (~1800 street labels; the build repeats them every ~70 m and marks repeats with the `repeat` property, which the viewer hides when zoomed out). Navigation (user wants a turn-by-turn navi, **not** a drawn route line): `src/game/nav/RouteField.ts` (distance field to a target, Dial's algorithm on `Passability.costGrid`, ~12 ms on the full map; reuse for `PoliceAI`) and `Navigator.ts` (auto target from `OrderSystem.target` or a manual pick, fixed route with maneuvers, progress tracking, reroute when off route). Typed data access: `src/game/data/gameData.ts` (`SHOPS`, `BOSSES`, `FOODS`; marker `key` = shop/boss `id`).
- **Data-driven:** shops, bosses, orders and every tunable number (times, speeds, rewards) go in JSON under `src/data/` (`balance.json`, `bosses.json`, and so on), never as literals in code. `src/data/balance.json` holds the starting values from section 10 of the design doc.
- **Persistence:** `localStorage` holds settings (control scheme, helpers) and the highscore via `src/game/settings.ts` (later upgrades). Always wrap it in try/catch. Credits/attribution text lives in `src/game/credits.ts`; Rico & Rosa speech lines in `src/data/lines.json`.

### Tiled layer contract

Gameplay code relies on these layer names, so keep them stable:
`water`, `ground`, `buildings`, `bridges` (tile layers) and `objects`, `labels` (object layers). `objects` holds point markers with `type` (`shop`, `boss`, `taco_spawn`, `carwash`, `disguise`, `garage`, `police_station`, `spawn_player`, `spawn_police`, `landmark`) and a `key` property; `labels` holds Tiled text objects (type `street`/`plaza`/`area`/`landmark`; Tiled rotates text around the top-left corner — see `readLabels`).

Passability is encoded as tileset tile properties `kind`, `car`, `scooter`, `police`, `collides` — use those instead of hard-coding tile indexes. Key rules: alleys (`alley`) allow car and scooter but never police (decision after Milestone 1, so they work as escape routes); the Steinerne Brücke and footbridges are scooter-only; the build's network logic (connectors, marker snapping) uses the police network; roads, plazas, grass and footpaths allow cars and police; the Eiserne Brücke and the stylized Wöhrd bridge allow cars; `rail` (track field) blocks everything. Visual tile indexes change on every rebuild.

## Content constraints

- The tone is harmless slapstick parody with no blood. The weapons are ketchup bombs, pickles and a horn.
- No real brands, logos or real people. All shops use the parody names from section 6.
- If OpenStreetMap data is used directly, credit "© OpenStreetMap-Mitwirkende (ODbL)" in the credits.
- In-game text (orders, speech bubbles) is German.
