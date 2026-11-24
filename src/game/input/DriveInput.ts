import { Input } from 'phaser';
import type { ActionState } from '../ui/ActionButtons';
import type { Car, DriveCommand } from '../vehicles/Car';
import type { VirtualJoystick } from './VirtualJoystick';

//  Touch-Bedienelemente aus der UIScene (entstehen erst, wenn die parallel gestartete Szene läuft)
export interface TouchControls
{
    joystick?: VirtualJoystick;
    actions?: ActionState;
}

//  Einmal-Aktionen eines Frames (Taste gedrückt bzw. Knopf angetippt)
export interface FrameActions
{
    ketchup: boolean;
    horn: boolean;
}

type KeyName = 'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd' | 'space' | 'shift' | 'h';

//  Führt Tastatur (WASD/Pfeile: Fahrtrichtung auf dem Bildschirm; Leertaste Ketchup, Shift Drift, H Hupe)
//  und Touch (Joystick + Knöpfe) zu Fahrbefehl und Aktionen zusammen. Der Joystick hat Vorrang.
export class DriveInput
{
    private keys: Record<KeyName, Phaser.Input.Keyboard.Key> | null;

    constructor (scene: Phaser.Scene, private getTouch: () => TouchControls)
    {
        this.keys = scene.input.keyboard
            ? scene.input.keyboard.addKeys({
                up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D',
                space: 'SPACE', shift: 'SHIFT', h: 'H'
            }) as DriveInput['keys']
            : null;
    }

    read (car: Car): DriveCommand
    {
        const touch = this.getTouch();
        const k = this.keys;
        const drift = !!touch.actions?.drift || !!k?.shift.isDown;
        const joystick = touch.joystick;

        if (joystick?.active)
        {
            return joystick.magnitude > 0
                ? { ...car.commandToward(joystick.angle, joystick.magnitude), drift }
                : { throttle: 0, steer: 0, drift };
        }

        if (!k)
        {
            return { throttle: 0, steer: 0, drift };
        }

        //  Bildschirm-bezogen wie der Joystick: ← fährt nach links, ↓ nach unten – egal, wohin das Auto
        //  gerade zeigt. Zwei Tasten ergeben die Diagonale; keine Taste = ausrollen.
        const axis = (neg: boolean, pos: boolean) => (pos ? 1 : 0) - (neg ? 1 : 0);
        const dx = axis(k.left.isDown || k.a.isDown, k.right.isDown || k.d.isDown);
        const dy = axis(k.up.isDown || k.w.isDown, k.down.isDown || k.s.isDown);

        return dx !== 0 || dy !== 0
            ? { ...car.commandToward(Math.atan2(dy, dx), 1), drift }
            : { throttle: 0, steer: 0, drift };
    }

    //  Einmal-Aktionen seit dem letzten Aufruf (Knopf-Antipper werden dabei verbraucht)
    actions (): FrameActions
    {
        const touch = this.getTouch().actions;
        const k = this.keys;
        const result = {
            ketchup: (touch?.ketchup ?? 0) > 0 || (!!k && Input.Keyboard.JustDown(k.space)),
            horn: (touch?.horn ?? 0) > 0 || (!!k && Input.Keyboard.JustDown(k.h))
        };

        if (touch)
        {
            touch.ketchup = 0;
            touch.horn = 0;
        }

        return result;
    }
}
