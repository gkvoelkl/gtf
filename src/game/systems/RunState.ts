//  Spielstand einer Runde: Geld, Respekt, Strikes, Lieferungen.
export class RunState
{
    money = 0;
    respect = 0;
    strikes = 0;
    deliveries = 0;

    constructor (readonly strikesToLose: number)
    {
    }

    get isOver (): boolean
    {
        return this.strikes >= this.strikesToLose;
    }
}
