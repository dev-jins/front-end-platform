import type { CrashState } from "@fep/game-core/crash";
import { multiplyByDecimal } from "@fep/hud/crash";
import type { CrashPhase, LaneId, MyBet } from "@fep/protocol/crash";
import { TickInterpolator, toCrashFrame } from "@fep/renderer/crash/frame";
import type { StoreApi } from "zustand/vanilla";

import { sound } from "../sound/sound";
import { formatX } from "../utils/format-x";
import { shortMoney } from "../utils/short-money";
import { tierOf } from "../utils/tier-of";
import type { RocketScene } from "./types/rocket-scene.type";
import type { SceneElements } from "./types/scene-elements.type";

// Port of the Rock prototype's Scene (Rock/index.html): DOM + canvas 2D, no Pixi. The curve is drawn as a function of
// the multiplier only (t = ln(m) / k), so it works for formula and ticks-only providers alike.
// ponytail: the prototype's star field (off there too), squircle glass masks and Live Bets resize hold are not ported.

type ScenePhase = "betting" | "flying" | "crashed";
type Rgb = [number, number, number];
type Box = [number, number, number, number];

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    size: number;
    c: string;
    drag: number;
    g: number;
}
interface Ring {
    x: number;
    y: number;
    r: number;
    v: number;
    life: number;
    max: number;
}
interface Pin {
    el: HTMLDivElement;
    name: HTMLElement;
    sub: HTMLElement;
    tag: HTMLElement;
    t: number;
    x?: number;
    win?: string;
    flip: boolean;
    under: boolean;
    len: number;
    tw: number;
    th: number;
}

/** Growth per second drawn for ticks-only providers, whose curve formula is unknown: doubles every 7 s. */
const NOMINAL_K = Math.log(2) / 7;
/** Rocket sprite geometry (px in the 720×402 image): pivot at the nozzle, hull outline, flame outline. */
const SPRITE = {
    w: 720,
    h: 402,
    ax: 6.5,
    ay: 201.6,
    angle: 0,
    size: 0.45,
    hull: [
        [10, 152],
        [72, 10],
        [150, 8],
        [572, 106],
        [682, 158],
        [714, 196],
        [658, 262],
        [548, 304],
        [138, 396],
        [72, 392],
        [10, 250],
    ],
} as const;
const FLAME_CORE = [
    [6, 150],
    [6, 253],
    [-120, 235],
    [-194, 201],
    [-120, 168],
] as const;
const PIN_GAP = 0.6;
const PIN_PX = 72;
const RIDE = 96;
const EXHAUST = ["200,244,255", "140,214,255", "255,255,255"];
const BOOM = ["255,226,180", "255,160,96", "255,104,70", "255,255,255", "255,206,96"];
const FUSE_RGB: Rgb[] = [
    [236, 74, 50],
    [255, 203, 82],
    [52, 230, 168],
];
const SHAKE = [
    { transform: "translate(0,0)" },
    { transform: "translate(-7px,4px)" },
    { transform: "translate(6px,-5px)" },
    { transform: "translate(-3px,2px)" },
    { transform: "translate(0,0)" },
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[(Math.random() * list.length) | 0] as T;
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
const floor2 = (m: number) => Math.floor(m * 100) / 100;
const rgba = (c: Rgb, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const whiten = (c: Rgb, k: number): Rgb => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
const hit = (r: Box, taken: Box[]) => taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
const toScenePhase = (phase: CrashPhase): ScenePhase =>
    phase === "running" ? "flying" : phase === "crashed" ? "crashed" : "betting";

function fuseColor(p: number): string {
    const t = clamp(p, 0, 1) * 2;
    const k = Math.min(1, Math.floor(t));
    const f = t - k;
    const a = FUSE_RGB[k] as Rgb;
    const b = FUSE_RGB[k + 1] as Rgb;
    return `rgb(${a.map((v, j) => Math.round(v + ((b[j] as number) - v) * f)).join(",")})`;
}

export function createRocketScene({
    store,
    lane,
    now = Date.now,
}: {
    store: StoreApi<CrashState>;
    lane: LaneId;
    now?: () => number;
}): RocketScene {
    const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ticks = new TickInterpolator();
    const listeners = new Set<(multiplier: number) => void>();

    let el: SceneElements | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    let anim = true;
    let phase: ScenePhase = "betting";
    let t0 = performance.now();
    let m = 1;
    let crashX = 1;
    let fuseTotal = 0;
    let lastSec = -1;
    let multStr = "";
    let colors = { sky: [93, 204, 255] as Rgb, ink: [242, 244, 255] as Rgb, coral: [242, 88, 60] as Rgb, spark: [""] };

    let W = 1;
    let H = 1;
    let dpr = 1;
    let rocketH = 150;
    let plot = { x0: 0, x1: 1, y0: 0, y1: 1 };
    let tip = 0;
    let edge = 1;
    let bgW = 1;
    let bgX = 0;
    let bgV = 0;
    let last = performance.now();
    let emitAcc = 0;
    const view = { T: 4, M: 1.8 };
    const view0 = { T: 4, M: 1.8 };
    const parts: Particle[] = [];
    const rings: Ring[] = [];
    const pins: Pin[] = [];
    const kept: Pin[] = [];
    let ride: (Pin & { stake: string }) | null = null;
    let lastPin = Number.NEGATIVE_INFINITY;
    let numBox: Box | null = null;
    let numAt = 0;
    let numKey = "";

    const curveK = () => {
        const curve = store.getState().init?.capabilities.crash.curve;
        return curve?.kind === "exp" ? curve.k * 1000 : NOMINAL_K;
    };
    const mAt = (t: number) => Math.exp(curveK() * t);
    const tAt = (x: number) => Math.log(Math.max(1, x)) / curveK();
    const X = (t: number) => plot.x0 + (t / view.T) * (plot.x1 - plot.x0);
    const Y = (x: number) => plot.y1 - ((x - 1) / (view.M - 1)) * (plot.y1 - plot.y0);
    const slope = (t: number): [number, number] => [
        (plot.x1 - plot.x0) / view.T,
        (curveK() * mAt(t) * (plot.y1 - plot.y0)) / (view.M - 1),
    ];
    const money = (amount: string) => {
        const init = store.getState().init;
        return init ? shortMoney(amount, init.money) : amount;
    };

    // Ticks are recorded with their arrival time for the ticks-only interpolation.
    const unsubscribe = store.subscribe((state, previous) => {
        const current = state.lanes[lane];
        if (current && current.multiplier !== previous.lanes[lane]?.multiplier)
            ticks.push(Number(current.multiplier), now());
    });

    function readColors(): void {
        const cs = getComputedStyle(document.documentElement);
        const tok = (name: string, fallback: string): Rgb => {
            const hex = /^#([0-9a-f]{6})$/i.exec(cs.getPropertyValue(name).trim())?.[1] ?? fallback;
            return [0, 2, 4].map((k) => Number.parseInt(hex.slice(k, k + 2), 16)) as Rgb;
        };
        const win = tok("--win-chip", "69f37c");
        colors = {
            sky: tok("--t1", "5dccff"),
            ink: tok("--ink", "f2f4ff"),
            coral: tok("--cancel", "f2583c"),
            spark: [win.join(","), whiten(win, 0.5).map(Math.round).join(","), "255,255,255"],
        };
    }

    function enter(next: ScenePhase): void {
        if (phase === next) return;
        phase = next;
        t0 = performance.now();
        if (el) el.card.dataset.phase = next;
        if (next === "betting") {
            multStr = "";
            fuseTotal = 0;
        }
    }

    function setMult(x: number): void {
        if (!el) return;
        const s = x.toFixed(2);
        if (s === multStr) return;
        multStr = s;
        let html = '<span class="mx">x</span>';
        for (const ch of s) html += ch === "." ? '<span class="mp">.</span>' : `<span class="md">${ch}</span>`;
        el.multVal.innerHTML = html;
        const t = String(tierOf(x));
        if (el.mult.dataset.t !== t) el.mult.dataset.t = t;
    }

    function pathHits(box: Box): boolean {
        const k = rocketH / SPRITE.h;
        const points = [...SPRITE.hull, ...FLAME_CORE];
        const K = curveK();
        const tEnd = Math.max(view0.T * 0.72, Math.log(1 + 0.7 * (view0.M - 1)) / K) + 0.5;
        for (let t = 0; t <= tEnd; t += 0.05) {
            const T = Math.max(view0.T, t / 0.72);
            const mt = mAt(t);
            const M = Math.max(view0.M, 1 + (mt - 1) / 0.7);
            const px = plot.x0 + (t / T) * (plot.x1 - plot.x0);
            const py = plot.y1 - ((mt - 1) / (M - 1)) * (plot.y1 - plot.y0);
            const deg =
                SPRITE.angle -
                (Math.atan2((K * mt * (plot.y1 - plot.y0)) / (M - 1), (plot.x1 - plot.x0) / T) * 180) / Math.PI;
            const a = (clamp(deg, -40, 38) * Math.PI) / 180;
            const c = Math.cos(a);
            const sn = Math.sin(a);
            let l = Number.POSITIVE_INFINITY;
            let tp = Number.POSITIVE_INFINITY;
            let r = Number.NEGATIVE_INFINITY;
            let b = Number.NEGATIVE_INFINITY;
            for (const [cx, cy] of points) {
                const ux = (cx - SPRITE.ax) * k;
                const uy = (cy - SPRITE.ay) * k;
                const qx = px + ux * c - uy * sn;
                const qy = py + ux * sn + uy * c;
                l = Math.min(l, qx);
                r = Math.max(r, qx);
                tp = Math.min(tp, qy);
                b = Math.max(b, qy);
            }
            if (l - 1 < box[2] && r + 1 > box[0] && tp - 1 < box[3] && b + 1 > box[1]) return true;
        }
        return false;
    }

    function layout(): void {
        if (!el) return;
        const { card, scene, stage, slips, readout, bannerPill, multVal, stageBg, stagePic, nebula, fx, rocket } = el;
        const boxed = window.innerWidth < 900;
        const root = document.documentElement.style;
        const docked = boxed && getComputedStyle(slips).position === "fixed";
        root.setProperty("--dock-h", docked ? `${slips.offsetHeight}px` : "0px");
        if (docked)
            root.setProperty("--stage-top", `${Math.round(stage.getBoundingClientRect().top + window.scrollY)}px`);
        const cr = card.getBoundingClientRect();
        const st = stage.getBoundingClientRect();
        if (boxed) {
            Object.assign(scene.style, {
                inset: "auto",
                left: `${st.left - cr.left}px`,
                top: `${st.top - cr.top}px`,
                width: `${st.width}px`,
                height: `${st.height}px`,
            });
        } else {
            Object.assign(scene.style, { inset: "0", left: "", top: "", width: "", height: "" });
        }
        const sr = scene.getBoundingClientRect();
        card.style.setProperty("--stage-b", `${Math.round(st.bottom - cr.top)}px`);
        W = Math.max(1, sr.width);
        H = Math.max(1, sr.height);
        dpr = Math.min(window.devicePixelRatio || 1, 1.75);
        const cw = Math.round(W * dpr);
        const ch = Math.round(H * dpr);
        if (fx.width !== cw || fx.height !== ch) {
            fx.width = cw;
            fx.height = ch;
        }

        const left = st.left - sr.left;
        const right = st.right - sr.left;
        const bottom = st.bottom - sr.top;
        const strip = window.innerWidth < 1200;
        const gTop = st.top - sr.top - (strip ? 0 : 14);
        const gBottom = bottom - (strip ? 0 : 16);
        const glass = {
            left: `${left}px`,
            top: `${gTop}px`,
            width: `${right - left}px`,
            height: `${Math.max(0, gBottom - gTop)}px`,
        };
        Object.assign(stageBg.style, glass);
        Object.assign(stagePic.style, glass);

        readout.toggleAttribute("data-tight", docked && st.height < 200);
        readout.style.setProperty("--pill-top", `${bannerPill.offsetTop}px`);
        const rr = readout.getBoundingClientRect();
        const multDy = (st.top + st.bottom) / 2 - (rr.top + rr.bottom) / 2;
        readout.style.setProperty("--mult-dy", `${multDy.toFixed(1)}px`);
        const top = readout.getBoundingClientRect().bottom - sr.top;
        const digit = (sel: string) => (multVal.querySelector(sel) as HTMLElement | null)?.offsetWidth ?? 0;
        const nw = digit(".mx") + 3 * digit(".md") + digit(".mp");
        const nh = multVal.offsetHeight;
        const ncx = rr.left - sr.left + rr.width / 2;
        const ncy = (st.top + st.bottom) / 2 - sr.top;
        const nBox: Box = [ncx - nw / 2 - 6, ncy - nh / 2 - 6, ncx + nw / 2 + 6, ncy + nh / 2 + 6];

        const hr = ((SPRITE.angle - 40) * Math.PI) / 180;
        const hc = Math.cos(hr);
        const hs = Math.sin(hr);
        let reachR = 0;
        let reachU = 0;
        let reachRh = 0;
        let reachLh = 0;
        for (const [cx, cy] of [
            [0, 0],
            [SPRITE.w, 0],
            [0, SPRITE.h],
            [SPRITE.w, SPRITE.h],
        ] as const) {
            const dx = cx - SPRITE.ax;
            const dy = cy - SPRITE.ay;
            reachR = Math.max(reachR, dx * hc - dy * hs);
            reachU = Math.max(reachU, -(dx * hs + dy * hc));
        }
        for (const [cx, cy] of SPRITE.hull) reachRh = Math.max(reachRh, (cx - SPRITE.ax) * hc - (cy - SPRITE.ay) * hs);
        for (let d = 40; d >= 0; d -= 5) {
            const c = Math.cos((-d * Math.PI) / 180);
            const sn = Math.sin((-d * Math.PI) / 180);
            for (const [cx, cy] of [...SPRITE.hull, ...FLAME_CORE]) {
                reachLh = Math.max(reachLh, -((cx - SPRITE.ax) * c - (cy - SPRITE.ay) * sn));
            }
        }
        rocketH = clamp((bottom - top) * 0.42, 90, 190) * SPRITE.size * (docked ? clamp(st.height / 320, 0.6, 1) : 1);
        rocketH = Math.min(
            rocketH,
            Math.max(rocketH * 0.75, (right - nBox[2] - 9) / ((reachLh + reachRh) / SPRITE.h + 0.04))
        );
        Object.assign(rocket.style, {
            width: `${(rocketH * SPRITE.w) / SPRITE.h}px`,
            height: `${rocketH}px`,
            transformOrigin: `${(SPRITE.ax / SPRITE.w) * 100}% ${(SPRITE.ay / SPRITE.h) * 100}%`,
        });

        const x0 = left + Math.max(16, rocketH * 0.4);
        const y1 = bottom - Math.max(docked && st.height < 200 ? 18 : 30, rocketH * 0.26);
        edge = right - 6;
        const ptop = st.top - sr.top + 6;
        let xHold = right - rocketH * (reachR / SPRITE.h + 0.04) - 28;
        const need = nBox[2] + (rocketH * reachLh) / SPRITE.h + 3;
        if (need > xHold) xHold = Math.min(need, right - rocketH * (reachRh / SPRITE.h + 0.04) - 6);
        const yHold = ptop + (rocketH * reachU) / SPRITE.h + 10;
        plot = { x0, x1: x0 + Math.max(80, xHold - x0) / 0.72, y0: y1 - Math.max(60, y1 - yHold) / 0.7, y1 };

        const kids = [...(bannerPill.parentElement?.children ?? [])] as HTMLElement[];
        const base = rr.top - sr.top + multDy;
        const bL = rr.left - sr.left + Math.min(...kids.map((e) => e.offsetLeft));
        const bT = base + Math.min(...kids.map((e) => e.offsetTop));
        const bB = base + Math.max(...kids.map((e) => e.offsetTop + e.offsetHeight));
        const rTop = y1 - rocketH * 1.45 - 8;
        const rRight = x0 + rocketH * 1.73;
        const lift =
            docked && bL < rRight && bB + 6 > rTop
                ? clamp(bB + 6 - rTop, 0, Math.max(0, bT - (st.top - sr.top + 6)))
                : 0;
        readout.style.setProperty("--banner-lift", `${lift.toFixed(1)}px`);
        view0.M = 1.8;
        while (view0.M < 6 && pathHits(nBox)) view0.M = Math.round(view0.M * 10 + 1) / 10;

        const vpx = (left + right) / 2;
        const vpy = top + 12;
        bgW = Math.max(2 * Math.max(vpx, W - vpx), ((2 * Math.max(vpy, H - vpy) * 16) / 9) * 1.1);
        Object.assign(nebula.style, { width: `${bgW}px`, left: `${vpx - left}px`, top: `${vpy - gTop}px` });
        scene.style.setProperty("--vpx", `${vpx}px`);
        scene.style.setProperty("--vpy", `${vpy}px`);
    }

    function bgMove(dt: number): void {
        if (!el) return;
        const moving = !reduced && anim;
        const vT = phase === "flying" && moving ? Math.min(240, 36 + 70 * Math.log(m)) : 0;
        bgV += (vT - bgV) * (1 - Math.exp(-dt * (phase === "crashed" ? 5 : 2)));
        if (!moving) {
            bgX = 0;
            el.nebula.style.transform = "";
            return;
        }
        bgX = (bgX + bgV * dt) % (2 * bgW);
        el.nebula.style.transform = `translate(calc(-50% - ${bgX.toFixed(1)}px), -50%)`;
    }

    function setView(t: number): void {
        view.T = Math.max(view0.T, t / 0.72);
        view.M = Math.max(view0.M, 1 + (mAt(t) - 1) / 0.7);
    }

    function drawCurve(c: CanvasRenderingContext2D): void {
        if (tip <= 0) return;
        const crashed = phase === "crashed";
        const n = Math.max(24, Math.min(160, Math.round(tip * 16)));
        const P: [number, number][] = [];
        for (let i = 0; i <= n; i++) {
            const t = (tip * i) / n;
            P.push([X(t), Y(mAt(t))]);
        }
        const half = (u: number) => 0.4 + 5.1 * u ** 1.7;
        const L: [number, number][] = [];
        const R: [number, number][] = [];
        for (let i = 0; i <= n; i++) {
            const a = P[Math.max(0, i - 1)] as [number, number];
            const b = P[Math.min(n, i + 1)] as [number, number];
            const p = P[i] as [number, number];
            let dx = b[0] - a[0];
            let dy = b[1] - a[1];
            const d = Math.hypot(dx, dy) || 1;
            const w = half(i / n);
            dx /= d;
            dy /= d;
            L.push([p[0] + dy * w, p[1] - dx * w]);
            R.push([p[0] - dy * w, p[1] + dx * w]);
        }
        const x0 = X(0);
        const xEnd = Math.max(X(tip), x0 + 1);
        const head = P[n] as [number, number];
        const hot = whiten(colors.sky, 0.75);
        const g = c.createLinearGradient(x0, 0, xEnd, 0);
        if (crashed) {
            g.addColorStop(0, rgba(colors.ink, 0));
            g.addColorStop(0.5, rgba(colors.ink, 0.12));
            g.addColorStop(0.88, rgba(colors.ink, 0.26));
            g.addColorStop(1, rgba(colors.coral, 0.9));
        } else {
            g.addColorStop(0, rgba(colors.sky, 0));
            g.addColorStop(0.35, rgba(colors.sky, 0.28));
            g.addColorStop(0.78, rgba(whiten(colors.sky, 0.3), 0.8));
            g.addColorStop(1, rgba(hot, 1));
        }
        c.beginPath();
        c.moveTo(...(L[0] as [number, number]));
        for (let i = 1; i <= n; i++) c.lineTo(...(L[i] as [number, number]));
        for (let i = n; i >= 0; i--) c.lineTo(...(R[i] as [number, number]));
        c.closePath();
        c.fillStyle = g;
        c.shadowColor = rgba(crashed ? colors.coral : colors.sky, crashed ? 0.25 : 0.55);
        c.shadowBlur = (crashed ? 8 : 16) * dpr;
        c.fill();
        c.shadowBlur = 0;

        c.beginPath();
        c.arc(head[0], head[1], half(1), 0, 6.2832);
        c.fillStyle = crashed ? rgba(colors.coral, 0.9) : rgba(hot, 1);
        c.fill();
        if (crashed) return;

        const k0 = Math.floor(n * 0.62);
        const start = P[k0] as [number, number];
        c.beginPath();
        c.moveTo(start[0], start[1]);
        for (let i = k0 + 1; i <= n; i++) c.lineTo(...(P[i] as [number, number]));
        const core = c.createLinearGradient(start[0], 0, xEnd, 0);
        core.addColorStop(0, "rgba(255,255,255,0)");
        core.addColorStop(1, "rgba(255,255,255,.95)");
        c.strokeStyle = core;
        c.lineWidth = 2.6;
        c.lineCap = "round";
        c.lineJoin = "round";
        c.stroke();
        const glow = c.createRadialGradient(head[0], head[1], 0, head[0], head[1], 38);
        glow.addColorStop(0, "rgba(255,255,255,.5)");
        glow.addColorStop(0.35, rgba(colors.sky, 0.28));
        glow.addColorStop(1, rgba(colors.sky, 0));
        c.fillStyle = glow;
        c.beginPath();
        c.arc(head[0], head[1], 38, 0, 6.2832);
        c.fill();
    }

    function burst(x: number, y: number, n: number, palette: string[], vmin: number, vmax: number, life: number): void {
        if (reduced || !anim) return;
        for (let k = 0; k < n; k++) {
            const a = Math.random() * Math.PI * 2;
            const v = rand(vmin, vmax);
            const l = rand(life * 0.5, life);
            parts.push({
                x,
                y,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                life: l,
                max: l,
                size: rand(1.5, 3.6),
                c: pick(palette),
                drag: 0.9,
                g: 0,
            });
        }
    }

    function drawParts(c: CanvasRenderingContext2D, dt: number): void {
        if (!parts.length && !rings.length) return;
        c.globalCompositeOperation = "lighter";
        for (let k = parts.length - 1; k >= 0; k--) {
            const p = parts[k] as Particle;
            p.life -= dt;
            if (p.life <= 0) {
                parts[k] = parts[parts.length - 1] as Particle;
                parts.pop();
                continue;
            }
            const d = p.drag ** (dt * 60);
            p.vx *= d;
            p.vy = p.vy * d + p.g * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const t = p.life / p.max;
            c.fillStyle = `rgba(${p.c},${(t * 0.9).toFixed(3)})`;
            c.beginPath();
            c.arc(p.x, p.y, p.size * (0.35 + 0.65 * t), 0, 6.2832);
            c.fill();
        }
        for (let k = rings.length - 1; k >= 0; k--) {
            const r = rings[k] as Ring;
            r.life -= dt;
            if (r.life <= 0) {
                rings.splice(k, 1);
                continue;
            }
            r.r += r.v * dt;
            const t = r.life / r.max;
            c.strokeStyle = `rgba(255,190,140,${(t * 0.8).toFixed(3)})`;
            c.lineWidth = 4 * t;
            c.beginPath();
            c.arc(r.x, r.y, r.r, 0, 6.2832);
            c.stroke();
        }
        c.globalCompositeOperation = "source-over";
    }

    function rocketFrame(time: number, dt: number): void {
        if (!el) return;
        const still = !anim || reduced;
        let px: number;
        let py: number;
        let rot: number;
        let sc = 1;
        let op = 1;
        let thrust = 0.32;
        if (phase === "betting") {
            const k = anim ? 1 - easeOutBack(clamp((time - t0) / 700, 0, 1)) : 0;
            px = X(0) - k * 40;
            py = Y(1) + k * 70 - (still ? 0 : 4 + Math.sin(time / 420) * 4);
            rot = SPRITE.angle - 36 + (still ? 0 : Math.sin(time / 700) * 2);
            op = anim ? clamp((time - t0) / 260, 0, 1) : 1;
            thrust = 0.3 + (still ? 0 : 0.05 * Math.sin(time / 140));
        } else {
            px = X(tip);
            py = Y(mAt(tip));
            const [dx, dy] = slope(tip);
            rot = clamp(SPRITE.angle - (Math.atan2(dy, dx) * 180) / Math.PI, -40, 38);
            if (phase === "flying") {
                thrust = clamp(0.62 + 0.24 * Math.log(m), 0.62, 1.3);
                if (!still) {
                    const j = Math.min(2.6, 0.4 + Math.log(m));
                    px += (Math.random() - 0.5) * j;
                    py += (Math.random() - 0.5) * j;
                }
            } else if (!anim) {
                op = 0.35;
            } else {
                const e = clamp((time - t0) / 1100, 0, 1);
                const ee = e * e;
                const a = ((SPRITE.angle - rot) * Math.PI) / 180;
                px += Math.cos(a) * 220 * ee;
                py -= Math.sin(a) * 220 * ee;
                rot += 320 * ee;
                sc = 1 - 0.65 * e;
                op = 1 - clamp((e - 0.3) / 0.7, 0, 1);
                thrust = e < 0.2 ? 0.9 : 0;
            }
        }
        const w = (rocketH * SPRITE.w) / SPRITE.h;
        const { rocket } = el;
        rocket.style.transform = `translate3d(${(px - (w * SPRITE.ax) / SPRITE.w).toFixed(1)}px,${(py - (rocketH * SPRITE.ay) / SPRITE.h).toFixed(1)}px,0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
        rocket.style.opacity = op.toFixed(3);
        rocket.style.setProperty("--thrust", (anim ? thrust : 0).toFixed(3));

        if (!still && phase !== "crashed" && op > 0.6) {
            const a = ((SPRITE.angle - rot) * Math.PI) / 180;
            const bx = -Math.cos(a);
            const by = Math.sin(a);
            emitAcc += dt * (16 + thrust * 70);
            while (emitAcc >= 1) {
                emitAcc -= 1;
                const v = rand(120, 220) + thrust * 160;
                const l = rand(0.25, 0.5);
                parts.push({
                    x: px + rand(-5, 5),
                    y: py + rand(-4, 4),
                    vx: bx * v + rand(-24, 24),
                    vy: by * v + rand(-24, 24),
                    life: l,
                    max: l,
                    size: rand(1.2, 2.8) * (0.7 + thrust * 0.5),
                    c: pick(EXHAUST),
                    drag: 0.93,
                    g: 0,
                });
            }
        }
    }

    function label(p: Pin, name: string, sub: string): void {
        if (p.name.textContent !== name) p.name.textContent = name;
        if (p.sub.textContent !== sub) p.sub.textContent = sub;
        const len = name.length + sub.length;
        if (p.len !== len) {
            p.len = len;
            p.tw = p.tag.offsetWidth;
            p.th = p.tag.offsetHeight;
        }
    }

    function makePin(kind: string, name: string, sub: string, t: number): Pin {
        const pinEl = document.createElement("div");
        pinEl.className = `pin ${kind}`;
        pinEl.innerHTML = '<div class="pin-in"><span class="pin-tag"><b></b><small></small></span></div>';
        const p: Pin = {
            el: pinEl,
            name: pinEl.querySelector("b") as HTMLElement,
            sub: pinEl.querySelector("small") as HTMLElement,
            tag: pinEl.querySelector(".pin-tag") as HTMLElement,
            t,
            flip: false,
            under: false,
            len: -1,
            tw: 0,
            th: 0,
        };
        el?.pins.append(pinEl);
        label(p, name, sub);
        return p;
    }

    function dropPin(p: Pin): void {
        p.el.classList.add("out");
        setTimeout(() => p.el.remove(), 340);
    }

    function setKind(p: Pin, kind: string): void {
        p.el.className = `pin ${kind}${p.under ? " under" : ""}`;
        p.flip = false;
    }

    function pinGap(t: number): number {
        const [dx, dy] = slope(t);
        return Math.max(PIN_GAP, t * 0.12, PIN_PX / Math.hypot(dx, dy));
    }

    function clearAround(t: number): void {
        const gap = pinGap(t);
        for (let k = pins.length - 1; k >= 0; k--) {
            const p = pins[k] as Pin;
            if (Math.abs(p.t - t) < gap) {
                dropPin(p);
                pins.splice(k, 1);
            }
        }
    }

    function numberBox(): Box | null {
        if (!el || phase === "betting") return null;
        const time = performance.now();
        const key = phase + el.multVal.childElementCount;
        if (key !== numKey || time - numAt > 250) {
            const s = el.scene.getBoundingClientRect();
            const box: Box = [
                Number.POSITIVE_INFINITY,
                Number.POSITIVE_INFINITY,
                Number.NEGATIVE_INFINITY,
                Number.NEGATIVE_INFINITY,
            ];
            for (const node of phase === "crashed" ? [el.multVal, el.multTag] : [el.multVal]) {
                const r = node.getBoundingClientRect();
                if (!r.width) continue;
                const px = Math.max(10, r.height * 0.2);
                const py = Math.max(8, r.height * 0.12);
                box[0] = Math.min(box[0], r.left - s.left - px);
                box[1] = Math.min(box[1], r.top - s.top - py);
                box[2] = Math.max(box[2], r.right - s.left + px);
                box[3] = Math.max(box[3], r.bottom - s.top + py);
            }
            numBox = box[0] < box[2] ? box : null;
            numAt = time;
            numKey = key;
        }
        return numBox;
    }

    function clearUnderNumber(c: CanvasRenderingContext2D): void {
        const b = numberBox();
        if (!b) return;
        c.save();
        c.globalCompositeOperation = "destination-out";
        c.fillStyle = "#000";
        for (const [grow, a] of [
            [8, 0.3],
            [4, 0.55],
            [0, 1],
        ] as const) {
            const x = b[0] - grow;
            const y = b[1] - grow;
            const w = b[2] - b[0] + 2 * grow;
            const h = b[3] - b[1] + 2 * grow;
            c.globalAlpha = a;
            c.beginPath();
            c.roundRect(x, y, w, h, Math.min(h / 2, 18));
            c.fill();
        }
        c.restore();
    }

    function placePins(): void {
        if (ride && phase === "flying") {
            const [dx, dy] = slope(tip);
            ride.t = Math.max(0, tip - RIDE / Math.hypot(dx, dy));
            label(ride, "Your bet", money(multiplyByDecimal(ride.stake, floor2(m).toFixed(2))));
        }
        const taken: Box[] = [];
        const nb = numberBox();
        for (const p of [...(ride ? [ride] : []), ...kept.slice().reverse(), ...pins.slice().reverse()]) {
            const x = X(p.t);
            const y = Y(mAt(p.t));
            p.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
            const flip = x + 10 + p.tw > edge;
            const tag: Box = flip
                ? [x - 10 - p.tw, y + 3, x - 10, y + 3 + p.th]
                : [x + 10, y + 3, x + 10 + p.tw, y + 3 + p.th];
            if (p.flip !== flip) {
                p.flip = flip;
                p.el.classList.toggle("flip", flip);
            }
            const under = !!nb && (hit(tag, [nb]) || hit([x - 12, y - 12, x + 12, y + 12], [nb]));
            if (p.under !== under) {
                p.under = under;
                p.el.classList.toggle("under", under);
            }
            taken.push([x - 16, y - 16, x + 16, y + 16], tag);
        }
    }

    /** Readout text and the countdown fuse, written straight to the DOM: React never renders per frame. */
    function frameUI(countdownMs: number | null): void {
        if (!el) return;
        if (phase === "betting") {
            const left = countdownMs ?? 0;
            fuseTotal = Math.max(fuseTotal, left);
            const p = fuseTotal ? left / fuseTotal : 1;
            el.fuse.style.width = `${(p * 100).toFixed(2)}%`;
            el.fuse.style.setProperty("--c", fuseColor(p));
            const text = countdownMs === null ? "–" : (left / 1000).toFixed(1);
            if (el.launchIn.textContent !== text) el.launchIn.textContent = text;
            const sec = Math.ceil(left / 1000);
            if (sec !== lastSec) {
                if (countdownMs !== null && sec > 0 && sec <= 3) sound.play("tick");
                lastSec = sec;
            }
        } else if (phase === "flying") {
            const shown = floor2(m);
            setMult(shown);
            for (const listener of listeners) listener(shown);
        } else {
            setMult(crashX);
        }
    }

    function frame(time: number): void {
        if (!el || !ctx) return;
        const dt = Math.min(0.05, (time - last) / 1000);
        last = time;

        const { lanes, init, clockOffsetMs } = store.getState();
        const current = lanes[lane];
        let countdownMs: number | null = null;
        if (current && init) {
            const serverNow = now() + (clockOffsetMs ?? 0);
            const f = toCrashFrame(current, init.capabilities.crash.curve, serverNow, ticks.valueAt(now()));
            enter(toScenePhase(current.phase));
            countdownMs = f.countdownMs;
            // Continuous: the rocket and curve follow this every frame. Only the text is floored to 2 decimals —
            // flooring the position too moved the rocket in 0.01x steps (~10 per second early in the flight).
            if (phase === "flying") m = f.multiplier;
            if (phase === "crashed") crashX = f.multiplier;
        }

        tip = phase === "flying" ? tAt(m) : phase === "crashed" ? tAt(crashX) : 0;
        setView(tip);
        bgMove(dt);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        drawCurve(ctx);
        rocketFrame(time, dt);
        drawParts(ctx, dt);
        clearUnderNumber(ctx);
        placePins();
        frameUI(countdownMs);
    }

    function calm(): void {
        parts.length = 0;
        rings.length = 0;
    }

    return {
        mount(elements) {
            const context = elements.fx.getContext("2d");
            if (!context) return () => undefined; // no canvas (jsdom): nothing to draw
            el = elements;
            ctx = context;
            el.card.dataset.phase = phase;
            setMult(1); // layout measures the digits
            multStr = "";
            readColors();
            layout();

            let raf = requestAnimationFrame(function loop(time) {
                frame(time);
                raf = requestAnimationFrame(loop);
            });
            let relayoutRaf = 0;
            const relayout = () => {
                cancelAnimationFrame(relayoutRaf);
                relayoutRaf = requestAnimationFrame(layout);
            };
            const observer = new ResizeObserver(relayout);
            observer.observe(el.stage);
            observer.observe(el.slips);
            window.addEventListener("resize", relayout);
            void document.fonts?.ready.then(relayout);

            return () => {
                cancelAnimationFrame(raf);
                cancelAnimationFrame(relayoutRaf);
                observer.disconnect();
                window.removeEventListener("resize", relayout);
                unsubscribe();
                el = null;
                ctx = null;
            };
        },

        setAnim(on) {
            anim = on;
            el?.card.classList.toggle("no-anim", !on);
            if (!on) calm();
        },

        onFrame(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },

        onRoundOpen() {
            ticks.reset();
            enter("betting");
            rings.length = 0;
            for (const p of [...pins, ...kept, ...(ride ? [ride] : [])]) dropPin(p);
            pins.length = 0;
            kept.length = 0;
            ride = null;
            lastPin = Number.NEGATIVE_INFINITY;
        },

        onLaunch(bet: MyBet | null) {
            enter("flying");
            m = 1;
            if (bet) ride = Object.assign(makePin("me ride", "Your bet", money(bet.amount), 0), { stake: bet.amount });
            burst(X(0), Y(1), 30, EXHAUST, 60, 260, 0.7);
            sound.play("launch");
        },

        onCashOut(cashout) {
            const x = Number(cashout.multiplier);
            const t = tAt(x);
            const sub = `${formatX(x)} · +${money(cashout.win)}`;
            let p: Pin;
            if (ride) {
                p = ride;
                ride = null;
                setKind(p, "me won");
                p.t = t;
            } else {
                p = makePin("me won", "", "", t);
            }
            label(p, "You", sub);
            kept.push(p);
            clearAround(t);
            burst(X(t), Y(x), 22, [...colors.spark, "190,170,255"], 50, 180, 0.6);
        },

        onOtherCashOut(x) {
            const t = tAt(x);
            const gap = pinGap(t);
            if (t - lastPin < gap || kept.some((p) => Math.abs(p.t - t) < gap)) return;
            lastPin = t;
            burst(X(t), Y(x), 14, colors.spark, 40, 140, 0.5);
        },

        onCrash(crashPoint, lost) {
            crashX = crashPoint;
            enter("crashed");
            const t = tAt(crashPoint);
            tip = t;
            setView(t);
            const cx = X(t);
            const cy = Y(crashPoint);
            if (ride) {
                setKind(ride, "me lost");
                ride.t = t;
                label(ride, "You", `Lost ${money(lost?.amount ?? ride.stake)}`);
                kept.push(ride);
                ride = null;
                clearAround(t);
            }
            sound.play("crash");
            if (reduced || !anim || !el) return;
            for (let k = 0; k < 160; k++) {
                const a = Math.random() * Math.PI * 2;
                const v = rand(90, 560);
                const life = rand(0.5, 1.25);
                parts.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(a) * v,
                    vy: Math.sin(a) * v,
                    life,
                    max: life,
                    size: rand(1.5, 4.6),
                    c: pick(BOOM),
                    drag: 0.9,
                    g: 160,
                });
            }
            rings.push({ x: cx, y: cy, r: 12, v: 560, life: 0.65, max: 0.65 });
            el.flash.style.setProperty("--fx-x", `${cx}px`);
            el.flash.style.setProperty("--fx-y", `${cy}px`);
            el.flash.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 700, easing: "ease-out" });
            const shaking = getComputedStyle(el.slips).position === "fixed" ? [el.scene, el.readout] : [el.card];
            for (const node of shaking) node.animate(SHAKE, { duration: 420, easing: "ease-out" });
        },
    };
}
