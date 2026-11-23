import { Scene } from 'phaser';
import balance from '../../data/balance.json';
import { VirtualJoystick } from '../input/VirtualJoystick';

const ATTRIBUTION = 'Geobasisdaten: Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0 (Daten verändert)';

//  HUD-Overlay über der GameScene (zoomt nicht mit). Meilenstein 1: Touch-Joystick, FPS, Quellenhinweis.
//  Geld, Strikes, Bestellungen und Fahndung folgen in Meilenstein 2/3.
export class UIScene extends Scene
{
    joystick: VirtualJoystick;

    private fps: Phaser.GameObjects.Text;
    private credits: Phaser.GameObjects.Text;

    constructor ()
    {
        super('UIScene');
    }

    create ()
    {
        this.joystick = new VirtualJoystick(this, { radius: balance.touch.joystickRadius, deadZone: balance.touch.deadZone });

        const resolution = Math.min(window.devicePixelRatio || 1, 3);
        this.fps = this.add.text(0, 0, '', {
            fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '12px', color: '#ffffff',
            backgroundColor: 'rgba(15,15,20,0.6)', padding: { x: 5, y: 2 }, resolution
        }).setOrigin(1, 0);
        this.credits = this.add.text(0, 0, ATTRIBUTION, {
            fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '9px', color: '#ffffff',
            backgroundColor: 'rgba(15,15,20,0.5)', padding: { x: 4, y: 2 }, resolution
        }).setAlpha(0.8);

        this.scale.on('resize', this.layout, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
        this.layout();
    }

    update ()
    {
        this.fps.setText(`${Math.round(this.game.loop.actualFps)} FPS`);
    }

    private layout ()
    {
        const { width, height } = this.scale;
        const margin = 8;

        this.fps.setPosition(width - margin, margin);
        this.credits.setWordWrapWidth(width - margin * 2);
        this.credits.setPosition(margin, height - this.credits.height - margin);
    }
}
