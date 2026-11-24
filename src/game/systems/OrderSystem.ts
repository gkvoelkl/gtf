import type { Events } from 'phaser';
import { type BossDef, food, type FoodType, pick, pickWeighted } from '../data/gameData';
import type { NavTarget } from '../nav/Navigator';
import type { MapMarker } from '../map/tiled';
import type { Inventory, Portion } from './Inventory';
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
    startMaxRouteMeters: number;    // Einstieg: maximale Strecke der ersten Bestellung
    routeGrowthPerDelivery: number; // … wächst pro Lieferung um so viel
    beginnerDeliveries: number;     // so viele Lieferungen lang gibt es mehr Zeit …
    beginnerTimeFactor: number;     // … mit diesem Faktor
    beginnerMinTimeSec: number;     // … und mindestens so viel Zeit
    maxActive: number;              // gleichzeitige Bestellungen …
    secondOrderFromDeliveries: number;  // … ab so vielen Lieferungen (vorher eine)
}

export interface RewardTuning
{
    perPortion: number;
    coldMultiplier: number;
    pickyColdMultiplier: number;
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
    armed: boolean;             // erst nach Verlassen des Verstecks lieferbar (keine Sofort-Lieferung)
}

export interface Delivery
{
    order: Order;
    reward: number;
    cold: number;               // davon kalt angekommene Portionen
    line: string;
}

//  Ereignisse auf dem Spiel-Bus
export const ORDER_NEW = 'order-new';               // (order)
export const ORDER_DONE = 'order-done';             // (delivery: Delivery)
export const ORDER_FAILED = 'order-failed';         // (order, line)
export const ORDER_INCOMPLETE = 'order-incomplete'; // (order) – am Versteck, aber Beute fehlt
export const GAME_OVER = 'game-over';

export const BOSS_ICON = '🚪';

export function shopTarget (shop: ShopState): NavTarget
{
    return { id: shop.def.id, name: shop.def.name, icon: food(shop.def.items[0]).icon, x: shop.x, y: shop.y, kind: 'shop' };
}

function hideoutTarget (order: Order): NavTarget
{
    return { id: order.boss.id, name: order.boss.name, icon: BOSS_ICON, x: order.bossX, y: order.bossY, kind: 'boss' };
}

interface Hideout
{
    boss: BossDef;
    x: number;
    y: number;
}

//  Bestellungen: Boss + Essen + Zeitlimit (nach Boss und geschätzter Strecke). Liefern = mit allen Portionen
//  im Kofferraum am Versteck anhalten. Pünktlich -> Geld + Respekt (kalte Portionen zahlen weniger,
//  bei pingeligen Bossen nichts), zu spät -> Strike. Anfangs 1, später bis zu `maxActive` Bestellungen.
export class OrderSystem
{
    readonly orders: Order[] = [];

    private nextIn: number;
    private hideouts: Hideout[];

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
        private bus: Events.EventEmitter,
        private isCold: (portion: Portion) => boolean
    )
    {
        this.nextIn = tuning.firstOrderDelaySec;
        this.hideouts = bossDefs.flatMap((boss) => {
            const marker = markers.find((m) => m.type === 'boss' && m.key === boss.id);

            return marker ? [{ boss, x: marker.x, y: marker.y }] : [];
        });
    }

    //  Dringendste Bestellung (für Hinweise)
    get order (): Order | null
    {
        return this.orders.reduce<Order | null>((a, b) => (!a || b.remainingSec < a.remainingSec ? b : a), null);
    }

    //  Portionen, die allen aktiven Bestellungen zusammen von diesem Essen noch fehlen
    missing (type: FoodType): number
    {
        const needed = this.orders.reduce((s, o) => s + (o.items.find((i) => i.type === type)?.count ?? 0), 0);

        return Math.max(0, needed - this.inventory.count(type));
    }

    isComplete (order: Order): boolean
    {
        return order.items.every((i) => this.inventory.count(i.type) >= i.count);
    }

    get hasAll (): boolean
    {
        const order = this.order;

        return !!order && this.isComplete(order);
    }

    private get maxActive (): number
    {
        return this.state.deliveries >= this.tuning.secondOrderFromDeliveries ? this.tuning.maxActive : 1;
    }

    update (x: number, y: number, speed: number, dt: number)
    {
        if (this.state.isOver)
        {
            return;
        }

        if (this.orders.length < this.maxActive)
        {
            this.nextIn -= dt;

            if (this.nextIn <= 0)
            {
                this.nextIn = this.tuning.nextOrderDelaySec;
                const order = this.createOrder(x, y);

                if (order)
                {
                    this.orders.push(order);
                    this.bus.emit(ORDER_NEW, order);
                }
            }
        }

        for (const order of [...this.orders])
        {
            order.remainingSec -= dt;

            if (order.remainingSec <= 0)
            {
                this.fail(order);

                if (this.state.isOver)
                {
                    return;
                }

                continue;
            }

            const atHideout = Math.hypot(x - order.bossX, y - order.bossY) <= this.zone.zoneRadiusPx;

            if (!atHideout)
            {
                order.armed = true;
                continue;
            }

            if (Math.abs(speed) > this.zone.stopSpeed || !order.armed)
            {
                continue;
            }

            order.armed = false;

            if (this.isComplete(order))
            {
                this.deliver(order);
            }
            else
            {
                this.bus.emit(ORDER_INCOMPLETE, order);
            }
        }
    }

    //  Zeitstrafe (z. B. von der Polizei erwischt) für alle Bestellungen
    penalty (sec: number)
    {
        this.orders.forEach((o) => { o.remainingSec = Math.max(1, o.remainingSec - sec); });
    }

    //  Alle Verstecke als Navi-Ziele (für die Zielauswahl)
    hideoutTargets (): NavTarget[]
    {
        return this.hideouts.map((h) => ({ id: h.boss.id, name: h.boss.name, icon: BOSS_ICON, x: h.x, y: h.y, kind: 'boss' }));
    }

    //  Automatisches Ziel für Navi und Richtungspfeil: eine Bestellung ist komplett -> deren Versteck
    //  (die dringendste zuerst); sonst das nächste offene Lokal mit fehlendem Essen.
    target (x: number, y: number): NavTarget | null
    {
        if (!this.orders.length)
        {
            return null;
        }

        const complete = this.orders.filter((o) => this.isComplete(o)).sort((a, b) => a.remainingSec - b.remainingSec);

        if (complete.length)
        {
            return hideoutTarget(complete[0]);
        }

        const dist = (s: ShopState) => Math.hypot(s.x - x, s.y - y);
        const candidates = this.shops.filter((s) => s.def.items.some((t) => this.missing(t) > 0));
        const open = candidates.filter((s) => s.cooldown === 0);
        const shop = (open.length ? open : candidates).sort((a, b) => dist(a) - dist(b))[0];

        return shop ? shopTarget(shop) : hideoutTarget(this.order!);
    }

    private createOrder (x: number, y: number): Order | null
    {
        const available = new Set(this.shops.flatMap((s) => s.def.items));
        const busy = new Set(this.orders.map((o) => o.boss.id));
        const hideouts = this.hideouts.filter((h) => !busy.has(h.boss.id) && h.boss.wants.some((t) => available.has(t)));

        if (!hideouts.length)
        {
            return null;
        }

        //  Einstieg: anfangs nur Bosse mit kurzer Strecke, die erlaubte Strecke wächst mit jeder Lieferung
        const t = this.tuning;
        const maxMeters = t.startMaxRouteMeters + this.state.deliveries * t.routeGrowthPerDelivery;
        const routeOf = (h: Hideout) =>
            this.routePx(h.boss.wants.filter((w) => available.has(w)), x, y, h.x, h.y) * this.metersPerPx;
        const near = hideouts.filter((h) => routeOf(h) <= maxMeters);
        const pool = near.length ? near : [hideouts.reduce((a, b) => (routeOf(a) <= routeOf(b) ? a : b))];

        const { boss, x: bossX, y: bossY } = pickWeighted(pool, (h) => h.boss.weight);
        const types = boss.wants.filter((w) => available.has(w));
        const total = boss.minItems + Math.floor(Math.random() * (boss.maxItems - boss.minItems + 1));
        const counts = new Map<FoodType, number>();

        for (let i = 0; i < total; i++)
        {
            const type = pick(types);
            counts.set(type, (counts.get(type) ?? 0) + 1);
        }

        const items = [...counts.entries()].map(([type, count]) => ({ type, count }));
        const timeLimitSec = this.timeLimit(boss, items, x, y, bossX, bossY);

        return {
            boss, bossX, bossY, items, timeLimitSec, remainingSec: timeLimitSec, line: pick(boss.orderLines),
            armed: false    // wer noch am Versteck steht, muss erst wegfahren
        };
    }

    //  Zeitlimit = baseTimeSec × (fixedShare + (1 − fixedShare) × Strecke / refRouteMeters) × timeFactor des Bosses.
    private timeLimit (boss: BossDef, items: OrderItem[], x: number, y: number, bossX: number, bossY: number): number
    {
        const t = this.tuning;
        const route = this.routePx(items.map((i) => i.type), x, y, bossX, bossY) * this.metersPerPx / t.refRouteMeters;
        const beginner = this.state.deliveries < t.beginnerDeliveries;
        const limit = t.baseTimeSec * (t.fixedShare + (1 - t.fixedShare) * route) * boss.timeFactor
            * (beginner ? t.beginnerTimeFactor : 1);

        return Math.max(beginner ? t.beginnerMinTimeSec : t.minTimeSec, Math.round(limit));
    }

    //  Geschätzte Strecke (px): Luftlinie Auto -> nächstes passendes Lokal je Essen (der Reihe nach) -> Versteck
    private routePx (types: FoodType[], x: number, y: number, bossX: number, bossY: number): number
    {
        let px = 0;
        let cx = x;
        let cy = y;

        for (const type of types)
        {
            const shops = this.shops.filter((s) => s.def.items.includes(type));
            const shop = shops.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];

            if (shop)
            {
                px += Math.hypot(shop.x - cx, shop.y - cy);
                cx = shop.x;
                cy = shop.y;
            }
        }

        return px + Math.hypot(bossX - cx, bossY - cy);
    }

    //  Abrechnung: warme Portionen voll, kalte mit coldMultiplier (pingelige Bosse: pickyColdMultiplier);
    //  Trinkgeld nur, wenn alles warm ankommt oder der Boss nicht pingelig ist.
    private deliver (order: Order)
    {
        const r = this.rewards;
        let reward = 0;
        let cold = 0;

        for (const item of order.items)
        {
            for (const portion of this.inventory.take(item.type, item.count))
            {
                const isCold = this.isCold(portion);
                cold += isCold ? 1 : 0;
                reward += r.perPortion * (isCold ? (order.boss.picky ? r.pickyColdMultiplier : r.coldMultiplier) : 1);
            }
        }

        const tip = cold > 0 && order.boss.picky ? 0 : order.boss.tipBonus;
        reward = Math.round(reward * (1 + tip));

        this.state.money += reward;
        this.state.respect += this.rewards.respectPerDelivery;
        this.state.deliveries++;
        this.orders.splice(this.orders.indexOf(order), 1);
        this.nextIn = Math.min(this.nextIn, this.tuning.nextOrderDelaySec);
        this.bus.emit(ORDER_DONE, {
            order, reward, cold, line: pick(cold > 0 ? order.boss.coldLines : order.boss.thanksLines)
        } satisfies Delivery);
    }

    private fail (order: Order)
    {
        this.state.strikes++;
        this.orders.splice(this.orders.indexOf(order), 1);
        this.bus.emit(ORDER_FAILED, order, pick(order.boss.angryLines));

        if (this.state.isOver)
        {
            this.bus.emit(GAME_OVER);
        }
    }
}
