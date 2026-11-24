//  Gemeinsame Textstile des HUD (Bildschirmpixel, scharf auf hochauflösenden Displays).

export const UI_FONT = 'Arial, Helvetica, sans-serif';
export const UI_PINK = '#ff3ea5';
export const UI_PANEL = 0x0f0f14;

export function uiText (size: number, color = '#ffffff', bold = false): Phaser.Types.GameObjects.Text.TextStyle
{
    return {
        fontFamily: UI_FONT,
        fontSize: `${size}px`,
        fontStyle: bold ? 'bold' : 'normal',
        color,
        //  doppelt aufgelöst: HUD-Elemente werden mit dem UI-Maßstab (balance.ui.scale) vergrößert
        resolution: Math.min((window.devicePixelRatio || 1) * 2, 4)
    };
}

export function formatTime (sec: number): string
{
    const s = Math.max(0, Math.ceil(sec));

    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
