import type { RoundResult } from "@fep/protocol/crash";
import { type RefObject, useState } from "react";
import { createPortal } from "react-dom";

import { formatX } from "../../utils/format-x";
import { tierOf } from "../../utils/tier-of";
import { Icon } from "./icon";

export interface HistoryRailProps {
    history: RoundResult[];
    /** The card the tooltip is positioned in. */
    card: RefObject<HTMLElement | null>;
    onRound(roundId: string): void;
    onHistory(): void;
}

const SHOWN = 30;
const clock = (ts: number) => new Date(ts).toLocaleTimeString("en-GB");

/** Strip of the last crash points, newest first; hover for the time, click for the round. */
export function HistoryRail({ history, card, onRound, onHistory }: HistoryRailProps) {
    const [tip, setTip] = useState<{ round: RoundResult; left: number; top: number } | null>(null);

    const show = (round: RoundResult, target: HTMLElement) => {
        const c = card.current?.getBoundingClientRect();
        const r = target.getBoundingClientRect();
        if (!c) return;
        setTip({ round, left: Math.max(8, r.left - c.left), top: r.bottom - c.top + 8 });
    };

    return (
        <>
            <nav className="rail" aria-label="Previous rounds">
                <ol className="rail-list" onScroll={() => setTip(null)}>
                    {history.slice(0, SHOWN).map((round, k) => {
                        const x = Number(round.crashPoint);
                        return (
                            <li key={round.roundId} data-t={tierOf(x)} className={k === 0 ? "enter" : undefined}>
                                <button
                                    className="hp"
                                    type="button"
                                    aria-label={`Round ${round.roundId} crashed at ${formatX(x)}`}
                                    onMouseEnter={(event) => show(round, event.currentTarget)}
                                    onMouseLeave={() => setTip(null)}
                                    onFocus={(event) => show(round, event.currentTarget)}
                                    onBlur={() => setTip(null)}
                                    onClick={() => {
                                        setTip(null);
                                        onRound(round.roundId);
                                    }}
                                >
                                    {formatX(x)}
                                </button>
                            </li>
                        );
                    })}
                </ol>
                <button className="rail-more" type="button" aria-label="Round history" onClick={onHistory}>
                    <Icon id="i-history" />
                </button>
            </nav>
            {tip &&
                card.current &&
                createPortal(
                    <div className="tip" style={{ left: tip.left, top: tip.top }}>
                        <b>
                            Round #{tip.round.roundId} · {formatX(Number(tip.round.crashPoint))}
                        </b>
                        <span>{clock(tip.round.ts)}</span>
                    </div>,
                    card.current
                )}
        </>
    );
}
