import type { Round, SlotSession } from "@fep/game-core/slot";
import type { InitResponse } from "@fep/protocol/slot";
import { reelColumns, winLineCells } from "@fep/renderer/slot/win-lines";

import type { NyotaState } from "../adapter/types/nyota-state.type";
import { CHIP_AT } from "./constants/chip-at";
import { COL } from "./constants/colors";
import { LAYOUTS } from "./constants/layouts";
import { createBolts } from "./lines/create-bolts";
import { fanMarkup } from "./markup/fan-markup";
import { stageMarkup } from "./markup/stage-markup";
import { createOverlays } from "./overlays/create-overlays";
import { createReels } from "./reels/create-reels";
import type { BetView } from "./types/bet-view.type";
import type { Cell } from "./types/cell.type";
import type { Geometry } from "./types/geometry.type";
import type { Layout } from "./types/layout.type";
import { bigWinTier } from "./utils/big-win-tier";
import { readGameInfo } from "./utils/read-game-info";
import { triggerCells } from "./utils/trigger-cells";

// The Nyota screen, ported from docs/nyota.html (precious-stones look): an SVG stage scaled to the window (1440 × 900
// wide, 390 × 844 tall), the reels on a canvas, overlays in HTML. The session drives every round; this view only
// presents rounds (`present`) and sends intents (spin, bonus variant, jackpot box). Turbo, Auto and the bet are view
// settings kept in localStorage.

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);
const f1 = (n: number) => Math.round(n * 10) / 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const setText = (id: string, t: string) => {
    const e = document.getElementById(id);
    if (e) e.textContent = t;
};
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);

/** Chip colours by the bet's place in the list: blue, red, green, black, purple. */
const CHIP_TIERS: [number, string][] = [
    [0, "Blue"],
    [0.25, "Red"],
    [0.5, "Green"],
    [0.8, "Black"],
    [0.9, "Purple"],
];
/** Font side bearings, so the HUD's gaps are the ones the eye sees: "$" on the left, the last digit on the right. */
const HUD_LB = 1.5;
const HUD_RB = [1.15, 6.15, 2.15, 1.65, 1.15, 1.15, 1.4, 2.15, 1.15, 1.15];
const DIA_R = 6;
const ART_W = 1536;
const ART_H = 1024;
const STORE_KEY = "nyota-state";

function loadSettings(): { betIdx?: number; turbo?: boolean; sound?: boolean } {
    try {
        return JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
    } catch {
        return {};
    }
}

export function createNyotaView(session: SlotSession<NyotaState>, init: InitResponse) {
    const info = readGameInfo(init);
    const paylines = init.slot.params.lines ?? [];
    const { money } = info;
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const app = $("#app") as HTMLElement;
    const stage = $("#stage") as HTMLElement;
    const ui = $<SVGSVGElement>("#ui") as SVGSVGElement;
    const fx = $<SVGSVGElement>("#fx") as SVGSVGElement;
    const cv = $<HTMLCanvasElement>("#cv") as HTMLCanvasElement;
    const reels = createReels(cv, { art: (sym) => `/assets/gems/${sym}.webp`, reduced: RM });
    const bolts = createBolts(() => $("#lines"), { reduced: RM });
    const overlays = createOverlays($("#ov") as HTMLElement, $("#toast") as HTMLElement, {
        reduced: RM,
        onChange: () => {
            refresh();
            drive();
        },
    });

    const saved = loadSettings();
    const lastBet = session.store.getState().displayed?.state.bet;
    let betIdx =
        Number.isInteger(saved.betIdx) && (saved.betIdx as number) < info.bets.length
            ? (saved.betIdx as number)
            : Math.max(0, info.bets.indexOf(lastBet ?? ""));
    let turbo = !!saved.turbo;
    let sound = saved.sound !== false;
    let auto = false;
    let autoTimer = 0;
    let L: Layout | null = null;
    let G: Geometry;
    let FIT = { x: 0, y: 0, k: 1 };
    let BS = 0;
    /** The win meter: this spin's win, or the free spins' total. */
    let meter = 0;
    /** Cells the last winning step popped: the next (avalanche) step drops its grid into them. */
    let popped: Set<number> | null = null;
    let fs: { total: number; left: number; symbol: string; step: number } | null = null;
    let choosing = false;
    let boxes: ReturnType<typeof overlays.chooseBox> | null = null;
    let fanOpen = false;
    let overShown = false;
    let skipHook: (() => void) | null = null;

    const lineBet = () => Number(info.bets[betIdx] ?? 0);
    const totalBet = () => lineBet() * info.lineCount;
    const totalOf = (i: number) => Number(info.bets[i]) * info.lineCount;
    const save = () => {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify({ betIdx, turbo, sound }));
        } catch {
            // private mode: settings only last this visit
        }
    };
    const busy = () => {
        const { phase } = session.store.getState();
        return phase !== "idle" || reels.spinning || choosing || !!overlays.current;
    };
    /** Waits ms, or less when the player taps Spin to hurry the win show. */
    const hold = (ms: number) =>
        new Promise<void>((res) => {
            const done = () => {
                clearTimeout(t);
                skipHook = null;
                res();
            };
            const t = setTimeout(done, ms);
            skipHook = done;
        });

    const bet: BetView = {
        // ponytail: the fan and the phone row fit 6 chips, so a longer server list is sampled evenly; add a +/- stepper
        // if every bet must be reachable
        fast: (() => {
            const n = info.bets.length;
            return n <= 6 ? [...info.bets.keys()] : [0, 1, 2, 3, 4, 5].map((k) => Math.round((k * (n - 1)) / 5));
        })(),
        get selected() {
            return betIdx;
        },
        tier: (i) => {
            const at = info.bets.length > 1 ? i / (info.bets.length - 1) : 0;
            return CHIP_TIERS.reduce((t, [from, c]) => (at >= from ? c : t), "Blue");
        },
        label: (i) => {
            const v = totalOf(i);
            return Number.isInteger(v) ? String(v) : v.toFixed(2);
        },
        aria: (i) => money(totalOf(i)),
    };

    /* ---------- the stage ---------- */

    function syncArt(x: number, y: number, k: number) {
        // the page's picture scales with the game (v30): it keeps its place round the reels; if growing up to 15 %
        // covers the window it does, otherwise a blurred copy (the #app background) fills the rest, edges feathered
        const el = $("#bgArt");
        if (!el || !L) return;
        const W = app.clientWidth;
        const H = app.clientHeight;
        const cx = x + (L.W * k) / 2;
        const cy = y + (L.H * k) / 2;
        const base = Math.max(L.W / ART_W, L.H / ART_H) * k;
        const cover = Math.max(W / ART_W, H / ART_H);
        const s = cover <= base * 1.15 ? Math.max(base, cover) : base;
        const w = ART_W * s;
        const h = ART_H * s;
        const l = cx - w / 2;
        const t = cy - h / 2;
        Object.assign(el.style, { left: `${f1(l)}px`, top: `${f1(t)}px`, width: `${f1(w)}px`, height: `${f1(h)}px` });
        const gx = l > 0.5 || l + w < W - 0.5;
        const gy = t > 0.5 || t + h < H - 0.5;
        const F = 7;
        const m = gx
            ? `linear-gradient(to right, transparent 0, #000 ${F}%, #000 ${100 - F}%, transparent 100%)`
            : gy
              ? `linear-gradient(to bottom, transparent 0, #000 ${F}%, #000 ${100 - F}%, transparent 100%)`
              : "none";
        el.style.maskImage = m;
        el.style.setProperty("-webkit-mask-image", m);
    }

    /** The dark band under the HUD: a layer behind the stage that runs to the window's edges (v28). */
    function syncBack() {
        const hb = $("#hudBack");
        if (!hb || !L) return;
        const wide = L.name === "wide";
        const h = (wide ? 172 : 396) * FIT.k;
        Object.assign(hb.style, {
            display: "block",
            top: `${f1(FIT.y + (wide ? 728 : 448) * FIT.k)}px`,
            bottom: "0",
            background: `linear-gradient(to bottom, rgba(0,0,0,0) 0, rgba(0,0,0,.62) ${f1(h * 0.16)}px, rgba(0,0,0,.88) ${f1(h)}px)`,
        });
    }

    /** The computer's bottom (v33): balance 40 ◆ 40 (bet's chip) 40 ◆ 40 win, measured from the chip's edges. */
    function layoutHud() {
        if (L?.name !== "wide") return;
        const bal = $("#balV");
        const win = $("#winV");
        const balL = $("#balL");
        const winL = $("#winL");
        if (!bal || !win || !balL || !winL) return;
        const rb = (el: Element) => HUD_RB[Number((el.textContent || "0").slice(-1))] ?? 1.15;
        const [cx, , R] = CHIP_AT.wide;
        const d1 = cx - R - 40 - DIA_R;
        const d2 = cx + R + 40 + DIA_R;
        $("#dia1")?.setAttribute("transform", `translate(${f1(d1)} 0)`);
        $("#dia2")?.setAttribute("transform", `translate(${f1(d2)} 0)`);
        const balR = d1 - DIA_R - 40;
        const winX = d2 + DIA_R + 40;
        bal.setAttribute("text-anchor", "end");
        bal.setAttribute("x", String(f1(balR + rb(bal))));
        win.setAttribute("text-anchor", "start");
        win.setAttribute("x", String(f1(winX - HUD_LB)));
        balL.setAttribute("text-anchor", "end");
        balL.setAttribute("x", String(f1(balR + 1.2)));
        winL.setAttribute("text-anchor", "start");
        winL.setAttribute("x", String(f1(winX - 0.25)));
    }

    function showBalance(amount: number) {
        setText("balV", money(amount));
        layoutHud();
    }
    function showBet() {
        setText("betV", money(totalBet()));
        $("#betChip .chipFace")?.setAttribute("fill", `url(#bc${bet.tier(betIdx)})`);
        for (const el of document.querySelectorAll<HTMLElement>("#betRow .fanChip")) {
            const on = Number(el.dataset.i) === betIdx;
            el.classList.toggle("sel", on);
            el.setAttribute("aria-pressed", String(on));
        }
        info.jackpots.slice(0, 4).forEach((t, i) => {
            setText(`jpv${i}`, money(t.x * totalBet()).replace(/[.,]00$/, "")); // whole sums without cents, as the prototype
        });
        layoutHud();
    }
    function countTo(id: string, from: number, to: number, ms: number) {
        const el = document.getElementById(id);
        if (!el) return;
        if (RM || ms <= 0) {
            el.textContent = money(to);
            return;
        }
        const t0 = performance.now();
        const tick = (now: number) => {
            const t = Math.min(1, (now - t0) / ms);
            el.textContent = money(from + (to - from) * easeOutQuad(t));
            if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }

    function build() {
        if (!L) return;
        const r = L.reels;
        const cw = (r.w - 4 * r.gap) / 5;
        const ch = (r.h - 2 * r.gap) / 3;
        G = { ...r, cw, ch, pitch: ch + r.gap, step: cw + r.gap, pad: L.pad };
        stage.className = L.name;
        stage.style.width = `${L.W}px`;
        stage.style.height = `${L.H}px`;
        const { ui: uiHtml, fx: fxHtml } = stageMarkup(
            L,
            G,
            bet,
            info.jackpots.map((j) => j.name)
        );
        for (const s of [ui, fx]) {
            s.setAttribute("viewBox", `0 0 ${L.W} ${L.H}`);
            s.setAttribute("width", String(L.W));
            s.setAttribute("height", String(L.H));
        }
        ui.innerHTML = uiHtml;
        fx.innerHTML = fxHtml;
        fanOpen = false;
        const t = $("#toast") as HTMLElement;
        t.style.left = `${L.toast.x}px`;
        t.style.top = `${L.toast.y}px`;
        bind();
        showBet();
        showBalance(Number(session.store.getState().balance ?? 0));
        setText("winV", money(meter));
        if (fs) enterFsLook();
        refresh();
    }

    function fit() {
        const cs = getComputedStyle(app);
        const pl = Number.parseFloat(cs.paddingLeft) || 0;
        const pr = Number.parseFloat(cs.paddingRight) || 0;
        const pt = Number.parseFloat(cs.paddingTop) || 0;
        const pb = Number.parseFloat(cs.paddingBottom) || 0;
        const vw = Math.max(1, app.clientWidth - pl - pr);
        const vh = Math.max(1, app.clientHeight - pt - pb);
        const want = vw / vh < 0.85 ? LAYOUTS.tall : LAYOUTS.wide;
        const rebuilt = want !== L;
        if (rebuilt) {
            L = want;
            build();
        }
        const lay = L as Layout;
        const k = Math.min(vw / lay.W, vh / lay.H);
        const x = f1(pl + (vw - lay.W * k) / 2);
        const y = f1(pt + (vh - lay.H * k) / 2);
        stage.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
        FIT = { x, y, k };
        syncBack();
        syncArt(x, y, k);
        // the reels canvas: as many pixels as the screen has there (up to 4 per stage unit), on whole device pixels,
        // with the stage's scale undone on it, so the browser shows the bitmap 1:1 instead of resampling it
        const dpr = devicePixelRatio || 1;
        const s = Math.min(4, Math.max(0.5, k * dpr));
        const bw = G.w + 2 * G.pad;
        const bh = G.h + 2 * G.pad;
        const Wd = Math.round(bw * s);
        const Hd = Math.round(bh * s);
        const snap = (v: number) => Math.round(v * dpr) / dpr;
        const left = snap(x + (G.x - G.pad) * k);
        const top = snap(y + (G.y - G.pad) * k);
        Object.assign(cv.style, {
            left: `${(left - x) / k}px`,
            top: `${(top - y) / k}px`,
            width: `${(Wd / s) * k}px`,
            height: `${(Hd / s) * k}px`,
            transform: `scale(${1 / k})`,
            transformOrigin: "0 0",
        });
        if (rebuilt || cv.width !== Wd || cv.height !== Hd || Math.abs(Wd / bw - BS) > 1e-6) {
            BS = Wd / bw;
            cv.width = Wd;
            cv.height = Hd;
            reels.setLayout(lay, G, BS, info.symbols);
        }
    }

    /* ---------- controls ---------- */

    function refresh(spinStarted = false) {
        const spin = $("#spin");
        if (!spin) return;
        const stop = auto || reels.spinning || spinStarted;
        spin.classList.toggle("stop", stop);
        spin.setAttribute("aria-label", stop ? "Stop" : "Spin");
        spin.classList.toggle("off", !!overlays.current);
        for (const [id, on] of [
            ["turbo", turbo],
            ["auto", auto],
        ] as const) {
            const b = $(`#${id}`);
            b?.classList.toggle("on", on);
            b?.setAttribute("aria-pressed", String(on));
        }
        const locked = busy() || !!fs || spinStarted;
        const op = $("#betOpen");
        op?.classList.toggle("off", locked);
        if (locked && fanOpen) closeFan();
        for (const el of document.querySelectorAll("#betRow .fanChip")) el.classList.toggle("off", locked);
        const x = $("#sndX");
        if (x) x.style.display = sound ? "none" : "";
        $("#sound")?.setAttribute("aria-label", sound ? "Sound on" : "Sound off");
    }

    function closeFan() {
        fanOpen = false;
        $("#betFan")?.remove();
        $("#betOpen")?.setAttribute("aria-expanded", "false");
    }
    function pickChip(i: number) {
        if (busy() || fs || i < 0 || i >= info.bets.length) return;
        if (i !== betIdx) {
            betIdx = i;
            showBet();
            refresh();
            save();
        }
        closeFan();
    }
    function onActivate(el: Element, fn: (byKey: boolean) => void) {
        el.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!el.classList.contains("off")) fn(false);
        });
        el.addEventListener("keydown", (e) => {
            const key = (e as KeyboardEvent).key;
            if (key !== "Enter" && key !== " ") return;
            e.preventDefault();
            e.stopPropagation();
            if (!el.classList.contains("off")) fn(true);
        });
    }
    /** The computer: the fast amounts fan out on an arc above the bet's chip, drawn in #fx over the reels. */
    function openFan(byKey: boolean) {
        if (busy() || fs || L?.name !== "wide") return;
        closeFan();
        fx.insertAdjacentHTML(
            "beforeend",
            `<g id="betFan" class="start" role="dialog" aria-label="Fast amounts">${fanMarkup([...CHIP_AT.wide], bet)}</g>`
        );
        fanOpen = true;
        $("#betOpen")?.setAttribute("aria-expanded", "true");
        const pop = $("#betFan");
        if (!pop) return;
        for (const el of pop.querySelectorAll<HTMLElement>(".fanChip")) {
            onActivate(el, (key) => {
                pickChip(Number(el.dataset.i));
                if (key) $("#betOpen")?.focus();
            });
        }
        requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.remove("start")));
        if (byKey)
            (pop.querySelector<HTMLElement>(".fanChip.sel") ?? pop.querySelector<HTMLElement>(".fanChip"))?.focus();
    }

    function bind() {
        const on = (id: string, fn: (byKey: boolean) => void) => {
            const el = document.getElementById(id);
            if (el) onActivate(el, fn);
        };
        on("spin", onSpin);
        on("turbo", () => {
            turbo = !turbo;
            refresh();
            save();
        });
        on("auto", () => {
            auto = !auto;
            refresh();
            if (auto && !busy()) play();
        });
        on("help", () => overlays.help(info, lineBet(), totalBet()));
        on("sound", () => {
            sound = !sound;
            refresh();
            save();
            overlays.toast(sound ? "Sound on" : "Sound off");
        });
        on("home", () => {
            if (info.homeUrl) window.location.href = info.homeUrl;
            else overlays.toast("No lobby to go back to");
        });
        on("betOpen", (byKey) => (fanOpen ? closeFan() : openFan(byKey)));
        for (const el of document.querySelectorAll<HTMLElement>("#betRow .fanChip")) {
            onActivate(el, () => pickChip(Number(el.dataset.i)));
        }
    }

    function play() {
        const s = session.store.getState();
        if (busy() || s.displayed?.nextStep !== "spin") return;
        closeFan();
        meter = 0;
        setText("winV", money(0));
        showBalance(Number(s.balance ?? 0) - totalBet());
        refresh(true);
        void session.spin(info.bets[betIdx]).then((ok) => {
            if (!ok) {
                showBalance(Number(session.store.getState().balance ?? 0));
                refresh();
            }
        });
    }

    function onSpin() {
        if (overlays.current) return;
        if (auto) {
            auto = false;
            refresh();
            reels.hurry();
            return;
        }
        if (reels.spinning) {
            reels.hurry(); // stop the reels now
            return;
        }
        if (session.store.getState().phase !== "idle") {
            skipHook?.(); // hurry the win show
            return;
        }
        play();
    }

    /* ---------- presenting rounds ---------- */

    function popup(text: string, color: string, sub: string | null) {
        const p = $("#pop");
        if (!p) return;
        setText("popT", text);
        $("#popT")?.setAttribute("fill", color);
        const m = $("#popM");
        if (m) m.style.display = sub ? "" : "none";
        if (sub) setText("popMt", sub);
        p.classList.remove("show", "hide");
        void (p as unknown as SVGGraphicsElement).getBBox?.();
        p.classList.add("show");
    }
    function hidePopup() {
        const p = $("#pop");
        if (p?.classList.contains("show")) {
            p.classList.remove("show");
            p.classList.add("hide");
        }
    }

    function enterFsLook() {
        if (!fs) return;
        stage.style.setProperty("--fs", (COL.planets[fs.symbol] ?? [COL.yellow])[0]);
        const box = $("#fsBox");
        if (box) box.style.display = "";
        setText("winL", "BONUS WIN");
        setText("winV", money(meter));
        updateFs();
    }
    function updateFs() {
        if (!fs || !L) return;
        const el = $("#fsN");
        if (!el) return;
        const i = fs.total - fs.left;
        if (L.name === "wide") {
            el.textContent = String(i || fs.total);
            setText("fsOf", i ? `OF ${fs.total}` : "SPINS");
        } else el.textContent = i ? `FREE SPIN ${i} / ${fs.total}` : `${fs.total} FREE SPINS`;
        el.classList.remove("pop");
        void el.getBoundingClientRect();
        el.classList.add("pop");
    }
    function readFs(st: NyotaState) {
        const x = Array.isArray(st.extra) ? null : st.extra;
        if (!x?.totalFreespins) return null;
        const planet = info.planets.find((p) => String(p.variant) === String(x.variant));
        return {
            total: x.totalFreespins,
            left: x.freespins ?? 0,
            symbol: planet?.symbol ?? "",
            step: x.multiplier ?? planet?.multiplier ?? 1,
        };
    }

    async function showWins(cells: Cell[], lines: number[][][], win: number, mult: number) {
        reels.focus(cells, COL.yellow);
        bolts.draw(lines, cells, G, L?.name === "wide");
        popup(`+${money(win)}`, COL.yellow, mult > 1 ? `×${mult}` : null);
        countTo("winV", meter, meter + win, turbo ? 250 : 500);
        meter += win;
        await hold(RM ? 800 : turbo ? 560 : 1100);
        bolts.clear();
        hidePopup();
        reels.unfocus();
    }

    async function showTrigger(kind: "bonus" | "jackpot", grid: string[][]) {
        const color = kind === "bonus" ? COL.pink : COL.yellow;
        const cells = triggerCells(grid, info.lines, kind);
        if (cells) reels.focus(cells, color);
        popup(kind === "bonus" ? "BONUS!" : "JACKPOT!", color, null);
        await hold(RM ? 900 : turbo ? 800 : 1400);
        reels.unfocus();
        hidePopup();
    }

    /** A reel that could still complete a bonus (reels 1–3) or jackpot (reels 2–4) line spins longer and glows. */
    function tease(grid: string[][]) {
        const has = (c: number, s: string) => grid[c]?.includes(s);
        if (has(0, "bonus") && has(1, "bonus")) return { reel: 2, color: COL.pink };
        if (has(1, "jackpot") && has(2, "jackpot")) return { reel: 3, color: COL.yellow };
        return null;
    }
    const filler = () => {
        const plain = info.symbols.filter((s) => s !== "bonus" && s !== "jackpot");
        return plain[Math.floor(Math.random() * plain.length)];
    };

    async function revealJackpot(st: NyotaState) {
        const js = st.jackpotState;
        const won = Number(st.jackpot?.win ?? 0);
        const tierOf = (name: string) =>
            Math.max(
                0,
                info.jackpots.findIndex((j) => j.name === name)
            );
        if (js && boxes) {
            const items: { tier: number; name: string; amount: string }[] = [];
            for (const it of [...(js.lastOpenedItem ? [js.lastOpenedItem] : []), ...js.closedItems]) {
                const tier = tierOf(it.item);
                const amount = it === js.lastOpenedItem ? won : (info.jackpots[tier]?.x ?? 0) * totalBet();
                items[it.col - 1] = { tier, name: it.item, amount: money(amount) };
            }
            await boxes.reveal((js.lastOpenedItem?.col ?? 1) - 1, items);
        }
        boxes = null;
        const name = st.jackpot?.type ?? "";
        const ti = tierOf(name);
        const jp = $(`#jp${ti}`);
        jp?.classList.remove("flash");
        void jp?.getBoundingClientRect();
        jp?.classList.add("flash");
        await overlays.celebrate(won, {
            totalBet: totalBet(),
            money,
            kicker: "Jackpot",
            fixed: name,
            color: COL.tiers[ti % 4][0],
        });
        meter += won;
        setText("winV", money(meter));
    }

    async function present(round: Round<NyotaState>) {
        const st = round.state;
        if (st.jackpot) return revealJackpot(st);
        if (st.currentStep === "bonus") {
            // the planet is chosen: the free spins start
            fs = readFs(st);
            meter = 0;
            enterFsLook();
            refresh();
            const cur = fs;
            if (cur) {
                await overlays.banner(
                    `${cur.total} FREE SPINS`,
                    (COL.planets[cur.symbol] ?? [COL.yellow, COL.yellow])[1],
                    `multipliers ${[1, 2, 3, 4].map((m) => `×${m * cur.step}`).join(" ")}`
                );
            }
            return;
        }
        // `reels` and `winLines.reels` are both the grid this step pays on: the grid after a cascade comes with the next
        // (avalanche) step, so the winners pop here and the drop waits for that step.
        const grid = reelColumns(st.winLines.reels);
        const holes = popped;
        popped = null;
        if (holes) await reels.drop(holes, grid, turbo || RM);
        else if (st.currentStep === "avalanche") reels.show(grid); // resumed mid-chain
        if (st.currentStep === "spin" || st.currentStep === "freespin") {
            if (st.currentStep === "freespin") {
                fs = readFs(st) ?? fs;
                updateFs();
            }
            document.body.classList.add("spinning");
            refresh(true);
            await reels.spin(grid, { turbo, tease: fs ? null : tease(grid), filler });
            document.body.classList.remove("spinning");
            refresh();
        }
        const wins = st.winLines.lines;
        if (wins.length) {
            const seen = new Set<number>();
            const cells: Cell[] = [];
            const lines: number[][][] = [];
            for (const w of wins) {
                for (const { reel: c, row: r } of winLineCells(w, paylines, 5)) {
                    if (seen.has(c * 3 + r)) continue;
                    seen.add(c * 3 + r);
                    cells.push([c, r]);
                }
                const rows = info.lines[w.number - 1] ?? [];
                const rowY = (r: number) => G.y + r * G.pitch + G.ch / 2;
                lines.push([
                    [G.x - 4, rowY(rows[0])],
                    ...rows.map((r, c) => [G.x + c * G.step + G.cw / 2, rowY(r)]),
                    [G.x + G.w + 4, rowY(rows[rows.length - 1])],
                ]);
            }
            const win = wins.reduce((a, w) => a + Number(w.win), 0);
            await showWins(cells, lines, win, st.multiplier);
            if (round.nextStep === "avalanche") {
                await reels.pop(seen, turbo || RM);
                popped = seen;
                return;
            }
        }

        if (round.nextStep === "avalanche") return;
        if (round.nextStep === "bonus" || round.nextStep === "jackpot") await showTrigger(round.nextStep, grid);
        if (!fs) {
            // `totalWin` is this step's win only; the meter holds the whole chain's
            if (bigWinTier(meter, totalBet())) await overlays.celebrate(meter, { totalBet: totalBet(), money });
            return;
        }
        if (round.nextStep === "freespin") {
            await sleep(turbo ? 160 : 420);
            return;
        }
        // the last free spin: the series' total
        const x = Array.isArray(st.extra) ? null : st.extra;
        const total = Number(x?.totalWin ?? meter);
        await overlays.celebrate(total, {
            totalBet: totalBet(),
            money,
            kicker: `${fs.total} free spins`,
            base: "BONUS WIN",
        });
        fs = null;
        stage.style.removeProperty("--fs");
        const box = $("#fsBox");
        if (box) box.style.display = "none";
        meter = total;
        setText("winL", "WIN");
        setText("winV", money(meter));
    }

    /* ---------- following the session ---------- */

    function drive() {
        const s = session.store.getState();
        if (s.phase === "over") {
            auto = false;
            if (!overShown) {
                overShown = true;
                overlays.sessionOver(s.error?.message ?? "");
            }
            return;
        }
        if (s.phase !== "idle" || !s.displayed) return;
        if (s.error) {
            auto = false;
            overlays.toast(s.error.message || "Something went wrong, try again");
            if (boxes) {
                boxes.close();
                boxes = null;
                choosing = false;
            }
            showBalance(Number(s.balance ?? 0));
            void session.dismissError();
            return;
        }
        if (choosing || overlays.current || reels.spinning) return;
        const step = s.displayed.nextStep;
        if (step === "bonus") {
            auto = false;
            choosing = true;
            void overlays.choosePlanet(info.planets).then((variant) => {
                choosing = false;
                void session.bonus(variant);
            });
        } else if (step === "jackpot") {
            auto = false;
            choosing = true;
            boxes = overlays.chooseBox(Math.max(1, s.displayed.jackpotState?.field.cols ?? 4));
            void boxes.pick.then((i) => {
                choosing = false;
                void session.openFieldItem(i + 1, 1);
            });
        } else if (step === "spin" && auto && !autoTimer) {
            autoTimer = window.setTimeout(
                () => {
                    autoTimer = 0;
                    if (auto) play();
                },
                turbo ? 140 : 380
            );
        }
        refresh();
    }

    // first screen: the restored grid, the free spins if a reload landed in them
    const first = session.store.getState().displayed?.state;
    if (first) {
        fs = readFs(first);
        if (fs) meter = Number(Array.isArray(first.extra) ? 0 : (first.extra.totalWin ?? 0));
        reels.show(reelColumns(first.reels));
    }
    fit();
    let rt = 0;
    window.addEventListener("resize", () => {
        clearTimeout(rt);
        rt = window.setTimeout(fit, 90);
    });
    document.addEventListener("keydown", (e) => {
        const t = e.target as Element | null;
        if (t?.closest?.(".btn, button")) return;
        if (e.code === "Space") {
            e.preventDefault();
            if (overlays.current) overlays.tap();
            else onSpin();
        } else if (e.key === "Escape") {
            if (fanOpen) closeFan();
            else overlays.closeHelp();
        }
    });
    document.addEventListener(
        "click",
        (e) => {
            if (fanOpen && !(e.target as Element | null)?.closest?.("#betFan, #betOpen")) closeFan();
        },
        true
    );
    void document.fonts?.load('40px "Lilita One"').then(layoutHud, () => undefined);
    let lastBalance = session.store.getState().balance;
    session.store.subscribe((s) => {
        if (s.balance !== lastBalance) {
            lastBalance = s.balance;
            showBalance(Number(s.balance ?? 0));
        }
        drive();
    });
    drive();

    return { present };
}
