import type { FoodType } from '../data/gameData';

export interface Portion
{
    type: FoodType;
    heat: number;       // 100 = frisch erbeutet, 0 = eiskalt (FoodHeatSystem)
}

//  Kofferraum: erbeutete Portionen mit Wärme, begrenzt durch den Stauraum des Fahrzeugs.
export class Inventory
{
    readonly portions: Portion[] = [];

    constructor (public capacity: number)
    {
    }

    get total (): number
    {
        return this.portions.length;
    }

    get isFull (): boolean
    {
        return this.total >= this.capacity;
    }

    count (type: FoodType): number
    {
        return this.portions.filter((p) => p.type === type).length;
    }

    add (type: FoodType, heat = 100): boolean
    {
        if (this.isFull)
        {
            return false;
        }

        this.portions.push({ type, heat });

        return true;
    }

    //  Nimmt die wärmsten n Portionen eines Essens heraus (Lieferung) und gibt sie zurück
    take (type: FoodType, n: number): Portion[]
    {
        const taken = this.portions
            .filter((p) => p.type === type)
            .sort((a, b) => b.heat - a.heat)
            .slice(0, n);

        for (const p of taken)
        {
            this.portions.splice(this.portions.indexOf(p), 1);
        }

        return taken;
    }

    clear ()
    {
        this.portions.length = 0;
    }

    //  Zusammengefasst je Essen (für Anzeigen)
    entries (): [FoodType, number][]
    {
        const counts = new Map<FoodType, number>();
        this.portions.forEach((p) => counts.set(p.type, (counts.get(p.type) ?? 0) + 1));

        return [...counts.entries()];
    }

    //  Durchschnittswärme eines Essens (bzw. aller Portionen), 0 wenn leer
    heat (type?: FoodType): number
    {
        const list = type ? this.portions.filter((p) => p.type === type) : this.portions;

        return list.length ? list.reduce((s, p) => s + p.heat, 0) / list.length : 0;
    }
}
