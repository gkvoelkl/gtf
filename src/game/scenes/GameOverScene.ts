import { Scene } from 'phaser';
import type { RunState } from '../systems/RunState';
import { UI_PINK, uiText } from '../ui/style';

//  Game Over nach dem dritten Strike: Bilanz der Runde und „Nochmal“.
export class GameOverScene extends Scene
{
    constructor ()
    {
        super('GameOverScene');
    }

    create (data: { state: RunState })
    {
        const { width, height } = this.scale;
        const s = data.state;

        this.add.rectangle(0, 0, width, height, 0x000000, 0.72).setOrigin(0).setInteractive();

        this.add.text(width / 2, height * 0.28, 'GAME OVER', uiText(40, UI_PINK, true)).setOrigin(0.5);
        this.add.text(width / 2, height * 0.28 + 44, 'Drei Bosse sind sauer. Rico & Rosa tauchen erst mal unter.',
            { ...uiText(15), align: 'center', wordWrap: { width: width - 40 } }).setOrigin(0.5, 0);

        this.add.text(width / 2, height * 0.5,
            `💰 ${s.money} €\n📦 ${s.deliveries} Lieferungen\n⭐ Respekt ${s.respect}`,
            { ...uiText(20, '#ffffff', true), align: 'center', lineSpacing: 6 }).setOrigin(0.5, 0);

        const again = this.add.text(width / 2, height * 0.78, 'Nochmal', {
            ...uiText(22, '#ffffff', true), backgroundColor: UI_PINK, padding: { x: 22, y: 12 }
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });

        const restart = () => {
            this.scene.stop('UIScene');
            this.scene.start('GameScene');
        };

        again.on('pointerup', restart);
        this.input.keyboard?.once('keydown-ENTER', restart);
        this.input.keyboard?.once('keydown-SPACE', restart);
    }
}
