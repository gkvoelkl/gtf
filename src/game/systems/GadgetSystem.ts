import type { Events } from 'phaser';
import { TEX_KETCHUP } from '../gfx/placeholders';
import type { Car } from '../vehicles/Car';
import type { PoliceSystem } from './PoliceSystem';

export interface KetchupTuning
{
    ammo: number;
    maxAmmo: number;
    regenSec: number;           // eine Bombe nachfüllen
    puddleRadiusPx: number;
    puddleSec: number;
    cooldownSec: number;
    dropBehindPx: number;
}

export interface HornTuning
{
    radiusPx: number;
    cooldownSec: number;
    startleSec: number;
}

export const KETCHUP_THROWN = 'ketchup-thrown';   // (ammoLeft)
export const KETCHUP_EMPTY = 'ketchup-empty';
export const HORN = 'horn';                       // (startledCount)

interface Puddle
{
    x: number;
    y: number;
    age: number;
    sprite: Phaser.GameObjects.Image;
}

//  Harmlose Waffen (§4): Rico wirft Ketchup-Bomben nach hinten – Streifenwagen schleudern in der Pfütze –
//  und die Hupe lässt nahe Streifenwagen erschrocken bremsen.
export class GadgetSystem
{
    ammo: number;
    regen = 0;                  // Fortschritt bis zur nächsten Bombe (s)

    private puddles: Puddle[] = [];
    private ketchupCooldown = 0;
    private hornCooldown = 0;

    constructor (
        private scene: Phaser.Scene,
        private ketchup: KetchupTuning,
        private horn: HornTuning,
        private police: PoliceSystem,
        private bus: Events.EventEmitter
    )
    {
        this.ammo = ketchup.ammo;
    }

    get maxAmmo (): number
    {
        return this.ketchup.maxAmmo;
    }

    throwKetchup (car: Car)
    {
        if (this.ketchupCooldown > 0)
        {
            return;
        }

        if (this.ammo <= 0)
        {
            this.bus.emit(KETCHUP_EMPTY);
            this.ketchupCooldown = this.ketchup.cooldownSec;

            return;
        }

        this.ammo--;
        this.ketchupCooldown = this.ketchup.cooldownSec;

        //  hinter das Fahrzeug
        const back = this.ketchup.dropBehindPx;
        const x = car.x - Math.cos(car.heading) * back;
        const y = car.y - Math.sin(car.heading) * back;
        const sprite = this.scene.add.image(x, y, TEX_KETCHUP).setDepth(6).setRotation(Math.random() * Math.PI * 2)
            .setScale(0.3);
        this.scene.tweens.add({ targets: sprite, scale: 1, duration: 180, ease: 'Back.Out' });
        this.puddles.push({ x, y, age: 0, sprite });
        this.bus.emit(KETCHUP_THROWN, this.ammo);
    }

    honk (car: Car)
    {
        if (this.hornCooldown > 0)
        {
            return;
        }

        this.hornCooldown = this.horn.cooldownSec;
        const count = this.police.startleAt(car.x, car.y, this.horn.radiusPx, this.horn.startleSec);
        this.bus.emit(HORN, count);
    }

    update (dt: number)
    {
        const k = this.ketchup;
        this.ketchupCooldown = Math.max(0, this.ketchupCooldown - dt);
        this.hornCooldown = Math.max(0, this.hornCooldown - dt);

        if (this.ammo < k.maxAmmo)
        {
            this.regen += dt;

            if (this.regen >= k.regenSec)
            {
                this.regen = 0;
                this.ammo++;
            }
        }
        else
        {
            this.regen = 0;
        }

        for (let i = this.puddles.length - 1; i >= 0; i--)
        {
            const p = this.puddles[i];
            p.age += dt;
            this.police.stunAt(p.x, p.y, k.puddleRadiusPx);

            if (p.age >= k.puddleSec)
            {
                p.sprite.destroy();
                this.puddles.splice(i, 1);
            }
            else if (p.age > k.puddleSec - 1)
            {
                p.sprite.setAlpha(k.puddleSec - p.age);
            }
        }
    }
}
