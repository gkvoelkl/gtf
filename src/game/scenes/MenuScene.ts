import { Scene } from 'phaser';
import { CREDITS } from '../credits';
import { getHighscore, getSettings, updateSettings } from '../settings';
import { UI_FONT, UI_PINK, uiText } from '../ui/style';

//  Startmenü: Spielen, Optionen (Steuerung, Hilfen), Rekord, Credits.
export class MenuScene extends Scene
{
    private items: Phaser.GameObjects.GameObject[] = [];
    private showCredits = false;

    constructor ()
    {
        super('MenuScene');
    }

    create ()
    {
        this.showCredits = false;
        this.build();
        this.scale.on('resize', this.build, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.build, this));
        this.input.keyboard?.on('keydown-ENTER', () => this.play());
        this.input.keyboard?.on('keydown-SPACE', () => this.play());
    }

    private play ()
    {
        this.scene.start('GameScene');
    }

    //  Alles neu aufbauen (bei Größenänderung oder Umschalten einer Option)
    private build ()
    {
        this.items.forEach((i) => i.destroy());
        this.items = [];

        const { width, height } = this.scale;
        const s = Math.min(1.4, Math.max(0.8, Math.min(width, height) / 480));
        const cx = width / 2;
        let y = Math.max(24, height * 0.08);
        const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
            this.items.push(o);

            return o;
        };

        add(this.add.rectangle(0, 0, width, height, 0x0f0f14).setOrigin(0));
        add(this.add.text(cx, y, 'GTF', {
            fontFamily: 'Arial Black, ' + UI_FONT, fontSize: `${Math.round(64 * s)}px`, color: UI_PINK,
            stroke: '#000000', strokeThickness: 6, resolution: 2
        }).setOrigin(0.5, 0));
        y += 74 * s;
        add(this.add.text(cx, y, 'Get the Food! Regensburg Edition', uiText(18 * s, '#ffffff', true)).setOrigin(0.5, 0));
        y += 30 * s;
        add(this.add.text(cx, y, 'Rico & Rosa liefern für die Unterwelt – geraubt, nicht bezahlt.', {
            ...uiText(13 * s, '#bbbbbb'), align: 'center', wordWrap: { width: width - 32 }
        }).setOrigin(0.5, 0));
        y += 44 * s;

        if (this.showCredits)
        {
            add(this.add.text(cx, y, CREDITS.join('\n'), {
                ...uiText(12 * s, '#dddddd'), align: 'center', wordWrap: { width: Math.min(560, width - 32) }, lineSpacing: 4
            }).setOrigin(0.5, 0));
            add(this.button(cx, height - 70 * s, 'Zurück', s, () => { this.showCredits = false; this.build(); }));

            return;
        }

        const settings = getSettings();
        add(this.button(cx, y, '▶  Spielen', s, () => this.play(), true));
        y += 66 * s;

        const controls = settings.controls === 'screen'
            ? 'Steuerung: Bildschirm-Richtung'
            : 'Steuerung: Klassisch (Gas + Lenken)';
        add(this.button(cx, y, controls, s, () => {
            updateSettings({ controls: settings.controls === 'screen' ? 'classic' : 'screen' });
            this.build();
        }));
        y += 34 * s;
        add(this.add.text(cx, y, settings.controls === 'screen'
            ? 'Joystick/Pfeile zeigen, wohin es geht – das Auto lenkt selbst.'
            : '↑ Gas · ↓ Bremse/Rückwärts · ←/→ lenken (wie im Auto)', {
            ...uiText(11 * s, '#999999'), align: 'center', wordWrap: { width: width - 32 }
        }).setOrigin(0.5, 0));
        y += 30 * s;

        add(this.button(cx, y, `Navi & Hinweise: ${settings.helpers ? 'an' : 'aus'}`, s, () => {
            updateSettings({ helpers: !settings.helpers });
            this.build();
        }));
        y += 44 * s;

        add(this.button(cx, y, `Minimap: ${settings.minimap ? 'an' : 'aus'}`, s, () => {
            updateSettings({ minimap: !settings.minimap });
            this.build();
        }));
        y += 54 * s;

        const best = getHighscore();
        add(this.add.text(cx, y, best.money > 0
            ? `🏆 Rekord: ${best.money} € · ${best.deliveries} Lieferungen`
            : '🏆 Noch kein Rekord', uiText(15 * s, '#ffd400', true)).setOrigin(0.5, 0));
        y += 40 * s;

        add(this.button(cx, y, 'Credits', s, () => { this.showCredits = true; this.build(); }));

        add(this.add.text(cx, height - 12, 'Tastatur: Pfeile/WASD · Leertaste Ketchup · Shift Drift · H Hupe · N Navi', {
            ...uiText(10 * s, '#777777'), align: 'center', wordWrap: { width: width - 24 }
        }).setOrigin(0.5, 1));
    }

    private button (x: number, y: number, label: string, s: number, onClick: () => void, primary = false)
    {
        const text = this.add.text(x, y, label, {
            ...uiText((primary ? 22 : 15) * s, '#ffffff', true),
            backgroundColor: primary ? UI_PINK : '#2a2a38',
            padding: { x: 18 * s, y: (primary ? 12 : 8) * s }
        }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
        text.on('pointerup', onClick);

        return text;
    }
}
