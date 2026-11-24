import type { TargetInfo } from '../scenes/GameScene';
import { uiText } from './style';

const ORBIT = 44;           // Abstand des Pfeils vom Auto (Bildschirmpixel)
const HIDE_BELOW_M = 25;    // am Ziel angekommen -> Pfeil ausblenden
const COLORS = { shop: 0xff3ea5, boss: 0xffd400 };

//  Richtungspfeil: kreist um das Auto und zeigt zum aktuellen Ziel (Lokal oder Versteck), mit Entfernung.
export class TargetArrow
{
    private gfx: Phaser.GameObjects.Graphics;
    private label: Phaser.GameObjects.Text;
    private scale = 1;

    constructor (scene: Phaser.Scene)
    {
        this.gfx = scene.add.graphics().setDepth(40);
        this.label = scene.add.text(0, 0, '', {
            ...uiText(11, '#ffffff', true), stroke: '#000000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(41);
    }

    setScale (scale: number)
    {
        this.scale = scale;
        this.label.setScale(scale);
    }

    update (info: TargetInfo | null, time: number)
    {
        const g = this.gfx.clear();

        if (!info || info.meters < HIDE_BELOW_M)
        {
            this.label.setVisible(false);

            return;
        }

        const angle = Math.atan2(info.targetY - info.carY, info.targetX - info.carX);
        const s = this.scale;
        const pulse = (1 + 0.08 * Math.sin(time / 150)) * s;
        const cx = info.carX + Math.cos(angle) * ORBIT * s;
        const cy = info.carY + Math.sin(angle) * ORBIT * s;
        const len = 13 * pulse;
        const wing = 8 * pulse;
        const point = (a: number, r: number) => ({ x: cx + Math.cos(angle + a) * r, y: cy + Math.sin(angle + a) * r });
        const tip = point(0, len);
        const left = point(2.5, wing);
        const right = point(-2.5, wing);

        g.fillStyle(0x000000, 0.5).fillTriangle(tip.x + 1, tip.y + 2, left.x + 1, left.y + 2, right.x + 1, right.y + 2);
        g.fillStyle(COLORS[info.kind], 1).fillTriangle(tip.x, tip.y, left.x, left.y, right.x, right.y);
        g.lineStyle(1.5, 0xffffff, 1).strokeTriangle(tip.x, tip.y, left.x, left.y, right.x, right.y);

        const lx = info.carX + Math.cos(angle) * (ORBIT + 22) * s;
        const ly = info.carY + Math.sin(angle) * (ORBIT + 22) * s;
        this.label.setVisible(true).setPosition(lx, ly).setText(`${Math.round(info.meters)} m`);
    }
}
