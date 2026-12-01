import type { CrashSession } from "@fep/game-core/crash";
import type { CrashInit, LaneId } from "@fep/protocol/crash";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";

import { sound } from "../../../sound/sound";
import { Icon } from "../icon";
import { AllBets } from "./all-bets";
import { MyBets } from "./my-bets";
import { TopWins } from "./top-wins";
import type { BetRowItem } from "./types/bet-row-item.type";

export interface LiveBetsProps {
    session: CrashSession;
    lane: LaneId;
    init: CrashInit;
    hidden: boolean;
    onToggle(hidden: boolean): void;
    money(amount: string): string;
}

type Tab = "all" | "mine" | "top";

const TABS: [Tab, string][] = [
    ["all", "All"],
    ["mine", "My"],
    ["top", "Top"],
];
const SEGMENTS = 10;

/** Live Bets panel from the Rock design: this round's bets, the player's recent bets, and the top wins. */
export function LiveBets({ session, lane, init, hidden, onToggle, money }: LiveBetsProps) {
    const [tab, setTab] = useState<Tab>("all");
    const listRef = useRef<HTMLDivElement>(null);
    const [fade, setFade] = useState({ top: false, bottom: false });
    // Lane fields, not the lane: it changes on every server tick. `bets` keeps its identity between bet events.
    const { phase, roundId, laneBets, laneMyBet, history, myBets, topWins } = useStore(
        session.store,
        useShallow((s) => ({
            phase: s.lanes[lane]?.phase,
            roundId: s.lanes[lane]?.roundId,
            laneBets: s.lanes[lane]?.bets,
            laneMyBet: s.lanes[lane]?.myBet ?? null,
            history: s.history,
            myBets: s.myBets,
            topWins: s.topWins,
        }))
    );

    const crashed = phase === "crashed";
    const myBet = laneMyBet && laneMyBet.roundId === roundId ? laneMyBet : null;
    const rows: BetRowItem[] = (laneBets ?? [])
        .map((bet) => ({
            key: bet.id,
            me: false,
            name: bet.username ?? "Hidden",
            amount: bet.amount,
            status: bet.multiplier !== null ? ("won" as const) : crashed ? ("lost" as const) : ("in" as const),
            x: bet.multiplier === null ? null : Number(bet.multiplier),
            win: bet.win,
        }))
        .sort((a, b) => Number(b.amount) - Number(a.amount));
    if (myBet) {
        // ponytail: assumes the provider leaves the player's own bet out of `bets`; dedupe by id if one sends it.
        rows.unshift({
            key: "me",
            me: true,
            name: "You",
            amount: myBet.amount,
            status: myBet.cashout ? "won" : crashed ? "lost" : "in",
            x: myBet.cashout ? Number(myBet.cashout.multiplier) : null,
            win: myBet.cashout?.win ?? null,
        });
    }

    const total = rows.reduce((sum, r) => sum + Number(r.amount), 0);
    const paid = rows.reduce((sum, r) => sum + Number(r.win ?? 0), 0);
    const pct = total ? Math.min(100, Math.round((paid / total) * 100)) : 0;
    const asMoney = (n: number) => money(n.toFixed(init.money.decimals));

    const updateFade = () => {
        const el = listRef.current;
        if (!el) return;
        const next = { top: el.scrollTop > 1, bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 1 };
        setFade((f) => (f.top === next.top && f.bottom === next.bottom ? f : next));
    };
    // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the list content changes
    useLayoutEffect(updateFade, [tab, rows.length, myBets.length, topWins.length]);

    return (
        <>
            <aside className="side" id="side" aria-label="Live Bets">
                <div className="side-head">
                    <h2>Live Bets</h2>
                    <span className="head-pills">
                        <span className="count-pill" title="Bets in this round">
                            <i />
                            <b>{rows.length}</b>
                            <small>bets</small>
                        </span>
                        <button
                            className="lb-hide"
                            type="button"
                            aria-controls="side"
                            aria-expanded={!hidden}
                            aria-label={hidden ? "Show Live Bets" : "Hide Live Bets"}
                            onClick={(event) => {
                                event.stopPropagation();
                                onToggle(!hidden);
                            }}
                        >
                            <Icon id="i-up" />
                        </button>
                    </span>
                </div>
                <div
                    className="seg"
                    role="tablist"
                    aria-label="Bets view"
                    style={{ "--i": TABS.findIndex(([t]) => t === tab) } as CSSProperties}
                >
                    <span className="seg-ind" />
                    {TABS.map(([t, label]) => (
                        <button
                            key={t}
                            role="tab"
                            id={`tab-${t}`}
                            type="button"
                            aria-selected={tab === t}
                            aria-controls="list"
                            onClick={() => {
                                if (tab !== t) sound.play("ui");
                                setTab(t);
                                if (listRef.current) listRef.current.scrollTop = 0;
                            }}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="tb">
                    <span>Total bets:</span>
                    <b>{rows.length}</b>
                </div>
                <div className="sscreen" hidden={tab !== "all"}>
                    <span className="status">This round</span>
                    <div className="ss-big">{asMoney(total)}</div>
                    <span className="ss-rk">Paid out {asMoney(paid)}</span>
                    <span className="ss-rv">{pct}%</span>
                    <div className="ss-bar" aria-hidden="true">
                        {Array.from({ length: SEGMENTS }, (_, k) => (
                            // biome-ignore lint/suspicious/noArrayIndexKey: fixed segments
                            <i key={k} className={k < Math.round((pct * SEGMENTS) / 100) ? "on" : undefined} />
                        ))}
                    </div>
                </div>
                <div className="lwrap">
                    <div className="list-head" hidden={tab !== "all" || rows.length === 0}>
                        <span>Player</span>
                        <span>Bet</span>
                        <span>X</span>
                        <span>Win</span>
                    </div>
                    <div
                        ref={listRef}
                        className={[
                            "list",
                            tab === "top" && "is-top",
                            tab === "mine" && "is-mine",
                            fade.top && "fade-top",
                            fade.bottom && "fade-bottom",
                        ]
                            .filter(Boolean)
                            .join(" ")}
                        id="list"
                        role="tabpanel"
                        aria-labelledby={`tab-${tab}`}
                        data-v={tab}
                        onScroll={updateFade}
                    >
                        {tab === "all" && <AllBets rows={rows} money={money} />}
                        {tab === "mine" && (
                            <MyBets
                                myBets={myBets}
                                live={myBet}
                                crashed={crashed}
                                roundId={roundId}
                                history={history}
                                money={money}
                                asMoney={asMoney}
                            />
                        )}
                        {tab === "top" && <TopWins topWins={topWins} money={money} />}
                    </div>
                </div>
            </aside>
            <button
                className="lb-tab"
                type="button"
                aria-controls="side"
                aria-expanded={!hidden}
                aria-label="Show Live Bets"
                onClick={() => onToggle(false)}
            >
                <Icon id="i-up" className="ico chev" />
                <i />
                <b>{rows.length}</b>
                <Icon id="i-users" />
                <span>Live Bets</span>
            </button>
        </>
    );
}
