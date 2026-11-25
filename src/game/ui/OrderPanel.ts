import { food } from '../data/gameData';
import { ATLAS, hasFrame } from '../gfx/sprites';
import type { Inventory } from '../systems/Inventory';
import type { Order } from '../systems/OrderSystem';
import { formatTime, UI_PANEL, uiText } from './style';

const WIDTH = 230;
const HEIGHT = 62;
const HURRY_SEC = 15;

//  Aktive Bestellung oben in der Mitte: Boss-Porträt, Essen mit Häkchen, Countdown und – sobald Beute
//  im Kofferraum ist – ein Wärmebalken (kalt = weniger Geld, bei Mama Taco gar keins).
export class OrderPanel
{
    readonly container: Phaser.GameObjects.Container;

    private portrait: Phaser.GameObjects.Arc;
    private initials: Phaser.GameObjects.Text;
    private face: Phaser.GameObjects.Image;
    private name: Phaser.GameObjects.Text;
    private items: Phaser.GameObjects.Text;
    private timer: Phaser.GameObjects.Text;
    private heatBg: Phaser.GameObjects.Rectangle;
    private heatBar: Phaser.GameObjects.Rectangle;
    private heatText: Phaser.GameObjects.Text;

    constructor (scene: Phaser.Scene)
    {
        const bg = scene.add.rectangle(0, 0, WIDTH, HEIGHT, UI_PANEL, 0.82).setOrigin(0.5, 0).setStrokeStyle(1, 0xffffff, 0.25);
        this.portrait = scene.add.circle(-WIDTH / 2 + 27, HEIGHT / 2, 19, 0x888888).setStrokeStyle(2, 0xffffff);
        this.initials = scene.add.text(-WIDTH / 2 + 27, HEIGHT / 2, '', uiText(14, '#ffffff', true)).setOrigin(0.5);
        //  Boss-Porträt (Pixel-Art aus dem Atlas); Initialen nur, falls ein Porträt fehlt
        this.face = scene.add.image(-WIDTH / 2 + 27, HEIGHT / 2, ATLAS, 'face_rico').setScale(38 / 32).setVisible(false);
        this.name = scene.add.text(-WIDTH / 2 + 54, 7, '', uiText(13, '#ffffff', true));
        this.items = scene.add.text(-WIDTH / 2 + 54, 27, '', uiText(15));
        this.timer = scene.add.text(WIDTH / 2 - 10, HEIGHT / 2, '', uiText(22, '#ffffff', true)).setOrigin(1, 0.5);

        this.heatBg = scene.add.rectangle(-WIDTH / 2 + 54, 52, 110, 6, 0x000000, 0.6).setOrigin(0, 0.5);
        this.heatBar = scene.add.rectangle(-WIDTH / 2 + 55, 52, 0, 4, 0xff8a1a).setOrigin(0, 0.5);
        this.heatText = scene.add.text(-WIDTH / 2 + 170, 52, '', uiText(10)).setOrigin(0, 0.5);

        this.container = scene.add.container(0, 0, [
            bg, this.portrait, this.initials, this.face, this.name, this.items, this.timer, this.heatBg, this.heatBar, this.heatText
        ]).setDepth(50).setVisible(false);
    }

    get height (): number
    {
        return HEIGHT;
    }

    update (order: Order | null, inventory: Inventory, coldThreshold: number)
    {
        this.container.setVisible(!!order);

        if (!order)
        {
            return;
        }

        this.portrait.setFillStyle(parseInt(order.boss.color.slice(1), 16));
        const face = `face_${order.boss.id}`;
        const hasFace = hasFrame(this.face.scene, face);
        this.face.setVisible(hasFace);

        if (hasFace)
        {
            this.face.setFrame(face);
        }

        this.initials.setText(hasFace ? '' : order.boss.initials);
        this.name.setText(order.boss.name);
        this.items.setText(order.items.map((i) => {
            const have = Math.min(i.count, inventory.count(i.type));

            return `${food(i.type).icon} ${have}/${i.count}${have >= i.count ? ' ✓' : ''}`;
        }).join('   '));

        //  Wärme der passenden Beute im Kofferraum (Durchschnitt), nur wenn schon etwas da ist
        const portions = inventory.portions.filter((p) => order.items.some((i) => i.type === p.type));
        const heat = portions.length ? portions.reduce((sum, p) => sum + p.heat, 0) / portions.length : -1;
        const showHeat = heat >= 0;
        const cold = heat < coldThreshold;
        this.heatBg.setVisible(showHeat);
        this.heatBar.setVisible(showHeat).setSize(108 * Math.max(0, heat) / 100, 4)
            .setFillStyle(cold ? 0x5dade2 : heat < coldThreshold + 20 ? 0xffd400 : 0xff8a1a);
        this.heatText.setVisible(showHeat).setText(cold ? '❄️ kalt' : `🔥 ${Math.round(heat)} %`);

        const hurry = order.remainingSec <= HURRY_SEC;
        this.timer.setText(formatTime(order.remainingSec)).setColor(hurry ? '#ff4d4d' : '#ffffff');
    }
}
