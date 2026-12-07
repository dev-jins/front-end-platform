/** The bet as the chips show it. */
export interface BetView {
    /** Index into the bets of each fast amount. */
    fast: number[];
    selected: number;
    /** Chip colour gradient id suffix for a bet index. */
    tier(i: number): string;
    /** Short sum on a chip, e.g. 0.20 · 1 · 24. */
    label(i: number): string;
    /** Total bet, formatted, for screen readers. */
    aria(i: number): string;
}
