import { Math as PMath, Scene, WEBGL } from 'phaser';
import { MapLabel, MapMarker, readLabels, readMarkers, TILE_KIND_LABELS } from '../map/tiled';

const MAX_ZOOM = 4;
const STREET_LABEL_MIN_ZOOM = 0.45;
const TAP_TOLERANCE = 8;
//  Unterhalb dieses Zooms zeigt der Viewer das vorgerenderte Übersichtsbild (4 px pro Tile)
//  statt der Tile-Ebenen – die ganze Karte als Tiles zu zeichnen kostet zu viele FPS.
const OVERVIEW_MAX_ZOOM = 0.3;

const LABEL_STYLE: Record<MapLabel['kind'], { size: number; color: string; stroke: string; bold: boolean }> = {
    street: { size: 12, color: '#1a1a1a', stroke: '#ffffff', bold: false },
    plaza: { size: 14, color: '#5a3200', stroke: '#fff3d6', bold: true },
    landmark: { size: 14, color: '#6b4000', stroke: '#fff7c2', bold: true },
    area: { size: 22, color: '#ffffff', stroke: '#0b2a5c', bold: true }
};

const MARKER_COLORS: Record<string, number> = {
    shop: 0xe6208c,
    taco_spawn: 0xff8c00,
    boss: 0x8c28dc,
    carwash: 0x00bedc,
    garage: 0x5a5a5a,
    disguise: 0x00bedc,
    police_station: 0x143cdc,
    spawn_police: 0x143cdc,
    spawn_player: 0x00c83c
};

const AERIAL_STEPS = [0, 0.5, 1];

//  Karten-Betrachter für das Review von Meilenstein 0:
//  Pan per Ziehen/Wischen, Zoom per Pinch/Mausrad, Labels/Marker/Luftbild umschaltbar.
export class MapViewerScene extends Scene
{
    private map: Phaser.Tilemaps.Tilemap;
    private mapWidth = 0;
    private mapHeight = 0;
    private labelObjects: { label: MapLabel; text: Phaser.GameObjects.Text }[] = [];
    private markerObjects: Phaser.GameObjects.Container[] = [];
    private aerial: Phaser.GameObjects.Image;
    private overview: Phaser.GameObjects.Image;
    private tileLayers: (Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer)[] = [];
    private aerialStep = 0;

    private labelsVisible = true;
    private markersVisible = true;

    private pointers = new Map<number, { x: number; y: number; startX: number; startY: number }>();
    private pinchDistance = 0;
    private gestureWasMulti = false;

    constructor ()
    {
        super('MapViewerScene');
    }

    create ()
    {
        //  insertNull: leere Zellen als null statt Tile-Objekt – bei 1048 × 700 Tiles × 4 Ebenen
        //  spart das Millionen Objekte (Speicher auf dem Handy).
        this.map = this.make.tilemap({ key: 'altstadt', insertNull: true });
        const tileset = this.map.addTilesetImage('altstadt', 'tiles-altstadt');

        if (!tileset)
        {
            throw new Error('Tileset "altstadt" fehlt in altstadt.json');
        }

        //  Bewusst TilemapLayer statt TilemapGPULayer: Der GPU-Layer zeigte in Phaser 4.2.1
        //  mit dieser Karte nur Flächen in einer Farbe (Test mit ?gpu möglich).
        const useGpu = this.game.renderer.type === WEBGL && location.search.includes('gpu');

        for (const name of ['water', 'ground', 'buildings', 'bridges'])
        {
            const layer = this.map.createLayer(name, tileset, 0, 0, useGpu);

            if (layer)
            {
                this.tileLayers.push(layer);
            }
        }

        this.mapWidth = this.map.widthInPixels;
        this.mapHeight = this.map.heightInPixels;

        this.overview = this.add.image(0, 0, 'uebersicht')
            .setOrigin(0)
            .setDisplaySize(this.mapWidth, this.mapHeight);

        this.aerial = this.add.image(0, 0, 'luftbild')
            .setOrigin(0)
            .setDisplaySize(this.mapWidth, this.mapHeight)
            .setVisible(false);

        this.createMarkers(readMarkers(this.map));
        this.createLabels(readLabels(this.map));

        this.setupInput();

        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.handleResize, this));

        this.fitToScreen();

        this.scene.launch('MapViewerUIScene');
    }

    // ------------------------------------------------------------ Öffentliche Schalter (UI-Szene)

    toggleLabels (): boolean
    {
        this.labelsVisible = !this.labelsVisible;
        this.updateOverlayScale();

        return this.labelsVisible;
    }

    toggleMarkers (): boolean
    {
        this.markersVisible = !this.markersVisible;
        this.markerObjects.forEach((m) => m.setVisible(this.markersVisible));

        return this.markersVisible;
    }

    cycleAerial (): number
    {
        this.aerialStep = (this.aerialStep + 1) % AERIAL_STEPS.length;
        const alpha = AERIAL_STEPS[this.aerialStep];
        this.aerial.setVisible(alpha > 0).setAlpha(alpha);

        return alpha;
    }

    zoomBy (factor: number)
    {
        const cam = this.cameras.main;
        this.zoomAt(cam.zoom * factor, cam.width / 2, cam.height / 2);
    }

    fitToScreen ()
    {
        const cam = this.cameras.main;
        cam.setZoom(this.minZoom());
        cam.setScroll(this.mapWidth / 2 - cam.width / 2, this.mapHeight / 2 - cam.height / 2);
        this.afterCameraChange();
    }

    // ------------------------------------------------------------ Aufbau

    private createLabels (labels: MapLabel[])
    {
        const resolution = Math.min(window.devicePixelRatio || 1, 3);

        for (const label of labels)
        {
            const style = LABEL_STYLE[label.kind];
            const text = this.add.text(label.x, label.y, label.text, {
                fontFamily: 'Arial, Helvetica, sans-serif',
                fontSize: `${style.size}px`,
                fontStyle: style.bold ? 'bold' : 'normal',
                color: style.color,
                stroke: style.stroke,
                strokeThickness: label.kind === 'area' ? 4 : 3,
                resolution
            });

            text.setOrigin(0.5).setRotation(label.rotation).setDepth(label.kind === 'area' ? 30 : 20);
            this.labelObjects.push({ label, text });
        }
    }

    private createMarkers (markers: MapMarker[])
    {
        const resolution = Math.min(window.devicePixelRatio || 1, 3);

        for (const marker of markers)
        {
            const color = MARKER_COLORS[marker.type] ?? 0xffffff;
            const dot = this.add.circle(0, 0, 7, color).setStrokeStyle(2, 0xffffff);
            const text = this.add.text(10, 0, marker.name, {
                fontFamily: 'Arial, Helvetica, sans-serif',
                fontSize: '13px',
                fontStyle: 'bold',
                color: '#' + color.toString(16).padStart(6, '0'),
                stroke: '#ffffff',
                strokeThickness: 3,
                resolution
            }).setOrigin(0, 0.5);

            const container = this.add.container(marker.x, marker.y, [dot, text]).setDepth(40);
            this.markerObjects.push(container);
        }
    }

    // ------------------------------------------------------------ Eingabe

    private setupInput ()
    {
        this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
            this.pointers.set(p.id, { x: p.x, y: p.y, startX: p.x, startY: p.y });

            if (this.pointers.size >= 2)
            {
                this.gestureWasMulti = true;
                this.pinchDistance = this.currentPinch().distance;
            }
        });

        this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
            const state = this.pointers.get(p.id);

            if (!state || !p.isDown)
            {
                return;
            }

            if (this.pointers.size >= 2)
            {
                const before = this.currentPinch();
                state.x = p.x;
                state.y = p.y;
                const after = this.currentPinch();

                const cam = this.cameras.main;

                if (this.pinchDistance > 0)
                {
                    this.zoomAt(cam.zoom * (after.distance / this.pinchDistance), after.x, after.y);
                }

                this.pinchDistance = after.distance;
                this.panBy(after.x - before.x, after.y - before.y);
            }
            else
            {
                this.panBy(p.x - state.x, p.y - state.y);
                state.x = p.x;
                state.y = p.y;
            }
        });

        const release = (p: Phaser.Input.Pointer) => {
            const state = this.pointers.get(p.id);
            this.pointers.delete(p.id);

            if (state && !this.gestureWasMulti
                && Math.hypot(p.x - state.startX, p.y - state.startY) < TAP_TOLERANCE)
            {
                this.reportTile(p.x, p.y);
            }

            if (this.pointers.size < 2)
            {
                this.pinchDistance = 0;
            }

            if (this.pointers.size === 0)
            {
                this.gestureWasMulti = false;
            }
        };

        this.input.on('pointerup', release);
        this.input.on('pointerupoutside', release);

        this.input.on('wheel', (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
            const cam = this.cameras.main;
            this.zoomAt(cam.zoom * Math.pow(1.0015, -dy), p.x, p.y);
        });

        const keys = this.input.keyboard;

        if (keys)
        {
            keys.on('keydown-L', () => this.events.emit('labels-changed', this.toggleLabels()));
            keys.on('keydown-M', () => this.events.emit('markers-changed', this.toggleMarkers()));
            keys.on('keydown-B', () => this.events.emit('aerial-changed', this.cycleAerial()));
            keys.on('keydown-F', () => this.fitToScreen());
        }
    }

    private currentPinch ()
    {
        const [a, b] = [...this.pointers.values()];

        return {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            distance: Math.hypot(a.x - b.x, a.y - b.y)
        };
    }

    // ------------------------------------------------------------ Kamera

    private minZoom (): number
    {
        const cam = this.cameras.main;

        return Math.min(cam.width / this.mapWidth, cam.height / this.mapHeight);
    }

    private panBy (dx: number, dy: number)
    {
        const cam = this.cameras.main;
        cam.scrollX -= dx / cam.zoom;
        cam.scrollY -= dy / cam.zoom;
        this.afterCameraChange();
    }

    //  Zoomt so, dass der Weltpunkt unter (screenX, screenY) an derselben Stelle bleibt.
    private zoomAt (zoom: number, screenX: number, screenY: number)
    {
        const cam = this.cameras.main;
        const z0 = cam.zoom;
        const z1 = PMath.Clamp(zoom, this.minZoom(), MAX_ZOOM);

        const worldX = cam.scrollX + cam.width / 2 + (screenX - cam.width / 2) / z0;
        const worldY = cam.scrollY + cam.height / 2 + (screenY - cam.height / 2) / z0;

        cam.setZoom(z1);
        cam.scrollX = worldX - cam.width / 2 - (screenX - cam.width / 2) / z1;
        cam.scrollY = worldY - cam.height / 2 - (screenY - cam.height / 2) / z1;
        this.afterCameraChange();
    }

    private afterCameraChange ()
    {
        const cam = this.cameras.main;
        cam.scrollX = this.clampScroll(cam.scrollX, cam.width, this.mapWidth, cam.zoom);
        cam.scrollY = this.clampScroll(cam.scrollY, cam.height, this.mapHeight, cam.zoom);
        this.updateOverlayScale();
    }

    private clampScroll (scroll: number, viewSize: number, mapSize: number, zoom: number): number
    {
        const visible = viewSize / zoom;
        const offset = viewSize / 2 - visible / 2;

        if (visible >= mapSize)
        {
            return mapSize / 2 - viewSize / 2;
        }

        return PMath.Clamp(scroll, -offset, mapSize - visible - offset);
    }

    //  Labels und Marker behalten unabhängig vom Zoom ihre Bildschirmgröße.
    private updateOverlayScale ()
    {
        const zoom = this.cameras.main.zoom;
        const inv = 1 / zoom;

        const useOverview = zoom < OVERVIEW_MAX_ZOOM;
        this.overview.setVisible(useOverview);
        this.tileLayers.forEach((layer) => layer.setVisible(!useOverview));

        for (const { label, text } of this.labelObjects)
        {
            const visible = this.labelsVisible
                && ((label.kind !== 'street' && !label.repeat) || zoom >= STREET_LABEL_MIN_ZOOM);
            text.setVisible(visible).setScale(inv);
        }

        for (const marker of this.markerObjects)
        {
            marker.setScale(inv);
        }

        this.events.emit('zoom-changed', zoom);
    }

    private handleResize (gameSize: Phaser.Structs.Size)
    {
        this.cameras.main.setSize(gameSize.width, gameSize.height);
        this.zoomBy(1);
    }

    // ------------------------------------------------------------ Tile-Info

    private reportTile (screenX: number, screenY: number)
    {
        const cam = this.cameras.main;
        const world = cam.getWorldPoint(screenX, screenY);
        const tx = Math.floor(world.x / this.map.tileWidth);
        const ty = Math.floor(world.y / this.map.tileHeight);

        if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height)
        {
            return;
        }

        let props: { kind?: string; car?: boolean; scooter?: boolean; police?: boolean } = {};

        for (const name of ['bridges', 'buildings', 'ground', 'water'])
        {
            const tile = this.map.getTileAt(tx, ty, false, name);

            if (tile)
            {
                props = tile.properties as typeof props;
                break;
            }
        }

        const kind = props.kind ?? '';
        const access = kind
            ? [props.car && 'Auto', props.scooter && 'Roller', props.police && 'Polizei'].filter(Boolean).join(', ') || 'nicht befahrbar'
            : '';

        const metersPerTile = Number((this.map.properties as { name: string; value: unknown }[] | undefined)
            ?.find((p) => p.name === 'metersPerTile')?.value ?? 2.5);
        this.events.emit('tile-info',
            `Tile ${tx}/${ty} (≈ ${tx * metersPerTile} m O, ${ty * metersPerTile} m S) · ${TILE_KIND_LABELS[kind] ?? '–'}${access ? ' · ' + access : ''}`);
    }
}
