import { uiText } from './style';

//  Zustand der Aktions-Knöpfe, von DriveInput gelesen. Ketchup/Hupe zählen Antipper,
//  Drift gilt, solange der Knopf gehalten wird.
export interface ActionState
{
    drift: boolean;
    ketchup: number;
    horn: number;
}

const RADIUS = 30;
const GAP = 14;

interface Button
{
    circle: Phaser.GameObjects.Arc;
    icon: Phaser.GameObjects.Text;
    badge?: Phaser.GameObjects.Text;
}

//  Touch-Knöpfe rechts (§8): 🍅 Ketchup · 💨 Drift (halten) · 📯 Hupe. Nur auf Touch-Geräten sichtbar;
//  die Tastatur (Leertaste, Shift, H) geht über DriveInput.
export class ActionButtons
{
    readonly state: ActionState = { drift: false, ketchup: 0, horn: 0 };

    private buttons: Record<'ketchup' | 'drift' | 'horn', Button>;
    private driftPointer = -1;
    private visible: boolean;

    constructor (private scene: Phaser.Scene)
    {
        this.visible = scene.sys.game.device.input.touch;
        this.buttons = {
            ketchup: this.make('🍅', 0xd01818, true),
            drift: this.make('💨', 0x3fa9ff),
            horn: this.make('📯', 0xffb000)
        };

        this.buttons.ketchup.circle.on('pointerdown', this.swallow(() => { this.state.ketchup++; }));
        this.buttons.horn.circle.on('pointerdown', this.swallow(() => { this.state.horn++; }));
        this.buttons.drift.circle.on('pointerdown', this.swallow((p) => {
            this.driftPointer = p.id;
            this.state.drift = true;
        }));

        const release = (p: Phaser.Input.Pointer) => {
            if (p.id === this.driftPointer)
            {
                this.driftPointer = -1;
                this.state.drift = false;
            }
        };
        scene.input.on('pointerup', release);
        scene.input.on('pointerupoutside', release);
    }

    //  scale = UI-Maßstab; Knöpfe unten rechts, Daumen-erreichbar
    layout (width: number, height: number, scale: number, bottom: number)
    {
        const r = RADIUS * scale;
        const gap = GAP * scale;
        const right = width - r - gap;
        const y = height - bottom - r - gap;
        const place = (b: Button, x: number, yy: number) => {
            b.circle.setPosition(x, yy).setRadius(r);
            b.icon.setPosition(x, yy).setScale(scale);
            b.badge?.setPosition(x + r * 0.7, yy - r * 0.7).setScale(scale);
        };

        //  Bogen: Drift (am Daumen), darüber Ketchup, links daneben Hupe
        place(this.buttons.drift, right, y);
        place(this.buttons.ketchup, right - r * 0.3, y - 2 * r - gap);
        place(this.buttons.horn, right - 2 * r - gap, y + r * 0.2);
    }

    update (ketchupAmmo: number)
    {
        this.buttons.ketchup.badge?.setText(`${ketchupAmmo}`);
        this.buttons.ketchup.circle.setAlpha(ketchupAmmo > 0 ? 1 : 0.45);
        this.buttons.drift.circle.setFillStyle(0x3fa9ff, this.state.drift ? 0.85 : 0.45);
    }

    private make (icon: string, color: number, badge = false): Button
    {
        const circle = this.scene.add.circle(0, 0, RADIUS, color, 0.45).setStrokeStyle(3, 0xffffff, 0.8)
            .setDepth(90).setInteractive().setVisible(this.visible);
        const text = this.scene.add.text(0, 0, icon, uiText(26)).setOrigin(0.5).setDepth(91).setVisible(this.visible);
        const b: Button = { circle, icon: text };

        if (badge)
        {
            b.badge = this.scene.add.text(0, 0, '', {
                ...uiText(13, '#ffffff', true), backgroundColor: '#0f0f14', padding: { x: 4, y: 1 }
            }).setOrigin(0.5).setDepth(92).setVisible(this.visible);
        }

        return b;
    }

    //  Knopfdruck nicht an Joystick/Szene weitergeben
    private swallow (fn: (p: Phaser.Input.Pointer) => void)
    {
        return (p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
            e.stopPropagation();
            fn(p);
        };
    }
}
