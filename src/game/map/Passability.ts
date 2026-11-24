//  Befahrbarkeit je Fahrzeugtyp als Raster (1 Byte pro Tile), abgeleitet aus den Tileset-Eigenschaften
//  `car`, `scooter`, `police`. Entscheidend ist die oberste belegte Ebene einer Zelle: Brücken liegen
//  über Wasser, Gebäude über dem Boden. Grundlage für Fahrzeug-Kollision und später A* (PoliceAI).

export type Vehicle = 'car' | 'scooter' | 'police';

const VEHICLES: Vehicle[] = ['car', 'scooter', 'police'];

//  Von oben nach unten: die erste belegte Ebene bestimmt die Befahrbarkeit.
const LAYER_ORDER = ['bridges', 'buildings', 'ground', 'water'];

//  Untergründe, die die Sicht der Polizei verdecken
const SIGHT_BLOCKERS = new Set(['building_a', 'building_b', 'landmark']);

export class Passability
{
    readonly width: number;
    readonly height: number;
    readonly tileSize: number;

    private grids: Record<Vehicle, Uint8Array>;
    //  Untergrund je Tile (Index in kindNames, 0 = leer) – z. B. für Tempo-Grenzen auf Pflaster/Gras
    private kinds: Uint8Array;
    private kindNames: string[] = [''];
    private blocked = new Set<number>();

    constructor (map: Phaser.Tilemaps.Tilemap)
    {
        this.width = map.width;
        this.height = map.height;
        this.tileSize = map.tileWidth;

        const cells = this.width * this.height;
        this.grids = { car: new Uint8Array(cells), scooter: new Uint8Array(cells), police: new Uint8Array(cells) };
        this.kinds = new Uint8Array(cells);

        //  Je Tile-Index einmal aus dem Tileset gelesen: Bitmaske (Bit 0 car, 1 scooter, 2 police) + Untergrund
        const infoByIndex = new Map<number, { flags: number; kind: number }>();
        const infoOf = (index: number) => {
            let info = infoByIndex.get(index);

            if (info === undefined)
            {
                const props = (map.tilesets[0]?.getTileProperties(index) ?? {}) as Record<string, unknown>;
                const name = String(props.kind ?? '');
                let kind = this.kindNames.indexOf(name);

                if (kind === -1)
                {
                    kind = this.kindNames.push(name) - 1;
                }

                info = { flags: VEHICLES.reduce((acc, v, bit) => acc | (props[v] ? 1 << bit : 0), 0), kind };
                infoByIndex.set(index, info);
            }

            return info;
        };

        const layers = LAYER_ORDER
            .map((name) => map.getLayer(name)?.data)
            .filter((data): data is Phaser.Tilemaps.Tile[][] => !!data);

        for (let y = 0; y < this.height; y++)
        {
            for (let x = 0; x < this.width; x++)
            {
                let info = { flags: 0, kind: 0 };

                for (const data of layers)
                {
                    const tile = data[y][x];

                    if (tile && tile.index > 0)
                    {
                        info = infoOf(tile.index);
                        break;
                    }
                }

                const i = y * this.width + x;
                VEHICLES.forEach((v, bit) => { this.grids[v][i] = (info.flags >> bit) & 1; });
                this.kinds[i] = info.kind;
            }
        }
    }

    //  Untergrund aller Tiles (Index in names) – z. B. für die Minimap
    kindTable (): { kinds: Uint8Array; names: readonly string[] }
    {
        return { kinds: this.kinds, names: this.kindNames };
    }

    //  Untergrund (Tile-Eigenschaft `kind`) an einer Weltposition, '' außerhalb der Karte
    kindAtWorld (x: number, y: number): string
    {
        const tx = Math.floor(x / this.tileSize);
        const ty = Math.floor(y / this.tileSize);

        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height)
        {
            return '';
        }

        return this.kindNames[this.kinds[ty * this.width + tx]];
    }

    //  Fahrkosten je Tile für die Wegsuche (Navi, später Polizei): 0 = gesperrt, sonst Kosten nach
    //  Untergrund (`costs[kind]`, fehlend = `fallback`). Ganzzahlig für die Eimer-Warteschlange in RouteField.
    costGrid (vehicle: Vehicle, costs: Record<string, number>, fallback: number): Uint8Array
    {
        const byKind = this.kindNames.map((name) => Math.max(1, Math.round(costs[name] ?? fallback)));
        const grid = this.grids[vehicle];
        const out = new Uint8Array(grid.length);

        for (let i = 0; i < grid.length; i++)
        {
            out[i] = grid[i] && (vehicle === 'police' || !this.blocked.has(i)) ? byKind[this.kinds[i]] : 0;
        }

        return out;
    }

    isPassable (vehicle: Vehicle, tx: number, ty: number): boolean
    {
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height)
        {
            return false;
        }

        const i = ty * this.width + tx;

        return this.grids[vehicle][i] === 1 && (vehicle === 'police' || !this.blocked.has(i));
    }

    //  Zusätzlich gesperrte Tiles (Straßensperren der Polizei); gelten für Auto und Roller, nicht für die Polizei
    setBlocked (tiles: number[], on: boolean)
    {
        tiles.forEach((i) => (on ? this.blocked.add(i) : this.blocked.delete(i)));
    }

    //  Sichtlinie (Tile-Raster): Gebäude verdecken, Wasser/Straßen/Plätze nicht
    hasLineOfSight (x0: number, y0: number, x1: number, y1: number): boolean
    {
        const ts = this.tileSize;
        const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (ts / 2));

        for (let s = 1; s < steps; s++)
        {
            const t = s / steps;
            const tx = Math.floor((x0 + (x1 - x0) * t) / ts);
            const ty = Math.floor((y0 + (y1 - y0) * t) / ts);
            const kind = this.kindNames[this.kinds[ty * this.width + tx]] ?? '';

            if (SIGHT_BLOCKERS.has(kind))
            {
                return false;
            }
        }

        return true;
    }

    //  Zusammenhängende Tile-Gruppen eines Untergrunds (z. B. Autobrücken für Straßensperren)
    clusters (kind: string): number[][]
    {
        const k = this.kindNames.indexOf(kind);
        const seen = new Uint8Array(this.kinds.length);
        const out: number[][] = [];

        if (k === -1)
        {
            return out;
        }

        for (let i = 0; i < this.kinds.length; i++)
        {
            if (this.kinds[i] !== k || seen[i])
            {
                continue;
            }

            const group: number[] = [];
            const stack = [i];
            seen[i] = 1;

            while (stack.length)
            {
                const u = stack.pop()!;
                group.push(u);
                const ux = u % this.width;

                for (const v of [u - 1, u + 1, u - this.width, u + this.width])
                {
                    const vx = v % this.width;

                    if (v >= 0 && v < this.kinds.length && Math.abs(vx - ux) <= 1 && !seen[v] && this.kinds[v] === k)
                    {
                        seen[v] = 1;
                        stack.push(v);
                    }
                }
            }

            out.push(group);
        }

        return out;
    }

    //  Ist ein achsenparalleles Rechteck (Weltpixel, Mittelpunkt + halbe Kantenlänge) irgendwo blockiert?
    isBoxBlocked (vehicle: Vehicle, cx: number, cy: number, half: number): boolean
    {
        const ts = this.tileSize;
        const x0 = Math.floor((cx - half) / ts);
        const x1 = Math.floor((cx + half - 0.001) / ts);
        const y0 = Math.floor((cy - half) / ts);
        const y1 = Math.floor((cy + half - 0.001) / ts);

        for (let ty = y0; ty <= y1; ty++)
        {
            for (let tx = x0; tx <= x1; tx++)
            {
                if (!this.isPassable(vehicle, tx, ty))
                {
                    return true;
                }
            }
        }

        return false;
    }
}
