import { food } from '../data/gameData';
import type { Inventory } from '../systems/Inventory';
import type { Order } from '../systems/OrderSystem';
import { formatTime, UI_PANEL, uiText } from './style';

const WIDTH = 230;
const HEIGHT = 54;
const HURRY_SEC = 15;

//  Aktive Bestellung oben in der Mitte: Boss-Porträt, Essen mit Häkchen, Countdown.
export class OrderPanel
{
    readonly container: Phaser.GameObjects.Container;

    private portrait: Phaser.GameObjects.Arc;
    private initials: Phaser.GameObjects.Text;
    private name: Phaser.GameObjects.Text;
    private items: Phaser.GameObjects.Text;
    private timer: Phaser.GameObjects.Text;

    constructor (scene: Phaser.Scene)
    {
        const bg = scene.add.rectangle(0, 0, WIDTH, HEIGHT, UI_PANEL, 0.82).setOrigin(0.5, 0).setStrokeStyle(1, 0xffffff, 0.25);
        this.portrait = scene.add.circle(-WIDTH / 2 + 27, HEIGHT / 2, 19, 0x888888).setStrokeStyle(2, 0xffffff);
        this.initials = scene.add.text(-WIDTH / 2 + 27, HEIGHT / 2, '', uiText(14, '#ffffff', true)).setOrigin(0.5);
        this.name = scene.add.text(-WIDTH / 2 + 54, 7, '', uiText(13, '#ffffff', true));
        this.items = scene.add.text(-WIDTH / 2 + 54, 27, '', uiText(15));
        this.timer = scene.add.text(WIDTH / 2 - 10, HEIGHT / 2, '', uiText(22, '#ffffff', true)).setOrigin(1, 0.5);

        this.container = scene.add.container(0, 0, [bg, this.portrait, this.initials, this.name, this.items, this.timer])
            .setDepth(50).setVisible(false);
    }

    get height (): number
    {
        return HEIGHT;
    }

    update (order: Order | null, inventory: Inventory)
    {
        this.container.setVisible(!!order);

        if (!order)
        {
            return;
        }

        this.portrait.setFillStyle(parseInt(order.boss.color.slice(1), 16));
        this.initials.setText(order.boss.initials);
        this.name.setText(order.boss.name);
        this.items.setText(order.items.map((i) => {
            const have = Math.min(i.count, inventory.count(i.type));

            return `${food(i.type).icon} ${have}/${i.count}${have >= i.count ? ' ✓' : ''}`;
        }).join('   '));

        const hurry = order.remainingSec <= HURRY_SEC;
        this.timer.setText(formatTime(order.remainingSec)).setColor(hurry ? '#ff4d4d' : '#ffffff');
    }
}
