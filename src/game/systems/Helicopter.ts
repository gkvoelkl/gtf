import type { Events } from 'phaser';
import { ATLAS, SPRITE_SCALE } from '../gfx/sprites';
import type { Car } from '../vehicles/Car';
import type { WantedSystem } from './WantedSystem';

export interface HeliTuning
{
    fromStars: number;
    speed: number;              // px/s
    accel: number;              // px/s²
    lightRadiusPx: number;      // Suchkegel am Boden
    searchRadiusPx: number;     // kreist ohne Sicht um den letzten bekannten Ort
    donutEverySec: number;      // so oft macht der Pilot Donut-Pause …
    donutSec: number;           // … so lange (Licht aus)
    spawnDistPx: number;        // taucht so weit entfernt auf
}

export const HELI_ARRIVED = 'heli-arrived';
export const HELI_DONUT = 'heli-donut';         // (pause: boolean)

//  ★★★★ (§7.3): Hubschrauber mit Suchkegel. Fliegt über Häuser hinweg; wer im Licht steht, ist gesehen
//  (die Fahndung sinkt nicht, die Streifen erfahren die Position). Der Pilot isst regelmäßig einen
//  Donut – dann ist das Licht aus und man kann entwischen.
export class Helicopter
{
    seen = false;

    private active = false;
    private x = 0;
    private y = 0;
    private vx = 0;
    private vy = 0;
    private lastKnown: { x: number; y: number } | null = null;
    private orbit = 0;
    private donutTimer = 0;
    private donutPause = 0;
    private body?: Phaser.GameObjects.Image;
    private shadow?: Phaser.GameObjects.Ellipse;
    private light?: Phaser.GameObjects.Arc;
    private rotor?: Phaser.GameObjects.Graphics;

    constructor (private scene: Phaser.Scene, private tuning: HeliTuning, private wanted: WantedSystem,
        private bus: Events.EventEmitter)
    {
    }

    get position (): { x: number; y: number } | null
    {
        return this.active ? { x: this.x, y: this.y } : null;
    }

    reportAt (x: number, y: number)
    {
        this.lastKnown = { x, y };
    }

    //  Tarnung: Spur verloren (kreist am alten Ort, bis er einen wieder im Licht hat)
    loseTrack ()
    {
        this.lastKnown = null;
    }

    update (player: Car, dt: number)
    {
        const t = this.tuning;
        const want = this.wanted.stars >= t.fromStars;

        if (want && !this.active)
        {
            this.spawn(player);
        }

        if (!this.active)
        {
            this.seen = false;

            return;
        }

        //  Donut-Pause (nur im Einsatz, nicht beim Abfliegen)
        this.donutTimer += want ? dt : 0;

        if (this.donutPause > 0)
        {
            this.donutPause -= dt;

            if (this.donutPause <= 0 && want)
            {
                this.bus.emit(HELI_DONUT, false);
            }
        }
        else if (want && this.donutTimer >= t.donutEverySec)
        {
            this.donutTimer = 0;
            this.donutPause = t.donutSec;
            this.bus.emit(HELI_DONUT, true);
        }

        const lightOn = this.donutPause <= 0 && want;
        this.seen = lightOn && Math.hypot(player.x - this.x, player.y - this.y) <= t.lightRadiusPx;

        if (this.seen)
        {
            this.lastKnown = { x: player.x, y: player.y };
        }

        //  Ziel: wegfliegen (Fahndung gesunken), Spieler im Licht, sonst um den letzten bekannten Ort kreisen
        let gx: number;
        let gy: number;

        if (!want)
        {
            gx = this.x + this.vx * 3;
            gy = this.y + this.vy * 3 - 200;
        }
        else if (this.seen)
        {
            gx = player.x;
            gy = player.y;
        }
        else if (!this.lastKnown)
        {
            //  ohne Spur: langsam über der Altstadt kreisen, wo er gerade ist
            this.orbit += dt * 0.6;
            gx = this.x + Math.cos(this.orbit) * 60;
            gy = this.y + Math.sin(this.orbit) * 60;
        }
        else
        {
            this.orbit += dt * 0.9;
            gx = this.lastKnown.x + Math.cos(this.orbit) * t.searchRadiusPx;
            gy = this.lastKnown.y + Math.sin(this.orbit) * t.searchRadiusPx;
        }

        //  sanft beschleunigen, Höchsttempo begrenzen (in der Donut-Pause schwebt er nur)
        const speed = this.donutPause > 0 ? 0 : t.speed;
        const dx = gx - this.x;
        const dy = gy - this.y;
        const d = Math.hypot(dx, dy) || 1;
        const desiredX = dx / d * Math.min(speed, d * 2);
        const desiredY = dy / d * Math.min(speed, d * 2);
        const step = t.accel * dt;
        this.vx += Math.max(-step, Math.min(step, desiredX - this.vx));
        this.vy += Math.max(-step, Math.min(step, desiredY - this.vy));
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        this.draw(lightOn);

        //  abgeflogen und weit genug weg -> verschwinden
        if (!want && Math.hypot(player.x - this.x, player.y - this.y) > t.spawnDistPx)
        {
            this.despawn();
        }
    }

    private spawn (player: Car)
    {
        const angle = Math.random() * Math.PI * 2;
        this.x = player.x + Math.cos(angle) * this.tuning.spawnDistPx;
        this.y = player.y + Math.sin(angle) * this.tuning.spawnDistPx;
        this.vx = 0;
        this.vy = 0;
        this.active = true;
        this.donutTimer = 0;
        this.donutPause = 0;
        this.lastKnown = this.lastKnown ?? { x: player.x, y: player.y };

        this.light = this.scene.add.circle(0, 0, this.tuning.lightRadiusPx, 0xfff2a8, 0.28).setDepth(8)
            .setStrokeStyle(2, 0xfff2a8, 0.5);
        this.shadow = this.scene.add.ellipse(0, 0, 18, 8, 0x000000, 0.3).setDepth(8);
        this.body = this.scene.add.image(0, 0, ATLAS, 'heli').setScale(SPRITE_SCALE).setDepth(31);
        this.rotor = this.scene.add.graphics().setDepth(32);
        this.bus.emit(HELI_ARRIVED);
    }

    private despawn ()
    {
        this.active = false;
        this.seen = false;
        [this.light, this.shadow, this.body, this.rotor].forEach((o) => o?.destroy());
        this.light = this.shadow = this.body = this.rotor = undefined;
    }

    private draw (lightOn: boolean)
    {
        const heading = Math.atan2(this.vy, this.vx);
        this.light?.setPosition(this.x, this.y).setVisible(lightOn);
        this.shadow?.setPosition(this.x + 10, this.y + 12);
        //  „in der Luft“: Rumpf etwas über dem Lichtfleck
        this.body?.setPosition(this.x, this.y - 10).setRotation(Number.isFinite(heading) ? heading : 0);

        const spin = this.scene.time.now / 40;
        this.rotor?.clear().lineStyle(1.5, 0x222222, 0.8);

        for (let i = 0; i < 2; i++)
        {
            const a = spin + i * Math.PI / 2;
            this.rotor?.lineBetween(this.x - Math.cos(a) * 11, this.y - 10 - Math.sin(a) * 11,
                this.x + Math.cos(a) * 11, this.y - 10 + Math.sin(a) * 11);
        }
    }
}
