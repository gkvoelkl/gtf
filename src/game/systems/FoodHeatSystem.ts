import type { Inventory, Portion } from './Inventory';

export interface HeatTuning
{
    coolPerSec: number;         // Prozentpunkte pro Sekunde
    coldThreshold: number;      // darunter gilt eine Portion als kalt
    iceMultiplier: number;      // Eis schmilzt so viel schneller
}

//  Wärme (§7.5): jede Portion kühlt von 100 % ab; unter coldThreshold ist sie kalt (halbes Geld,
//  Mama Taco zahlt gar nichts). Eis „kühlt“ doppelt so schnell – es schmilzt.
//  Warmhaltebox (Upgrade, später) = kleinerer Faktor `boxFactor`.
export class FoodHeatSystem
{
    boxFactor = 1;

    constructor (private tuning: HeatTuning, private inventory: Inventory)
    {
    }

    isCold (portion: Portion): boolean
    {
        return portion.heat < this.tuning.coldThreshold;
    }

    get coldThreshold (): number
    {
        return this.tuning.coldThreshold;
    }

    update (dt: number)
    {
        const t = this.tuning;

        for (const p of this.inventory.portions)
        {
            const rate = t.coolPerSec * this.boxFactor * (p.type === 'ice' ? t.iceMultiplier : 1);
            p.heat = Math.max(0, p.heat - rate * dt);
        }
    }
}
