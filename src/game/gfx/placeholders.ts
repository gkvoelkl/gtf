//  Zur Laufzeit gezeichnete Grafiken (Fahrzeuge, Figuren und Lokale kommen aus dem Sprite-Atlas, siehe sprites.ts).

export const TEX_KETCHUP = 'ketchup-puddle';

export function createPlaceholderTextures (scene: Phaser.Scene)
{
    if (scene.textures.exists(TEX_KETCHUP))
    {
        return;
    }

    //  Ketchup-Pfütze (Weltgröße 24 px ≈ Pfützenradius 12)
    const k = scene.make.graphics({}, false);
    k.fillStyle(0xb3001b, 0.9).fillCircle(12, 12, 10).fillCircle(6, 9, 5).fillCircle(18, 15, 5).fillCircle(14, 5, 4);
    k.fillStyle(0xff4a4a, 0.8).fillCircle(10, 10, 3);
    k.generateTexture(TEX_KETCHUP, 24, 24);
    k.destroy();
}
