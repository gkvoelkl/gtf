import { Math as PMath, Scene } from 'phaser';
import balance from '../../data/balance.json';
import { createPlaceholderTextures, TEX_PLAYER_CAR } from '../gfx/placeholders';
import { DriveInput } from '../input/DriveInput';
import { Passability } from '../map/Passability';
import { readMarkers } from '../map/tiled';
import { Car } from '../vehicles/Car';
import type { UIScene } from './UIScene';

//  Längster berücksichtigter Frame; verhindert Sprünge durch Wände nach Tab-Wechsel oder Rucklern.
const MAX_FRAME_SEC = 1 / 30;

//  Meilenstein 1: fahrbarer Prototyp – Karte, Spielerauto, Kollision, Kamera, Steuerung.
export class GameScene extends Scene
{
    private car: Car;
    private drive: DriveInput;
    private passability: Passability;

    constructor ()
    {
        super('GameScene');
    }

    create ()
    {
        //  insertNull: leere Zellen als null statt Tile-Objekt (spart Speicher bei 800 × 856 Tiles).
        const map = this.make.tilemap({ key: 'altstadt', insertNull: true });
        const tileset = map.addTilesetImage('altstadt', 'tiles-altstadt');

        if (!tileset)
        {
            throw new Error('Tileset "altstadt" fehlt in altstadt.json');
        }

        for (const name of ['water', 'ground', 'buildings', 'bridges'])
        {
            map.createLayer(name, tileset, 0, 0);
        }

        this.passability = new Passability(map);

        createPlaceholderTextures(this);
        const spawn = readMarkers(map).find((m) => m.type === 'spawn_player');
        const sprite = this.add.image(spawn?.x ?? map.widthInPixels / 2, spawn?.y ?? map.heightInPixels / 2, TEX_PLAYER_CAR)
            .setOrigin(8 / 17, 4.5 / 10)
            .setDepth(10);
        this.car = new Car(sprite, balance.player, this.passability);

        this.scene.launch('UIScene');
        this.drive = new DriveInput(this, () => (this.scene.get('UIScene') as UIScene | null)?.joystick);

        const cam = this.cameras.main;
        cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        cam.setZoom(this.targetZoom());
        cam.startFollow(sprite, false, balance.camera.followLerp, balance.camera.followLerp);
    }

    update (_time: number, delta: number)
    {
        const dt = Math.min(delta / 1000, MAX_FRAME_SEC);

        this.car.update(this.drive.read(this.car), dt);
        this.updateCamera();
    }

    //  Sichtweite: die kürzere Bildschirmkante zeigt etwa `viewTiles` Tiles; bei Tempo etwas mehr.
    private targetZoom (): number
    {
        const { viewTiles, speedZoomOut } = balance.camera;
        const cam = this.cameras.main;
        const base = Math.min(cam.width, cam.height) / (viewTiles * this.passability.tileSize);
        const speedFrac = Math.abs(this.car?.speed ?? 0) / balance.player.maxSpeed;

        return base * (1 - speedZoomOut * speedFrac);
    }

    private updateCamera ()
    {
        const cam = this.cameras.main;
        const { lookAheadSec, zoomLerp } = balance.camera;

        cam.setZoom(PMath.Linear(cam.zoom, this.targetZoom(), zoomLerp));
        //  Vorausschau in Fahrtrichtung (der Follow-Offset wird vom Ziel abgezogen)
        cam.setFollowOffset(-this.car.velocityX * lookAheadSec, -this.car.velocityY * lookAheadSec);
    }
}
