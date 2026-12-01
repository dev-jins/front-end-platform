import type { Cashout, MyBet } from "@fep/protocol/crash";

/** Round moments the skin reacts to (scene effects, sounds, toasts), derived from store changes by `watchRound`. */
export interface RoundHandlers {
    /** A new round is open for bets (or the first round seen after connecting). */
    onRoundOpen?(roundId: string): void;
    /** The flight started. `bet`: the player's bet riding it. */
    onLaunch?(bet: MyBet | null): void;
    /** The player's bet was cashed out; server values. */
    onCashOut?(cashout: Cashout, bet: MyBet): void;
    /** Other players cashed out since the last update; the highest multiplier among them. */
    onOtherCashOut?(multiplier: number): void;
    /** The round crashed. `lost`: the player's bet that was still riding. */
    onCrash?(crashPoint: number, lost: MyBet | null): void;
}
