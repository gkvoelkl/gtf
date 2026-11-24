import { uiText } from './style';

const SHOW_MS = 2600;
const GAP = 4;

//  Kurze Meldungen in der Bildschirmmitte (oberes Drittel), z. B. „+75 €“ oder „Kofferraum voll!“.
export class Toasts
{
    private items: Phaser.GameObjects.Text[] = [];
    private x = 0;
    private y = 0;
    private scale = 1;

    constructor (private scene: Phaser.Scene)
    {
    }

    place (x: number, y: number, scale: number)
    {
        this.x = x;
        this.y = y;
        this.scale = scale;
        this.items.forEach((t) => t.setScale(scale));
        this.restack();
    }

    show (text: string, color = '#ffffff')
    {
        const t = this.scene.add.text(this.x, this.y, text, {
            ...uiText(15, color, true), stroke: '#000000', strokeThickness: 4, align: 'center',
            wordWrap: { width: Math.min(340, (this.scene.scale.width - 40) / this.scale) }
        }).setOrigin(0.5, 0).setDepth(70).setAlpha(0).setScale(this.scale);

        this.items.push(t);
        this.restack();
        this.scene.tweens.add({ targets: t, alpha: 1, duration: 150 });
        this.scene.time.delayedCall(SHOW_MS, () => {
            this.scene.tweens.add({
                targets: t, alpha: 0, duration: 300,
                onComplete: () => {
                    this.items = this.items.filter((i) => i !== t);
                    t.destroy();
                    this.restack();
                }
            });
        });
    }

    private restack ()
    {
        let y = this.y;

        for (const t of this.items)
        {
            t.setPosition(this.x, y);
            y += t.displayHeight + GAP;
        }
    }
}
