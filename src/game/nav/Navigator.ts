import type { Passability, Vehicle } from '../map/Passability';
import { RouteField, routeCosts, type TilePoint } from './RouteField';
import type { StreetNames } from './StreetNames';

export type Turn = 'straight' | 'slight-left' | 'slight-right' | 'left' | 'right'
    | 'sharp-left' | 'sharp-right' | 'uturn' | 'arrive';

export interface NavTarget
{
    id: string;
    name: string;
    icon: string;
    x: number;      // Weltpixel
    y: number;
    kind: 'shop' | 'boss';
}

export interface NavInstruction
{
    turn: Turn;
    meters: number;             // bis zum Manöver
    remainingMeters: number;    // bis zum Ziel (Fahrweg)
    street: string;             // Straße nach dem Manöver (geradeaus: die aktuelle), '' = unbekannt
}

interface Maneuver
{
    turn: Turn;
    at: number;                 // kumulierte Länge (Tiles) des Knicks
    street: string;             // Straße, in die abgebogen wird
}

export interface NavTuning
{
    costs: Record<string, number>;  // Fahrkosten je Untergrund (Straßen bevorzugt)
    fallbackCost: number;
    edgePenalty: number;            // Aufschlag für Felder direkt an einer Wand
    simplifyTiles: number;         // Glättung des Rasterwegs (Douglas-Peucker)
    mergeTiles: number;             // Knicke näher als das werden zu einem Manöver zusammengefasst
    straightDeg: number;            // darunter: geradeaus
    slightDeg: number;              // darunter: leicht links/rechts
    sharpDeg: number;               // darüber: scharf links/rechts
    wrongWayDeg: number;            // Abweichung Fahrtrichtung/Weg, ab der „Bitte wenden“ kommt
    offRouteTiles: number;          // so weit neben der Route -> Neuberechnung
    arriveMeters: number;
}

//  Navi: Ziel automatisch (aus der Bestellung) oder vom Spieler gewählt, Weg über das Straßenraster,
//  Ansage des nächsten Manövers (links/rechts/geradeaus/wenden) mit Entfernung.
export class Navigator
{
    manual: NavTarget | null = null;
    auto: NavTarget | null = null;      // Ziel der Bestellung (gilt, solange kein eigenes gewählt ist)
    target: NavTarget | null = null;
    instruction: NavInstruction | null = null;

    private field: RouteField;
    private fieldTarget = -1;
    private ts: number;

    //  Aktuelle Route: Tile-Folge, kumulierte Länge (Tiles) und die daraus abgeleiteten Manöver.
    //  Einmal pro (Neu-)Berechnung gebaut; pro Frame wird nur der Fortschritt entlang der Route verfolgt.
    private path: TilePoint[] = [];
    private cum: number[] = [];
    private maneuvers: Maneuver[] = [];
    private streets: StreetNames | null = null;
    private progress = 0;

    private vehicle: Vehicle = 'car';

    constructor (private passability: Passability, private tuning: NavTuning, private metersPerPx: number)
    {
        this.ts = passability.tileSize;
        this.field = this.buildField();
    }

    //  Neu aufbauen, wenn sich das Fahrzeug (Roller darf mehr) oder Sperren geändert haben
    rebuild (vehicle: Vehicle = this.vehicle)
    {
        this.vehicle = vehicle;
        this.field = this.buildField();
        this.fieldTarget = -1;
    }

    private buildField (): RouteField
    {
        const t = this.tuning;
        const costs = routeCosts(this.passability, this.vehicle, t.costs, t.fallbackCost, t.edgePenalty);

        return new RouteField(this.passability.width, this.passability.height, costs);
    }

    //  Straßennamen für die Ansagen („rechts · Goliathstraße“)
    setStreetNames (streets: StreetNames)
    {
        this.streets = streets;
    }

    //  Name ein paar Tiles hinter Pfad-Index i (dort, wo man nach dem Abbiegen ist)
    private streetAfter (i: number): string
    {
        if (!this.streets || !this.path.length)
        {
            return '';
        }

        const p = this.path[Math.min(this.path.length - 1, i + 4)];

        return this.streets.at(p.x, p.y);
    }

    //  null = zurück zum automatischen Ziel
    setManual (target: NavTarget | null)
    {
        this.manual = target;
    }

    update (carX: number, carY: number, heading: number, auto: NavTarget | null)
    {
        const target = this.manual ?? auto;
        this.auto = auto;
        this.target = target;

        if (!target)
        {
            this.instruction = null;
            this.path = [];

            return;
        }

        const ts = this.ts;
        const cx = Math.floor(carX / ts);
        const cy = Math.floor(carY / ts);
        const tx = Math.floor(target.x / ts);
        const ty = Math.floor(target.y / ts);
        const key = ty * this.field.width + tx;

        if (key !== this.fieldTarget)
        {
            this.field.compute(tx, ty);
            this.fieldTarget = key;
            this.reroute(cx, cy);
        }

        //  Fortschritt: nächster Routenpunkt in einem Fenster um die letzte Position
        const px = carX / ts - 0.5;
        const py = carY / ts - 0.5;
        let best = this.progress;
        let bestD = Infinity;

        for (let i = Math.max(0, this.progress - 10); i < Math.min(this.path.length, this.progress + 60); i++)
        {
            const d = Math.hypot(this.path[i].x - px, this.path[i].y - py);

            if (d < bestD)
            {
                bestD = d;
                best = i;
            }
        }

        //  Von der Route abgekommen -> neu berechnen (wie ein Navi)
        if (bestD > this.tuning.offRouteTiles)
        {
            this.reroute(cx, cy);
            best = 0;
        }

        this.progress = best;
        this.instruction = this.path.length ? this.instructionAt(best, heading) : null;
    }

    private reroute (cx: number, cy: number)
    {
        const path = this.field.pathFrom(cx, cy);

        if (!path)
        {
            return;
        }

        this.path = path;
        this.cum = [0];

        for (let i = 1; i < path.length; i++)
        {
            this.cum.push(this.cum[i - 1] + dist(path[i - 1], path[i]));
        }

        this.maneuvers = this.buildManeuvers();
        this.progress = 0;
    }

    //  Knicke des geglätteten Wegs; nahe, gleichsinnige Knicke werden zu einem Manöver zusammengefasst,
    //  kleine Schlenker (unter straightDeg) fallen weg.
    private buildManeuvers (): Maneuver[]
    {
        const t = this.tuning;
        const idx = simplify(this.path, t.simplifyTiles);
        const out: Maneuver[] = [];
        let group: { angle: number; at: number; last: number; lastIdx: number } | null = null;

        const flush = () => {
            if (group && Math.abs(group.angle) * 180 / Math.PI >= t.straightDeg)
            {
                out.push({ turn: classify(group.angle, t), at: group.at, street: this.streetAfter(group.lastIdx) });
            }

            group = null;
        };

        for (let k = 1; k < idx.length - 1; k++)
        {
            const a = this.path[idx[k - 1]];
            const b = this.path[idx[k]];
            const c = this.path[idx[k + 1]];
            const angle = wrap(dir(b, c) - dir(a, b));
            const at = this.cum[idx[k]];

            if (group && at - group.last <= t.mergeTiles && Math.sign(angle) === Math.sign(group.angle))
            {
                group.angle += angle;
                group.last = at;
                group.lastIdx = idx[k];
                continue;
            }

            flush();
            group = { angle, at, last: at, lastIdx: idx[k] };
        }

        flush();

        return out;
    }

    private instructionAt (i: number, heading: number): NavInstruction
    {
        const t = this.tuning;
        const mPerTile = this.ts * this.metersPerPx;
        const here = this.cum[i];
        const remainingMeters = (this.cum[this.cum.length - 1] - here) * mPerTile;

        const currentStreet = this.streetAfter(i - 4);

        if (remainingMeters <= t.arriveMeters)
        {
            return { turn: 'arrive', meters: 0, remainingMeters, street: '' };
        }

        //  Fährt das Auto gegen die Routenrichtung?
        const ahead = this.path[Math.min(this.path.length - 1, i + 4)];
        const wayAngle = dir(this.path[i], ahead);

        if (ahead !== this.path[i] && Math.abs(wrap(wayAngle - heading)) > t.wrongWayDeg * Math.PI / 180)
        {
            return { turn: 'uturn', meters: 0, remainingMeters, street: currentStreet };
        }

        const next = this.maneuvers.find((m) => m.at > here + 0.3);

        return next
            ? { turn: next.turn, meters: (next.at - here) * mPerTile, remainingMeters, street: next.street }
            : { turn: 'straight', meters: remainingMeters, remainingMeters, street: currentStreet };
    }
}

//  Bildschirmkoordinaten (y nach unten): positiver Winkel = im Uhrzeigersinn = rechts
function classify (angle: number, t: NavTuning): Turn
{
    const deg = Math.abs(angle) * 180 / Math.PI;
    const side = angle > 0 ? 'right' : 'left';

    if (deg >= 160)
    {
        return 'uturn';
    }

    if (deg >= t.sharpDeg)
    {
        return `sharp-${side}`;
    }

    return deg < t.slightDeg ? `slight-${side}` : side;
}

function wrap (a: number): number
{
    return Math.atan2(Math.sin(a), Math.cos(a));
}

function dir (a: TilePoint, b: TilePoint): number
{
    return Math.atan2(b.y - a.y, b.x - a.x);
}

function dist (a: TilePoint, b: TilePoint): number
{
    return Math.hypot(b.x - a.x, b.y - a.y);
}

//  Douglas-Peucker: Indizes der Knickpunkte des Rasterwegs
function simplify (pts: TilePoint[], epsilon: number): number[]
{
    if (pts.length < 3)
    {
        return pts.map((_p, i) => i);
    }

    const keep = new Uint8Array(pts.length);
    keep[0] = 1;
    keep[pts.length - 1] = 1;
    const stack: [number, number][] = [[0, pts.length - 1]];

    while (stack.length)
    {
        const [a, b] = stack.pop()!;
        const ax = pts[a].x;
        const ay = pts[a].y;
        const dx = pts[b].x - ax;
        const dy = pts[b].y - ay;
        const len = Math.hypot(dx, dy) || 1;
        let worst = -1;
        let worstD = epsilon;

        for (let i = a + 1; i < b; i++)
        {
            const d = Math.abs((pts[i].x - ax) * dy - (pts[i].y - ay) * dx) / len;

            if (d > worstD)
            {
                worstD = d;
                worst = i;
            }
        }

        if (worst !== -1)
        {
            keep[worst] = 1;
            stack.push([a, worst], [worst, b]);
        }
    }

    const out: number[] = [];
    keep.forEach((k, i) => { if (k) { out.push(i); } });

    return out;
}
