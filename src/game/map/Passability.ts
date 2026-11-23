//  Befahrbarkeit je Fahrzeugtyp als Raster (1 Byte pro Tile), abgeleitet aus den Tileset-Eigenschaften
//  `car`, `scooter`, `police`. Entscheidend ist die oberste belegte Ebene einer Zelle: Brücken liegen
//  über Wasser, Gebäude über dem Boden. Grundlage für Fahrzeug-Kollision und später A* (PoliceAI).

export type Vehicle = 'car' | 'scooter' | 'police';

const VEHICLES: Vehicle[] = ['car', 'scooter', 'police'];

//  Von oben nach unten: die erste belegte Ebene bestimmt die Befahrbarkeit.
const LAYER_ORDER = ['bridges', 'buildings', 'ground', 'water'];

export class Passability
{
    readonly width: number;
    readonly height: number;
    readonly tileSize: number;

    private grids: Record<Vehicle, Uint8Array>;

    constructor (map: Phaser.Tilemaps.Tilemap)
    {
        this.width = map.width;
        this.height = map.height;
        this.tileSize = map.tileWidth;

        const cells = this.width * this.height;
        this.grids = { car: new Uint8Array(cells), scooter: new Uint8Array(cells), police: new Uint8Array(cells) };

        //  Bitmaske je Tile-Index (Bit 0 car, 1 scooter, 2 police), einmal aus dem Tileset gelesen
        const flagsByIndex = new Map<number, number>();
        const flagsOf = (index: number): number => {
            let flags = flagsByIndex.get(index);

            if (flags === undefined)
            {
                const props = (map.tilesets[0]?.getTileProperties(index) ?? {}) as Record<string, unknown>;
                flags = VEHICLES.reduce((acc, v, bit) => acc | (props[v] ? 1 << bit : 0), 0);
                flagsByIndex.set(index, flags);
            }

            return flags;
        };

        const layers = LAYER_ORDER
            .map((name) => map.getLayer(name)?.data)
            .filter((data): data is Phaser.Tilemaps.Tile[][] => !!data);

        for (let y = 0; y < this.height; y++)
        {
            for (let x = 0; x < this.width; x++)
            {
                let flags = 0;

                for (const data of layers)
                {
                    const tile = data[y][x];

                    if (tile && tile.index > 0)
                    {
                        flags = flagsOf(tile.index);
                        break;
                    }
                }

                const i = y * this.width + x;
                VEHICLES.forEach((v, bit) => { this.grids[v][i] = (flags >> bit) & 1; });
            }
        }
    }

    isPassable (vehicle: Vehicle, tx: number, ty: number): boolean
    {
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height)
        {
            return false;
        }

        return this.grids[vehicle][ty * this.width + tx] === 1;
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
