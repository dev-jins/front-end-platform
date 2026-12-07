import { BIG_WINS } from "../constants/big-wins";

/** The highest celebration tier a win reaches, or null below the first. */
export function bigWinTier(win: number, totalBet: number): (typeof BIG_WINS)[number] | null {
    let tier: (typeof BIG_WINS)[number] | null = null;
    for (const b of BIG_WINS) if (totalBet > 0 && win >= b.x * totalBet) tier = b;
    return tier;
}
