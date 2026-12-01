import type { Cashout, MyBet, MyBetRecord, RoundResult } from "@fep/protocol/crash";

import { formatX } from "../../../utils/format-x";
import { tierOf } from "../../../utils/tier-of";
import { EmptyState } from "./empty-state";

const hhmm = (ts: number) => new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** The "My" tab: the player's bets this session, newest first, with their results. */
export function MyBets({
    myBets,
    live,
    crashed,
    roundId,
    history,
    money,
    asMoney,
}: {
    myBets: MyBetRecord[];
    /** The player's bet in the round on screen; listed until its settled record arrives. */
    live: MyBet | null;
    crashed: boolean;
    roundId: string | undefined;
    history: RoundResult[];
    money(amount: string): string;
    asMoney(value: number): string;
}) {
    const current = live && !myBets.some((b) => b.roundId === live.roundId) ? live : null;
    if (!current && !myBets.length) {
        return (
            <EmptyState
                icon="i-ticket"
                title="No bets yet"
                text="Bets you place in this session show up here with their result."
            />
        );
    }
    // cashout: undefined = in play, null = lost.
    const items: { roundId: string; amount: string; ts: number; cashout: Cashout | null | undefined }[] = [
        ...(current ? [{ ...current, ts: Date.now(), cashout: current.cashout ?? (crashed ? null : undefined) }] : []),
        ...myBets,
    ];
    return (
        <>
            {items.map((item) => {
                const crash = history.find((h) => h.roundId === item.roundId)?.crashPoint;
                const cx = crash === undefined ? null : Number(crash);
                const inPlay = item.cashout === undefined;
                const net = inPlay ? 0 : Number(item.cashout?.win ?? 0) - Number(item.amount);
                return (
                    <div className="mg" key={`${item.roundId}-${item.ts}`}>
                        <div className="mg-gh">
                            <span className="mg-rd">
                                <b>Round #{item.roundId}</b>
                                <small>
                                    {hhmm(item.ts)}
                                    {cx !== null ? (
                                        <>
                                            {" "}
                                            · crashed at{" "}
                                            <span className="mg-x" data-t={tierOf(cx)}>
                                                {formatX(cx)}
                                            </span>
                                        </>
                                    ) : item.roundId === roundId ? (
                                        " · in flight"
                                    ) : null}
                                </small>
                            </span>
                            {inPlay ? (
                                <b className="mg-in">in play</b>
                            ) : (
                                <b className={net >= 0 ? "mg-pos" : "mg-neg"}>
                                    {net >= 0 ? "+" : "−"}
                                    {asMoney(Math.abs(net))}
                                </b>
                            )}
                        </div>
                        <div className="mg-sub">
                            <span className="mg-slip">Bet</span>
                            <span>{money(item.amount)}</span>
                            <span className="mg-arrow" aria-hidden="true">
                                →
                            </span>
                            {inPlay ? (
                                <>
                                    <span className="mg-in">in play</span>
                                    <span />
                                </>
                            ) : item.cashout ? (
                                <>
                                    <span className="mg-x" data-t={tierOf(Number(item.cashout.multiplier))}>
                                        {formatX(Number(item.cashout.multiplier))}
                                    </span>
                                    <b className="mg-pos">+{money(item.cashout.win)}</b>
                                </>
                            ) : (
                                <>
                                    <span className="mg-lost">lost</span>
                                    <b className="mg-neg">−{money(item.amount)}</b>
                                </>
                            )}
                        </div>
                    </div>
                );
            })}
        </>
    );
}
