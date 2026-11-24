//  Platzhalter-Grafiken, zur Laufzeit gezeichnet (eigene Pixel-Art folgt später).
//  Alle Fahrzeuge zeigen mit der Front nach Osten (Rotation 0); die Textur ist 1 px größer (Schatten).

export const TEX_PLAYER_CAR = 'car-player';
export const TEX_SCOOTER = 'scooter-player';
export const TEX_POLICE = ['car-police-a', 'car-police-b'];   // Blaulicht abwechselnd
export const TEX_KETCHUP = 'ketchup-puddle';
export const TEX_HELI = 'heli-police';

//  Karosserie der Klapperkiste und des Streifenwagens: 13 × 7 px (≈ 4 × 2,2 m)
export const PLAYER_CAR_BODY = { width: 13, height: 7 };
//  Roller: 8 × 4 px
export const SCOOTER_BODY = { width: 8, height: 4 };

export function createPlaceholderTextures (scene: Phaser.Scene)
{
    if (scene.textures.exists(TEX_PLAYER_CAR))
    {
        return;
    }

    //  Klapperkiste mit Pizzakarton auf dem Dach
    drawCar(scene, TEX_PLAYER_CAR, 0xff3ea5, 0xb81d72, 0xe8508f, (g) => g.fillStyle(0x7a5a2a).fillRect(5, 2, 2, 3));

    TEX_POLICE.forEach((key, i) => {
        drawCar(scene, key, 0xf4f6fb, 0x9aa3b5, 0x1f3f8f, (g, _w, h) => {
            //  Lichtbalken: abwechselnd blau/rot leuchtend
            g.fillStyle(i === 0 ? 0x3fa9ff : 0x5a1010).fillRect(6, 1, 1, Math.ceil(h / 2) - 1);
            g.fillStyle(i === 0 ? 0x10305a : 0xff4040).fillRect(6, Math.ceil(h / 2), 1, Math.floor(h / 2) - 1);
        });
    });

    //  Roller: schmal, Fahrer mit Helm
    const { width: sw, height: sh } = SCOOTER_BODY;
    const s = scene.make.graphics({}, false);
    s.fillStyle(0x000000, 0.35).fillRect(1, 1, sw, sh);
    s.fillStyle(0x2ad4c4).fillRect(0, 1, sw, sh - 2);
    s.fillStyle(0x1a1a1a).fillRect(0, 0, 2, sh).fillRect(sw - 2, 0, 2, sh);   // Reifen
    s.fillStyle(0xff3ea5).fillRect(3, 0, 3, sh);                               // Helm (Rosa)
    s.fillStyle(0xfff6b0).fillRect(sw - 1, 1, 1, 2);
    s.generateTexture(TEX_SCOOTER, sw + 1, sh + 1);
    s.destroy();

    //  Ketchup-Pfütze (Weltgröße 24 px ≈ Pfützenradius 12)
    const k = scene.make.graphics({}, false);
    k.fillStyle(0xb3001b, 0.9).fillCircle(12, 12, 10).fillCircle(6, 9, 5).fillCircle(18, 15, 5).fillCircle(14, 5, 4);
    k.fillStyle(0xff4a4a, 0.8).fillCircle(10, 10, 3);
    k.generateTexture(TEX_KETCHUP, 24, 24);
    k.destroy();

    //  Polizei-Hubschrauber (von oben, Front nach Osten): Kanzel, Rumpf, Heckausleger
    const h = scene.make.graphics({}, false);
    h.fillStyle(0x1f3f8f).fillEllipse(9, 5, 12, 8);
    h.fillStyle(0xf4f6fb).fillRect(0, 4, 6, 2).fillRect(0, 2, 2, 6);
    h.fillStyle(0x9fd3ff).fillEllipse(12, 5, 4, 5);
    h.generateTexture(TEX_HELI, 16, 10);
    h.destroy();
}

function drawCar (scene: Phaser.Scene, key: string, body: number, edge: number, roof: number,
    extra: (g: Phaser.GameObjects.Graphics, w: number, h: number) => void)
{
    const { width: w, height: h } = PLAYER_CAR_BODY;
    const g = scene.make.graphics({}, false);

    g.fillStyle(0x000000, 0.35).fillRect(1, 1, w, h);          // Schatten
    g.fillStyle(body).fillRect(0, 0, w, h);                    // Karosserie
    g.fillStyle(edge).fillRect(0, 0, w, 1).fillRect(0, h - 1, w, 1);
    g.fillStyle(0x2a2f45).fillRect(8, 1, 2, h - 2);            // Windschutzscheibe
    g.fillStyle(0x3d4466).fillRect(2, 1, 2, h - 2);            // Heckscheibe
    g.fillStyle(roof).fillRect(4, 1, 4, h - 2);                // Dach
    extra(g, w, h);
    g.fillStyle(0xfff6b0).fillRect(w - 1, 1, 1, 1).fillRect(w - 1, h - 2, 1, 1);   // Scheinwerfer
    g.fillStyle(0xd01818).fillRect(0, 1, 1, 1).fillRect(0, h - 2, 1, 1);           // Rücklichter

    g.generateTexture(key, w + 1, h + 1);
    g.destroy();
}

//  Ursprung so, dass der Mittelpunkt der Karosserie (ohne Schatten) auf der Position liegt
export function bodyOrigin (body: { width: number; height: number }): [number, number]
{
    return [(body.width / 2) / (body.width + 1), (body.height / 2) / (body.height + 1)];
}
