import type { NavInstruction, NavTarget, Turn } from '../nav/Navigator';
import { UI_PANEL, UI_PINK, uiText } from './style';

const WIDTH = 250;
const HEIGHT = 76;
const NOW_METERS = 25;
const LINE2_MAX = 145;   // Platz zwischen Pfeil-Kasten und „Ziel ▾“      // darunter: „Jetzt …“ statt „In … m“

const TURNS: Record<Turn, { glyph: string; text: string }> = {
    'straight': { glyph: '↑', text: 'Geradeaus' },
    'slight-left': { glyph: '↖', text: 'leicht links halten' },
    'slight-right': { glyph: '↗', text: 'leicht rechts halten' },
    'left': { glyph: '←', text: 'links abbiegen' },
    'right': { glyph: '→', text: 'rechts abbiegen' },
    'sharp-left': { glyph: '↙', text: 'scharf links abbiegen' },
    'sharp-right': { glyph: '↘', text: 'scharf rechts abbiegen' },
    'uturn': { glyph: '↶', text: 'Bitte wenden' },
    'arrive': { glyph: '◎', text: 'Ziel erreicht – anhalten!' }
};

//  Navi-Anzeige: nächstes Manöver (Pfeil + „In 120 m rechts abbiegen“) und Ziel mit Restweg.
//  Antippen (oder Taste N) öffnet die Zielauswahl.
export class NaviPanel
{
    readonly container: Phaser.GameObjects.Container;

    private glyph: Phaser.GameObjects.Text;
    private line1: Phaser.GameObjects.Text;
    private line2: Phaser.GameObjects.Text;
    private street: Phaser.GameObjects.Text;

    constructor (scene: Phaser.Scene, onOpen: () => void)
    {
        const bg = scene.add.rectangle(0, 0, WIDTH, HEIGHT, UI_PANEL, 0.85).setOrigin(0.5, 0).setStrokeStyle(2, 0x3fa9ff, 0.9);
        const box = scene.add.rectangle(-WIDTH / 2 + 27, HEIGHT / 2, 44, 44, 0x3fa9ff);
        this.glyph = scene.add.text(-WIDTH / 2 + 27, HEIGHT / 2, '', uiText(32, '#ffffff', true)).setOrigin(0.5);
        this.line1 = scene.add.text(-WIDTH / 2 + 56, 9, '', uiText(15, '#ffffff', true));
        this.street = scene.add.text(-WIDTH / 2 + 56, 31, '', uiText(13, '#ffe066', true));
        this.line2 = scene.add.text(-WIDTH / 2 + 56, 53, '', uiText(12, '#bfe3ff'));
        const change = scene.add.text(WIDTH / 2 - 8, 53, 'Ziel ▾', uiText(12, UI_PINK, true)).setOrigin(1, 0);

        this.container = scene.add.container(0, 0, [bg, box, this.glyph, this.line1, this.street, this.line2, change])
            .setDepth(50).setVisible(false);

        bg.setInteractive({ useHandCursor: true })
            .on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation())
            .on('pointerup', onOpen);
    }

    get height (): number
    {
        return HEIGHT;
    }

    update (target: NavTarget | null, instruction: NavInstruction | null, manual: boolean)
    {
        this.container.setVisible(!!target && !!instruction);

        if (!target || !instruction)
        {
            return;
        }

        const turn = TURNS[instruction.turn];
        this.glyph.setText(turn.glyph);

        const m = Math.round(instruction.meters / 10) * 10;

        if (instruction.turn === 'arrive' || instruction.turn === 'uturn')
        {
            this.line1.setText(turn.text);
        }
        else if (instruction.turn === 'straight')
        {
            this.line1.setText(`Geradeaus · ${m} m`);
        }
        else
        {
            this.line1.setText(instruction.meters < NOW_METERS ? `Jetzt ${turn.text}` : `In ${m} m ${turn.text}`);
        }

        //  Straße: nach dem Abbiegen „→ Goliathstraße“, geradeaus „auf der Keplerstraße“
        const turning = instruction.turn !== 'straight' && instruction.turn !== 'arrive' && instruction.turn !== 'uturn';
        this.street.setText(instruction.street
            ? (turning ? `→ ${instruction.street}` : `auf: ${instruction.street}`)
            : '');

        const rest = Math.round(instruction.remainingMeters / 10) * 10;
        //  📌 = selbst gewähltes Ziel (statt automatisch aus der Bestellung)
        //  Zielzeile kürzen, damit sie nicht in „Ziel ▾“ läuft
        let name = target.name;
        const text = () => `${manual ? '📌 ' : ''}${target.icon} ${name} · ${rest} m`;
        this.line2.setText(text());

        while (this.line2.width > LINE2_MAX && name.length > 4)
        {
            name = name.slice(0, -2).trimEnd() + '…';
            name = name.replace(/…+$/, '…');
            this.line2.setText(text());
        }
    }
}
