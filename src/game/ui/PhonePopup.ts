import { food } from '../data/gameData';
import { ATLAS, hasFrame } from '../gfx/sprites';
import type { Order } from '../systems/OrderSystem';
import { UI_PANEL, UI_PINK, uiText } from './style';

const WIDTH = 210;
const SHOW_MS = 4500;

//  Handy-Popup bei neuer Bestellung: gleitet von rechts herein, verschwindet nach ein paar Sekunden
//  oder beim Antippen.
export class PhonePopup
{
    readonly container: Phaser.GameObjects.Container;

    private body: Phaser.GameObjects.Text;
    private bg: Phaser.GameObjects.Rectangle;
    private face: Phaser.GameObjects.Image;
    private hideTimer?: Phaser.Time.TimerEvent;
    private shownX = 0;
    private hiddenX = 0;

    constructor (private scene: Phaser.Scene)
    {
        this.bg = scene.add.rectangle(0, 0, WIDTH, 100, UI_PANEL, 0.95).setOrigin(0).setStrokeStyle(3, 0xffffff, 0.9);
        const header = scene.add.text(10, 8, '📱 Neue Bestellung', uiText(12, UI_PINK, true));
        this.body = scene.add.text(10, 28, '', { ...uiText(13), wordWrap: { width: WIDTH - 54 } });

        this.face = scene.add.image(WIDTH - 8, 6, ATLAS, 'face_rico').setOrigin(1, 0).setScale(0.9);
        this.container = scene.add.container(0, 0, [this.bg, header, this.body, this.face]).setDepth(60).setVisible(false);
        this.bg.setInteractive().on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
            e.stopPropagation();
            this.hide();
        });
    }

    //  Rechte Kante, an der das Popup im sichtbaren Zustand sitzt; scale = UI-Maßstab
    place (right: number, top: number, scale: number)
    {
        this.shownX = right - WIDTH * scale;
        this.hiddenX = right + 20;
        this.container.setY(top).setScale(scale);

        if (!this.hideTimer)
        {
            this.container.setX(this.hiddenX);
        }
    }

    show (order: Order)
    {
        const items = order.items.map((i) => `${i.count}× ${food(i.type).icon} ${food(i.type).label}`).join(', ');
        const face = `face_${order.boss.id}`;
        this.face.setVisible(hasFrame(this.scene, face));

        if (this.face.visible)
        {
            this.face.setFrame(face);
        }

        this.body.setText(`${order.boss.name}: „${order.line}“\n${items} · ${order.timeLimitSec} Sekunden`);
        this.bg.height = this.body.y + this.body.height + 10;

        this.hideTimer?.remove();
        this.scene.tweens.killTweensOf(this.container);
        this.container.setVisible(true).setX(this.hiddenX);
        this.scene.tweens.add({ targets: this.container, x: this.shownX, duration: 250, ease: 'Back.Out' });
        this.hideTimer = this.scene.time.delayedCall(SHOW_MS, () => this.hide());
    }

    hide ()
    {
        this.hideTimer?.remove();
        this.hideTimer = undefined;
        this.scene.tweens.add({
            targets: this.container, x: this.hiddenX, duration: 200, ease: 'Quad.In',
            onComplete: () => this.container.setVisible(false)
        });
    }
}
