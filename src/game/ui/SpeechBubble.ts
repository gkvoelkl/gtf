import { uiText } from './style';

export interface Line
{
    who: string;    // Rico oder Rosa
    text: string;
}

const SHOW_MS = 3200;
const MAX_WIDTH = 220;

//  Sprechblase über dem Auto (§4): Rico & Rosa kommentieren, zanken, fluchen harmlos.
//  Liegt in der UIScene (zoomt nicht mit) und folgt der Bildschirmposition des Autos.
export class SpeechBubble
{
    private container: Phaser.GameObjects.Container;
    private bg: Phaser.GameObjects.Graphics;
    private text: Phaser.GameObjects.Text;
    private until = 0;

    constructor (private scene: Phaser.Scene)
    {
        this.bg = scene.add.graphics();
        this.text = scene.add.text(0, 0, '', {
            ...uiText(13, '#1a1a1a'), wordWrap: { width: MAX_WIDTH }, align: 'left'
        }).setOrigin(0.5, 1);
        this.container = scene.add.container(0, 0, [this.bg, this.text]).setDepth(45).setVisible(false);
    }

    get busy (): boolean
    {
        return this.scene.time.now < this.until;
    }

    say (line: Line)
    {
        this.text.setText(`${line.who}: ${line.text}`);
        const w = this.text.width + 16;
        const h = this.text.height + 10;

        this.bg.clear()
            .fillStyle(0xffffff, 0.95).fillRoundedRect(-w / 2, -h - 8, w, h, 8)
            .lineStyle(2, line.who === 'Rosa' ? 0xff3ea5 : 0x3fa9ff, 1).strokeRoundedRect(-w / 2, -h - 8, w, h, 8)
            .fillStyle(0xffffff, 0.95).fillTriangle(-6, -9, 6, -9, 0, 0);
        this.text.setPosition(0, -13);
        this.until = this.scene.time.now + SHOW_MS;
        this.container.setVisible(true);
    }

    //  carX/carY in Bildschirmpixeln; scale = UI-Maßstab
    update (carX: number, carY: number, scale: number)
    {
        if (!this.busy)
        {
            this.container.setVisible(false);

            return;
        }

        this.container.setPosition(carX, carY - 16 * scale).setScale(scale);
    }
}
