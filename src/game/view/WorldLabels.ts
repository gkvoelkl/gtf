import type { LabelKind, MapLabel } from '../map/tiled';

export interface LabelStyleTuning
{
    street: number;     // Schriftgröße in Bildschirmpixeln je Art
    plaza: number;
    landmark: number;
    area: number;
    marginPx: number;   // Weltpixel um den sichtbaren Ausschnitt, in dem Beschriftungen schon bereitliegen
}

const STYLE: Record<LabelKind, { color: string; stroke: string; bold: boolean; depth: number; alpha: number }> = {
    street: { color: '#f2f2f2', stroke: '#1a1a1a', bold: true, depth: 7, alpha: 0.9 },
    plaza: { color: '#fff3d6', stroke: '#4a2a00', bold: true, depth: 8, alpha: 0.95 },
    landmark: { color: '#ffe14d', stroke: '#3a2600', bold: true, depth: 9, alpha: 1 },
    area: { color: '#ffffff', stroke: '#0b2a5c', bold: true, depth: 9, alpha: 0.85 }
};

const CELL = 512;   // Raster für die Nachbarschaftssuche (Weltpixel)

//  Straßen-, Platz-, Sehenswürdigkeits- und Gebietsnamen aus der Objekt-Ebene `labels` in der Spielwelt.
//  Gleiche Bildschirmgröße bei jedem Zoom; Textobjekte entstehen nur in Kameranähe (rund 900 Straßen-
//  beschriftungen auf der Karte – alle gleichzeitig wären auf dem Handy zu viel).
export class WorldLabels
{
    private cells = new Map<number, number[]>();
    private live = new Map<number, Phaser.GameObjects.Text>();
    private zoom = 0;

    constructor (private scene: Phaser.Scene, private labels: MapLabel[], private tuning: LabelStyleTuning)
    {
        labels.forEach((label, i) => {
            const key = this.cellKey(Math.floor(label.x / CELL), Math.floor(label.y / CELL));
            const list = this.cells.get(key);

            if (list)
            {
                list.push(i);
            }
            else
            {
                this.cells.set(key, [i]);
            }
        });
    }

    update (camera: Phaser.Cameras.Scene2D.Camera)
    {
        const view = camera.worldView;
        const m = this.tuning.marginPx;
        const x0 = Math.floor((view.x - m) / CELL);
        const x1 = Math.floor((view.right + m) / CELL);
        const y0 = Math.floor((view.y - m) / CELL);
        const y1 = Math.floor((view.bottom + m) / CELL);
        const wanted = new Set<number>();

        for (let cy = y0; cy <= y1; cy++)
        {
            for (let cx = x0; cx <= x1; cx++)
            {
                this.cells.get(this.cellKey(cx, cy))?.forEach((i) => wanted.add(i));
            }
        }

        this.live.forEach((text, i) => {
            if (!wanted.has(i))
            {
                text.destroy();
                this.live.delete(i);
            }
        });

        const zoomChanged = Math.abs(camera.zoom - this.zoom) > this.zoom * 0.01;
        this.zoom = zoomChanged ? camera.zoom : this.zoom;

        wanted.forEach((i) => {
            let text = this.live.get(i);

            if (!text)
            {
                text = this.create(this.labels[i]);
                this.live.set(i, text);
                text.setScale(1 / this.zoom);
            }
            else if (zoomChanged)
            {
                text.setScale(1 / this.zoom);
            }
        });
    }

    private create (label: MapLabel): Phaser.GameObjects.Text
    {
        const style = STYLE[label.kind];

        return this.scene.add.text(label.x, label.y, label.text, {
            fontFamily: 'Arial, Helvetica, sans-serif',
            fontSize: `${this.tuning[label.kind]}px`,
            fontStyle: style.bold ? 'bold' : 'normal',
            color: style.color,
            stroke: style.stroke,
            strokeThickness: label.kind === 'area' ? 5 : 4,
            resolution: Math.min(window.devicePixelRatio || 1, 3)
        }).setOrigin(0.5).setRotation(label.rotation).setDepth(style.depth).setAlpha(style.alpha);
    }

    private cellKey (cx: number, cy: number): number
    {
        return cy * 10000 + cx;
    }
}
