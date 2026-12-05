import type { Passability } from '../map/Passability';
import { uiText } from './style';

export const TEX_MINIMAP = 'minimap';

//  Farben je Untergrund (1 Pixel pro Tile)
const KIND_COLORS: Record<string, number> = {
    water: 0x2f6fb5, shore: 0x2a5e98, road: 0x6e6e78, alley: 0x9a9aa2, plaza: 0xc9b98f, footpath: 0xa89f80,
    grass: 0x4f8a43, building_a: 0x3b2f2a, building_b: 0x3b2f2a, landmark: 0xd9b52a, bridge_stone: 0x9a8f78,
    bridge_iron: 0x7a7f90, footbridge: 0x9a8a66, rail: 0x5a5048
};

//  Minimap-Textur einmal aus dem Befahrbarkeits-Raster zeichnen
export function createMinimapTexture (scene: Phaser.Scene, passability: Passability)
{
    if (scene.textures.exists(TEX_MINIMAP))
    {
        return;
    }

    const { width: w, height: h } = passability;
    const canvas = scene.textures.createCanvas(TEX_MINIMAP, w, h);

    if (!canvas)
    {
        return;
    }

    const ctx = canvas.getContext();
    const image = ctx.createImageData(w, h);
    const { kinds, names } = passability.kindTable();
    const colors = names.map((n) => KIND_COLORS[n] ?? 0x15151b);

    for (let i = 0; i < kinds.length; i++)
    {
        const c = colors[kinds[i]];
        image.data[i * 4] = (c >> 16) & 0xff;
        image.data[i * 4 + 1] = (c >> 8) & 0xff;
        image.data[i * 4 + 2] = c & 0xff;
        image.data[i * 4 + 3] = 255;
    }

    ctx.putImageData(image, 0, 0);
    canvas.refresh();
}

export interface MinimapState
{
    x: number;                  // Auto in Weltpixeln
    y: number;
    heading: number;
    tileSize: number;
    target: { x: number; y: number } | null;
    police: { x: number; y: number }[];
    heli: { x: number; y: number } | null;
}

const SIZE = 120;               // Kantenlänge in Bildschirmpixeln (vor UI-Maßstab)
const REGION_PX = 1800;         // gezeigter Ausschnitt in Weltpixeln (≈ 560 m bei 3,2 px/m)

//  Minimap (optional, Menü): Ausschnitt um das Auto, Norden oben; Ziel gelb (am Rand, wenn außerhalb),
//  Streifen blinkend blau/rot, Hubschrauber weiß.
export class Minimap
{
    readonly container: Phaser.GameObjects.Container;

    private image: Phaser.GameObjects.Image;
    private dots: Phaser.GameObjects.Graphics;

    constructor (scene: Phaser.Scene)
    {
        const frame = scene.add.rectangle(0, 0, SIZE + 4, SIZE + 4, 0x0f0f14, 0.85).setOrigin(0).setStrokeStyle(2, 0xffffff, 0.6);
        this.image = scene.add.image(0, 0, TEX_MINIMAP).setOrigin(0);
        this.dots = scene.add.graphics();
        const north = scene.add.text(SIZE / 2 + 2, 3, 'N', { ...uiText(9, '#ffffff', true), stroke: '#000000', strokeThickness: 3 })
            .setOrigin(0.5, 0);
        this.container = scene.add.container(0, 0, [frame, this.image, this.dots, north]).setDepth(48);
    }

    get size (): number
    {
        return SIZE + 4;
    }

    update (state: MinimapState, time: number)
    {
        const regionTiles = REGION_PX / state.tileSize;
        const k = SIZE / regionTiles;       // Bildschirmpixel pro Tile
        const cx = state.x / state.tileSize;
        const cy = state.y / state.tileSize;
        const left = cx - regionTiles / 2;
        const top = cy - regionTiles / 2;

        //  Ausschnitt der Textur (1 px = 1 Tile) zeigen und so verschieben, dass er im Rahmen liegt
        this.image.setScale(k).setCrop(left, top, regionTiles, regionTiles).setPosition(2 - left * k, 2 - top * k);

        const toMap = (wx: number, wy: number) => ({
            x: 2 + (wx / state.tileSize - left) * k,
            y: 2 + (wy / state.tileSize - top) * k
        });
        const clamp = (v: number) => Math.max(4, Math.min(SIZE, v));
        const g = this.dots.clear();

        if (state.target)
        {
            const t = toMap(state.target.x, state.target.y);
            g.fillStyle(0xffd400).lineStyle(1.5, 0x000000).fillCircle(clamp(t.x), clamp(t.y), 4).strokeCircle(clamp(t.x), clamp(t.y), 4);
        }

        const blink = Math.floor(time / 250) % 2 === 0;

        for (const p of state.police)
        {
            const m = toMap(p.x, p.y);

            if (m.x >= 2 && m.y >= 2 && m.x <= SIZE + 2 && m.y <= SIZE + 2)
            {
                g.fillStyle(blink ? 0x3fa9ff : 0xff4040).fillCircle(m.x, m.y, 2.5);
            }
        }

        if (state.heli)
        {
            const m = toMap(state.heli.x, state.heli.y);
            g.lineStyle(1.5, 0xffffff).strokeCircle(clamp(m.x), clamp(m.y), 3.5);
        }

        //  Spieler: Pfeil in Fahrtrichtung
        const c = SIZE / 2 + 2;
        const a = state.heading;
        g.fillStyle(0xff3ea5).lineStyle(1, 0xffffff)
            .fillTriangle(
                c + Math.cos(a) * 6, c + Math.sin(a) * 6,
                c + Math.cos(a + 2.5) * 4, c + Math.sin(a + 2.5) * 4,
                c + Math.cos(a - 2.5) * 4, c + Math.sin(a - 2.5) * 4
            );
    }
}
