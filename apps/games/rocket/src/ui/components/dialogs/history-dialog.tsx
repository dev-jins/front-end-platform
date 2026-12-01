import type { RoundResult } from "@fep/protocol/crash";
import { useState } from "react";

import { formatX } from "../../../utils/format-x";
import { tierOf } from "../../../utils/tier-of";
import { Modal } from "./modal";
import { Summary } from "./summary";

type SortKey = "time" | "x";

/** Last rounds: median, share that reached 2x, best, and a sortable table. */
export function HistoryDialog({
    history,
    onRound,
    onClose,
}: {
    history: RoundResult[];
    onRound(roundId: string): void;
    onClose(): void;
}) {
    const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "x", dir: -1 });
    const last = history.slice(0, 60);
    const xs = last.map((h) => Number(h.crashPoint)).sort((a, b) => a - b);
    const median = xs[Math.floor(xs.length / 2)] ?? 0;
    const share2 = xs.length ? Math.round((xs.filter((x) => x >= 2).length / xs.length) * 100) : 0;
    const best = xs.at(-1) ?? 0;
    const value = (h: RoundResult) => (sort.key === "x" ? Number(h.crashPoint) : h.ts);
    const rows = last.slice().sort((a, b) => (value(a) - value(b)) * sort.dir || b.ts - a.ts);

    const th = (key: SortKey, label: string) => {
        const on = sort.key === key;
        return (
            <th className={on ? "on" : undefined} aria-sort={on ? (sort.dir < 0 ? "descending" : "ascending") : "none"}>
                <button
                    type="button"
                    onClick={() => setSort(on ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: -1 })}
                >
                    {label}
                    <span className="ar" aria-hidden="true">
                        {on ? (sort.dir < 0 ? "↓" : "↑") : "↕"}
                    </span>
                </button>
            </th>
        );
    };

    return (
        <Modal title="Round history" onClose={onClose}>
            <Summary
                label={`Last ${last.length} rounds · median`}
                big={formatX(median)}
                right={
                    <>
                        <span className="msum-lb">Reached 2x</span>
                        <b className="msum-x">{share2}%</b>
                        <span className="msum-note">best {formatX(best)}</span>
                    </>
                }
                share={share2 / 100}
            />
            <div className="htable-wrap">
                <table className="htable">
                    <thead>
                        <tr>
                            <th>Round</th>
                            {th("time", "Time")}
                            {th("x", "Crash")}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((h) => (
                            <tr key={h.roundId}>
                                <td>
                                    <button
                                        type="button"
                                        className="hrow"
                                        aria-label={`Round ${h.roundId}: ${formatX(Number(h.crashPoint))}`}
                                        onClick={() => onRound(h.roundId)}
                                    >
                                        #{h.roundId}
                                    </button>
                                </td>
                                <td>{new Date(h.ts).toLocaleTimeString("en-GB")}</td>
                                <td>
                                    <span className="hx" data-t={tierOf(Number(h.crashPoint))}>
                                        {formatX(Number(h.crashPoint))}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Modal>
    );
}
