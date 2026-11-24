import type { Events } from 'phaser';

export interface WantedTuning
{
    decayDelaySec: number;      // so lange außer Sicht, bis die Fahndung sinkt
    decayPerSec: number;        // Sterne pro Sekunde
    disguiseReduction: number;  // Tarnung (Meilenstein 4)
    maxStars: number;           // Meilenstein 3: bis ★★★
}

export const WANTED_CHANGED = 'wanted-changed';   // (stars: number)

//  Fahndungsstufe 0 … maxStars (als Kommazahl, angezeigt werden ganze Sterne aufgerundet).
//  Steigt durch Überfälle; sinkt erst, wenn die Polizei einen eine Zeit lang nicht sieht.
export class WantedSystem
{
    level = 0;

    private unseen = 0;
    private lastStars = 0;

    constructor (private tuning: WantedTuning, private bus: Events.EventEmitter)
    {
    }

    get stars (): number
    {
        return Math.min(this.tuning.maxStars, Math.ceil(this.level - 1e-6));
    }

    //  Anteil bis zum Abbau (für die blinkenden Sterne im HUD): 0 = gerade gesehen, 1 = baut ab
    get fading (): number
    {
        return this.level > 0 ? Math.min(1, this.unseen / this.tuning.decayDelaySec) : 0;
    }

    add (amount: number)
    {
        this.level = Math.min(this.tuning.maxStars, this.level + amount);
        this.unseen = 0;
        this.emitIfChanged();
    }

    //  mindestens so viele Sterne (Donau-Donuts: sofort ★★★)
    raiseTo (stars: number)
    {
        this.add(Math.max(0, Math.min(this.tuning.maxStars, stars) - this.level));
    }

    //  Tarnung: Sterne abziehen
    reduce (stars: number)
    {
        this.level = Math.max(0, this.level - stars);
        this.unseen = 0;
        this.emitIfChanged();
    }

    clear ()
    {
        this.level = 0;
        this.unseen = 0;
        this.emitIfChanged();
    }

    //  seen: hat irgendein Streifenwagen den Spieler gerade im Blick?
    update (seen: boolean, dt: number)
    {
        if (this.level <= 0)
        {
            return;
        }

        this.unseen = seen ? 0 : this.unseen + dt;

        if (this.unseen >= this.tuning.decayDelaySec)
        {
            this.level = Math.max(0, this.level - this.tuning.decayPerSec * dt);
        }

        this.emitIfChanged();
    }

    private emitIfChanged ()
    {
        if (this.stars !== this.lastStars)
        {
            this.lastStars = this.stars;
            this.bus.emit(WANTED_CHANGED, this.stars);
        }
    }
}
