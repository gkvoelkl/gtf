import type { Car, DriveCommand } from '../vehicles/Car';
import type { VirtualJoystick } from './VirtualJoystick';

//  Führt Tastatur (WASD/Pfeile: Fahrtrichtung auf dem Bildschirm) und Touch-Joystick (Richtung + Gas)
//  zu einem Fahrbefehl zusammen. Der Joystick hat Vorrang, solange er gehalten wird.
export class DriveInput
{
    private keys: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key> | null;

    //  Getter statt Referenz: der Joystick entsteht erst, wenn die parallel gestartete UIScene läuft.
    constructor (scene: Phaser.Scene, private getJoystick: () => VirtualJoystick | undefined)
    {
        this.keys = scene.input.keyboard
            ? scene.input.keyboard.addKeys({
                up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D'
            }) as DriveInput['keys']
            : null;
    }

    read (car: Car): DriveCommand
    {
        const joystick = this.getJoystick();

        if (joystick?.active)
        {
            return joystick.magnitude > 0
                ? car.commandToward(joystick.angle, joystick.magnitude)
                : { throttle: 0, steer: 0 };
        }

        const k = this.keys;

        if (!k)
        {
            return { throttle: 0, steer: 0 };
        }

        //  Bildschirm-bezogen wie der Joystick: ← fährt nach links, ↓ nach unten – egal, wohin das Auto
        //  gerade zeigt. Zwei Tasten ergeben die Diagonale; keine Taste = ausrollen.
        const axis = (neg: boolean, pos: boolean) => (pos ? 1 : 0) - (neg ? 1 : 0);
        const dx = axis(k.left.isDown || k.a.isDown, k.right.isDown || k.d.isDown);
        const dy = axis(k.up.isDown || k.w.isDown, k.down.isDown || k.s.isDown);

        return dx !== 0 || dy !== 0
            ? car.commandToward(Math.atan2(dy, dx), 1)
            : { throttle: 0, steer: 0 };
    }
}
