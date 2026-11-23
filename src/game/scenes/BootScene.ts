import { Scene } from 'phaser';

export class BootScene extends Scene
{
    constructor ()
    {
        super('BootScene');
    }

    preload ()
    {
        const { width, height } = this.scale;
        const barWidth = Math.min(320, width * 0.7);

        this.add.text(width / 2, height / 2 - 40, 'GTF', {
            fontFamily: 'Arial Black, Arial', fontSize: '40px', color: '#ff3ea5'
        }).setOrigin(0.5);

        this.add.rectangle(width / 2, height / 2, barWidth, 14).setStrokeStyle(1, 0xffffff);
        const bar = this.add.rectangle(width / 2 - barWidth / 2 + 2, height / 2, 4, 10, 0xffffff).setOrigin(0, 0.5);

        this.load.on('progress', (progress: number) => {
            bar.width = 4 + (barWidth - 8) * progress;
        });

        this.load.setPath('maps');
        this.load.tilemapTiledJSON('altstadt', 'altstadt.json');
        this.load.image('tiles-altstadt', 'tiles-altstadt.png');
        this.load.image('luftbild', 'altstadt-luftbild.jpg');
        this.load.image('uebersicht', 'altstadt-uebersicht.jpg');
    }

    create ()
    {
        this.scene.start('MapViewerScene');
    }
}
