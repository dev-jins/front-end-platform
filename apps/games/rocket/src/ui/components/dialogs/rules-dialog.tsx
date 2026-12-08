import type { CrashInit } from "@fep/protocol/crash";

import { Modal } from "./modal";

export interface RulesDialogProps {
    init: CrashInit;
    roundId: string | undefined;
    anim: boolean;
    onAnim(on: boolean): void;
    money(amount: string): string;
    onClose(): void;
}

const TIERS = ["1.00x", "below 2x", "2x to 10x", "10x to 100x", "100x and up"];

/** How to play, limits, colours, and the animation setting. */
export function RulesDialog({ init, roundId, anim, onAnim, money, onClose }: RulesDialogProps) {
    const auto = init.capabilities.crash.autoCashout;
    return (
        <Modal title="Info" onClose={onClose}>
            {roundId && (
                <>
                    <h3>This round</h3>
                    <div className="kv">
                        <div className="kv-row">
                            <span>Round</span>
                            <code>#{roundId}</code>
                        </div>
                    </div>
                </>
            )}
            <h3>Settings</h3>
            <div className="kv">
                <div className="set-row">
                    <span>
                        <b>Animation</b>
                        <small>The rocket's flight, its engine flame and the crash explosion</small>
                    </span>
                    <button
                        className="tg"
                        type="button"
                        role="switch"
                        aria-checked={anim}
                        aria-label="Animation"
                        onClick={() => onAnim(!anim)}
                    >
                        <i className="track" />
                    </button>
                </div>
            </div>
            <h3>How to play</h3>
            <ol className="steps-list">
                <li>
                    <span>
                        <b>Bet while the round is open</b>The countdown shows how long bets stay open before launch.
                    </span>
                </li>
                <li>
                    <span>
                        <b>Watch the multiplier climb</b>The rocket speeds up and the multiplier grows from 1.00x. It
                        can stop at any moment.
                    </span>
                </li>
                <li>
                    <span>
                        <b>Cash out before the crash</b>Your win is the bet times the multiplier at the moment you cash
                        out. If the round crashes first, the bet is lost.
                    </span>
                </li>
            </ol>
            <dl className="facts">
                <div>
                    <dt>Bet range</dt>
                    <dd>
                        {money(init.bets.min)}–{money(init.bets.max)}
                    </dd>
                </div>
                {auto && (
                    <div>
                        <dt>Auto cash-out {auto.max === undefined ? "from" : "range"}</dt>
                        <dd>
                            {Number(auto.min).toFixed(2)}x{auto.max !== undefined && `–${Number(auto.max).toFixed(2)}x`}
                        </dd>
                    </div>
                )}
            </dl>
            <h3>Multiplier colours</h3>
            <div className="tiers">
                {TIERS.map((label, t) => (
                    <span key={label} className="hp solid" data-t={t}>
                        {label}
                    </span>
                ))}
            </div>
            <h3>Shortcuts</h3>
            <p>
                {auto && (
                    <>
                        <b>Cash out at</b> takes the win at your target.{" "}
                    </>
                )}
                <b>Auto</b> places the slip's amount at the start of every round until you switch it off. Press{" "}
                <b>Space</b> to bet or cash out.
            </p>
            {init.session.demo && <p>This is a demo session with a play balance.</p>}
        </Modal>
    );
}
