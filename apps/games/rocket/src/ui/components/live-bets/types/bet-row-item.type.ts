/** One row of the "All" tab: another player's bet, or the player's own ("You"). */
export interface BetRowItem {
    key: string;
    me: boolean;
    name: string;
    amount: string;
    status: "in" | "won" | "lost";
    x: number | null;
    win: string | null;
}
