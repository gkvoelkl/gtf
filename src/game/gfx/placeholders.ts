//  Platzhalter-Grafiken, zur Laufzeit gezeichnet (eigene Pixel-Art folgt später).

export const TEX_PLAYER_CAR = 'car-player';

//  Klapperkiste von Rico & Rosa: 16 × 9 px (≈ 5 × 2,8 m), Front zeigt nach Osten (Rotation 0).
export function createPlaceholderTextures (scene: Phaser.Scene)
{
    if (scene.textures.exists(TEX_PLAYER_CAR))
    {
        return;
    }

    const g = scene.make.graphics({}, false);

    g.fillStyle(0x000000, 0.35).fillRect(1, 1, 16, 9);         // Schatten
    g.fillStyle(0xff3ea5).fillRect(0, 0, 16, 9);               // Karosserie (GTF-Pink)
    g.fillStyle(0xb81d72).fillRect(0, 0, 16, 1).fillRect(0, 8, 16, 1);
    g.fillStyle(0x2a2f45).fillRect(9, 1, 3, 7);                // Windschutzscheibe
    g.fillStyle(0x3d4466).fillRect(3, 1, 2, 7);                // Heckscheibe
    g.fillStyle(0xe8508f).fillRect(5, 1, 4, 7);                // Dach
    g.fillStyle(0xfff6b0).fillRect(15, 1, 1, 2).fillRect(15, 6, 1, 2);   // Scheinwerfer
    g.fillStyle(0xd01818).fillRect(0, 1, 1, 2).fillRect(0, 6, 1, 2);     // Rücklichter
    g.fillStyle(0x7a5a2a).fillRect(6, 3, 2, 3);                // Pizzakarton auf dem Dach

    g.generateTexture(TEX_PLAYER_CAR, 17, 10);
    g.destroy();
}
