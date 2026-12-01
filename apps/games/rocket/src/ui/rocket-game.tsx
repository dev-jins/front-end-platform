import type { CrashSession } from "@fep/game-core/crash";
import { formatMoney } from "@fep/hud/crash";
import type { LaneId } from "@fep/protocol/crash";
import { createRef, useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";

import { watchRound } from "../round/watch-round";
import { createRocketScene } from "../scene/create-rocket-scene";
import type { SceneElements } from "../scene/types/scene-elements.type";
import { sound } from "../sound/sound";
import { formatX } from "../utils/format-x";
import { shortMoney } from "../utils/short-money";
import { BetSlip } from "./components/bet-slip/bet-slip";
import { HistoryDialog } from "./components/dialogs/history-dialog";
import { Modal } from "./components/dialogs/modal";
import { RoundDialog } from "./components/dialogs/round-dialog";
import { RulesDialog } from "./components/dialogs/rules-dialog";
import { Header } from "./components/header";
import { HistoryRail } from "./components/history-rail";
import { LiveBets } from "./components/live-bets/live-bets";
import { CrashBurst } from "./components/stage/crash-burst";
import { StageGlass } from "./components/stage/stage-glass";
import { Toasts } from "./components/toasts";
import type { LostBet } from "./types/lost-bet.type";
import type { RocketModal } from "./types/rocket-modal.type";
import type { Toast } from "./types/toast.type";

/** The Rock design draws one round: lane 1. Three-lane providers would need a different layout. */
const LANE: LaneId = 1;
const TOAST_MS = 3000;
const readPref = (key: string, fallback: string) => {
    try {
        return localStorage.getItem(key) ?? fallback;
    } catch {
        return fallback;
    }
};
const writePref = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value);
    } catch {
        // storage blocked: the setting lasts for this page only
    }
};

/**
 * The Rocket crash game: the Rock prototype's layout and look, driven by the crash session. React renders on store
 * changes (bets, phases, balance); the scene draws every frame from the store on its own.
 */
export function RocketGame({
    session,
    onReload = () => window.location.reload(),
}: {
    session: CrashSession;
    onReload?(): void;
}) {
    const [scene] = useState(() => createRocketScene({ store: session.store, lane: LANE }));
    const { phase, connection, init, balance, error, history, roundId } = useStore(
        session.store,
        useShallow((s) => ({
            phase: s.phase,
            connection: s.connection,
            init: s.init,
            balance: s.balance,
            error: s.error,
            history: s.history,
            // Not the whole lane: it changes on every server tick, and nothing here needs the multiplier.
            roundId: s.lanes[LANE]?.roundId,
        }))
    );
    const [anim, setAnimState] = useState(() => readPref("rocket-anim", "on") !== "off");
    const [lbHidden, setLbHidden] = useState(() => readPref("rocket-livebets", "open") === "hidden");
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [modal, setModal] = useState<RocketModal>(null);
    const [lost, setLost] = useState<LostBet | null>(null);
    const [announcement, setAnnouncement] = useState("");

    const card = useRef<HTMLElement>(null);
    // createRef in a lazy initializer: one stable object, so the mount effect sees the same refs every render.
    const [refs] = useState(() => ({
        scene: createRef<HTMLDivElement>(),
        stageBg: createRef<HTMLDivElement>(),
        stagePic: createRef<HTMLDivElement>(),
        nebula: createRef<HTMLDivElement>(),
        fx: createRef<HTMLCanvasElement>(),
        pins: createRef<HTMLDivElement>(),
        rocket: createRef<HTMLDivElement>(),
        flash: createRef<HTMLDivElement>(),
        stage: createRef<HTMLElement>(),
        readout: createRef<HTMLDivElement>(),
        bannerPill: createRef<HTMLDivElement>(),
        mult: createRef<HTMLDivElement>(),
        multVal: createRef<HTMLDivElement>(),
        multTag: createRef<HTMLDivElement>(),
        launchIn: createRef<HTMLElement>(),
        fuse: createRef<HTMLElement>(),
        slips: createRef<HTMLDivElement>(),
    }));

    const money = useCallback((amount: string) => (init ? shortMoney(amount, init.money) : amount), [init]);
    const notify = useCallback((toast: Omit<Toast, "id">) => {
        const id = Date.now() + Math.random();
        setToasts((list) => [{ ...toast, id }, ...list].slice(0, 3));
        setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), TOAST_MS);
    }, []);

    const setAnim = (on: boolean) => {
        setAnimState(on);
        writePref("rocket-anim", on ? "on" : "off");
    };
    const toggleLiveBets = (hidden: boolean) => {
        setLbHidden(hidden);
        writePref("rocket-livebets", hidden ? "hidden" : "open");
    };

    useEffect(() => scene.setAnim(anim), [scene, anim]);

    useEffect(() => {
        const elements = Object.fromEntries(Object.entries({ ...refs, card }).map(([k, r]) => [k, r.current]));
        if (Object.values(elements).some((el) => !el)) return;
        return scene.mount(elements as unknown as SceneElements);
    }, [scene, refs]);

    // Round moments: the scene's effects, plus the slip result, toasts, sounds and the screen reader line.
    useEffect(
        () =>
            watchRound(session.store, LANE, {
                onRoundOpen(roundId) {
                    scene.onRoundOpen(roundId);
                    setLost(null);
                    setAnnouncement(`Round ${roundId}. Bets are open.`);
                },
                onLaunch(bet) {
                    scene.onLaunch(bet);
                },
                onCashOut(cashout, bet) {
                    scene.onCashOut(cashout, bet);
                    sound.play("cash");
                    const x = Number(cashout.multiplier);
                    notify({ kind: "win", title: "Cashed out", text: `Round #${bet.roundId}`, x, win: cashout.win });
                    setAnnouncement(`Cashed out at ${formatX(x)}. You won ${cashout.win}.`);
                },
                onOtherCashOut(x) {
                    scene.onOtherCashOut(x);
                },
                onCrash(x, bet) {
                    scene.onCrash(x, bet);
                    const roundId = session.store.getState().lanes[LANE]?.roundId;
                    if (bet && roundId) setLost({ roundId, amount: bet.amount, x });
                    setAnnouncement(`Crashed at ${formatX(x)}.`);
                },
            }),
        [session, scene, notify]
    );

    // A recoverable error (ALERT) is shown as a toast and dismissed, so the next intent is allowed again.
    useEffect(() => {
        if (!error || phase === "over") return;
        notify({ kind: "err", title: "Notice", text: error.message || "Something went wrong." });
        session.dismissError();
    }, [error, phase, session, notify]);

    const canAct = phase === "ready" && connection === "live" && error === null;
    const status = !init
        ? "Loading…"
        : connection === "connecting"
          ? "Connecting…"
          : connection === "reconnecting"
            ? "Reconnecting…"
            : null;
    const modalRound = modal?.kind === "round" ? history.find((h) => h.roundId === modal.roundId) : undefined;

    return (
        <div className="app">
            <main ref={card} className="card" data-phase="betting" data-lb={lbHidden ? "hidden" : "open"}>
                <div ref={refs.scene} className="scene" aria-hidden="true">
                    <div ref={refs.stageBg} className="stage-bg">
                        <StageGlass />
                    </div>
                    <div ref={refs.stagePic} className="stage-pic">
                        <div ref={refs.nebula} className="nebula" />
                    </div>
                    <canvas ref={refs.fx} id="fx" />
                    <div ref={refs.pins} className="pins" />
                    <div ref={refs.rocket} className="fox">
                        <div className="fox-flame" />
                        <div className="fox-glow">
                            <i />
                            <i />
                        </div>
                        <div className="fox-shade">
                            <i />
                        </div>
                        <div className="fox-sprite" />
                    </div>
                    <div className="shade" />
                    <div ref={refs.flash} className="flash" />
                </div>

                <div className="ui">
                    <Header
                        balance={
                            init && balance !== null
                                ? formatMoney(balance, {
                                      currency: init.money.currency,
                                      rounding: init.money.decimals,
                                      locale: "en-US",
                                  })
                                : "…"
                        }
                        anim={anim}
                        onAnim={setAnim}
                        onRules={() => setModal({ kind: "rules" })}
                    />
                    <HistoryRail
                        history={history}
                        card={card}
                        onRound={(roundId) => setModal({ kind: "round", roundId })}
                        onHistory={() => setModal({ kind: "history" })}
                    />
                    <section ref={refs.stage} className="stage" aria-label="Round">
                        <div ref={refs.readout} className="readout">
                            <div className="banner">
                                <div ref={refs.bannerPill} className="banner-pill">
                                    Launch in <b ref={refs.launchIn}>–</b> s
                                </div>
                                <div className="banner-title">{status ?? "Place your bets"}</div>
                                <div className="fuse">
                                    <i ref={refs.fuse} />
                                </div>
                            </div>
                            <div ref={refs.mult} className="mult" data-t="1">
                                <div ref={refs.multTag} className="mult-tag">
                                    <CrashBurst />
                                    Crashed
                                </div>
                                <div ref={refs.multVal} className="mult-val" />
                            </div>
                        </div>
                        <Toasts toasts={toasts} money={money} />
                    </section>

                    <div ref={refs.slips} className="slips">
                        {init && (
                            <BetSlip
                                session={session}
                                lane={LANE}
                                init={init}
                                scene={scene}
                                canAct={canAct}
                                lost={lost}
                                money={money}
                                notify={notify}
                            />
                        )}
                    </div>

                    {init && (
                        <LiveBets
                            session={session}
                            lane={LANE}
                            init={init}
                            hidden={lbHidden}
                            onToggle={toggleLiveBets}
                            money={money}
                        />
                    )}
                </div>
            </main>

            {phase === "over" ? (
                <Modal title="Session over">
                    <p>{error?.message || "Something went wrong."}</p>
                    <button className="gloss m-btn" type="button" onClick={onReload}>
                        Reload
                    </button>
                </Modal>
            ) : modal?.kind === "rules" && init ? (
                <RulesDialog
                    init={init}
                    roundId={roundId}
                    anim={anim}
                    onAnim={setAnim}
                    money={money}
                    onClose={() => setModal(null)}
                />
            ) : modal?.kind === "history" ? (
                <HistoryDialog
                    history={history}
                    onRound={(roundId) => setModal({ kind: "round", roundId })}
                    onClose={() => setModal(null)}
                />
            ) : modalRound ? (
                <RoundDialog round={modalRound} onClose={() => setModal(null)} />
            ) : null}
            <div className="sr-only" aria-live="polite">
                {announcement}
            </div>
        </div>
    );
}
