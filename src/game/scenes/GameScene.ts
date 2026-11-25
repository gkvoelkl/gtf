import { Events, Math as PMath, Scene } from 'phaser';
import balance from '../../data/balance.json';
import { BOSSES, food, SHOPS } from '../data/gameData';
import {
    bodyOrigin, createPlaceholderTextures, PLAYER_CAR_BODY, SCOOTER_BODY, TEX_PLAYER_CAR, TEX_SCOOTER
} from '../gfx/placeholders';
import { DriveInput } from '../input/DriveInput';
import { Passability, type Vehicle } from '../map/Passability';
import { readLabels, readMarkers } from '../map/tiled';
import { type NavTarget, Navigator } from '../nav/Navigator';
import { type StreetNameData, StreetNames } from '../nav/StreetNames';
import { FoodHeatSystem } from '../systems/FoodHeatSystem';
import { Inventory } from '../systems/Inventory';
import { GAME_OVER, OrderSystem, shopTarget } from '../systems/OrderSystem';
import { GadgetSystem } from '../systems/GadgetSystem';
import { Helicopter } from '../systems/Helicopter';
import { POLICE_CAUGHT, PoliceSystem, ROADBLOCKS_CHANGED } from '../systems/PoliceSystem';
import {
    ROBBERY_END, ROBBERY_PORTION, ROBBERY_START, RobberySystem, SHOP_MOVED, type ShopState
} from '../systems/RobberySystem';
import { RunState } from '../systems/RunState';
import { WantedSystem } from '../systems/WantedSystem';
import { Car, type CarTuning } from '../vehicles/Car';
import { PoiView } from '../view/PoiView';
import { createMinimapTexture, type MinimapState } from '../ui/Minimap';
import { WorldLabels } from '../view/WorldLabels';
import type { UIScene } from './UIScene';

//  Längster berücksichtigter Frame; verhindert Sprünge durch Wände nach Tab-Wechsel oder Rucklern.
const MAX_FRAME_SEC = 1 / 30;
//  Wie weit (Tiles) beim Start nach der freiesten Fahrtrichtung gesucht wird.
const SPAWN_LOOK_TILES = 40;

const SHOP_COLOR = 0xff3ea5;
const GARAGE_COLOR = 0x8a8a8a;

export const VEHICLE_CHANGED = 'vehicle-changed';   // (vehicle)
export const GARAGE_REFUSED = 'garage-refused';     // (loot, capacity) – zu viel Beute für den Roller
export const DISGUISED = 'disguised';               // (name, starsBefore) – Waschanlage / Perücken-Paradies
export const PICKLES = 'pickles';                   // () – Gurke an der Scheibe (Burger Kaiser)
export const COP_SHOP = 'cop-shop';                 // () – Donau-Donuts überfallen
export const LOOT_SEIZED = 'loot-seized';           // (lost: [FoodType, number][], penaltySec) – erwischt

//  Fahrwerte: Klapperkiste = balance.player; Roller und Streifenwagen überschreiben einzelne Werte
const CAR_TUNING: CarTuning = balance.player;
const SCOOTER_TUNING: CarTuning = { ...balance.player, ...balance.scooter };
const POLICE_TUNING: CarTuning = { ...balance.player, ...balance.police.car };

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
    wanted: WantedSystem;
    police: PoliceSystem;
    gadgets: GadgetSystem;
    heat: FoodHeatSystem;
    heli: Helicopter;

    private car: Car;
    private drive: DriveInput;
    private passability: Passability;
    private metersPerPx = 5 / 16;
    private shopViews = new Map<string, PoiView>();
    private bossViews = new Map<string, PoiView>();
    private labels: WorldLabels;
    private garages: { x: number; y: number }[] = [];
    private garageArmed = false;
    private disguises: { x: number; y: number; name: string; cooldown: number; armed: boolean }[] = [];
    private disguiseView?: Phaser.GameObjects.Text;
    private disguiseTimer = 0;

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
        createMinimapTexture(this, this.passability);
        const spawn = markers.find((m) => m.type === 'spawn_player');
        const sprite = this.add.image(spawn?.x ?? map.widthInPixels / 2, spawn?.y ?? map.heightInPixels / 2, TEX_PLAYER_CAR)
            .setOrigin(...bodyOrigin(PLAYER_CAR_BODY))
            .setDepth(11);
        this.car = new Car(sprite, CAR_TUNING, this.passability);
        this.car.setHeading(this.openestHeading(sprite.x, sprite.y));

        //  Systeme
        this.state = new RunState(balance.orders.strikesToLose);
        this.inventory = new Inventory(balance.player.capacity);
        this.heat = new FoodHeatSystem(balance.heat, this.inventory);
        this.robbery = new RobberySystem(markers, SHOPS, balance.robbery, this.inventory, this.bus,
            (type) => this.orders.missing(type));
        this.orders = new OrderSystem(markers, BOSSES, this.robbery.shops, balance.orders, balance.rewards,
            balance.delivery, this.metersPerPx, this.inventory, this.state, this.bus, (p) => this.heat.isCold(p));

        this.navigator = new Navigator(this.passability, balance.navigation, this.metersPerPx);
        this.navigator.setStreetNames(new StreetNames(this.cache.json.get('strassen') as StreetNameData));
        this.wanted = new WantedSystem(balance.wanted, this.bus);
        //  Altstadt-Rechteck (UTM) -> Weltpixel, für die Ausgangssperren bei ★★★★★
        const originE = Number(props.find((p) => p.name === 'originE')?.value ?? 0);
        const originN = Number(props.find((p) => p.name === 'originN')?.value ?? 0);
        const box = balance.police.altstadtUtm;
        const altstadt = {
            x0: (box.west - originE) / this.metersPerPx, x1: (box.east - originE) / this.metersPerPx,
            y0: (originN - box.north) / this.metersPerPx, y1: (originN - box.south) / this.metersPerPx
        };
        this.police = new PoliceSystem(this, this.passability, markers, balance.police, POLICE_TUNING,
            balance.navigation, this.wanted, this.bus, altstadt);
        this.heli = new Helicopter(this, balance.helicopter, this.wanted, this.bus);
        this.gadgets = new GadgetSystem(this, balance.ketchup, balance.horn, this.police, this.bus);

        //  Tarnung (§7.3): Waschanlage und Perücken-Paradies
        this.disguises = markers
            .filter((m) => m.type === 'carwash' || m.type === 'disguise')
            .map((m) => ({ x: m.x, y: m.y, name: m.name, cooldown: 0, armed: false }));

        for (const d of this.disguises)
        {
            new PoiView(this, d.x, d.y, balance.disguise.zoneRadiusPx, d.name.includes('Perück') ? '🥸' : '🧽', d.name, 0x00bedc);
        }

        this.garages = markers.filter((m) => m.type === 'garage');
        this.garageArmed = false;
        this.disguiseView = undefined;
        this.disguiseTimer = 0;

        for (const g of this.garages)
        {
            new PoiView(this, g.x, g.y, balance.garage.zoneRadiusPx, '🔧', 'Garage', GARAGE_COLOR);
        }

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

        //  Überfall -> Fahndung steigt, die Polizei weiß, wo
        this.bus.on(ROBBERY_PORTION, (shop: ShopState, _type: unknown, wantedDelta: number) => {
            this.wanted.add(wantedDelta);
            this.police.reportAt(shop.x, shop.y);
            this.heli.reportAt(shop.x, shop.y);
        });

        //  Besondere Lokale: Donau-Donuts = sofort Höchststufe, Burger Kaiser wirft Gurken
        this.bus.on(ROBBERY_START, (shop: ShopState) => {
            if (shop.def.special === 'copShop')
            {
                this.wanted.raiseTo(balance.robbery.copShopStars);
                this.police.reportAt(shop.x, shop.y);
                this.bus.emit(COP_SHOP);
            }
        });
        this.bus.on(ROBBERY_END, (shop: ShopState, portions: number) => {
            if (shop.def.special === 'pickles' && portions > 0)
            {
                this.car.wobble(balance.robbery.pickleWobbleSec, balance.robbery.pickleWobbleAmount);
                this.bus.emit(PICKLES);
            }
        });
        this.bus.on(SHOP_MOVED, (shop: ShopState) => this.shopViews.get(shop.def.id)?.moveTo(shop.x, shop.y));

        //  Erwischt: Beute weg, Fahndung 0, Zeitstrafe, Polizei zieht ab
        this.bus.on(POLICE_CAUGHT, () => {
            const lost = this.inventory.entries();
            this.inventory.clear();
            this.wanted.clear();
            this.orders.penalty(balance.police.catchTimePenaltySec);
            this.police.standDown();
            this.cameras.main.flash(350, 255, 40, 40).shake(280, 0.006);
            this.bus.emit(LOOT_SEIZED, lost, balance.police.catchTimePenaltySec);
        });

        //  Straßensperren ändern, wohin das Navi fahren kann
        this.bus.on(ROADBLOCKS_CHANGED, () => this.navigator.rebuild());

        this.bus.once(GAME_OVER, () => {
            this.scene.pause();
            this.scene.launch('GameOverScene', { state: this.state });
        });
        this.events.once('shutdown', () => this.bus.removeAllListeners());

        this.scene.launch('UIScene');
        this.drive = new DriveInput(this, () => {
            const ui = this.scene.get('UIScene') as UIScene | null;

            return { joystick: ui?.joystick, actions: ui?.actions?.state };
        });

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

        const actions = this.drive.actions();

        if (actions.ketchup)
        {
            this.gadgets.throwKetchup(car);
        }

        if (actions.horn)
        {
            this.gadgets.honk(car);
        }

        this.police.update(car, this.cameras.main.worldView, dt);
        this.heli.update(car, dt);

        //  Hubschrauber sieht von oben: hält die Fahndung und verrät den Streifen die Position
        if (this.heli.seen)
        {
            this.police.reportAt(car.x, car.y);
        }

        this.wanted.update(this.police.seen || this.heli.seen, dt);
        this.gadgets.update(dt);
        this.heat.update(dt);
        this.updateGarage();
        this.updateDisguise(dt);
        this.robbery.update(car.x, car.y, car.speed, dt);
        this.orders.update(car.x, car.y, car.speed, dt);
        this.updateNavigator();
        this.updateViews(time);
        this.updateCamera();
        this.labels.update(this.cameras.main);
    }

    //  Tarnung: in der Zone anhalten -> Fahndung −2 Sterne, Polizei verliert die Spur, Schnurrbart-Gag
    private updateDisguise (dt: number)
    {
        const car = this.car;
        const zone = balance.disguise;

        for (const d of this.disguises)
        {
            d.cooldown = Math.max(0, d.cooldown - dt);
            const inZone = Math.hypot(d.x - car.x, d.y - car.y) <= zone.zoneRadiusPx;

            if (!inZone)
            {
                d.armed = true;
                continue;
            }

            if (!d.armed || d.cooldown > 0 || Math.abs(car.speed) > zone.stopSpeed || this.wanted.stars === 0)
            {
                continue;
            }

            d.armed = false;
            d.cooldown = zone.cooldownSec;
            const before = this.wanted.stars;
            this.wanted.reduce(balance.wanted.disguiseReduction);
            this.police.loseTrack();
            this.heli.loseTrack();
            this.disguiseTimer = 10;
            this.bus.emit(DISGUISED, d.name, before);
        }

        //  Schnurrbart über dem Auto, solange die Tarnung „frisch“ ist
        this.disguiseTimer = Math.max(0, this.disguiseTimer - dt);

        if (this.disguiseTimer > 0)
        {
            this.disguiseView ??= this.add.text(0, 0, '🥸', { fontSize: '10px', resolution: 8 }).setOrigin(0.5).setDepth(12);
            this.disguiseView.setPosition(car.x, car.y - 9).setVisible(true);
        }
        else
        {
            this.disguiseView?.setVisible(false);
        }
    }

    get vehicle (): Vehicle
    {
        return this.car.vehicle;
    }

    //  Garage: anhalten in der Zone wechselt zwischen Klapperkiste und Roller (Roller: wenig Stauraum)
    private updateGarage ()
    {
        const car = this.car;
        const zone = balance.garage;
        const inZone = this.garages.some((g) => Math.hypot(g.x - car.x, g.y - car.y) <= zone.zoneRadiusPx);

        if (!inZone)
        {
            this.garageArmed = true;

            return;
        }

        if (!this.garageArmed || Math.abs(car.speed) > zone.stopSpeed)
        {
            return;
        }

        this.garageArmed = false;
        const toScooter = car.vehicle === 'car';
        const capacity = toScooter ? balance.scooter.capacity : balance.player.capacity;

        if (this.inventory.total > capacity)
        {
            this.bus.emit(GARAGE_REFUSED, this.inventory.total, capacity);

            return;
        }

        const vehicle: Vehicle = toScooter ? 'scooter' : 'car';
        car.setVehicle(vehicle, toScooter ? SCOOTER_TUNING : CAR_TUNING);
        car.sprite.setTexture(toScooter ? TEX_SCOOTER : TEX_PLAYER_CAR)
            .setOrigin(...bodyOrigin(toScooter ? SCOOTER_BODY : PLAYER_CAR_BODY));
        this.inventory.capacity = capacity;
        this.navigator.rebuild(vehicle);
        this.bus.emit(VEHICLE_CHANGED, vehicle);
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

    //  Bildschirmposition des Autos (für Sprechblasen im HUD)
    //  Was die Minimap zeigt (Weltpixel)
    minimapState (): MinimapState
    {
        const target = this.navigator.target;

        return {
            x: this.car.x, y: this.car.y, heading: this.car.heading, tileSize: this.passability.tileSize,
            target: target ? { x: target.x, y: target.y } : null,
            police: this.police.units.map((u) => ({ x: u.car.x, y: u.car.y })),
            heli: this.heli.position
        };
    }

    carScreen (): { x: number; y: number }
    {
        const cam = this.cameras.main;

        return { x: (this.car.x - cam.worldView.x) * cam.zoom, y: (this.car.y - cam.worldView.y) * cam.zoom };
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
