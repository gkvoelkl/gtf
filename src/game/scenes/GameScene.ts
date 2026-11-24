import { Math as PMath, Scene } from 'phaser';
import balance from '../../data/balance.json';
import { createPlaceholderTextures, PLAYER_CAR_BODY, TEX_PLAYER_CAR } from '../gfx/placeholders';
import { DriveInput } from '../input/DriveInput';
import { Passability } from '../map/Passability';
import { readMarkers } from '../map/tiled';
import { Car } from '../vehicles/Car';
import type { UIScene } from './UIScene';

//  Längster berücksichtigter Frame; verhindert Sprünge durch Wände nach Tab-Wechsel oder Rucklern.
const MAX_FRAME_SEC = 1 / 30;
//  Wie weit (Tiles) beim Start nach der freiesten Fahrtrichtung gesucht wird.
const SPAWN_LOOK_TILES = 40;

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
        const { width: carW, height: carH } = PLAYER_CAR_BODY;
        const sprite = this.add.image(spawn?.x ?? map.widthInPixels / 2, spawn?.y ?? map.heightInPixels / 2, TEX_PLAYER_CAR)
            .setOrigin((carW / 2) / (carW + 1), (carH / 2) / (carH + 1))
            .setDepth(10);
        this.car = new Car(sprite, balance.player, this.passability);
        this.car.heading = this.openestHeading(sprite.x, sprite.y);
        sprite.setRotation(this.car.heading);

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

    //  Startausrichtung: die der 8 Himmelsrichtungen mit der längsten freien Strecke.
    private openestHeading (x: number, y: number): number
    {
        const ts = this.passability.tileSize;
        const tx = Math.floor(x / ts);
        const ty = Math.floor(y / ts);
        let best = 0;
        let bestRun = -1;

        for (let i = 0; i < 8; i++)
        {
            const angle = i * Math.PI / 4;
            const sx = Math.round(Math.cos(angle));
            const sy = Math.round(Math.sin(angle));
            let run = 0;

            while (run < SPAWN_LOOK_TILES && this.passability.isPassable('car', tx + sx * (run + 1), ty + sy * (run + 1)))
            {
                run++;
            }

            if (run > bestRun)
            {
                bestRun = run;
                best = angle;
            }
        }

        return PMath.Angle.Wrap(best);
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
