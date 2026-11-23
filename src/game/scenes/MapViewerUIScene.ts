import { Scene } from 'phaser';
import type { MapViewerScene } from './MapViewerScene';

const ATTRIBUTION = 'Geobasisdaten: Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0 (Daten verändert)';

//  Bedien-Overlay des Karten-Betrachters (eigene Szene, damit es nicht mitzoomt).
export class MapViewerUIScene extends Scene
{
    private viewer: MapViewerScene;
    private buttons: Phaser.GameObjects.Text[] = [];
    private info: Phaser.GameObjects.Text;
    private credits: Phaser.GameObjects.Text;
    private title: Phaser.GameObjects.Text;

    constructor ()
    {
        super('MapViewerUIScene');
    }

    create ()
    {
        this.viewer = this.scene.get('MapViewerScene') as MapViewerScene;

        this.title = this.add.text(0, 0, 'GTF · Karten-Review Altstadt', this.textStyle(14, true));

        const labels = this.addButton('Labels: an', () => {
            labels.setText(`Labels: ${this.viewer.toggleLabels() ? 'an' : 'aus'}`);
        });
        const markers = this.addButton('Marker: an', () => {
            markers.setText(`Marker: ${this.viewer.toggleMarkers() ? 'an' : 'aus'}`);
        });
        const aerial = this.addButton('Luftbild: aus', () => {
            aerial.setText(this.aerialText(this.viewer.cycleAerial()));
        });
        this.addButton('Gesamt', () => this.viewer.fitToScreen());
        this.addButton('+', () => this.viewer.zoomBy(1.5));
        this.addButton('−', () => this.viewer.zoomBy(1 / 1.5));

        this.info = this.add.text(0, 0, 'Tippen/Klicken zeigt den Tile-Typ · Ziehen = Verschieben · Pinch/Mausrad = Zoom',
            this.textStyle(12, false));
        this.credits = this.add.text(0, 0, ATTRIBUTION, this.textStyle(10, false)).setAlpha(0.85);

        const events = this.viewer.events;
        const onInfo = (text: string) => this.info.setText(text);
        const onLabels = (on: boolean) => labels.setText(`Labels: ${on ? 'an' : 'aus'}`);
        const onMarkers = (on: boolean) => markers.setText(`Marker: ${on ? 'an' : 'aus'}`);
        const onAerial = (alpha: number) => aerial.setText(this.aerialText(alpha));

        events.on('tile-info', onInfo);
        events.on('labels-changed', onLabels);
        events.on('markers-changed', onMarkers);
        events.on('aerial-changed', onAerial);

        this.events.once('shutdown', () => {
            events.off('tile-info', onInfo);
            events.off('labels-changed', onLabels);
            events.off('markers-changed', onMarkers);
            events.off('aerial-changed', onAerial);
            this.scale.off('resize', this.layout, this);
        });

        this.scale.on('resize', this.layout, this);
        this.layout();
    }

    private aerialText (alpha: number): string
    {
        return `Luftbild: ${alpha === 0 ? 'aus' : Math.round(alpha * 100) + ' %'}`;
    }

    private textStyle (size: number, bold: boolean): Phaser.Types.GameObjects.Text.TextStyle
    {
        return {
            fontFamily: 'Arial, Helvetica, sans-serif',
            fontSize: `${size}px`,
            fontStyle: bold ? 'bold' : 'normal',
            color: '#ffffff',
            backgroundColor: 'rgba(15,15,20,0.75)',
            padding: { x: 6, y: 3 },
            resolution: Math.min(window.devicePixelRatio || 1, 3)
        };
    }

    private addButton (label: string, onClick: () => void): Phaser.GameObjects.Text
    {
        const button = this.add.text(0, 0, label, {
            ...this.textStyle(15, true),
            backgroundColor: '#ff3ea5',
            padding: { x: 12, y: 10 }
        }).setInteractive({ useHandCursor: true });

        //  Klicks auf Buttons nicht als Karten-Geste werten
        button.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
            event.stopPropagation();
        });
        button.on('pointerup', onClick);

        this.buttons.push(button);

        return button;
    }

    //  Buttons umbrechen bei schmalen Bildschirmen (Hochformat).
    private layout ()
    {
        const { width, height } = this.scale;
        const margin = 10;
        const gap = 6;

        this.title.setPosition(margin, margin);
        let x = margin;
        let y = this.title.y + this.title.height + gap;

        for (const button of this.buttons)
        {
            if (x + button.width > width - margin && x > margin)
            {
                x = margin;
                y += button.height + gap;
            }

            button.setPosition(x, y);
            x += button.width + gap;
        }

        this.credits.setWordWrapWidth(width - margin * 2);
        this.credits.setPosition(margin, height - this.credits.height - margin);

        this.info.setWordWrapWidth(width - margin * 2);
        this.info.setPosition(margin, this.credits.y - this.info.height - gap);
    }
}
