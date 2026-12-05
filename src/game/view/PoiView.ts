import { ATLAS, hasFrame, SPRITE_SCALE } from '../gfx/sprites';

//  Darstellung eines Ortes in der Spielwelt (Lokal oder Versteck): Zone, Ladenfront bzw. Symbol, Name,
//  Überfall-Balken und Schild. Größen in Weltpixeln (3,2 px/m; 1 Tile = 8 px = 2,5 m).

const TEXT_RESOLUTION = 8;  // Welttexte werden stark gezoomt -> hoch aufgelöst rendern

export class PoiView
{
    private zone: Phaser.GameObjects.Arc;
    private icon: Phaser.GameObjects.Image | Phaser.GameObjects.Text;
    private label: Phaser.GameObjects.Text;
    private barBg: Phaser.GameObjects.Rectangle;
    private bar: Phaser.GameObjects.Rectangle;
    private sign: Phaser.GameObjects.Text;
    private barWidth = 24;

    //  icon: Frame im Sprite-Atlas (Ladenfront, Versteck …) oder ersatzweise ein Emoji
    constructor (scene: Phaser.Scene, x: number, y: number, radius: number, icon: string, name: string, color: number)
    {
        this.zone = scene.add.circle(x, y, radius, color, 0.12).setStrokeStyle(1, color, 0.6).setDepth(5);
        const sprite = hasFrame(scene, icon);
        this.icon = sprite
            ? scene.add.image(x, y + 3, ATLAS, icon).setScale(SPRITE_SCALE).setOrigin(0.5, 1).setDepth(6)
            : scene.add.text(x, y - 2, icon, { fontSize: '12px', resolution: TEXT_RESOLUTION }).setOrigin(0.5).setDepth(6);
        this.label = scene.add.text(x, sprite ? y - 15 : y - 12, name, {
            fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '5px', fontStyle: 'bold', color: '#ffffff',
            stroke: '#000000', strokeThickness: 1.5, resolution: TEXT_RESOLUTION
        }).setOrigin(0.5, 1).setDepth(20);

        this.barBg = scene.add.rectangle(x, y + 10, this.barWidth, 3, 0x000000, 0.7).setDepth(20).setVisible(false);
        this.bar = scene.add.rectangle(x - this.barWidth / 2, y + 10, 0, 3, 0xffd400).setOrigin(0, 0.5)
            .setDepth(21).setVisible(false);
        this.sign = scene.add.text(x, y + 9, '', {
            fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '4px', fontStyle: 'bold', color: '#1a1a1a',
            backgroundColor: '#fff3b0', padding: { x: 1.5, y: 1 }, resolution: TEXT_RESOLUTION
        }).setOrigin(0.5, 0).setDepth(20).setVisible(false);
    }

    //  Ort wechseln (fahrender Taco-Truck)
    moveTo (x: number, y: number)
    {
        const dx = x - this.zone.x;
        const dy = y - this.zone.y;

        for (const obj of [this.zone, this.icon, this.label, this.barBg, this.bar, this.sign])
        {
            obj.setPosition(obj.x + dx, obj.y + dy);
        }
    }

    //  Überfall-Fortschritt 0…1 (null = kein Überfall)
    setProgress (fraction: number | null)
    {
        const on = fraction !== null;
        this.barBg.setVisible(on);
        this.bar.setVisible(on);

        if (on)
        {
            this.bar.width = this.barWidth * Math.min(1, fraction);
        }
    }

    //  Schild unter dem Ort, z. B. „Bin gleich zurück“ (null = kein Schild); geschlossene Orte werden blass
    setSign (text: string | null)
    {
        this.sign.setVisible(text !== null).setText(text ?? '');
        this.icon.setAlpha(text === null ? 1 : 0.45);
    }

    setHighlight (on: boolean, time: number)
    {
        this.zone.setFillStyle(this.zone.fillColor, on ? 0.18 + 0.12 * Math.sin(time / 180) : 0.12);
        this.zone.setStrokeStyle(on ? 2 : 1, this.zone.strokeColor, on ? 1 : 0.6);
    }
}
