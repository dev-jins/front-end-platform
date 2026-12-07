/** One spin worked out by the dev engine. Amounts in cents, cells as `reel * 3 + row` (0-based). */
export interface EngineSpin {
    /** Every grid of the chain; the last one has no wins. `next` is the grid after the cascade. */
    steps: {
        grid: string[][];
        wins: { line: number; sym: string; count: number; amount: number; cells: number[] }[];
        win: number;
        mult: number;
        next: string[][];
    }[];
    trigger: "bonus" | "jackpot" | null;
}
