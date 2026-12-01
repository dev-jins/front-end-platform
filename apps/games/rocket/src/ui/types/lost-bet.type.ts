/** The player's bet that rode into a crash: shown on the slip until the next round opens. */
export interface LostBet {
    roundId: string;
    amount: string;
    /** Crash point. */
    x: number;
}
