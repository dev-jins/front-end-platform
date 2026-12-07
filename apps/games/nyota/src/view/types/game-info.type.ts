/** What the view needs from game init, read once. */
export interface GameInfo {
    bets: string[];
    lineCount: number;
    /** 0-based rows per line. */
    lines: number[][];
    symbols: string[];
    /** Symbol → win × line bet, index = symbols in a row − 1. */
    pays: Record<string, number[]>;
    planets: { variant: string; symbol: string; freespins: number; multiplier: number }[];
    jackpots: { name: string; x: number }[];
    money(amount: number): string;
    homeUrl: string | null;
}
