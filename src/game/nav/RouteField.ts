//  Distanzfeld zu einem Ziel auf dem Tile-Raster (8 Nachbarn, keine Ecken-Abkürzung durch Wände).
//  Berechnung rückwärts vom Ziel mit Dials Algorithmus (Dijkstra mit Eimer-Warteschlange, ganzzahlige
//  Kosten) – auf 1048 × 700 Tiles (2,5 m) in ca. 12 ms – schnell genug für jede Zieländerung. Danach liefert pathFrom() den Weg
//  von jeder Position durch einfaches „bergab“-Folgen. Phaser-frei, wiederverwendbar für PoliceAI.

import type { Passability, Vehicle } from '../map/Passability';

const INF = 0x7fffffff;

//  Kostenraster für die Wegsuche: Untergrund-Kosten plus Aufschlag für Felder direkt an einer Wand,
//  damit Wege mittig auf der Straße verlaufen statt am Rand zu kleben.
export function routeCosts (passability: Passability, vehicle: Vehicle, costs: Record<string, number>,
    fallback: number, edgePenalty: number): Uint8Array
{
    const w = passability.width;
    const base = passability.costGrid(vehicle, costs, fallback);
    const out = base.slice();

    for (let i = 0; i < base.length; i++)
    {
        const x = i % w;

        if (base[i] && (x === 0 || !base[i - 1] || x === w - 1 || !base[i + 1] || !base[i - w] || !base[i + w]))
        {
            out[i] = Math.min(255, base[i] + edgePenalty);
        }
    }

    return out;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export interface TilePoint
{
    x: number;
    y: number;
}

export class RouteField
{
    readonly dist: Int32Array;
    private diagCost: Uint16Array;
    private buckets: number[][];

    constructor (readonly width: number, readonly height: number, private costs: Uint8Array)
    {
        this.dist = new Int32Array(width * height).fill(INF);

        let maxCost = 1;

        for (let i = 0; i < costs.length; i++)
        {
            maxCost = Math.max(maxCost, costs[i]);
        }

        this.diagCost = new Uint16Array(maxCost + 1);

        for (let c = 0; c <= maxCost; c++)
        {
            this.diagCost[c] = Math.round(c * Math.SQRT2);
        }

        this.buckets = Array.from({ length: this.diagCost[maxCost] + 1 }, () => []);
    }

    //  Nächstes befahrbares Tile in höchstens `maxR` Tiles Umkreis (z. B. Gasseneingang für die Polizei)
    nearestOpen (x: number, y: number, maxR: number): TilePoint | null
    {
        for (let r = 0; r <= maxR; r++)
        {
            let best: TilePoint | null = null;
            let bestD = Infinity;

            for (let dy = -r; dy <= r; dy++)
            {
                for (let dx = -r; dx <= r; dx++)
                {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r)
                    {
                        continue;
                    }

                    const nx = x + dx;
                    const ny = y + dy;

                    if (nx >= 0 && ny >= 0 && nx < this.width && ny < this.height && this.costs[ny * this.width + nx])
                    {
                        const d = Math.hypot(dx, dy);

                        if (d < bestD)
                        {
                            bestD = d;
                            best = { x: nx, y: ny };
                        }
                    }
                }
            }

            if (best)
            {
                return best;
            }
        }

        return null;
    }

    //  `until`: Tiles, nach deren Erreichen die Suche enden darf (z. B. Positionen der Streifenwagen) –
    //  spart bei häufiger Neuberechnung viel Zeit. Ohne `until` wird das ganze Feld berechnet.
    compute (targetX: number, targetY: number, until?: number[])
    {
        const { width: w, height: h, costs, dist, diagCost, buckets } = this;
        const waiting = new Set(until ?? []);
        const stopEarly = waiting.size > 0;
        const nb = buckets.length;
        const target = targetY * w + targetX;

        dist.fill(INF);
        buckets.forEach((b) => { b.length = 0; });

        if (targetX < 0 || targetY < 0 || targetX >= w || targetY >= h || !costs[target])
        {
            return;
        }

        dist[target] = 0;
        buckets[0].push(target);
        let pending = 1;
        let cur = 0;

        while (pending > 0)
        {
            const bucket = buckets[cur % nb];

            while (bucket.length)
            {
                const u = bucket.pop()!;
                pending--;

                if (dist[u] !== cur)
                {
                    continue;   // veralteter Eintrag
                }

                if (stopEarly && waiting.delete(u) && waiting.size === 0)
                {
                    return;     // alle gesuchten Tiles haben ihre endgültige Entfernung
                }

                const ux = u % w;
                const uy = (u - ux) / w;

                for (const [dx, dy] of DIRS)
                {
                    const vx = ux + dx;
                    const vy = uy + dy;

                    if (vx < 0 || vy < 0 || vx >= w || vy >= h)
                    {
                        continue;
                    }

                    const v = vy * w + vx;
                    const c = costs[v];

                    if (!c)
                    {
                        continue;
                    }

                    const diagonal = dx !== 0 && dy !== 0;

                    if (diagonal && (!costs[uy * w + vx] || !costs[vy * w + ux]))
                    {
                        continue;
                    }

                    const nd = cur + (diagonal ? diagCost[c] : c);

                    if (nd < dist[v])
                    {
                        dist[v] = nd;
                        buckets[nd % nb].push(v);
                        pending++;
                    }
                }
            }

            cur++;
        }
    }

    reached (x: number, y: number): boolean
    {
        return x >= 0 && y >= 0 && x < this.width && y < this.height && this.dist[y * this.width + x] !== INF;
    }

    //  Weg von (x, y) zum Ziel als Tile-Folge (inkl. Start und Ziel); null, wenn unerreichbar.
    pathFrom (x: number, y: number, maxSteps = 6000): TilePoint[] | null
    {
        const { width: w, height: h, dist, costs } = this;

        if (!this.reached(x, y))
        {
            return null;
        }

        const path: TilePoint[] = [{ x, y }];
        let cx = x;
        let cy = y;

        for (let step = 0; step < maxSteps && dist[cy * w + cx] > 0; step++)
        {
            let best = dist[cy * w + cx];
            let bx = -1;
            let by = -1;

            for (const [dx, dy] of DIRS)
            {
                const nx = cx + dx;
                const ny = cy + dy;

                if (nx < 0 || ny < 0 || nx >= w || ny >= h)
                {
                    continue;
                }

                if (dx !== 0 && dy !== 0 && (!costs[cy * w + nx] || !costs[ny * w + cx]))
                {
                    continue;
                }

                const d = dist[ny * w + nx];

                if (d < best)
                {
                    best = d;
                    bx = nx;
                    by = ny;
                }
            }

            if (bx === -1)
            {
                return null;
            }

            cx = bx;
            cy = by;
            path.push({ x: cx, y: cy });
        }

        return path;
    }
}
