//  Einstellungen und Highscore im localStorage. Jeder Zugriff in try/catch: privates Surfen,
//  gesperrter Speicher oder kaputte Daten dürfen das Spiel nie stören – dann gelten die Standardwerte.

export type ControlScheme = 'screen' | 'classic';

export interface Settings
{
    controls: ControlScheme;    // 'screen' = Richtung auf dem Bildschirm (Standard), 'classic' = Gas/Lenken
    helpers: boolean;           // Navi und Hinweiszeile
    minimap: boolean;
}

export interface Highscore
{
    money: number;
    deliveries: number;
}

const SETTINGS_KEY = 'gtf.settings';
const HIGHSCORE_KEY = 'gtf.highscore';
const DEFAULTS: Settings = { controls: 'screen', helpers: true, minimap: true };

function read<T> (key: string): Partial<T> | null
{
    try
    {
        const raw = window.localStorage.getItem(key);

        return raw ? JSON.parse(raw) as Partial<T> : null;
    }
    catch
    {
        return null;
    }
}

function write (key: string, value: unknown)
{
    try
    {
        window.localStorage.setItem(key, JSON.stringify(value));
    }
    catch
    {
        //  nicht speicherbar (z. B. privates Fenster) – Einstellung gilt nur für diese Sitzung
    }
}

let current: Settings = { ...DEFAULTS, ...read<Settings>(SETTINGS_KEY) };

export function getSettings (): Settings
{
    return current;
}

export function updateSettings (change: Partial<Settings>): Settings
{
    current = { ...current, ...change };
    write(SETTINGS_KEY, current);

    return current;
}

export function getHighscore (): Highscore
{
    const h = read<Highscore>(HIGHSCORE_KEY);

    return { money: Number(h?.money) || 0, deliveries: Number(h?.deliveries) || 0 };
}

//  true, wenn es ein neuer Rekord (nach Geld) ist
export function submitHighscore (money: number, deliveries: number): boolean
{
    const best = getHighscore();

    if (money <= best.money)
    {
        return false;
    }

    write(HIGHSCORE_KEY, { money, deliveries });

    return true;
}
