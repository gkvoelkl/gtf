import type { Events } from 'phaser';
import { type BossDef, type FoodType, pick } from '../data/gameData';
import type { MapMarker } from '../map/tiled';
import type { Inventory } from './Inventory';
import type { ShopState } from './RobberySystem';
import type { RunState } from './RunState';

export interface OrderTuning
{
    baseTimeSec: number;        // Zeitlimit für eine Referenzstrecke von refRouteMeters
    refRouteMeters: number;
    fixedShare: number;         // Anteil des Zeitlimits, der nicht von der Strecke abhängt
    minTimeSec: number;
    firstOrderDelaySec: number;
    nextOrderDelaySec: number;
}

export interface RewardTuning
{
    perPortion: number;
    respectPerDelivery: number;
}

export interface ZoneTuning
{
    zoneRadiusPx: number;
    stopSpeed: number;
}

export interface OrderItem
{
    type: FoodType;
    count: number;
}

export interface Order
{
    boss: BossDef;
    bossX: number;
    bossY: number;
    items: OrderItem[];
    timeLimitSec: number;
    remainingSec: number;
    line: string;               // Spruch des Bosses im Handy-Popup
}

//  Ereignisse auf dem Spiel-Bus
export const ORDER_NEW = 'order-new';               // (order)
export const ORDER_DONE = 'order-done';             // (order, reward, line)
export const ORDER_FAILED = 'order-failed';         // (order, line)
export const ORDER_INCOMPLETE = 'order-incomplete'; // (order) – am Versteck, aber Beute fehlt
export const GAME_OVER = 'game-over';

interface Hideout
{
    boss: BossDef;
    x: number;
    y: number;
}

//  Bestellungen: Boss + Essen + Zeitlimit (nach Boss und geschätzter Strecke). Liefern = mit allen Portionen
//  im Kofferraum am Versteck anhalten. Pünktlich -> Geld + Respekt, zu spät -> Strike.
//  Meilenstein 2: eine aktive Bestellung (orders.maxActive = 1).
export class OrderSystem
{
    order: Order | null = null;

    private nextIn: number;
    private hideouts: Hideout[];
    private deliveryArmed = true;

    constructor (
        markers: MapMarker[],
        bossDefs: BossDef[],
        private shops: ShopState[],
        private tuning: OrderTuning,
        private rewards: RewardTuning,
        private zone: ZoneTuning,
        private metersPerPx: number,
        private inventory: Inventory,
        private state: RunState,
        private bus: Events.EventEmitter
    )
    {
        this.nextIn = tuning.firstOrderDelaySec;
        this.hideouts = bossDefs.flatMap((boss) => {
            const marker = markers.find((m) => m.type === 'boss' && m.key === boss.id);

            return marker ? [{ boss, x: marker.x, y: marker.y }] : [];
        });
    }

    //  Portionen, die der aktiven Bestellung von diesem Essen noch fehlen
    missing (type: FoodType): number
    {
        const item = this.order?.items.find((i) => i.type === type);

        return item ? Math.max(0, item.count - this.inventory.count(type)) : 0;
    }

    get hasAll (): boolean
    {
        return !!this.order && this.order.items.every((i) => this.inventory.count(i.type) >= i.count);
    }

    update (x: number, y: number, speed: number, dt: number)
    {
        if (this.state.isOver)
        {
            return;
        }

        if (!this.order)
        {
            this.nextIn -= dt;

            if (this.nextIn <= 0)
            {
                this.order = this.createOrder(x, y);
                this.nextIn = this.tuning.nextOrderDelaySec;

                if (this.order)
                {
                    //  Wer noch am Versteck steht, muss erst wegfahren (keine Sofort-Lieferung aus Restbeute)
                    this.deliveryArmed = false;
                    this.bus.emit(ORDER_NEW, this.order);
                }
            }

            return;
        }

        const order = this.order;
        order.remainingSec -= dt;

        if (order.remainingSec <= 0)
        {
            this.fail(order);

            return;
        }

        const atHideout = Math.hypot(x - order.bossX, y - order.bossY) <= this.zone.zoneRadiusPx;

        if (!atHideout)
        {
            this.deliveryArmed = true;

            return;
        }

        if (Math.abs(speed) > this.zone.stopSpeed || !this.deliveryArmed)
        {
            return;
        }

        if (this.hasAll)
        {
            this.deliver(order);
        }
        else
        {
            this.deliveryArmed = false;
            this.bus.emit(ORDER_INCOMPLETE, order);
        }
    }

    //  Aktuelles Ziel für den Richtungspfeil: fehlt noch Beute -> nächstes offenes Lokal mit passendem Essen,
    //  sonst das Versteck des Bosses.
    target (x: number, y: number): { x: number; y: number; kind: 'shop' | 'boss' } | null
    {
        const order = this.order;

        if (!order)
        {
            return null;
        }

        if (this.hasAll)
        {
            return { x: order.bossX, y: order.bossY, kind: 'boss' };
        }

        const candidates = this.shops.filter((s) => s.def.items.some((t) => this.missing(t) > 0));
        const open = candidates.filter((s) => s.cooldown === 0);
        const pool = open.length ? open : candidates;
        const shop = pool.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];

        return shop ? { x: shop.x, y: shop.y, kind: 'shop' } : { x: order.bossX, y: order.bossY, kind: 'boss' };
    }

    private createOrder (x: number, y: number): Order | null
    {
        const available = new Set(this.shops.flatMap((s) => s.def.items));
        const hideouts = this.hideouts.filter((h) => h.boss.wants.some((t) => available.has(t)));

        if (!hideouts.length)
        {
            return null;
        }

        const { boss, x: bossX, y: bossY } = pick(hideouts);
        const types = boss.wants.filter((t) => available.has(t));
        const total = boss.minItems + Math.floor(Math.random() * (boss.maxItems - boss.minItems + 1));
        const counts = new Map<FoodType, number>();

        for (let i = 0; i < total; i++)
        {
            const type = pick(types);
            counts.set(type, (counts.get(type) ?? 0) + 1);
        }

        const items = [...counts.entries()].map(([type, count]) => ({ type, count }));
        const timeLimitSec = this.timeLimit(boss, items, x, y, bossX, bossY);

        return { boss, bossX, bossY, items, timeLimitSec, remainingSec: timeLimitSec, line: pick(boss.orderLines) };
    }

    //  Zeitlimit = baseTimeSec × (fixedShare + (1 − fixedShare) × Strecke / refRouteMeters) × timeFactor des Bosses.
    //  Strecke: Luftlinie Auto -> nächstes passendes Lokal je Essen (der Reihe nach) -> Versteck.
    private timeLimit (boss: BossDef, items: OrderItem[], x: number, y: number, bossX: number, bossY: number): number
    {
        const t = this.tuning;
        let px = 0;
        let cx = x;
        let cy = y;

        for (const item of items)
        {
            const shops = this.shops.filter((s) => s.def.items.includes(item.type));
            const shop = shops.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];

            if (shop)
            {
                px += Math.hypot(shop.x - cx, shop.y - cy);
                cx = shop.x;
                cy = shop.y;
            }
        }

        px += Math.hypot(bossX - cx, bossY - cy);

        const route = px * this.metersPerPx / t.refRouteMeters;
        const limit = t.baseTimeSec * (t.fixedShare + (1 - t.fixedShare) * route) * boss.timeFactor;

        return Math.max(t.minTimeSec, Math.round(limit));
    }

    private deliver (order: Order)
    {
        let portions = 0;

        for (const item of order.items)
        {
            this.inventory.remove(item.type, item.count);
            portions += item.count;
        }

        const reward = Math.round(portions * this.rewards.perPortion * (1 + order.boss.tipBonus));
        this.state.money += reward;
        this.state.respect += this.rewards.respectPerDelivery;
        this.state.deliveries++;
        this.order = null;
        this.bus.emit(ORDER_DONE, order, reward, pick(order.boss.thanksLines));
    }

    private fail (order: Order)
    {
        this.state.strikes++;
        this.order = null;
        this.bus.emit(ORDER_FAILED, order, pick(order.boss.angryLines));

        if (this.state.isOver)
        {
            this.bus.emit(GAME_OVER);
        }
    }
}
