import { food, type FoodType } from '../data/gameData';
import { UI_FONT, uiText } from './style';

const WIDTH = 300;
const SHOW_MS = 3200;

//  Große Einblendung, wenn die Polizei einen erwischt: was weg ist und was es kostet.
//  (Vorher kam nur eine kleine Meldung – dass die Beute verloren ist, war leicht zu übersehen.)
export class CaughtBanner
{
    private container: Phaser.GameObjects.Container;
    private body: Phaser.GameObjects.Text;
    private bg: Phaser.GameObjects.Rectangle;
    private hideTimer?: Phaser.Time.TimerEvent;

    constructor (private scene: Phaser.Scene)
    {
        this.bg = scene.add.rectangle(0, 0, WIDTH, 150, 0xb3001b, 0.94).setStrokeStyle(4, 0xffffff);
        const title = scene.add.text(0, -48, '🚔 ERWISCHT!', {
            fontFamily: UI_FONT, fontSize: '34px', fontStyle: 'bold', color: '#ffffff',
            stroke: '#3a0008', strokeThickness: 6, resolution: Math.min((window.devicePixelRatio || 1) * 2, 4)
        }).setOrigin(0.5);
        this.body = scene.add.text(0, 6, '', {
            ...uiText(16, '#ffffff', true), align: 'center', lineSpacing: 4, wordWrap: { width: WIDTH - 24 }
        }).setOrigin(0.5, 0);

        this.container = scene.add.container(0, 0, [this.bg, title, this.body]).setDepth(150).setVisible(false);
    }

    place (x: number, y: number, scale: number)
    {
        this.container.setPosition(x, y).setData('scale', scale);

        if (!this.container.visible)
        {
            this.container.setScale(scale);
        }
    }

    show (lost: [FoodType, number][], penaltySec: number)
    {
        const loot = lost.length
            ? `Die Polizei hat die Beute: ${lost.map(([t, n]) => `${food(t).icon}×${n}`).join('  ')}`
            : 'Zum Glück war der Kofferraum leer.';
        this.body.setText(`${loot}\n−${penaltySec} s Zeitstrafe · Fahndung gelöscht`);
        this.bg.height = 100 + this.body.height;
        this.bg.setY((this.body.height - 50) / 2);

        const scale = (this.container.getData('scale') as number | undefined) ?? 1;
        this.hideTimer?.remove();
        this.scene.tweens.killTweensOf(this.container);
        this.container.setVisible(true).setAlpha(1).setScale(scale * 0.4);
        this.scene.tweens.add({ targets: this.container, scale, duration: 260, ease: 'Back.Out' });
        this.hideTimer = this.scene.time.delayedCall(SHOW_MS, () => {
            this.scene.tweens.add({
                targets: this.container, alpha: 0, duration: 350,
                onComplete: () => this.container.setVisible(false)
            });
        });
    }
}

//  Warnung, solange ein Streifenwagen einen festhält: großer Text + Balken in der Bildmitte
export class CatchWarning
{
    private container: Phaser.GameObjects.Container;
    private bar: Phaser.GameObjects.Rectangle;
    private label: Phaser.GameObjects.Text;

    constructor (scene: Phaser.Scene)
    {
        this.label = scene.add.text(0, 0, '🚔 Polizei! Weg hier – sonst ist die Beute weg!', {
            ...uiText(17, '#ffffff', true), stroke: '#8a0010', strokeThickness: 5,
            align: 'center', wordWrap: { width: 260 }
        }).setOrigin(0.5, 1);
        const bg = scene.add.rectangle(0, 8, 220, 14, 0x000000, 0.7).setStrokeStyle(2, 0xffffff);
        this.bar = scene.add.rectangle(-108, 8, 0, 10, 0xff3030).setOrigin(0, 0.5);
        this.container = scene.add.container(0, 0, [this.label, bg, this.bar]).setDepth(140).setVisible(false);
    }

    place (x: number, y: number, scale: number)
    {
        this.container.setPosition(x, y).setScale(scale);
    }

    update (progress: number, time: number)
    {
        const on = progress > 0;
        this.container.setVisible(on);

        if (on)
        {
            this.bar.width = 216 * Math.min(1, progress);
            this.label.setAlpha(0.6 + 0.4 * Math.abs(Math.sin(time / 120)));
        }
    }
}
