import { type CSSProperties, useEffect, useRef, useState } from "react";

import { formatX } from "../../../utils/format-x";
import { tierOf } from "../../../utils/tier-of";
import { Avatar } from "./avatar";
import type { BetRowItem } from "./types/bet-row-item.type";

/** Shrinks long numbers to fit their column, as the prototype's `--k`. */
const fit = (text: string, room: number): CSSProperties | undefined =>
    text.length > room ? ({ "--k": (room / text.length).toFixed(3) } as CSSProperties) : undefined;

/** One bet in the "All" tab: glows when it appears, flashes when that player cashes out. */
export function BetRow({ row, money }: { row: BetRowItem; money(amount: string): string }) {
    const [fresh, setFresh] = useState(true);
    const [justWon, setJustWon] = useState(false);
    const status = useRef(row.status);

    useEffect(() => {
        const timer = setTimeout(() => setFresh(false), 1700);
        return () => clearTimeout(timer);
    }, []);
    useEffect(() => {
        if (row.status === "won" && status.current !== "won") setJustWon(true);
        status.current = row.status;
    }, [row.status]);

    const x = row.x === null ? null : formatX(row.x);
    const win = row.win === null ? "-" : money(row.win);
    const bet = money(row.amount);
    const className = [
        "row",
        row.me && "me",
        row.status === "won" && "won",
        row.status === "lost" && "lost",
        fresh && "is-new",
        justWon && "is-won",
    ]
        .filter(Boolean)
        .join(" ");

    return (
        <div
            className={className}
            onAnimationEnd={(event) => {
                if (event.animationName === "rowGlow") setFresh(false);
                else if (event.animationName === "rowWinSoft") setJustWon(false);
            }}
        >
            <Avatar name={row.name} me={row.me} />
            <span className="nm">
                <b>{row.name}</b>
            </span>
            <span className="bt" style={fit(bet, 8)}>
                {bet}
            </span>
            <span className="xq">
                {x && row.x !== null ? (
                    <i data-t={tierOf(row.x)} style={fit(x, 6)}>
                        {x}
                    </i>
                ) : (
                    "-"
                )}
            </span>
            <span className="wn" style={fit(win, 7)}>
                {win}
            </span>
        </div>
    );
}
