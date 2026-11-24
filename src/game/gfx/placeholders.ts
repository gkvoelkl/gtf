//  Platzhalter-Grafiken, zur Laufzeit gezeichnet (eigene Pixel-Art folgt später).

export const TEX_PLAYER_CAR = 'car-player';

//  Karosserie der Klapperkiste; die Textur ist 1 px größer (Schatten nach Südosten).
export const PLAYER_CAR_BODY = { width: 13, height: 7 };

//  Klapperkiste von Rico & Rosa: 13 × 7 px (≈ 4 × 2,2 m), Front zeigt nach Osten (Rotation 0).
export function createPlaceholderTextures (scene: Phaser.Scene)
{
    if (scene.textures.exists(TEX_PLAYER_CAR))
    {
        return;
    }

    const { width: w, height: h } = PLAYER_CAR_BODY;
    const g = scene.make.graphics({}, false);

    g.fillStyle(0x000000, 0.35).fillRect(1, 1, w, h);          // Schatten
    g.fillStyle(0xff3ea5).fillRect(0, 0, w, h);                // Karosserie (GTF-Pink)
    g.fillStyle(0xb81d72).fillRect(0, 0, w, 1).fillRect(0, h - 1, w, 1);
    g.fillStyle(0x2a2f45).fillRect(8, 1, 2, h - 2);            // Windschutzscheibe
    g.fillStyle(0x3d4466).fillRect(2, 1, 2, h - 2);            // Heckscheibe
    g.fillStyle(0xe8508f).fillRect(4, 1, 4, h - 2);            // Dach
    g.fillStyle(0x7a5a2a).fillRect(5, 2, 2, 3);                // Pizzakarton auf dem Dach
    g.fillStyle(0xfff6b0).fillRect(w - 1, 1, 1, 1).fillRect(w - 1, h - 2, 1, 1);   // Scheinwerfer
    g.fillStyle(0xd01818).fillRect(0, 1, 1, 1).fillRect(0, h - 2, 1, 1);           // Rücklichter

    g.generateTexture(TEX_PLAYER_CAR, w + 1, h + 1);
    g.destroy();
}
