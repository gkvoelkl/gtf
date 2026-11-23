import type { Car, DriveCommand } from '../vehicles/Car';
import type { VirtualJoystick } from './VirtualJoystick';

//  Führt Tastatur (WASD/Pfeile: Gas, Bremse, Lenken) und Touch-Joystick (Richtung + Gas)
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

        const axis = (neg: boolean, pos: boolean) => (pos ? 1 : 0) - (neg ? 1 : 0);

        return {
            throttle: axis(k.down.isDown || k.s.isDown, k.up.isDown || k.w.isDown),
            steer: axis(k.left.isDown || k.a.isDown, k.right.isDown || k.d.isDown)
        };
    }
}
