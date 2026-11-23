import { Math as PMath } from 'phaser';

export interface JoystickConfig
{
    radius: number;
    deadZone: number;   // Anteil des Radius ohne Wirkung
}

//  Schwebender Touch-Joystick: erscheint dort, wo der Daumen in der linken Bildschirmhälfte aufsetzt.
//  Liefert Richtung (Radiant, 0 = Osten) und Auslenkung 0…1. Lebt in der UIScene (zoomt nicht mit).
export class VirtualJoystick
{
    active = false;
    angle = 0;
    magnitude = 0;

    private pointerId = -1;
    private knob = 0;
    private baseX = 0;
    private baseY = 0;
    private gfx: Phaser.GameObjects.Graphics;
    private showHint: boolean;

    constructor (private scene: Phaser.Scene, private config: JoystickConfig)
    {
        this.gfx = scene.add.graphics().setDepth(100);
        this.showHint = scene.sys.game.device.input.touch;

        scene.input.on('pointerdown', this.onDown, this);
        scene.input.on('pointermove', this.onMove, this);
        scene.input.on('pointerup', this.onUp, this);
        scene.input.on('pointerupoutside', this.onUp, this);

        scene.scale.on('resize', this.draw, this);
        scene.events.once('shutdown', () => scene.scale.off('resize', this.draw, this));

        this.draw();
    }

    //  Linke Hälfte steuert; die rechte bleibt für Aktions-Buttons (Meilenstein 3) frei.
    private onDown (p: Phaser.Input.Pointer)
    {
        if (this.pointerId !== -1 || p.x > this.scene.scale.width * 0.5)
        {
            return;
        }

        this.pointerId = p.id;
        this.baseX = p.x;
        this.baseY = p.y;
        this.update(p);
    }

    private onMove (p: Phaser.Input.Pointer)
    {
        if (p.id === this.pointerId)
        {
            this.update(p);
        }
    }

    private onUp (p: Phaser.Input.Pointer)
    {
        if (p.id !== this.pointerId)
        {
            return;
        }

        this.pointerId = -1;
        this.active = false;
        this.magnitude = 0;
        this.draw();
    }

    private update (p: Phaser.Input.Pointer)
    {
        const { radius, deadZone } = this.config;
        const dx = p.x - this.baseX;
        const dy = p.y - this.baseY;
        const dist = Math.hypot(dx, dy);

        this.active = true;
        this.knob = Math.min(dist, radius);
        this.angle = Math.atan2(dy, dx);
        this.magnitude = PMath.Clamp((dist / radius - deadZone) / (1 - deadZone), 0, 1);
        this.draw();
    }

    private draw ()
    {
        const { radius } = this.config;
        const g = this.gfx.clear();

        if (!this.active)
        {
            if (this.showHint)
            {
                //  Ruhelage unten links als Hinweis, wo gesteuert wird
                const x = radius + 24;
                const y = this.scene.scale.height - radius - 48;
                g.lineStyle(2, 0xffffff, 0.25).strokeCircle(x, y, radius);
                g.fillStyle(0xffffff, 0.15).fillCircle(x, y, radius * 0.4);
            }

            return;
        }

        g.fillStyle(0x0f0f14, 0.3).fillCircle(this.baseX, this.baseY, radius);
        g.lineStyle(2, 0xffffff, 0.6).strokeCircle(this.baseX, this.baseY, radius);
        g.fillStyle(0xff3ea5, 0.85).fillCircle(
            this.baseX + Math.cos(this.angle) * this.knob,
            this.baseY + Math.sin(this.angle) * this.knob,
            radius * 0.4
        );
    }
}
