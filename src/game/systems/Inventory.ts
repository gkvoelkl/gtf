import type { FoodType } from '../data/gameData';

//  Kofferraum: erbeutete Portionen je Essen, begrenzt durch den Stauraum des Fahrzeugs.
export class Inventory
{
    private counts = new Map<FoodType, number>();

    constructor (public capacity: number)
    {
    }

    get total (): number
    {
        let sum = 0;
        this.counts.forEach((n) => { sum += n; });

        return sum;
    }

    get isFull (): boolean
    {
        return this.total >= this.capacity;
    }

    count (type: FoodType): number
    {
        return this.counts.get(type) ?? 0;
    }

    add (type: FoodType, n = 1): boolean
    {
        if (this.total + n > this.capacity)
        {
            return false;
        }

        this.counts.set(type, this.count(type) + n);

        return true;
    }

    remove (type: FoodType, n: number)
    {
        const left = this.count(type) - n;

        if (left > 0)
        {
            this.counts.set(type, left);
        }
        else
        {
            this.counts.delete(type);
        }
    }

    clear ()
    {
        this.counts.clear();
    }

    entries (): [FoodType, number][]
    {
        return [...this.counts.entries()];
    }
}
