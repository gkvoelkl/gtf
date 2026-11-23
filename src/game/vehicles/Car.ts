import { Math as PMath } from 'phaser';
import type { Passability, Vehicle } from '../map/Passability';

export interface CarTuning
{
    maxSpeed: number;
    accel: number;
    turnRate: number;
    brakeDecel: number;
    coastDecel: number;
    reverseMaxSpeed: number;
    reverseAccel: number;
    fullSteerSpeed: number;
    pivotSteer: number;
    hitboxPx: number;
}

//  Fahrbefehl eines Frames: throttle -1 (Bremse/Rückwärts) … 1 (Gas), steer -1 (links) … 1 (rechts).
export interface DriveCommand
{
    throttle: number;
    steer: number;
}

//  Ab diesem Winkel zum Ziel (Joystick) wird gebremst bzw. rückwärts gefahren statt gewendet.
const TURN_AROUND_ANGLE = PMath.DegToRad(120);
const STEER_GAIN = 2.5;

//  Arcade-Fahrphysik: Fahrtrichtung + Tempo, volle Haftung (Drift folgt in Meilenstein 3).
//  Kollision gegen das Befahrbarkeits-Raster, getrennt nach X und Y, damit man an Wänden entlanggleitet.
export class Car
{
    readonly sprite: Phaser.GameObjects.Image;

    heading = 0;    // Radiant, 0 = Osten, im Uhrzeigersinn (Phaser-Rotation)
    speed = 0;      // px/s entlang der Fahrtrichtung, negativ = rückwärts
    velocityX = 0;
    velocityY = 0;

    constructor (
        sprite: Phaser.GameObjects.Image,
        private tuning: CarTuning,
        private passability: Passability,
        private vehicle: Vehicle = 'car'
    )
    {
        this.sprite = sprite;
    }

    get x (): number { return this.sprite.x; }

    get y (): number { return this.sprite.y; }

    //  Joystick: in Richtung `angle` fahren, `magnitude` 0…1 = Gaspedal.
    commandToward (angle: number, magnitude: number): DriveCommand
    {
        const t = this.tuning;
        const diff = PMath.Angle.Wrap(angle - this.heading);
        const behind = Math.abs(diff) > TURN_AROUND_ANGLE;

        //  Ziel liegt hinten: schnell -> bremsen, langsam oder schon rückwärts -> rückwärts mit dem Heck voran
        if (behind && this.speed > t.fullSteerSpeed)
        {
            return { throttle: -magnitude, steer: PMath.Clamp(diff * STEER_GAIN, -1, 1) };
        }

        if (behind)
        {
            const rearDiff = PMath.Angle.Wrap(angle - this.heading - Math.PI);

            return { throttle: -magnitude, steer: PMath.Clamp(-rearDiff * STEER_GAIN, -1, 1) };
        }

        return { throttle: magnitude, steer: PMath.Clamp(diff * STEER_GAIN, -1, 1) };
    }

    update (cmd: DriveCommand, dt: number)
    {
        const t = this.tuning;

        //  Lenken wirkt mit Tempo; rückwärts kehrt die Lenkung um. Mit Gas lässt sich auch im Stand
        //  (z. B. mit der Nase an einer Wand) mit `pivotSteer` der vollen Rate eindrehen.
        const pivot = cmd.throttle * t.fullSteerSpeed * t.pivotSteer;
        const steerSpeed = Math.abs(pivot) > Math.abs(this.speed) ? pivot : this.speed;
        const steerFactor = Math.min(1, Math.abs(steerSpeed) / t.fullSteerSpeed) * Math.sign(steerSpeed);
        this.heading = PMath.Angle.Wrap(this.heading + cmd.steer * t.turnRate * steerFactor * dt);

        if (cmd.throttle > 0)
        {
            this.speed += (this.speed < 0 ? t.brakeDecel : t.accel) * cmd.throttle * dt;
        }
        else if (cmd.throttle < 0)
        {
            this.speed += (this.speed > 0 ? t.brakeDecel : t.reverseAccel) * cmd.throttle * dt;
        }
        else
        {
            const coast = t.coastDecel * dt;
            this.speed = Math.abs(this.speed) <= coast ? 0 : this.speed - Math.sign(this.speed) * coast;
        }

        this.speed = PMath.Clamp(this.speed, -t.reverseMaxSpeed, t.maxSpeed);

        const dx = Math.cos(this.heading) * this.speed * dt;
        const dy = Math.sin(this.heading) * this.speed * dt;
        const startX = this.sprite.x;
        const startY = this.sprite.y;

        this.moveAxis(dx, 0);
        this.moveAxis(0, dy);

        //  Nach einem Aufprall zählt nur, was tatsächlich gefahren wurde (frontal = Stillstand,
        //  streifend = Tempo bleibt teilweise erhalten).
        if (dt > 0)
        {
            this.velocityX = (this.sprite.x - startX) / dt;
            this.velocityY = (this.sprite.y - startY) / dt;

            if (this.sprite.x - startX !== dx || this.sprite.y - startY !== dy)
            {
                this.speed = this.velocityX * Math.cos(this.heading) + this.velocityY * Math.sin(this.heading);
            }
        }

        this.sprite.setRotation(this.heading);
    }

    //  Bewegung entlang einer Achse; bei Blockade bis an die Tile-Kante heranfahren.
    private moveAxis (dx: number, dy: number)
    {
        const half = this.tuning.hitboxPx / 2;
        const ts = this.passability.tileSize;
        const nx = this.sprite.x + dx;
        const ny = this.sprite.y + dy;

        if (!this.passability.isBoxBlocked(this.vehicle, nx, ny, half))
        {
            this.sprite.setPosition(nx, ny);

            return;
        }

        let sx = this.sprite.x;
        let sy = this.sprite.y;

        if (dx > 0) { sx = Math.floor((nx + half) / ts) * ts - half - 0.01; }
        if (dx < 0) { sx = Math.floor((nx - half) / ts + 1) * ts + half + 0.01; }
        if (dy > 0) { sy = Math.floor((ny + half) / ts) * ts - half - 0.01; }
        if (dy < 0) { sy = Math.floor((ny - half) / ts + 1) * ts + half + 0.01; }

        //  Nur übernehmen, wenn die Kante zwischen alter und neuer Position liegt und frei ist
        const between = dx !== 0
            ? (sx - this.sprite.x) * dx >= 0 && Math.abs(sx - this.sprite.x) <= Math.abs(dx)
            : (sy - this.sprite.y) * dy >= 0 && Math.abs(sy - this.sprite.y) <= Math.abs(dy);

        if (between && !this.passability.isBoxBlocked(this.vehicle, sx, sy, half))
        {
            this.sprite.setPosition(sx, sy);
        }
    }
}
