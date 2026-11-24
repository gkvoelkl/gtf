//  Typisierter Zugriff auf die Spieldaten in src/data/ (Lokale, Bosse, Essen).
import bossesJson from '../../data/bosses.json';
import foodsJson from '../../data/foods.json';
import shopsJson from '../../data/shops.json';

export type FoodType = keyof typeof foodsJson;

export interface FoodInfo
{
    label: string;
    icon: string;
}

export interface ShopDef
{
    id: string;         // = `key` des Markers in der Objekt-Ebene
    name: string;
    items: FoodType[];
    enabled: boolean;
    note: string;
    special?: 'pickles' | 'moving' | 'copShop';   // Gurkenwurf · fahrender Truck · Polizei-Stammlokal
    stops?: string;     // Marker-Typ der Haltepunkte (fahrender Laden)
}

export interface BossDef
{
    id: string;         // = `key` des Markers in der Objekt-Ebene
    name: string;
    initials: string;
    color: string;
    wants: FoodType[];
    minItems: number;
    maxItems: number;
    timeFactor: number;
    tipBonus: number;
    picky: boolean;     // pingelig: kaltes Essen zahlt nichts (Mama Taco)
    weight: number;     // Häufigkeit (Veganer-Boss: selten)
    orderLines: string[];
    thanksLines: string[];
    angryLines: string[];
    coldLines: string[];
}

export const FOODS = foodsJson as Record<FoodType, FoodInfo>;
export const SHOPS = shopsJson as ShopDef[];
export const BOSSES = bossesJson as BossDef[];

export function food (type: FoodType): FoodInfo
{
    return FOODS[type];
}

export function pick<T> (list: readonly T[]): T
{
    return list[Math.floor(Math.random() * list.length)];
}

//  Zufallsauswahl nach Gewicht
export function pickWeighted<T> (list: readonly T[], weight: (item: T) => number): T
{
    const total = list.reduce((s, item) => s + weight(item), 0);
    let r = Math.random() * total;

    for (const item of list)
    {
        r -= weight(item);

        if (r <= 0)
        {
            return item;
        }
    }

    return list[list.length - 1];
}
