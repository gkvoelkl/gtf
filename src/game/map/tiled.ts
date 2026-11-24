//  Hilfen für die Tiled-Objektebenen `objects` und `labels`.
import { Math as PMath } from 'phaser';

export type LabelKind = 'street' | 'plaza' | 'area' | 'landmark';

export interface MapLabel
{
    text: string;
    kind: LabelKind;
    x: number;          // Mittelpunkt in Weltpixeln
    y: number;
    rotation: number;   // Radiant, im Uhrzeigersinn
    repeat: boolean;    // Wiederholung derselben Beschriftung (dichter fürs Spiel)
}

export interface MapMarker
{
    key: string;
    name: string;
    type: string;
    note: string;
    x: number;
    y: number;
}

//  Lesbare Bezeichnungen der Tile-Typen (Tileset-Property `kind`)
export const TILE_KIND_LABELS: Record<string, string> = {
    water: 'Wasser',
    shore: 'Ufer',
    road: 'Straße',
    alley: 'Gasse',
    plaza: 'Platz',
    footpath: 'Fußweg',
    grass: 'Grünfläche',
    building_a: 'Gebäude',
    building_b: 'Gebäude',
    landmark: 'Landmarke',
    bridge_stone: 'Steinerne Brücke',
    bridge_iron: 'Brücke',
    footbridge: 'Steg',
    rail: 'Gleise'
};

function getProperty<T> (obj: Phaser.Types.Tilemaps.TiledObject, name: string, fallback: T): T
{
    const props = obj.properties as { name: string; value: unknown }[] | undefined;
    const prop = props?.find((p) => p.name === name);

    return prop ? prop.value as T : fallback;
}

//  Tiled speichert Textobjekte mit linker oberer Ecke und dreht um diese Ecke.
export function readLabels (map: Phaser.Tilemaps.Tilemap): MapLabel[]
{
    const layer = map.getObjectLayer('labels');

    if (!layer)
    {
        return [];
    }

    return layer.objects.map((obj) => {
        const a = PMath.DegToRad(obj.rotation ?? 0);
        const w = obj.width ?? 0;
        const h = obj.height ?? 0;
        const text = (obj.text as { text?: string } | undefined)?.text ?? obj.name;

        return {
            text,
            kind: (obj.type || 'street') as LabelKind,
            x: (obj.x ?? 0) + Math.cos(a) * w / 2 - Math.sin(a) * h / 2,
            y: (obj.y ?? 0) + Math.sin(a) * w / 2 + Math.cos(a) * h / 2,
            rotation: a,
            repeat: getProperty(obj, 'repeat', false)
        };
    });
}

export function readMarkers (map: Phaser.Tilemaps.Tilemap): MapMarker[]
{
    const layer = map.getObjectLayer('objects');

    if (!layer)
    {
        return [];
    }

    return layer.objects
        .filter((obj) => obj.type !== 'landmark')
        .map((obj) => ({
            key: getProperty(obj, 'key', obj.name),
            name: obj.name,
            type: obj.type,
            note: getProperty(obj, 'note', ''),
            x: obj.x ?? 0,
            y: obj.y ?? 0
        }));
}
