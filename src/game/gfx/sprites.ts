//  Pixel-Art-Sprites aus dem Atlas public/sprites/sprites.png (erzeugt von tools/sprites.py).
//  Fahrzeuge und Ladenfronten sind doppelt aufgelöst gezeichnet und werden mit SPRITE_SCALE dargestellt.

export const ATLAS = 'sprites';
export const SPRITE_SCALE = 0.5;

export type VehicleSprite = 'player' | 'scooter' | 'police';

//  Frame je Fahrzeug und Größe der Karosserie (ohne 2 px Schatten) im Atlas
const VEHICLES: Record<VehicleSprite, { frame: string; w: number; h: number }> = {
    player: { frame: 'car_player', w: 26, h: 14 },
    scooter: { frame: 'scooter', w: 16, h: 8 },
    police: { frame: 'car_police_a', w: 26, h: 14 }
};

export const POLICE_FRAMES = ['car_police_a', 'car_police_b'];   // Blaulicht abwechselnd

//  Ursprung = Mitte der Karosserie (der Schatten ragt nach Südosten über den Frame hinaus)
function origin (kind: VehicleSprite): [number, number]
{
    const v = VEHICLES[kind];

    return [(v.w / 2) / (v.w + 2), (v.h / 2) / (v.h + 2)];
}

export function addVehicle (scene: Phaser.Scene, x: number, y: number, kind: VehicleSprite): Phaser.GameObjects.Image
{
    return scene.add.image(x, y, ATLAS, VEHICLES[kind].frame).setScale(SPRITE_SCALE).setOrigin(...origin(kind));
}

export function setVehicle (image: Phaser.GameObjects.Image, kind: VehicleSprite)
{
    image.setTexture(ATLAS, VEHICLES[kind].frame).setOrigin(...origin(kind));
}

export function hasFrame (scene: Phaser.Scene, frame: string): boolean
{
    return scene.textures.exists(ATLAS) && scene.textures.get(ATLAS).has(frame);
}
