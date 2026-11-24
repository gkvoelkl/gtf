import { uiText } from './style';

//  Fahndungssterne oben rechts (§8). Blinken, solange die Polizei einen nicht sieht und die Fahndung
//  gleich sinkt; darunter ein roter Balken, wenn ein Streifenwagen einen gerade festhält.
export class WantedStars
{
    readonly container: Phaser.GameObjects.Container;

    private stars: Phaser.GameObjects.Text[] = [];
    private catchBg: Phaser.GameObjects.Rectangle;
    private catchBar: Phaser.GameObjects.Rectangle;
    private catchLabel: Phaser.GameObjects.Text;

    constructor (scene: Phaser.Scene, max: number)
    {
        const items: Phaser.GameObjects.GameObject[] = [];

        for (let i = 0; i < max; i++)
        {
            const star = scene.add.text(-(max - 1 - i) * 24, 0, '★', {
                ...uiText(24, '#ffd400', true), stroke: '#000000', strokeThickness: 4
            }).setOrigin(1, 0);
            this.stars.push(star);
            items.push(star);
        }

        this.catchBg = scene.add.rectangle(0, 34, 72, 8, 0x000000, 0.6).setOrigin(1, 0);
        this.catchBar = scene.add.rectangle(-71, 35, 0, 6, 0xff3030).setOrigin(0, 0);
        this.catchLabel = scene.add.text(-76, 32, '🚔', uiText(12)).setOrigin(1, 0);
        items.push(this.catchBg, this.catchBar, this.catchLabel);

        this.container = scene.add.container(0, 0, items).setDepth(55);
    }

    update (stars: number, fading: number, catchProgress: number, time: number)
    {
        const blink = fading >= 1 ? 0.35 + 0.65 * Math.abs(Math.sin(time / 220)) : 1;

        this.stars.forEach((star, i) => {
            const on = i < stars;
            star.setColor(on ? '#ffd400' : '#555555').setAlpha(on ? blink : 0.5);
        });

        const catching = catchProgress > 0;
        this.catchBg.setVisible(catching);
        this.catchBar.setVisible(catching).setSize(70 * Math.min(1, catchProgress), 6);
        this.catchLabel.setVisible(catching);
    }
}
