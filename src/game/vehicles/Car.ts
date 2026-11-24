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
    steerResponse: number;          // Einschlag-Änderung pro Sekunde (1 = voll)
    highSpeedSteerLoss: number;     // Anteil weniger Lenkung bei Höchsttempo
    hitboxPx: number;
    cornerNudgePx: number;
    nudgeSpeed: number;             // px/s seitliches Umrutschen an Ecken
    surfaceSpeed: Record<string, number>;   // Tempo-Faktor je Untergrund (`kind`), fehlend = 1
    driftGrip: number;              // rad/s, mit der die Fahrtrichtung beim Driften der Schnauze folgt
    driftTurnBoost: number;         // Lenk-Faktor beim Driften
    driftDrag: number;              // Tempoverlust pro Sekunde beim Driften (Anteil)
    driftBoost: number;             // Schub nach dem Drift (Faktor auf das Tempo, auch über maxSpeed)
    driftBoostSec: number;
    driftMinSec: number;            // so lange muss gedriftet werden, damit es Schub gibt
    gripRegain: number;             // rad/s, mit der die Fahrtrichtung ohne Drift der Schnauze folgt
}

//  Fahrbefehl eines Frames: throttle -1 (Bremse/Rückwärts) … 1 (Gas), steer -1 (links) … 1 (rechts).
export interface DriveCommand
{
    throttle: number;
    steer: number;
    drift?: boolean;
}

//  Ab diesem Winkel zum Ziel (Joystick) wird gebremst bzw. rückwärts gefahren statt gewendet.
const TURN_AROUND_ANGLE = PMath.DegToRad(120);
const STEER_GAIN = 2.5;

//  Arcade-Fahrphysik: Schnauze (heading) und Fahrtrichtung (moveAngle) mit Tempo. Normal volle Haftung
//  (Fahrtrichtung = Schnauze); beim Driften hinkt die Fahrtrichtung hinterher, das Auto rutscht und
//  bekommt danach Schub. Kollision gegen das Befahrbarkeits-Raster, getrennt nach X und Y.
export class Car
{
    readonly sprite: Phaser.GameObjects.Image;

    heading = 0;    // Radiant, 0 = Osten, im Uhrzeigersinn (Phaser-Rotation)
    speed = 0;      // px/s entlang der Fahrtrichtung, negativ = rückwärts
    steer = 0;      // aktueller Lenkeinschlag -1 … 1
    moveAngle = 0;  // tatsächliche Fahrtrichtung (beim Driften ≠ heading)
    velocityX = 0;
    velocityY = 0;
    drifting = false;
    boostTimer = 0;

    private driftTime = 0;
    private wobbleTimer = 0;
    private wobbleAmount = 0;

    constructor (
        sprite: Phaser.GameObjects.Image,
        private tuning: CarTuning,
        private passability: Passability,
        private vehicleType: Vehicle = 'car'
    )
    {
        this.sprite = sprite;
    }

    get vehicle (): Vehicle
    {
        return this.vehicleType;
    }

    get maxSpeed (): number
    {
        return this.tuning.maxSpeed;
    }

    get hitbox (): number
    {
        return this.tuning.hitboxPx;
    }

    //  Fahrzeugwechsel (Garage): anderes Raster (Roller darf durch Gassen), andere Fahrwerte
    setVehicle (vehicle: Vehicle, tuning: CarTuning)
    {
        this.vehicleType = vehicle;
        this.tuning = tuning;
        this.speed = 0;
    }

    //  Lenk-Wackler (Gurke an der Scheibe, Burger Kaiser): zufälliges Zucken der Lenkung für `sec` Sekunden
    wobble (sec: number, amount: number)
    {
        this.wobbleTimer = sec;
        this.wobbleAmount = amount;
    }

    //  Fahrwerte tauschen, ohne anzuhalten (z. B. aggressivere Polizei ab ★★)
    setTuning (tuning: CarTuning)
    {
        this.tuning = tuning;
    }

    setHeading (angle: number)
    {
        this.heading = angle;
        this.moveAngle = angle;
        this.sprite.setRotation(angle);
    }

    //  Seitlich wegschieben (Zusammenstoß mit anderem Fahrzeug), mit Wand-Kollision
    push (dx: number, dy: number)
    {
        this.moveAxis(dx, 0, false, 0);
        this.moveAxis(0, dy, false, 0);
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

        //  Lenkeinschlag folgt dem Befehl mit begrenzter Geschwindigkeit (kein Zucken bei Tastatur/Joystick)
        let wantSteer = cmd.steer;

        if (this.wobbleTimer > 0)
        {
            this.wobbleTimer -= dt;
            wantSteer = PMath.Clamp(wantSteer + Math.sin(this.wobbleTimer * 17) * this.wobbleAmount, -1, 1);
        }

        this.steer += PMath.Clamp(wantSteer - this.steer, -t.steerResponse * dt, t.steerResponse * dt);

        //  Drift: beginnt nur mit Tempo; beim Loslassen nach driftMinSec gibt es Schub
        const wantsDrift = !!cmd.drift && this.speed > t.fullSteerSpeed;

        if (this.drifting && !wantsDrift && this.driftTime >= t.driftMinSec)
        {
            this.boostTimer = t.driftBoostSec;
            this.speed = Math.max(this.speed, t.maxSpeed * t.driftBoost);
        }

        this.drifting = wantsDrift;
        this.driftTime = wantsDrift ? this.driftTime + dt : 0;
        this.boostTimer = Math.max(0, this.boostTimer - dt);

        //  Lenken wirkt mit Tempo; rückwärts kehrt die Lenkung um. Mit Gas lässt sich auch im Stand
        //  (z. B. mit der Nase an einer Wand) mit `pivotSteer` der vollen Rate eindrehen.
        //  Bei hohem Tempo lenkt das Auto etwas weniger stark ein (`highSpeedSteerLoss`).
        const pivot = cmd.throttle * t.fullSteerSpeed * t.pivotSteer;
        const steerSpeed = Math.abs(pivot) > Math.abs(this.speed) ? pivot : this.speed;
        const steerFactor = Math.min(1, Math.abs(steerSpeed) / t.fullSteerSpeed) * Math.sign(steerSpeed);
        const speedLoss = 1 - t.highSpeedSteerLoss * Math.min(1, Math.abs(this.speed) / t.maxSpeed);
        const turn = t.turnRate * (this.drifting ? t.driftTurnBoost : 1);
        this.heading = PMath.Angle.Wrap(this.heading + this.steer * turn * speedLoss * steerFactor * dt);

        //  Fahrtrichtung: volle Haftung, beim Driften folgt sie der Schnauze nur langsam
        if (this.drifting)
        {
            const lag = PMath.Angle.Wrap(this.heading - this.moveAngle);
            this.moveAngle = PMath.Angle.Wrap(this.moveAngle + PMath.Clamp(lag, -t.driftGrip * dt, t.driftGrip * dt));
            this.speed *= Math.max(0, 1 - t.driftDrag * dt);
        }
        else
        {
            //  Haftung kommt schnell, aber nicht schlagartig zurück (kein Sprung nach dem Drift)
            const lag = PMath.Angle.Wrap(this.heading - this.moveAngle);
            this.moveAngle = PMath.Angle.Wrap(this.moveAngle + PMath.Clamp(lag, -t.gripRegain * dt, t.gripRegain * dt));
        }

        if (cmd.throttle > 0 && !this.drifting)
        {
            this.speed += (this.speed < 0 ? t.brakeDecel : t.accel) * cmd.throttle * dt;
        }
        else if (cmd.throttle < 0 && !this.drifting)
        {
            this.speed += (this.speed > 0 ? t.brakeDecel : t.reverseAccel) * cmd.throttle * dt;
        }
        else if (!this.drifting)
        {
            const coast = t.coastDecel * dt;
            this.speed = Math.abs(this.speed) <= coast ? 0 : this.speed - Math.sign(this.speed) * coast;
        }

        //  Untergrund begrenzt das Tempo (Gasse, Gras …); darüber wird sanft heruntergebremst
        const surface = t.surfaceSpeed[this.passability.kindAtWorld(this.sprite.x, this.sprite.y)] ?? 1;
        const maxFwd = t.maxSpeed * surface * (this.boostTimer > 0 ? t.driftBoost : 1);
        const maxRev = t.reverseMaxSpeed * surface;

        if (this.speed > maxFwd)
        {
            this.speed = Math.max(maxFwd, this.speed - t.brakeDecel * dt);
        }
        else if (this.speed < -maxRev)
        {
            this.speed = Math.min(-maxRev, this.speed + t.brakeDecel * dt);
        }

        const dx = Math.cos(this.moveAngle) * this.speed * dt;
        const dy = Math.sin(this.moveAngle) * this.speed * dt;
        const startX = this.sprite.x;
        const startY = this.sprite.y;

        this.moveAxis(dx, 0, Math.abs(dx) >= Math.abs(dy), dt);
        this.moveAxis(0, dy, Math.abs(dy) > Math.abs(dx), dt);

        //  Nach einem Aufprall zählt nur, was tatsächlich gefahren wurde (frontal = Stillstand,
        //  streifend = Tempo bleibt teilweise erhalten).
        if (dt > 0)
        {
            this.velocityX = (this.sprite.x - startX) / dt;
            this.velocityY = (this.sprite.y - startY) / dt;

            if (this.sprite.x - startX !== dx || this.sprite.y - startY !== dy)
            {
                this.speed = this.velocityX * Math.cos(this.moveAngle) + this.velocityY * Math.sin(this.moveAngle);
            }
        }

        this.sprite.setRotation(this.heading);
    }

    //  Bewegung entlang einer Achse; bei Blockade bis an die Tile-Kante heranfahren und – wenn das die
    //  Hauptfahrtrichtung ist – knapp verfehlte Ecken/Einfahrten seitlich umrutschen.
    private moveAxis (dx: number, dy: number, mainAxis: boolean, dt: number)
    {
        const half = this.tuning.hitboxPx / 2;
        const ts = this.passability.tileSize;
        const nx = this.sprite.x + dx;
        const ny = this.sprite.y + dy;

        if (!this.passability.isBoxBlocked(this.vehicleType, nx, ny, half))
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

        if (between && !this.passability.isBoxBlocked(this.vehicleType, sx, sy, half))
        {
            this.sprite.setPosition(sx, sy);
        }

        if (mainAxis)
        {
            this.slipAroundCorner(Math.sign(dx), Math.sign(dy), dt);
        }
    }

    //  Liegt eine freie Durchfahrt höchstens `cornerNudgePx` seitlich versetzt, schiebt das Auto
    //  sich mit `nudgeSpeed` dorthin, statt an der Hauskante hängen zu bleiben.
    private slipAroundCorner (dirX: number, dirY: number, dt: number)
    {
        const { hitboxPx, cornerNudgePx, nudgeSpeed } = this.tuning;
        const half = hitboxPx / 2;
        const { x, y } = this.sprite;
        const blocked = (cx: number, cy: number) => this.passability.isBoxBlocked(this.vehicleType, cx, cy, half);

        for (let offset = 1; offset <= cornerNudgePx; offset++)
        {
            for (const side of [-1, 1])
            {
                //  seitlich versetzt einen Pixel weiter in Fahrtrichtung frei?
                const ox = dirY !== 0 ? side * offset : 0;
                const oy = dirX !== 0 ? side * offset : 0;

                if (blocked(x + ox + dirX, y + oy + dirY))
                {
                    continue;
                }

                const step = Math.min(offset, nudgeSpeed * dt);
                const nx = x + Math.sign(ox) * step;
                const ny = y + Math.sign(oy) * step;

                if (!blocked(nx, ny))
                {
                    this.sprite.setPosition(nx, ny);
                }

                return;
            }
        }
    }
}
