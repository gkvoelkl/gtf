import type { Events } from 'phaser';
import { type FoodType, pick, type ShopDef } from '../data/gameData';
import type { MapMarker } from '../map/tiled';
import type { Inventory } from './Inventory';

export interface RobberyTuning
{
    secondsPerPortion: number;
    maxPortions: number;
    wantedPerPortion: number;
    shopCooldownSec: number;
    zoneRadiusPx: number;
    stopSpeed: number;
    movingShopSec: number;      // fahrender Laden (Taco-Truck) wechselt so oft den Haltepunkt
}

export interface ShopState
{
    def: ShopDef;
    x: number;
    y: number;
    cooldown: number;       // Restsekunden „Bin gleich zurück“, 0 = offen
    robbing: boolean;
    timer: number;          // Fortschritt zur nächsten Portion (s)
    portions: number;       // Portionen im laufenden Überfall
    armed: boolean;         // erst nach Verlassen der Zone wieder auslösbar (z. B. Start in der Zone)
    stops: { x: number; y: number }[];  // Haltepunkte eines fahrenden Ladens (sonst leer)
    moveTimer: number;
}

//  Ereignisse auf dem Spiel-Bus
export const ROBBERY_START = 'robbery-start';
export const ROBBERY_PORTION = 'robbery-portion';   // (shop, food, wantedDelta) – Hook für WantedSystem
export const ROBBERY_END = 'robbery-end';           // (shop, portions, reason)
export const SHOP_MOVED = 'shop-moved';             // (shop) – Taco-Truck an neuem Haltepunkt

export type RobberyEndReason = 'left' | 'max' | 'full';

//  Überfall: Fahrzeug steht in der Zone vor einem offenen Lokal -> alle `secondsPerPortion` eine Portion,
//  höchstens `maxPortions`. Wegfahren beendet den Überfall, die Beute bleibt; danach Cooldown.
export class RobberySystem
{
    readonly shops: ShopState[];

    constructor (
        markers: MapMarker[],
        shopDefs: ShopDef[],
        private tuning: RobberyTuning,
        private inventory: Inventory,
        private bus: Events.EventEmitter,
        //  Wie viele Portionen eines Essens die aktive Bestellung noch braucht (für die Auswahl der Beute)
        private missing: (type: FoodType) => number
    )
    {
        this.shops = shopDefs
            .filter((def) => def.enabled)
            .flatMap((def) => {
                //  fahrender Laden: Haltepunkte aus Markern eines eigenen Typs (z. B. taco_spawn)
                const stops = def.stops ? markers.filter((m) => m.type === def.stops).map((m) => ({ x: m.x, y: m.y })) : [];
                const marker = stops.length ? pick(stops) : markers.find((m) => m.type === 'shop' && m.key === def.id);

                return marker
                    ? [{
                        def, x: marker.x, y: marker.y, cooldown: 0, robbing: false, timer: 0, portions: 0, armed: false,
                        stops, moveTimer: 0
                    }]
                    : [];
            });
    }

    get active (): ShopState | undefined
    {
        return this.shops.find((s) => s.robbing);
    }

    update (x: number, y: number, speed: number, dt: number)
    {
        const t = this.tuning;

        for (const shop of this.shops)
        {
            shop.cooldown = Math.max(0, shop.cooldown - dt);
            this.moveTruck(shop, x, y, dt);

            const inZone = Math.hypot(x - shop.x, y - shop.y) <= t.zoneRadiusPx;

            if (!inZone)
            {
                shop.armed = true;
            }

            if (shop.robbing)
            {
                if (!inZone || Math.abs(speed) > t.stopSpeed)
                {
                    this.finish(shop, 'left');
                    continue;
                }

                shop.timer += dt;

                if (shop.timer >= t.secondsPerPortion)
                {
                    shop.timer -= t.secondsPerPortion;
                    this.takePortion(shop);
                }
            }
            else if (inZone && shop.armed && shop.cooldown === 0 && Math.abs(speed) <= t.stopSpeed && !this.active)
            {
                if (this.inventory.isFull)
                {
                    shop.armed = false;
                    this.bus.emit(ROBBERY_END, shop, 0, 'full');
                    continue;
                }

                shop.robbing = true;
                shop.timer = 0;
                shop.portions = 0;
                this.bus.emit(ROBBERY_START, shop);
            }
        }
    }

    //  Taco-Truck: fährt regelmäßig zu einem anderen Haltepunkt (nicht während eines Überfalls,
    //  und nicht direkt vor der Nase des Spielers weg)
    private moveTruck (shop: ShopState, x: number, y: number, dt: number)
    {
        if (shop.stops.length < 2 || shop.robbing)
        {
            return;
        }

        shop.moveTimer += dt;

        if (shop.moveTimer < this.tuning.movingShopSec || Math.hypot(x - shop.x, y - shop.y) < this.tuning.zoneRadiusPx * 3)
        {
            return;
        }

        shop.moveTimer = 0;
        const next = pick(shop.stops.filter((s) => s.x !== shop.x || s.y !== shop.y));
        shop.x = next.x;
        shop.y = next.y;
        this.bus.emit(SHOP_MOVED, shop);
    }

    private takePortion (shop: ShopState)
    {
        //  Beute: das Essen, das der Bestellung am meisten fehlt, sonst das Hauptgericht des Ladens
        const type = [...shop.def.items].sort((a, b) => this.missing(b) - this.missing(a))[0];

        if (!this.inventory.add(type))
        {
            this.finish(shop, 'full');

            return;
        }

        shop.portions++;
        this.bus.emit(ROBBERY_PORTION, shop, type, this.tuning.wantedPerPortion);

        if (this.inventory.isFull)
        {
            this.finish(shop, 'full');
        }
        else if (shop.portions >= this.tuning.maxPortions)
        {
            this.finish(shop, 'max');
        }
    }

    private finish (shop: ShopState, reason: RobberyEndReason)
    {
        shop.robbing = false;
        shop.armed = false;

        if (shop.portions > 0)
        {
            shop.cooldown = this.tuning.shopCooldownSec;
        }

        this.bus.emit(ROBBERY_END, shop, shop.portions, reason);
    }
}
