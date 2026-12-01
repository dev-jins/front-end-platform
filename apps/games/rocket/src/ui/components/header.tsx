import { useState } from "react";

import { sound } from "../../sound/sound";
import { Icon } from "./icon";

export interface HeaderProps {
    balance: string;
    anim: boolean;
    onAnim(on: boolean): void;
    onRules(): void;
}

/** Brand, animation switch, balance, sound, rules and full screen. */
export function Header({ balance, anim, onAnim, onRules }: HeaderProps) {
    const [soundOn, setSoundOn] = useState(sound.on);
    const canFullscreen = typeof document !== "undefined" && document.fullscreenEnabled;

    return (
        <header className="head">
            <h1 className="brand">
                <span className="brand-name">
                    <em>Crash</em>
                    <img
                        className="brand-rocket"
                        src="/assets/logo-rocket-h.png"
                        width="173"
                        height="96"
                        alt="Rocket"
                    />
                </span>
            </h1>
            <div className="actions">
                <button
                    className="tg anim-tg"
                    id="btnAnim"
                    type="button"
                    role="switch"
                    aria-checked={anim}
                    aria-label="Animation"
                    title="Animation"
                    onClick={() => onAnim(!anim)}
                >
                    <Icon id="i-anim" />
                    <span className="lbl">Animation</span>
                    <i className="track" />
                </button>
                <div className="balance" title="Balance">
                    <Icon id="i-wallet" className="coin" />
                    <b>{balance}</b>
                </div>
                <button
                    className="icon-btn"
                    id="btnSound"
                    type="button"
                    aria-pressed={soundOn}
                    aria-label={soundOn ? "Turn sound off" : "Turn sound on"}
                    onClick={() => {
                        sound.set(!soundOn);
                        setSoundOn(!soundOn);
                        sound.play("ui");
                    }}
                >
                    <Icon id={soundOn ? "i-sound" : "i-sound-off"} />
                </button>
                <button className="help-pill" type="button" aria-label="How does it work?" onClick={onRules}>
                    <span className="q" aria-hidden="true">
                        ?
                    </span>
                    <span className="hl">How does it work?</span>
                </button>
                {canFullscreen && (
                    <button
                        className="icon-btn"
                        id="btnFull"
                        type="button"
                        aria-label="Full screen"
                        onClick={() => {
                            if (document.fullscreenElement) void document.exitFullscreen();
                            else void document.documentElement.requestFullscreen().catch(() => undefined);
                        }}
                    >
                        <Icon id="i-expand" />
                    </button>
                )}
            </div>
        </header>
    );
}
