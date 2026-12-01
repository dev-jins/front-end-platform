// Synth sounds from the Rock prototype: WebAudio oscillators and filtered noise, no audio files.
// The context starts on the first pointer or key press (browsers block audio before a user gesture).

export type SoundName = "tick" | "ui" | "bet" | "cancel" | "launch" | "cash" | "crash";

const STORAGE_KEY = "rocket-sound";
let context: AudioContext | null = null;
let master: GainNode | null = null;
let on = (() => {
    try {
        return localStorage.getItem(STORAGE_KEY) !== "off";
    } catch {
        return true;
    }
})();

function start(): void {
    if (!on) return;
    if (!context) {
        if (typeof AudioContext === "undefined") return;
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0.3;
        master.connect(context.destination);
    }
    void context.resume();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, glide?: number): void {
    if (!context || !master) return;
    const t = context.currentTime;
    const o = context.createOscillator();
    const g = context.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.03);
}

function noise(dur: number, vol: number, f0: number, f1: number): void {
    if (!context || !master) return;
    const t = context.currentTime;
    const length = Math.floor(context.sampleRate * dur);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const g = context.createGain();
    src.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(f0, t);
    filter.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t);
}

const later = (ms: number, play: () => void) => setTimeout(() => on && play(), ms);

export const sound = {
    get on(): boolean {
        return on;
    },
    set(next: boolean): void {
        on = next;
        try {
            localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
        } catch {
            // storage blocked: the setting lasts for this page only
        }
        start();
    },
    /** Call once: starts audio on the first user gesture. */
    unlockOnGesture(): void {
        const unlock = () => {
            document.removeEventListener("pointerdown", unlock, true);
            document.removeEventListener("keydown", unlock, true);
            start();
        };
        document.addEventListener("pointerdown", unlock, true);
        document.addEventListener("keydown", unlock, true);
    },
    play(name: SoundName): void {
        if (!on || !context) return;
        if (name === "tick") tone(880, 0.06, "square", 0.04);
        else if (name === "ui") tone(1250, 0.045, "sine", 0.07, 1500);
        else if (name === "bet") {
            noise(0.05, 0.16, 7000, 2200);
            tone(620, 0.09, "triangle", 0.16, 930);
            later(70, () => tone(930, 0.14, "triangle", 0.13, 1240));
        } else if (name === "cancel") {
            tone(760, 0.12, "triangle", 0.12, 470);
            later(80, () => tone(470, 0.14, "triangle", 0.09, 330));
        } else if (name === "launch") noise(0.9, 0.22, 500, 4200);
        else if (name === "cash") {
            tone(988, 0.16, "sine", 0.2);
            later(90, () => tone(1480, 0.24, "sine", 0.16));
        } else if (name === "crash") {
            noise(0.9, 0.4, 2600, 110);
            tone(150, 0.7, "sine", 0.28, 40);
        }
    },
};
