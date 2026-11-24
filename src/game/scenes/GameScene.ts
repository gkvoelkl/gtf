import { Events, Math as PMath, Scene } from 'phaser';
import balance from '../../data/balance.json';
import { BOSSES, food, SHOPS } from '../data/gameData';
import { createPlaceholderTextures, PLAYER_CAR_BODY, TEX_PLAYER_CAR } from '../gfx/placeholders';
import { DriveInput } from '../input/DriveInput';
import { Passability } from '../map/Passability';
import { readLabels, readMarkers } from '../map/tiled';
import { type NavTarget, Navigator } from '../nav/Navigator';
import { Inventory } from '../systems/Inventory';
import { GAME_OVER, OrderSystem, shopTarget } from '../systems/OrderSystem';
import { RobberySystem } from '../systems/RobberySystem';
import { RunState } from '../systems/RunState';
import { Car } from '../vehicles/Car';
import { PoiView } from '../view/PoiView';
import { WorldLabels } from '../view/WorldLabels';
import type { UIScene } from './UIScene';

//  Längster berücksichtigter Frame; verhindert Sprünge durch Wände nach Tab-Wechsel oder Rucklern.
const MAX_FRAME_SEC = 1 / 30;
//  Wie weit (Tiles) beim Start nach der freiesten Fahrtrichtung gesucht wird.
const SPAWN_LOOK_TILES = 40;

const SHOP_COLOR = 0xff3ea5;

//  Was das HUD (UIScene) pro Frame über den Richtungspfeil wissen muss (Bildschirmkoordinaten).
export interface TargetInfo
{
    carX: number;
    carY: number;
    targetX: number;
    targetY: number;
    meters: number;
    kind: 'shop' | 'boss';
}

//  Spielszene: Karte, Spielerauto, Kamera; Überfälle und Bestellungen laufen in eigenen Systemen.
export class GameScene extends Scene
{
    //  Ereignis-Bus der Systeme (Bestellung neu/geliefert/verpasst, Überfall …); die UIScene hört mit.
    readonly bus = new Events.EventEmitter();

    state: RunState;
    inventory: Inventory;
    orders: OrderSystem;
    robbery: RobberySystem;
    navigator: Navigator;

    private car: Car;
    private drive: DriveInput;
    private passability: Passability;
    private metersPerPx = 5 / 16;
    private shopViews = new Map<string, PoiView>();
    private bossViews = new Map<string, PoiView>();
    private labels: WorldLabels;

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
        const props = (map.properties ?? []) as { name: string; value: unknown }[];
        const metersPerTile = Number(props.find((p) => p.name === 'metersPerTile')?.value ?? 5);
        this.metersPerPx = metersPerTile / map.tileWidth;

        const markers = readMarkers(map);
        this.labels = new WorldLabels(this, readLabels(map), balance.mapLabels);

        //  Die Szene wird bei „Nochmal“ neu gestartet, die Instanz bleibt: Ansichten zurücksetzen
        this.shopViews = new Map();
        this.bossViews = new Map();

        createPlaceholderTextures(this);
        const spawn = markers.find((m) => m.type === 'spawn_player');
        const { width: carW, height: carH } = PLAYER_CAR_BODY;
        const sprite = this.add.image(spawn?.x ?? map.widthInPixels / 2, spawn?.y ?? map.heightInPixels / 2, TEX_PLAYER_CAR)
            .setOrigin((carW / 2) / (carW + 1), (carH / 2) / (carH + 1))
            .setDepth(10);
        this.car = new Car(sprite, balance.player, this.passability);
        this.car.heading = this.openestHeading(sprite.x, sprite.y);
        sprite.setRotation(this.car.heading);

        //  Systeme
        this.state = new RunState(balance.orders.strikesToLose);
        this.inventory = new Inventory(balance.player.capacity);
        this.robbery = new RobberySystem(markers, SHOPS, balance.robbery, this.inventory, this.bus,
            (type) => this.orders.missing(type));
        this.orders = new OrderSystem(markers, BOSSES, this.robbery.shops, balance.orders, balance.rewards,
            balance.delivery, this.metersPerPx, this.inventory, this.state, this.bus);

        this.navigator = new Navigator(this.passability, balance.navigation, this.metersPerPx);

        for (const shop of this.robbery.shops)
        {
            this.shopViews.set(shop.def.id, new PoiView(this, shop.x, shop.y, balance.robbery.zoneRadiusPx,
                food(shop.def.items[0]).icon, shop.def.name, SHOP_COLOR));
        }

        for (const boss of BOSSES)
        {
            const marker = markers.find((m) => m.type === 'boss' && m.key === boss.id);

            if (marker)
            {
                this.bossViews.set(boss.id, new PoiView(this, marker.x, marker.y, balance.delivery.zoneRadiusPx,
                    '🚪', boss.name, parseInt(boss.color.slice(1), 16)));
            }
        }

        this.bus.once(GAME_OVER, () => {
            this.scene.pause();
            this.scene.launch('GameOverScene', { state: this.state });
        });
        this.events.once('shutdown', () => this.bus.removeAllListeners());

        this.scene.launch('UIScene');
        this.drive = new DriveInput(this, () => (this.scene.get('UIScene') as UIScene | null)?.joystick);

        const cam = this.cameras.main;
        cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        cam.setZoom(this.targetZoom());
        cam.startFollow(sprite, false, balance.camera.followLerp, balance.camera.followLerp);
    }

    update (time: number, delta: number)
    {
        const dt = Math.min(delta / 1000, MAX_FRAME_SEC);
        const car = this.car;

        car.update(this.drive.read(car), dt);
        this.robbery.update(car.x, car.y, car.speed, dt);
        this.orders.update(car.x, car.y, car.speed, dt);
        this.updateNavigator();
        this.updateViews(time);
        this.updateCamera();
        this.labels.update(this.cameras.main);
    }

    //  Ziele für die Navi-Auswahl: Lokale und Verstecke, für die aktive Bestellung wichtige zuerst
    navPlaces (): { target: NavTarget; meters: number; relevant: boolean }[]
    {
        const order = this.orders.order;
        const places = [
            ...this.robbery.shops.map((shop) => ({
                target: shopTarget(shop),
                relevant: shop.def.items.some((t) => this.orders.missing(t) > 0)
            })),
            ...this.orders.hideoutTargets().map((target) => ({ target, relevant: order?.boss.id === target.id }))
        ];

        return places
            .map((p) => ({ ...p, meters: Math.hypot(p.target.x - this.car.x, p.target.y - this.car.y) * this.metersPerPx }))
            .sort((a, b) => Number(b.relevant) - Number(a.relevant) || a.meters - b.meters);
    }

    //  Richtungspfeil: Auto und Navi-Ziel in Bildschirmkoordinaten (null = kein Ziel)
    targetInfo (): TargetInfo | null
    {
        const target = this.navigator.target;

        if (!target)
        {
            return null;
        }

        const view = this.cameras.main.worldView;
        const zoom = this.cameras.main.zoom;

        return {
            carX: (this.car.x - view.x) * zoom,
            carY: (this.car.y - view.y) * zoom,
            targetX: (target.x - view.x) * zoom,
            targetY: (target.y - view.y) * zoom,
            meters: Math.hypot(target.x - this.car.x, target.y - this.car.y) * this.metersPerPx,
            kind: target.kind
        };
    }

    //  Navi: selbst gewähltes Ziel gilt, bis man dort angekommen ist; sonst automatisches Ziel der Bestellung
    private updateNavigator ()
    {
        const nav = this.navigator;
        const manual = nav.manual;

        if (manual && Math.hypot(manual.x - this.car.x, manual.y - this.car.y) <= balance.delivery.zoneRadiusPx)
        {
            nav.setManual(null);
        }

        nav.update(this.car.x, this.car.y, this.car.heading, this.orders.target(this.car.x, this.car.y));
    }

    private updateViews (time: number)
    {
        const order = this.orders.order;
        const target = this.navigator.target;
        const secPerPortion = balance.robbery.secondsPerPortion;

        for (const shop of this.robbery.shops)
        {
            const view = this.shopViews.get(shop.def.id)!;
            view.setProgress(shop.robbing
                ? (shop.portions + shop.timer / secPerPortion) / balance.robbery.maxPortions
                : null);
            view.setSign(shop.cooldown > 0 ? `Bin gleich zurück · ${Math.ceil(shop.cooldown)} s` : null);
            view.setHighlight(target?.kind === 'shop' && target.x === shop.x && target.y === shop.y, time);
        }

        this.bossViews.forEach((view, id) => view.setHighlight(target?.id === id || (!target && order?.boss.id === id), time));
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
        const { lookAheadSec, zoomLerp, carScreenY, carScreenYPortrait } = balance.camera;

        cam.setZoom(PMath.Linear(cam.zoom, this.targetZoom(), zoomLerp));

        //  Auto etwas unter der Bildmitte, weil oben das HUD liegt (im Hochformat noch tiefer)
        const screenY = cam.height > cam.width ? carScreenYPortrait : carScreenY;
        const lower = (screenY - 0.5) * cam.height / cam.zoom;

        //  Vorausschau in Fahrtrichtung (der Follow-Offset wird vom Ziel abgezogen)
        cam.setFollowOffset(-this.car.velocityX * lookAheadSec, -this.car.velocityY * lookAheadSec + lower);
    }
}
