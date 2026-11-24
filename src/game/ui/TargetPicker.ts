import type { NavTarget } from '../nav/Navigator';
import { UI_PANEL, UI_PINK, uiText } from './style';

export interface PickerEntry
{
    target: NavTarget;
    meters: number;
    relevant: boolean;  // gehört zur aktiven Bestellung
}

const ROW = 38;
const WIDTH = 300;

//  Navi-Zielauswahl: „Automatisch“ (folgt der Bestellung) oder ein Lokal/Versteck. Das Spiel pausiert,
//  solange die Liste offen ist. Tasten: 0 = automatisch, 1–9 = Eintrag, Esc/N = schließen.
export class TargetPicker
{
    private container?: Phaser.GameObjects.Container;
    private keyHandler?: (e: KeyboardEvent) => void;

    constructor (private scene: Phaser.Scene, private onPick: (target: NavTarget | null) => void, private onClose: () => void)
    {
    }

    get isOpen (): boolean
    {
        return !!this.container;
    }

    //  scale = UI-Maßstab (balance.ui.scale, auf schmalen Bildschirmen begrenzt)
    open (entries: PickerEntry[], current: NavTarget | null, scale: number)
    {
        this.close(false);

        const s = scale;
        const row = ROW * s;
        const head = 48 * s;
        const { width, height } = this.scale;
        const w = Math.min(WIDTH * s, width - 24);
        const rows = [{ label: '🧭 Automatisch (Bestellung)', pick: null as NavTarget | null, active: !current }]
            .concat(entries.map((e) => ({
                label: `${e.relevant ? '★ ' : ''}${e.target.icon} ${e.target.name} · ${Math.round(e.meters / 10) * 10} m`,
                pick: e.target,
                active: current?.id === e.target.id
            })));
        const panelH = head + rows.length * row + 16 * s;
        const top = Math.max(12, (height - panelH) / 2);

        const dim = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.55).setOrigin(0).setInteractive();
        dim.on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
        dim.on('pointerup', () => this.close());

        const bg = this.scene.add.rectangle(width / 2, top, w, panelH, UI_PANEL, 0.96).setOrigin(0.5, 0)
            .setStrokeStyle(2, 0x3fa9ff).setInteractive();
        bg.on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
        const title = this.scene.add.text(width / 2 - w / 2 + 14 * s, top + 14 * s, 'Navi – Ziel wählen', uiText(16 * s, '#ffffff', true));
        const close = this.scene.add.text(width / 2 + w / 2 - 14 * s, top + 10 * s, '✕', uiText(22 * s, '#ffffff', true))
            .setOrigin(1, 0).setInteractive({ useHandCursor: true });
        close.on('pointerup', () => this.close());

        const items: Phaser.GameObjects.GameObject[] = [dim, bg, title, close];

        rows.forEach((entry, i) => {
            const y = top + head + i * row;
            const hit = this.scene.add.rectangle(width / 2, y, w - 16 * s, row - 4 * s,
                entry.active ? 0x3fa9ff : 0xffffff, entry.active ? 0.35 : 0.06)
                .setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
            const label = this.scene.add.text(width / 2 - w / 2 + 18 * s, y + (row - 4 * s) / 2,
                `${i < 10 ? i + '  ' : ''}${entry.label}`, uiText(14 * s, entry.active ? '#ffffff' : '#e8e8e8', entry.active))
                .setOrigin(0, 0.5);
            label.setWordWrapWidth(w - 40 * s).setMaxLines(1);
            hit.on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
            hit.on('pointerup', () => this.choose(entry.pick));
            items.push(hit, label);
        });

        const hint = this.scene.add.text(width / 2, top + panelH - 4 * s, '★ = für die aktuelle Bestellung',
            uiText(10 * s, UI_PINK)).setOrigin(0.5, 1);
        items.push(hint);

        this.container = this.scene.add.container(0, 0, items).setDepth(200);

        this.keyHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape' || e.key === 'n' || e.key === 'N')
            {
                this.close();
            }
            else if (/^[0-9]$/.test(e.key) && Number(e.key) < rows.length)
            {
                this.choose(rows[Number(e.key)].pick);
            }
        };
        window.addEventListener('keydown', this.keyHandler);
    }

    close (notify = true)
    {
        if (!this.container)
        {
            return;
        }

        this.container.destroy();
        this.container = undefined;

        if (this.keyHandler)
        {
            window.removeEventListener('keydown', this.keyHandler);
            this.keyHandler = undefined;
        }

        if (notify)
        {
            this.onClose();
        }
    }

    private choose (target: NavTarget | null)
    {
        this.onPick(target);
        this.close();
    }

    private get scale ()
    {
        return this.scene.scale;
    }
}
