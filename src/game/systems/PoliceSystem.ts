import type { Events } from 'phaser';
import { addVehicle, POLICE_FRAMES } from '../gfx/sprites';
import type { Passability } from '../map/Passability';
import type { MapMarker } from '../map/tiled';
import { RouteField, routeCosts } from '../nav/RouteField';
import { Car, type CarTuning, type DriveCommand } from '../vehicles/Car';
import type { WantedSystem } from './WantedSystem';

//  „In der Nähe“ des Spielers (48 px ≈ 15 m): Streife fährt direkt hin, Sperre bleibt offen
const NEAR_PX = 48;

export interface PoliceTuning
{
    catchSeconds: number;
    ketchupStunSec: number;
    carsPerStar: number[];          // gewünschte Streifenwagen je Stern (Index = Sterne)
    aggressiveFromStars: number;
    aggressiveSpeedFactor: number;
    roadblockFromStars: number;
    exitBlockFromStars: number;     // ★★★★★: Ausgänge der Altstadt gesperrt
    sightRadiusPx: number;
    repathSec: number;
    lookAheadTiles: number;
    slowTurnDeg: number;
    catchRadiusPx: number;
    catchDecayPerSec: number;
    stunSpinRate: number;
    bumpPush: number;
    bumpSpeedLoss: number;
    spawnMinDistPx: number;
    fadeSec: number;
    unstickSec: number;
    reverseSec: number;
    searchRadiusTiles: number;
}

export interface RouteCostTuning
{
    costs: Record<string, number>;
    fallbackCost: number;
    edgePenalty: number;
}

export const POLICE_CAUGHT = 'police-caught';           // ()
export const POLICE_STUNNED = 'police-stunned';         // (count)
export const ROADBLOCKS_CHANGED = 'roadblocks-changed'; // (kind: 'bridges' | 'exits', active: boolean)

//  Rechteck der Altstadt in Weltpixeln (Nordkante = Donau, dort sperren die Brückensperren)
export interface AreaRect
{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

//  Untergründe, auf denen Ausgangssperren stehen (Gassen bleiben offen – sie sind der Fluchtweg)
const EXIT_BLOCK_KINDS = new Set(['road', 'plaza', 'footpath', 'grass']);

type UnitState = 'chase' | 'leaving';

interface PoliceUnit
{
    car: Car;
    state: UnitState;
    stun: number;
    startle: number;
    stuck: number;
    reverse: number;
    reverseSteer: number;
    fade: number;
}

interface Roadblock
{
    tiles: number[];
    x: number;
    y: number;
    alongY: boolean;            // Brücke verläuft Nord-Süd
    visuals: Phaser.GameObjects.GameObject[];
}

//  Polizei (§7.3/§7.4): Streifenwagen je nach Fahndungsstufe, Verfolgung über das Polizei-Straßennetz
//  (keine Gassen, keine Steinerne Brücke, keine Stege), Sichtlinie, Erwischt-Mechanik, Ketchup-Stun,
//  Hupen-Schreck und Straßensperren auf den Autobrücken ab ★★★.
export class PoliceSystem
{
    readonly units: PoliceUnit[] = [];

    seen = false;
    catchProgress = 0;          // 0 … 1 (für die HUD-Anzeige)

    private field: RouteField;
    private repath = 0;
    private fieldKey = -1;
    private lastKnown: { x: number; y: number } | null = null;
    private spawns: MapMarker[];
    private spawnCooldown = 0;
    private blink = 0;
    private normalTuning: CarTuning;
    private fastTuning: CarTuning;
    private bridgeBlocks: Roadblock[] = [];
    private exitBlocks: Roadblock[] = [];
    private bridgesOn = false;
    private exitsOn = false;

    constructor (
        private scene: Phaser.Scene,
        private passability: Passability,
        markers: MapMarker[],
        private tuning: PoliceTuning,
        carTuning: CarTuning,
        routeTuning: RouteCostTuning,
        private wanted: WantedSystem,
        private bus: Events.EventEmitter,
        altstadt?: AreaRect
    )
    {
        this.normalTuning = carTuning;
        this.fastTuning = { ...carTuning, maxSpeed: carTuning.maxSpeed * tuning.aggressiveSpeedFactor };
        this.spawns = markers.filter((m) => m.type === 'spawn_police' || m.type === 'police_station');
        this.field = new RouteField(passability.width, passability.height,
            routeCosts(passability, 'police', routeTuning.costs, routeTuning.fallbackCost, routeTuning.edgePenalty));
        this.bridgeBlocks = this.findBridgeBlocks();
        this.exitBlocks = altstadt ? this.findExitBlocks(altstadt) : [];
    }

    //  Ort eines Verbrechens: die Polizei weiß, wo sie suchen muss
    reportAt (x: number, y: number)
    {
        this.lastKnown = { x, y };
        this.repath = 0;
    }

    //  Ketchup-Pfütze: Streifenwagen im Radius schleudern
    stunAt (x: number, y: number, radius: number): number
    {
        let count = 0;

        for (const unit of this.units)
        {
            if (unit.stun <= 0 && Math.hypot(unit.car.x - x, unit.car.y - y) <= radius)
            {
                unit.stun = this.tuning.ketchupStunSec;
                count++;
            }
        }

        if (count)
        {
            this.bus.emit(POLICE_STUNNED, count);
        }

        return count;
    }

    //  Hupe: Streifenwagen im Radius bremsen erschrocken
    startleAt (x: number, y: number, radius: number, seconds: number): number
    {
        let count = 0;

        for (const unit of this.units)
        {
            if (Math.hypot(unit.car.x - x, unit.car.y - y) <= radius)
            {
                unit.startle = seconds;
                count++;
            }
        }

        return count;
    }

    //  Tarnung: die Polizei verliert die Spur (bis sie einen wieder sieht)
    loseTrack ()
    {
        this.lastKnown = null;
    }

    //  Nach dem Erwischen: alle ziehen ab
    standDown ()
    {
        this.units.forEach((u) => { u.state = 'leaving'; });
        this.lastKnown = null;
        this.catchProgress = 0;
    }

    update (player: Car, view: Phaser.Geom.Rectangle, dt: number)
    {
        const t = this.tuning;
        const stars = this.wanted.stars;

        this.bridgesOn = this.toggleBlocks(this.bridgeBlocks, this.bridgesOn, stars >= t.roadblockFromStars, player, 'bridges');
        this.exitsOn = this.toggleBlocks(this.exitBlocks, this.exitsOn, stars >= t.exitBlockFromStars, player, 'exits');
        this.manageUnits(stars, player, view, dt);

        //  Sicht: sieht irgendein Streifenwagen den Spieler?
        this.seen = this.units.some((u) => u.state === 'chase' && u.stun <= 0
            && Math.hypot(u.car.x - player.x, u.car.y - player.y) <= t.sightRadiusPx
            && this.passability.hasLineOfSight(u.car.x, u.car.y, player.x, player.y));

        if (this.seen)
        {
            this.lastKnown = { x: player.x, y: player.y };
        }

        this.updateField(dt);

        const tuningNow = stars >= t.aggressiveFromStars ? this.fastTuning : this.normalTuning;
        this.blink += dt;
        const frame = Math.floor(this.blink / 0.25) % 2;

        for (const unit of this.units)
        {
            unit.car.setTuning(tuningNow);
            unit.car.update(this.drive(unit, player, dt), dt);
            unit.car.sprite.setFrame(POLICE_FRAMES[frame]);
        }

        this.resolveContacts(player, dt);
    }

    // ------------------------------------------------------------------ Steuerung je Streifenwagen

    private drive (unit: PoliceUnit, player: Car, dt: number): DriveCommand
    {
        const t = this.tuning;
        const car = unit.car;

        if (unit.stun > 0)
        {
            unit.stun -= dt;
            car.setHeading(car.heading + t.stunSpinRate * dt);

            return { throttle: 0, steer: 0 };
        }

        if (unit.startle > 0)
        {
            unit.startle -= dt;

            return { throttle: -1, steer: 0 };
        }

        if (unit.reverse > 0)
        {
            unit.reverse -= dt;

            return { throttle: -1, steer: unit.reverseSteer };
        }

        const goal = this.goalFor(unit, player);

        if (!goal)
        {
            return { throttle: 0, steer: 0 };
        }

        const angle = Math.atan2(goal.y - car.y, goal.x - car.x);
        const diff = Math.abs(Math.atan2(Math.sin(angle - car.heading), Math.cos(angle - car.heading)));
        const throttle = goal.arrived ? 0 : diff > t.slowTurnDeg * Math.PI / 180 ? 0.45 : 1;

        //  Festgefahren? Kurz zurücksetzen und eindrehen
        if (throttle > 0 && Math.abs(car.speed) < 8)
        {
            unit.stuck += dt;

            if (unit.stuck >= t.unstickSec)
            {
                unit.stuck = 0;
                unit.reverse = t.reverseSec;
                unit.reverseSteer = Math.random() < 0.5 ? -1 : 1;
            }
        }
        else
        {
            unit.stuck = 0;
        }

        return car.commandToward(angle, throttle);
    }

    //  Nächster Zielpunkt: nahe + in Sicht -> direkt rammen, sonst ein paar Tiles entlang des Wegs
    private goalFor (unit: PoliceUnit, player: Car): { x: number; y: number; arrived: boolean } | null
    {
        const car = unit.car;
        const ts = this.passability.tileSize;

        if (unit.state === 'leaving')
        {
            //  wegfahren: weg vom Spieler
            const away = Math.atan2(car.y - player.y, car.x - player.x);

            return { x: car.x + Math.cos(away) * 64, y: car.y + Math.sin(away) * 64, arrived: false };
        }

        const near = Math.hypot(player.x - car.x, player.y - car.y) < NEAR_PX;

        if (this.seen && near && this.passability.hasLineOfSight(car.x, car.y, player.x, player.y))
        {
            return { x: player.x, y: player.y, arrived: false };
        }

        const path = this.field.pathFrom(Math.floor(car.x / ts), Math.floor(car.y / ts), this.tuning.lookAheadTiles);

        if (!path || path.length < 2)
        {
            //  am letzten bekannten Ort angekommen (oder kein Weg) -> warten/suchen
            return this.lastKnown ? { x: this.lastKnown.x, y: this.lastKnown.y, arrived: true } : null;
        }

        const p = path[path.length - 1];

        return { x: (p.x + 0.5) * ts, y: (p.y + 0.5) * ts, arrived: false };
    }

    //  Distanzfeld zum letzten bekannten Ort; Ziel in einer Gasse -> nächstes Tile, das die Polizei befahren darf
    private updateField (dt: number)
    {
        this.repath -= dt;

        if (!this.lastKnown || this.repath > 0 || !this.units.some((u) => u.state === 'chase'))
        {
            return;
        }

        this.repath = this.tuning.repathSec;
        const ts = this.passability.tileSize;
        const tx = Math.floor(this.lastKnown.x / ts);
        const ty = Math.floor(this.lastKnown.y / ts);
        const open = this.field.nearestOpen(tx, ty, this.tuning.searchRadiusTiles);

        if (!open)
        {
            return;
        }

        const w = this.passability.width;
        const key = open.y * w + open.x;
        const until = this.units.map((u) => Math.floor(u.car.y / ts) * w + Math.floor(u.car.x / ts));

        if (key !== this.fieldKey || until.length)
        {
            this.field.compute(open.x, open.y, until);
            this.fieldKey = key;
        }
    }

    // ------------------------------------------------------------------ Anzahl der Streifenwagen

    private manageUnits (stars: number, player: Car, view: Phaser.Geom.Rectangle, dt: number)
    {
        const t = this.tuning;
        const wantedCount = t.carsPerStar[Math.min(stars, t.carsPerStar.length - 1)] ?? 0;
        const chasing = this.units.filter((u) => u.state === 'chase');

        //  zu viele -> die entferntesten ziehen ab
        if (chasing.length > wantedCount)
        {
            chasing
                .sort((a, b) => dist(b.car, player) - dist(a.car, player))
                .slice(0, chasing.length - wantedCount)
                .forEach((u) => { u.state = 'leaving'; });
        }

        //  zu wenige -> nachrücken (höchstens einer pro Sekunde, außerhalb des Bildes)
        this.spawnCooldown -= dt;

        if (chasing.length < wantedCount && this.spawnCooldown <= 0)
        {
            this.spawnCooldown = 1;
            this.spawn(player, view);
        }

        //  Abziehende verblassen und verschwinden
        for (let i = this.units.length - 1; i >= 0; i--)
        {
            const unit = this.units[i];

            if (unit.state !== 'leaving')
            {
                continue;
            }

            const offscreen = !view.contains(unit.car.x, unit.car.y);
            unit.fade += dt;
            unit.car.sprite.setAlpha(Math.max(0, 1 - unit.fade / t.fadeSec));

            if (offscreen || unit.fade >= t.fadeSec)
            {
                unit.car.sprite.destroy();
                this.units.splice(i, 1);
            }
        }
    }

    private spawn (player: Car, view: Phaser.Geom.Rectangle)
    {
        const candidates = this.spawns
            .filter((s) => !view.contains(s.x, s.y) && Math.hypot(s.x - player.x, s.y - player.y) >= this.tuning.spawnMinDistPx)
            .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
        const at = candidates[0] ?? this.spawns[0];

        if (!at)
        {
            return;
        }

        const sprite = addVehicle(this.scene, at.x, at.y, 'police').setDepth(10);
        const car = new Car(sprite, this.normalTuning, this.passability, 'police');
        car.setHeading(Math.atan2(player.y - at.y, player.x - at.x));
        this.units.push({ car, state: 'chase', stun: 0, startle: 0, stuck: 0, reverse: 0, reverseSteer: 1, fade: 0 });

        if (!this.lastKnown)
        {
            this.lastKnown = { x: player.x, y: player.y };
        }

        this.repath = 0;
    }

    // ------------------------------------------------------------------ Zusammenstöße und Erwischen

    private resolveContacts (player: Car, dt: number)
    {
        const t = this.tuning;
        let touching = false;

        for (let i = 0; i < this.units.length; i++)
        {
            const a = this.units[i].car;

            //  Streifenwagen untereinander auseinanderschieben
            for (let j = i + 1; j < this.units.length; j++)
            {
                separate(a, this.units[j].car, (a.hitbox + this.units[j].car.hitbox) / 2 + 1, 0.5, 0, dt);
            }

            const unit = this.units[i];
            const minD = (a.hitbox + player.hitbox) / 2 + 2;

            if (unit.state === 'chase' && separate(player, a, minD, t.bumpPush, t.bumpSpeedLoss, dt) && unit.stun <= 0)
            {
                touching = true;
            }

            if (unit.state === 'chase' && unit.stun <= 0 && dist(a, player) <= t.catchRadiusPx)
            {
                touching = true;
            }
        }

        const progress = this.catchProgress * t.catchSeconds + (touching ? dt : -t.catchDecayPerSec * dt);
        this.catchProgress = Math.max(0, progress / t.catchSeconds);

        if (this.catchProgress >= 1)
        {
            this.catchProgress = 0;
            this.bus.emit(POLICE_CAUGHT);
        }
    }

    // ------------------------------------------------------------------ Straßensperren

    //  Autobrücken (Tile-Untergrund bridge_iron): die mittleren zwei Querreihen werden gesperrt
    private findBridgeBlocks (): Roadblock[]
    {
        const w = this.passability.width;
        const ts = this.passability.tileSize;

        return this.passability.clusters('bridge_iron').filter((g) => g.length >= 6).map((group) => {
            const xs = group.map((i) => i % w);
            const ys = group.map((i) => Math.floor(i / w));
            const alongY = Math.max(...ys) - Math.min(...ys) >= Math.max(...xs) - Math.min(...xs);
            const mid = alongY
                ? Math.round((Math.min(...ys) + Math.max(...ys)) / 2)
                : Math.round((Math.min(...xs) + Math.max(...xs)) / 2);
            const tiles = group.filter((i) => {
                const v = alongY ? Math.floor(i / w) : i % w;

                return v === mid || v === mid + 1;
            });
            const cx = tiles.reduce((s, i) => s + (i % w), 0) / tiles.length;
            const cy = tiles.reduce((s, i) => s + Math.floor(i / w), 0) / tiles.length;

            return { tiles, x: (cx + 0.5) * ts, y: (cy + 0.5) * ts, alongY, visuals: [] };
        });
    }

    //  Altstadt-Ausgänge: befahrbare Tiles (außer Gassen) auf der West-, Süd- und Ostkante des Rechtecks,
    //  zu zusammenhängenden Sperrstellen gruppiert
    private findExitBlocks (area: AreaRect): Roadblock[]
    {
        const ts = this.passability.tileSize;
        const w = this.passability.width;
        const x0 = Math.floor(area.x0 / ts);
        const x1 = Math.floor(area.x1 / ts);
        const y0 = Math.floor(area.y0 / ts);
        const y1 = Math.floor(area.y1 / ts);
        const ring = new Map<number, boolean>();   // Tile -> Straße läuft Nord-Süd (Südkante)?
        const add = (x: number, y: number, alongY: boolean) => {
            const kind = this.passability.kindAtWorld((x + 0.5) * ts, (y + 0.5) * ts);

            if (EXIT_BLOCK_KINDS.has(kind) && this.passability.isPassable('car', x, y))
            {
                ring.set(y * w + x, alongY);
            }
        };

        for (let y = y0; y <= y1; y++)
        {
            add(x0, y, false);
            add(x1, y, false);
        }

        for (let x = x0; x <= x1; x++)
        {
            add(x, y1, true);
        }

        const blocks: Roadblock[] = [];
        const seen = new Set<number>();

        for (const start of ring.keys())
        {
            if (seen.has(start))
            {
                continue;
            }

            const tiles: number[] = [];
            const stack = [start];
            seen.add(start);

            while (stack.length)
            {
                const u = stack.pop()!;
                tiles.push(u);

                for (const v of [u - 1, u + 1, u - w, u + w])
                {
                    if (ring.has(v) && !seen.has(v))
                    {
                        seen.add(v);
                        stack.push(v);
                    }
                }
            }

            const cx = tiles.reduce((sum, i) => sum + (i % w), 0) / tiles.length;
            const cy = tiles.reduce((sum, i) => sum + Math.floor(i / w), 0) / tiles.length;
            blocks.push({ tiles, x: (cx + 0.5) * ts, y: (cy + 0.5) * ts, alongY: ring.get(start)!, visuals: [] });
        }

        return blocks;
    }

    //  Sperren einer Gruppe auf- oder abbauen; gibt den neuen Zustand zurück
    private toggleBlocks (blocks: Roadblock[], current: boolean, on: boolean, player: Car,
        kind: 'bridges' | 'exits'): boolean
    {
        if (on === current || !blocks.length)
        {
            return on;
        }

        for (const block of blocks)
        {
            //  nicht direkt auf dem Spieler aufbauen
            if (on && Math.hypot(block.x - player.x, block.y - player.y) < NEAR_PX)
            {
                continue;
            }

            this.passability.setBlocked(block.tiles, on);

            if (on)
            {
                block.visuals = this.drawRoadblock(block);
            }
            else
            {
                block.visuals.forEach((v) => v.destroy());
                block.visuals = [];
            }
        }

        this.bus.emit(ROADBLOCKS_CHANGED, kind, on);

        return on;
    }

    private drawRoadblock (block: Roadblock): Phaser.GameObjects.GameObject[]
    {
        const ts = this.passability.tileSize;
        const w = this.passability.width;
        const g = this.scene.add.graphics().setDepth(9);

        //  rot-weiße Absperrung über die gesperrten Tiles
        for (const i of block.tiles)
        {
            const x = (i % w) * ts;
            const y = Math.floor(i / w) * ts;

            //  rot-weiße 4-px-Felder quer über das Tile (2 je 8-px-Tile)
            for (let s = 0; s * 4 < ts; s++)
            {
                g.fillStyle((s + (block.alongY ? i % w : Math.floor(i / w))) % 2 ? 0xffffff : 0xd01818, 0.9);

                if (block.alongY)
                {
                    g.fillRect(x + s * 4, y + ts / 2 - 2, 4, 4);
                }
                else
                {
                    g.fillRect(x + ts / 2 - 2, y + s * 4, 4, 4);
                }
            }
        }

        //  zwei quer zur Brücke gestellte Streifenwagen nebeneinander
        const angle = block.alongY ? 0 : Math.PI / 2;
        const off = 9;
        const cars = [-1, 1].map((side) => addVehicle(this.scene,
            block.x + (block.alongY ? side * off : 0),
            block.y + (block.alongY ? 0 : side * off),
            'police'
        ).setRotation(angle).setDepth(10));

        return [g, ...cars];
    }
}

function dist (a: Car, b: Car): number
{
    return Math.hypot(a.x - b.x, a.y - b.y);
}

//  Zwei Fahrzeuge auseinanderschieben, wenn sie sich überlappen; true = Kontakt.
//  speedLoss: Anteil Tempo, der pro Sekunde Kontakt verloren geht.
function separate (a: Car, b: Car, minDist: number, push: number, speedLoss: number, dt: number): boolean
{
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 0.01;

    if (d >= minDist)
    {
        return false;
    }

    const overlap = (minDist - d) * push;
    const nx = dx / d;
    const ny = dy / d;
    a.push(-nx * overlap, -ny * overlap);
    b.push(nx * overlap, ny * overlap);

    if (speedLoss > 0)
    {
        const keep = Math.max(0, 1 - speedLoss * dt);
        a.speed *= keep;
        b.speed *= keep;
    }

    return true;
}
