import { BetRow } from "./bet-row";
import { EmptyState } from "./empty-state";
import type { BetRowItem } from "./types/bet-row-item.type";

const SHOWN = 40;

/** The "All" tab: this round's bets, biggest first. */
export function AllBets({ rows, money }: { rows: BetRowItem[]; money(amount: string): string }) {
    if (!rows.length) {
        return (
            <EmptyState
                icon="i-users"
                title="Waiting for the first bets"
                text="Players join while the round is open."
            />
        );
    }
    return (
        <>
            {rows.slice(0, SHOWN).map((row) => (
                <BetRow key={row.key} row={row} money={money} />
            ))}
            {rows.length > SHOWN && <div className="more">+ {rows.length - SHOWN} more players</div>}
        </>
    );
}
