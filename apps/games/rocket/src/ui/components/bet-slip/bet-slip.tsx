import { type CrashSession, isAllowedBet } from "@fep/game-core/crash";
import { multiplyByDecimal } from "@fep/hud/crash";
import type { CrashInit, LaneId } from "@fep/protocol/crash";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";

import type { RocketScene } from "../../../scene/types/rocket-scene.type";
import { sound } from "../../../sound/sound";
import { formatX } from "../../../utils/format-x";
import { fromUnits } from "../../../utils/from-units";
import { toUnits } from "../../../utils/to-units";
import type { LostBet } from "../../types/lost-bet.type";
import type { Toast } from "../../types/toast.type";
import { Icon } from "../icon";

export interface BetSlipProps {
    session: CrashSession;
    lane: LaneId;
    init: CrashInit;
    scene: RocketScene;
    /** Session ready, stream live, no error open. */
    canAct: boolean;
    /** The player's bet lost in the round on screen, if any. */
    lost: LostBet | null;
    money(amount: string): string;
    notify(toast: Omit<Toast, "id">): void;
}

const QUICK = [1, 2, 3, 4];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const clean = (value: string) =>
    value
        .replace(/[^0-9.]/g, "")
        .replace(/(\..*)\./g, "$1")
        .replace(/(\.\d{2}).+/, "$1");
const blurOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.currentTarget.blur();
};

/** The bet slip from the Rock design: amount, auto cash-out, autobet, and one button that follows the round. */
export function BetSlip({ session, lane, init, scene, canAct, lost, money, notify }: BetSlipProps) {
    // Only what the slip renders: the lane object changes on every server tick, the multiplier is drawn per frame.
    const { phase, roundId, myBet, pending } = useStore(
        session.store,
        useShallow((s) => {
            const current = s.lanes[lane];
            return {
                phase: current?.phase,
                roundId: current?.roundId,
                myBet: current?.myBet ?? null,
                pending: current?.pending ?? null,
            };
        })
    );
    const decimals = init.money.decimals;
    const min = toUnits(init.bets.min, decimals);
    const max = toUnits(init.bets.max, decimals);
    const step = Math.max(min, toUnits(init.bets.default, decimals));
    const autoRule = init.capabilities.crash.autoCashout;
    const minCash = autoRule ? Number(autoRule.min) : 1.01;
    const maxCash = autoRule?.max === undefined ? Number.POSITIVE_INFINITY : Number(autoRule.max);
    const clampCash = (x: number) => clamp(x, minCash, maxCash);

    const [units, setUnits] = useState(() => clamp(toUnits(init.bets.default, decimals), min, max));
    const [amountDraft, setAmountDraft] = useState<string | null>(null);
    const [cashOn, setCashOn] = useState(false);
    const [cashX, setCashX] = useState(2);
    const [cashDraft, setCashDraft] = useState<string | null>(null);
    const [auto, setAuto] = useState(false);
    const [denied, setDenied] = useState(0);
    const liveWin = useRef<HTMLElement>(null);
    const autoRound = useRef<string | null>(null);
    const slipRef = useRef<HTMLElement>(null);

    const amount = fromUnits(units, decimals);
    const thisRound = myBet !== null && myBet.roundId === roundId;
    const nextRound = init.capabilities.crash.betWhileRunning === "nextRound";
    const open = phase === "countdown" || (nextRound && phase !== undefined);
    const lostHere = lost !== null && lost.roundId === roundId && phase === "crashed";
    const won = thisRound && myBet?.cashout ? myBet.cashout : null;
    const active = thisRound && !won && phase === "running";
    const view = lostHere ? "lost" : won ? "won" : active ? "active" : myBet ? "placed" : "idle";
    const editable = myBet === null && pending === null;

    function deny(): void {
        setDenied((n) => n + 1);
    }

    async function place(): Promise<boolean> {
        const autoCashout = autoRule && cashOn ? cashX.toFixed(2) : undefined;
        if (!isAllowedBet(init, amount, autoCashout)) {
            notify({
                kind: "err",
                title: "Bet not allowed",
                text: `Bets go from ${money(init.bets.min)} to ${money(init.bets.max)}.`,
            });
            deny();
            return false;
        }
        sound.play("bet");
        const sent = await session.bet(lane, amount, autoCashout);
        if (!sent) deny();
        return sent;
    }

    function onCta(): void {
        if (!canAct || pending) return;
        if (active) void session.cashout(lane);
        else if (myBet && phase === "countdown") {
            sound.play("cancel");
            setAuto(false);
            void session.cancelBet(lane);
        } else if (!myBet && open) void place();
    }
    const ctaRef = useRef(onCta);
    ctaRef.current = onCta;

    // Space bets or cashes out, as in the prototype, unless focus is on a control.
    useEffect(() => {
        const onKey = (event: globalThis.KeyboardEvent) => {
            if (event.code !== "Space" || event.repeat || document.querySelector("dialog[open]")) return;
            if ((event.target as Element | null)?.closest?.("input, textarea, button, select, [contenteditable]"))
                return;
            event.preventDefault();
            ctaRef.current();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, []);

    // Autobet: one bet at the start of every round's countdown until switched off or refused.
    useEffect(() => {
        if (!auto || phase !== "countdown" || myBet || pending || !canAct || autoRound.current === roundId) return;
        autoRound.current = roundId ?? null;
        void place().then((sent) => sent || setAuto(false));
    });

    // The live win on the cash-out button follows the multiplier every frame, outside React.
    useEffect(() => {
        if (!active || !myBet) return;
        return scene.onFrame((m) => {
            const text = money(multiplyByDecimal(myBet.amount, m.toFixed(2)));
            if (liveWin.current && liveWin.current.textContent !== text) liveWin.current.textContent = text;
        });
    }, [active, myBet, scene, money]);

    useEffect(() => {
        if (!denied || !slipRef.current) return;
        const el = slipRef.current;
        el.classList.remove("denied");
        void el.offsetWidth;
        el.classList.add("denied");
    }, [denied]);

    let cta: {
        state: string;
        label: string;
        sub: string;
        icon?: string;
        next?: boolean;
        disabled: boolean;
        aria: string;
    };
    if (lostHere) {
        cta = { state: "lost", label: "Bet lost", sub: `−${money(lost.amount)}`, disabled: true, aria: "Bet lost" };
    } else if (active) {
        cta = {
            state: "cashout",
            label: "Cash out",
            sub: "",
            icon: "i-arrow-down",
            disabled: !canAct || !!pending,
            aria: "Cash out",
        };
    } else if (myBet && !won) {
        const queued = !thisRound || phase !== "countdown";
        cta = {
            state: "cancel",
            label: "Cancel",
            sub: `${money(myBet.amount)}${queued ? " · next round" : ""}`,
            disabled: !canAct || !!pending || phase !== "countdown",
            aria: "Cancel bet",
        };
    } else {
        cta = {
            state: "bet",
            label: "Bet",
            sub: open && !won ? money(amount) : "next round",
            next: !open || !!won,
            disabled: !canAct || !!pending || !open || !!won,
            aria: `Place bet, ${money(amount)}${open ? "" : ", for the next round"}`,
        };
    }

    const amountText = amountDraft ?? String(units / 10 ** decimals);
    const cashText = cashDraft ?? cashX.toFixed(2);
    const commitAmount = () => {
        const value = Math.round(Number.parseFloat(amountDraft ?? "") * 10 ** decimals);
        if (Number.isFinite(value)) setUnits(clamp(value, min, max));
        setAmountDraft(null);
    };
    const commitCash = () => {
        const value = Number.parseFloat(cashDraft ?? "");
        if (Number.isFinite(value)) {
            setCashX(clampCash(Math.round(value * 100) / 100));
            setCashOn(true);
        }
        setCashDraft(null);
    };
    const stepCash = (dir: 1 | -1) => {
        const s = cashX < 2 ? 0.1 : cashX < 10 ? 0.5 : cashX < 100 ? 5 : 50;
        const next = Math.round(clampCash(Math.round((cashX + dir * s) / s) * s) * 100) / 100;
        setCashX(next);
        setCashOn(true);
        setCashDraft(next.toFixed(2));
    };
    const addUnits = (delta: number) => {
        sound.play("ui");
        setUnits((u) => clamp(u + delta, min, max));
    };

    const res = lostHere ? "lost" : won ? "won" : undefined;

    return (
        <section
            ref={slipRef}
            className={`slip${cashOn ? " cash-on" : ""}`}
            data-view={view}
            data-res={res}
            aria-label="Bet"
        >
            <div className="s-top">
                {/* biome-ignore lint/a11y/useSemanticElements: button group styled by the design, not a form fieldset */}
                <div className="s-tabs" role="group" aria-label="Bet mode">
                    <button
                        className="st-tab"
                        type="button"
                        aria-pressed={!auto}
                        onClick={() => {
                            sound.play("ui");
                            setAuto(false);
                        }}
                    >
                        Bet
                    </button>
                    <button
                        className="st-tab"
                        type="button"
                        aria-pressed={auto}
                        onClick={() => {
                            sound.play("ui");
                            autoRound.current = null;
                            setAuto(true);
                        }}
                    >
                        Auto
                    </button>
                </div>
                {autoRule && (
                    <div className="co">
                        <button
                            className="ck sw"
                            type="button"
                            role="switch"
                            aria-checked={cashOn}
                            aria-label="Cash out automatically"
                            disabled={!editable}
                            onClick={() => {
                                sound.play("ui");
                                setCashOn((on) => !on);
                            }}
                        >
                            <i aria-hidden="true" />
                        </button>
                        <label className="xv" htmlFor={`cash-${lane}`}>
                            <span className="cap" aria-hidden="true">
                                Cash out at
                            </span>
                            <span className="val">
                                <span className="xp" aria-hidden="true">
                                    x
                                </span>
                                <span className="fit">
                                    <span className="fit-m" aria-hidden="true">
                                        {cashText || " "}
                                    </span>
                                    <input
                                        className="st-in"
                                        id={`cash-${lane}`}
                                        inputMode="decimal"
                                        autoComplete="off"
                                        spellCheck={false}
                                        aria-label="Cash out at multiplier"
                                        disabled={!editable}
                                        value={cashText}
                                        onFocus={(event) => {
                                            setCashDraft(cashX.toFixed(2));
                                            event.currentTarget.select();
                                        }}
                                        onChange={(event) => setCashDraft(clean(event.target.value))}
                                        onBlur={commitCash}
                                        onKeyDown={(event) => {
                                            blurOnEnter(event);
                                            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                                            event.preventDefault();
                                            stepCash(event.key === "ArrowUp" ? 1 : -1);
                                        }}
                                    />
                                </span>
                            </span>
                        </label>
                    </div>
                )}
            </div>
            <div className="s-row">
                <div className="field">
                    <div className="amt-line">
                        <button
                            className="orb"
                            type="button"
                            disabled={!editable}
                            aria-label={`${money(fromUnits(step, decimals))} less`}
                            onClick={() => addUnits(-step)}
                        >
                            −
                        </button>
                        <label className="big" htmlFor={`amt-${lane}`}>
                            <span className="cur">{currencySymbol(init.money.currency)}</span>
                            <span className="fit">
                                <span className="fit-m" aria-hidden="true">
                                    {amountText || " "}
                                </span>
                                <input
                                    className="big-in"
                                    id={`amt-${lane}`}
                                    inputMode="decimal"
                                    autoComplete="off"
                                    spellCheck={false}
                                    aria-label={`Bet amount, ${init.money.currency}`}
                                    disabled={!editable}
                                    value={amountText}
                                    onFocus={(event) => {
                                        setAmountDraft(String(units / 10 ** decimals));
                                        event.currentTarget.select();
                                    }}
                                    onChange={(event) => setAmountDraft(clean(event.target.value))}
                                    onBlur={commitAmount}
                                    onKeyDown={blurOnEnter}
                                />
                            </span>
                        </label>
                        <button
                            className="orb"
                            type="button"
                            disabled={!editable}
                            aria-label={`${money(fromUnits(step, decimals))} more`}
                            onClick={() => addUnits(step)}
                        >
                            +
                        </button>
                    </div>
                    {/* biome-ignore lint/a11y/useSemanticElements: button group styled by the design, not a form fieldset */}
                    <div className="quick" role="group" aria-label="Quick amounts">
                        {QUICK.map((k) => (
                            <button
                                key={k}
                                className="qa"
                                type="button"
                                disabled={!editable}
                                onClick={() => addUnits(k * step)}
                            >
                                +{money(fromUnits(k * step, decimals))}
                            </button>
                        ))}
                    </div>
                </div>
                <button
                    className={`pill cta${cta.next ? " next" : ""}${cta.icon ? "" : " no-ico"}`}
                    type="button"
                    data-state={cta.state}
                    disabled={cta.disabled}
                    aria-label={cta.aria}
                    onClick={onCta}
                >
                    <span className="cta-main">{cta.label}</span>
                    <Icon id={cta.icon ?? "i-arrow-up"} />
                    {/* Keyed so React never reuses the node the frame loop writes into. */}
                    <small key={cta.state} ref={active ? liveWin : undefined} className="cta-sub">
                        {active ? money(myBet?.amount ?? "0") : cta.sub}
                    </small>
                </button>
            </div>
            {res && (
                <div className="res" aria-hidden="true">
                    <span className="res-ic">
                        <Icon id={won ? "i-check" : "i-close"} />
                    </span>
                    <span className="res-k">{won ? "You won" : "Bet lost"}</span>
                    <span className="res-a">{won ? `+${money(won.win)}` : `−${money(lost?.amount ?? "0")}`}</span>
                    <span className="res-l">
                        {won
                            ? `Cashed out at ${formatX(Number(won.multiplier))}`
                            : `Crashed at ${formatX(lost?.x ?? 1)}`}
                    </span>
                </div>
            )}
        </section>
    );
}

function currencySymbol(currency: string): string {
    try {
        return (
            new Intl.NumberFormat("en-US", { style: "currency", currency })
                .formatToParts(0)
                .find((part) => part.type === "currency")?.value ?? currency
        );
    } catch {
        return currency;
    }
}
