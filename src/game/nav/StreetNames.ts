//  Straßen-/Platzname je Tile (aus public/maps/altstadt-strassen.json, vom Karten-Build lauflängenkodiert).

export interface StreetNameData
{
    width: number;
    height: number;
    names: string[];
    rle: number[];      // abwechselnd Wert, Anzahl
}

export class StreetNames
{
    private grid: Uint16Array;
    private width: number;
    private height: number;
    private names: string[];

    constructor (data: StreetNameData)
    {
        this.width = data.width;
        this.height = data.height;
        this.names = data.names;
        this.grid = new Uint16Array(data.width * data.height);

        let i = 0;

        for (let k = 0; k < data.rle.length; k += 2)
        {
            this.grid.fill(data.rle[k], i, i + data.rle[k + 1]);
            i += data.rle[k + 1];
        }
    }

    //  Name am Tile; ist dort keiner hinterlegt, der nächste im Umkreis von `radius` Tiles ('' = keiner;
    //  4 Tiles = 10 m)
    at (tx: number, ty: number, radius = 4): string
    {
        for (let r = 0; r <= radius; r++)
        {
            for (let dy = -r; dy <= r; dy++)
            {
                for (let dx = -r; dx <= r; dx++)
                {
                    const x = tx + dx;
                    const y = ty + dy;

                    if (x < 0 || y < 0 || x >= this.width || y >= this.height)
                    {
                        continue;
                    }

                    const v = this.grid[y * this.width + x];

                    if (v)
                    {
                        return this.names[v];
                    }
                }
            }
        }

        return '';
    }
}
