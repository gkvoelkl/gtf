import { Scene } from 'phaser';
import balance from '../../data/balance.json';
import lines from '../../data/lines.json';
import { GEODATA_ATTRIBUTION } from '../credits';
import { food, type FoodType, pick } from '../data/gameData';
import { VirtualJoystick } from '../input/VirtualJoystick';
import { type Delivery, type Order, ORDER_DONE, ORDER_FAILED, ORDER_INCOMPLETE, ORDER_NEW } from '../systems/OrderSystem';
import { getSettings } from '../settings';
import { HORN, KETCHUP_EMPTY, KETCHUP_THROWN } from '../systems/GadgetSystem';
import { HELI_ARRIVED, HELI_DONUT } from '../systems/Helicopter';
import { POLICE_STUNNED, ROADBLOCKS_CHANGED } from '../systems/PoliceSystem';
import { ROBBERY_END, ROBBERY_PORTION, ROBBERY_START, type RobberyEndReason, type ShopState } from '../systems/RobberySystem';
import { WANTED_CHANGED } from '../systems/WantedSystem';
import { ActionButtons } from '../ui/ActionButtons';
import { CatchWarning, CaughtBanner } from '../ui/CaughtBanner';
import { NaviPanel } from '../ui/NaviPanel';
import { OrderPanel } from '../ui/OrderPanel';
import { PhonePopup } from '../ui/PhonePopup';
import { type Line, SpeechBubble } from '../ui/SpeechBubble';
import { uiText } from '../ui/style';
import { TargetArrow } from '../ui/TargetArrow';
import { TargetPicker } from '../ui/TargetPicker';
import { Toasts } from '../ui/Toasts';
import { Minimap } from '../ui/Minimap';
import { WantedStars } from '../ui/WantedStars';
import {
    COP_SHOP, DISGUISED, GARAGE_REFUSED, type GameScene, LOOT_SEIZED, PICKLES, VEHICLE_CHANGED
} from './GameScene';


//  Sprüche der Kassierer beim Überfall (§11) – harmloser Slapstick
const CASHIER_LINES = [
    'Möchten Sie den Überfall als Menü?',
    'Mit Soße oder ohne Gnade?',
    'Bitte nicht drängeln, jeder wird ausgeraubt!'
];

//  Polizei-Funk und Sprüche (§4, §11)
const RADIO_LINES = [
    'Funk: „Verdächtige riechen nach Pommes. Ich wiederhole: nach Pommes.“',
    'Funk: „Pinkes Fahrzeug, Pizzakarton auf dem Dach. Alle Einheiten!“',
    'Funk: „Zentrale, wir brauchen mehr Donuts. Und Verstärkung.“'
];
const HORN_LINES = ['HUUUP!', 'Rosa: „Aus dem Weg, wir haben Pizza!“', 'TÖRÖÖÖ!'];

const MARGIN = 8;

//  HUD-Overlay über der GameScene (zoomt nicht mit): Geld, Strikes, Kofferraum, aktive Bestellung,
//  Handy-Popup, Richtungspfeil, Meldungen, Touch-Joystick, FPS, Quellenhinweis.
export class UIScene extends Scene
{
    joystick: VirtualJoystick;
    actions: ActionButtons;

    private gameScene: GameScene;
    private money: Phaser.GameObjects.Text;
    private strikes: Phaser.GameObjects.Text;
    private trunk: Phaser.GameObjects.Text;
    private fps: Phaser.GameObjects.Text;
    private credits: Phaser.GameObjects.Text;
    private orderPanels: OrderPanel[] = [];
    private shownOrders = -1;
    private navi: NaviPanel;
    private picker: TargetPicker;
    private hint: Phaser.GameObjects.Text;
    private phone: PhonePopup;
    private arrow: TargetArrow;
    private toasts: Toasts;
    private stars: WantedStars;
    private minimap: Minimap;
    private vehicleTag: Phaser.GameObjects.Text;
    private caught: CaughtBanner;
    private catchWarning: CatchWarning;
    private seizedUntil = 0;    // bis dahin erklärt die Hinweiszeile, warum das Navi zurück zum Lokal führt
    private uiScale = 1;
    private bubble: SpeechBubble;
    private nextBanter = 0;
    private warnedCold = false;

    constructor ()
    {
        super('UIScene');
    }

    create ()
    {
        this.gameScene = this.scene.get('GameScene') as GameScene;
        this.joystick = new VirtualJoystick(this, { radius: balance.touch.joystickRadius, deadZone: balance.touch.deadZone });

        const shadow = { stroke: '#000000', strokeThickness: 4 };
        this.money = this.add.text(MARGIN, MARGIN, '', { ...uiText(18, '#7dff8a', true), ...shadow }).setDepth(50);
        this.strikes = this.add.text(MARGIN, 0, '', uiText(18)).setDepth(50);
        this.trunk = this.add.text(MARGIN, 0, '', { ...uiText(12), ...shadow }).setDepth(50);

        this.arrow = new TargetArrow(this);
        //  bis zu zwei Bestellungen gleichzeitig (balance.orders.maxActive)
        this.orderPanels = Array.from({ length: balance.orders.maxActive }, () => new OrderPanel(this));
        this.shownOrders = -1;
        this.navi = new NaviPanel(this, () => this.openPicker());
        this.picker = new TargetPicker(this,
            (target) => this.gameScene.navigator.setManual(target),
            () => this.scene.resume('GameScene'));
        this.hint = this.add.text(0, 0, '', {
            ...uiText(13, '#ffe066', true), stroke: '#000000', strokeThickness: 4, align: 'center'
        }).setOrigin(0.5, 0).setDepth(50);
        this.input.keyboard?.on('keydown-N', () => this.openPicker());
        this.phone = new PhonePopup(this);
        this.toasts = new Toasts(this);
        this.actions = new ActionButtons(this);
        this.catchWarning = new CatchWarning(this);
        this.bubble = new SpeechBubble(this);
        this.nextBanter = this.time.now + 15000;
        this.warnedCold = false;
        this.caught = new CaughtBanner(this);
        this.stars = new WantedStars(this, balance.wanted.maxStars);
        this.minimap = new Minimap(this);
        this.vehicleTag = this.add.text(0, 0, '', {
            ...uiText(12, '#ffffff', true), backgroundColor: 'rgba(15,15,20,0.7)', padding: { x: 5, y: 2 }
        }).setOrigin(1, 0).setDepth(55);

        const resolution = Math.min(window.devicePixelRatio || 1, 3);
        this.fps = this.add.text(0, 0, '', {
            fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '11px', color: '#ffffff',
            backgroundColor: 'rgba(15,15,20,0.6)', padding: { x: 5, y: 2 }, resolution
        }).setOrigin(1, 1);
        this.credits = this.add.text(0, 0, GEODATA_ATTRIBUTION, {
            fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '9px', color: '#ffffff',
            backgroundColor: 'rgba(15,15,20,0.5)', padding: { x: 4, y: 2 }, resolution
        }).setAlpha(0.8);

        this.listen();

        this.scale.on('resize', this.layout, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
        this.layout();
    }

    update (time: number)
    {
        const g = this.gameScene;

        this.money.setText(`💰 ${g.state.money} €`);
        this.strikes.setText(Array.from({ length: g.state.strikesToLose }, (_v, i) => (i < g.state.strikes ? '😡' : '😐')).join(''));

        const loot = g.inventory.entries().map(([type, n]) => `${food(type).icon}×${n}`).join(' ');
        const space = g.vehicle === 'scooter' ? 'Roller-Box' : 'Kofferraum';
        const heat = g.inventory.total ? `  ${g.inventory.heat() < g.heat.coldThreshold ? '❄️' : '🔥'}${Math.round(g.inventory.heat())} %` : '';
        this.trunk.setText(`${space} ${g.inventory.total}/${g.inventory.capacity}${loot ? '  ' + loot : ''}${heat}`);
        this.stars.update(g.wanted.stars, g.wanted.fading, g.police.catchProgress, time);
        this.catchWarning.update(g.police.catchProgress, time);
        this.actions.update(g.gadgets.ammo);
        this.vehicleTag.setText(`${g.vehicle === 'scooter' ? '🛵 Roller' : '🚗 Klapperkiste'} · 🍅 ${g.gadgets.ammo}`);

        const orders = [...g.orders.orders].sort((a, b) => a.remainingSec - b.remainingSec);
        this.orderPanels.forEach((panel, i) => panel.update(orders[i] ?? null, g.inventory, g.heat.coldThreshold));

        if (orders.length !== this.shownOrders)
        {
            this.shownOrders = orders.length;
            this.layout();
        }
        //  Hilfen (Menü-Option): Navi-Panel und Hinweiszeile ausblendbar, der Richtungspfeil bleibt
        const helpers = getSettings().helpers;
        this.navi.update(helpers ? g.navigator.target : null, g.navigator.instruction, !!g.navigator.manual);
        this.updateBubble(time);

        const showMap = getSettings().minimap;
        this.minimap.container.setVisible(showMap);

        if (showMap)
        {
            this.minimap.update(g.minimapState(), time);
        }
        this.updateHint();
        this.arrow.update(g.targetInfo(), time);
        this.fps.setText(`${Math.round(this.game.loop.actualFps)} FPS`);
    }

    //  Sprechblasen: Zankereien zwischendurch, Warnung bei kaltem Essen
    private updateBubble (time: number)
    {
        const g = this.gameScene;
        const car = g.carScreen();
        this.bubble.update(car.x, car.y, this.uiScale);

        const anyCold = g.inventory.portions.some((p) => g.heat.isCold(p));

        if (!g.inventory.total)
        {
            this.warnedCold = false;
        }
        else if (anyCold && !this.warnedCold)
        {
            this.warnedCold = true;
            this.say('cold', true);
        }

        if (time >= this.nextBanter)
        {
            this.nextBanter = time + 25000 + Math.random() * 15000;
            this.say('banter');
        }
    }

    private say (topic: keyof typeof lines, force = false)
    {
        if (force || !this.bubble.busy)
        {
            this.bubble.say(pick(lines[topic] as Line[]));
        }
    }

    private openPicker ()
    {
        if (this.picker.isOpen)
        {
            return;
        }

        this.scene.pause('GameScene');
        this.picker.open(this.gameScene.navPlaces(), this.gameScene.navigator.manual, this.uiScale);
    }

    //  Einstiegshilfe: was als Nächstes zu tun ist – nur für die ersten Lieferungen
    private updateHint ()
    {
        const g = this.gameScene;
        const order = g.orders.order;
        let text = '';
        const target = g.navigator.auto;

        if (this.time.now < this.seizedUntil && order && target?.kind === 'shop')
        {
            text = `Beute weg – das Navi führt zurück zu ${target.name}.`;
        }
        else if (g.state.deliveries < balance.hints.untilDeliveries)
        {
            //  Immer das Ziel der Bestellung nennen, auch wenn im Navi gerade ein anderes Ziel gewählt ist
            if (!order)
            {
                text = '📱 Warte auf eine Bestellung …';
            }
            else if (g.robbery.active)
            {
                text = 'Stehen bleiben! Die Beute wird eingepackt …';
            }
            else if (g.orders.hasAll)
            {
                text = `Alles im Kofferraum – ab zu ${order.boss.name} und dort anhalten!`;
            }
            else if (target?.kind === 'shop')
            {
                text = `Fahr zu ${target.name} und halte im Kreis an – Überfall!`;
            }
            else if (target)
            {
                text = `Navi-Ziel: ${target.name}`;
            }
        }

        this.hint.setText(text).setVisible(text !== '' && getSettings().helpers);
    }

    //  Ereignisse der Spielsysteme -> Popup und Meldungen
    private listen ()
    {
        const bus = this.gameScene.bus;

        bus.on(ORDER_NEW, (order: Order) => this.phone.show(order));
        bus.on(ORDER_DONE, (d: Delivery) => {
            this.toasts.show(`+${d.reward} € · Respekt +${balance.rewards.respectPerDelivery}`, '#7dff8a');

            if (d.cold > 0)
            {
                this.toasts.show(d.order.boss.picky
                    ? `❄️ ${d.cold}× kalt – ${d.order.boss.name} zahlt dafür nichts!`
                    : `❄️ ${d.cold}× kalt – nur halbes Geld dafür.`, '#7dd3ff');
            }

            this.toasts.show(`${d.order.boss.name}: „${d.line}“`);
        });
        bus.on(ORDER_FAILED, (order: Order, line: string) => {
            const s = this.gameScene.state;
            this.toasts.show(`😡 Zu spät! Strike ${s.strikes}/${s.strikesToLose}`, '#ff4d4d');
            this.toasts.show(`${order.boss.name}: „${line}“`);
        });
        bus.on(DISGUISED, (name: string, before: number) => {
            this.toasts.show(`🥸 ${name}: Fahndung −${Math.min(before, balance.wanted.disguiseReduction)} ★`, '#7dd3ff');
            this.toasts.show('Funk: „Kein Verdächtiger in Sicht. Nur zwei Leute mit sehr schönem Schnurrbart.“');
        });
        bus.on(PICKLES, () => this.toasts.show('🥒 Gurke an der Scheibe! Lenkung wackelt …', '#9be36b'));
        bus.on(COP_SHOP, () => this.toasts.show('🍩 Donau-Donuts! Das ist das Stammlokal der Polizei – ★★★!', '#ff4d4d'));
        bus.on(ORDER_INCOMPLETE, () => this.toasts.show('Da fehlt noch was! Erst die Beute holen.', '#ffd400'));
        bus.on(ROBBERY_START, (shop: ShopState) => {
            this.toasts.show(`Überfall auf ${shop.def.name}! Stehen bleiben …`, '#ffd400');
            this.toasts.show(`Kasse: „${pick(CASHIER_LINES)}“`);
            this.say('robbery', true);
        });
        bus.on(ROBBERY_PORTION, (_shop: ShopState, type: FoodType) => this.toasts.show(`+1 ${food(type).icon}`, '#ffd400'));
        bus.on(WANTED_CHANGED, (stars: number) => {
            if (stars > 0)
            {
                this.toasts.show(`${'★'.repeat(stars)} Fahndung!`, '#ffd400');
            }

            if (stars === 1)
            {
                this.toasts.show(pick(RADIO_LINES));
                this.say('police');
            }
        });
        bus.on(LOOT_SEIZED, (lost: [FoodType, number][], penaltySec: number) => {
            this.caught.show(lost, penaltySec);
            this.seizedUntil = this.time.now + 9000;
            this.say('caught', true);
        });
        bus.on(KETCHUP_THROWN, () => {
            if (Math.random() < 0.4)
            {
                this.say('ketchup');
            }
        });
        bus.on(POLICE_STUNNED, () => this.toasts.show('🍅 Streife schleudert im Ketchup!', '#ff7070'));
        bus.on(KETCHUP_EMPTY, () => this.toasts.show('Kein Ketchup mehr – kommt gleich nach.', '#ff9f1a'));
        bus.on(HORN, (count: number) => this.toasts.show(count ? `${pick(HORN_LINES)} Streife erschrickt!` : pick(HORN_LINES)));
        bus.on(ROADBLOCKS_CHANGED, (kind: 'bridges' | 'exits', on: boolean) => {
            const where = kind === 'bridges' ? 'auf den Autobrücken' : 'an allen Altstadt-Ausgängen – nur Gassen sind noch frei';
            this.toasts.show(on ? `🚧 Straßensperren ${where}!` : 'Straßensperren aufgehoben.', on ? '#ff9f1a' : '#ffffff');
        });
        bus.on(HELI_ARRIVED, () => {
            this.toasts.show('🚁 Polizei-Hubschrauber! Raus aus dem Lichtkegel!', '#ff9f1a');
            this.toasts.show('Funk: „Hier Adler 1. Ich seh was Pinkes. Moment, ich ess noch auf.“');
        });
        bus.on(HELI_DONUT, (pause: boolean) => {
            this.toasts.show(pause
                ? '🍩 Der Pilot macht Donut-Pause – Licht aus, jetzt verschwinden!'
                : '🚁 Donut alle. Der Lichtkegel ist wieder an.', pause ? '#7dff8a' : '#ff9f1a');
        });
        bus.on(VEHICLE_CHANGED, (vehicle: string) => {
            this.toasts.show(vehicle === 'scooter'
                ? '🛵 Roller! Gassen, Steinerne Brücke und Stege frei – aber nur 3 Plätze.'
                : '🚗 Zurück in der Klapperkiste.', '#7dd3ff');
        });
        bus.on(GARAGE_REFUSED, (loot: number, capacity: number) => {
            this.toasts.show(`Zu viel Beute für den Roller (${loot}/${capacity}). Erst abliefern!`, '#ff9f1a');
        });
        bus.on(ROBBERY_END, (_shop: ShopState, portions: number, reason: RobberyEndReason) => {
            if (reason === 'full')
            {
                this.toasts.show('Kofferraum voll!', '#ff9f1a');
            }
            else if (reason === 'left' && portions === 0)
            {
                this.toasts.show('Überfall abgebrochen – zu früh losgefahren.');
            }
        });
    }

    private layout ()
    {
        const { width, height } = this.scale;

        //  UI-Maßstab aus balance.ui.scale, auf schmalen Bildschirmen so begrenzt, dass die Panels passen
        const s = Math.min(balance.ui.scale, (width - 2 * MARGIN) / balance.ui.panelBaseWidth);
        this.uiScale = s;

        for (const t of [this.money, this.strikes, this.trunk, this.hint])
        {
            t.setScale(s);
        }

        this.strikes.setPosition(MARGIN, this.money.y + this.money.displayHeight + 2);
        this.trunk.setPosition(MARGIN, this.strikes.y + this.strikes.displayHeight + 2);
        this.arrow.setScale(s);

        //  Bestellung oben mittig; auf schmalen Bildschirmen (Hochformat) unter der Geld-/Strike-Anzeige
        const panelHalf = 125 * s;
        const leftBlock = 130 * s;
        const narrow = width / 2 - panelHalf < leftBlock;
        const panelY = narrow ? this.trunk.y + this.trunk.displayHeight + 6 : MARGIN;
        let naviY = panelY;

        this.orderPanels.forEach((panel, i) => {
            panel.container.setPosition(width / 2, naviY).setScale(s);

            if (i < Math.max(1, this.shownOrders))
            {
                naviY += panel.height * s + 4;
            }
        });

        naviY += 2;
        this.navi.container.setPosition(width / 2, naviY).setScale(s);
        const below = naviY + this.navi.height * s;
        this.hint.setPosition(width / 2, below + 6).setWordWrapWidth(Math.min(360, (width - 24) / s));

        //  Handy-Popup unter Navi bzw. Minimap (die oben rechts liegt), je nachdem, was tiefer endet
        const mapBottom = getSettings().minimap ? MARGIN + 70 * s + this.minimap.size * s + 8 : 0;
        this.phone.place(width - MARGIN, Math.max(below + 30 * s, mapBottom), s);
        this.toasts.place(width / 2, below + 34 * s, s);

        this.credits.setWordWrapWidth(width - MARGIN * 2);
        this.credits.setPosition(MARGIN, height - this.credits.height - MARGIN);
        this.fps.setPosition(width - MARGIN, this.credits.y - 4);

        //  Erwischt-Warnung und -Einblendung in der Bildmitte (über dem Auto)
        this.catchWarning.place(width / 2, height * 0.42, s);
        this.caught.place(width / 2, height * 0.45, s);

        //  Sterne oben rechts, darunter das Fahrzeug; Aktions-Knöpfe unten rechts über FPS/Quellenhinweis
        this.stars.container.setPosition(width - MARGIN, MARGIN).setScale(s);
        this.vehicleTag.setPosition(width - MARGIN, MARGIN + 46 * s).setScale(s);
        //  Minimap oben rechts unter Sternen und Fahrzeug (kleiner auf schmalen Bildschirmen)
        const ms = Math.min(s, width / 3 / this.minimap.size);
        this.minimap.container.setPosition(width - MARGIN - this.minimap.size * ms, MARGIN + 70 * s).setScale(ms);
        this.actions.layout(width, height, s, height - this.fps.y + this.fps.height + 4);
    }
}
