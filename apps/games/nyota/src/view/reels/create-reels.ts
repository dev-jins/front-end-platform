import { COL } from "../constants/colors";
import type { Cell } from "../types/cell.type";
import type { Geometry } from "../types/geometry.type";
import type { Layout } from "../types/layout.type";

// The reels canvas, ported from the prototype: symbols pre-rendered to bitmaps at the screen's pixel density (1:1, no
// resampling at rest), a motion-blurred copy for fast reels, the spin curve (lift, speed up, run, stop with a bounce),
// cascades (pop, then the rest fall), win frames, the teasing column glow and enamel-dot particles. All imperative,
// driven by requestAnimationFrame only while something moves.

interface Sprite {
    sym: string;
    row: number;
    scale: number;
    alpha: number;
}
interface Column {
    sprites: Sprite[];
    strip: string[] | null;
    pos: number;
    vel: number;
    glow: number;
    anti: string | null;
    T: number;
    lift: number;
    a: number;
    b: number;
    v: number;
    D: number;
}
interface Tween {
    sp: Sprite;
    from: Partial<Sprite>;
    to: Partial<Sprite>;
    dur: number;
    ease: (t: number) => number;
    t0: number;
    res: () => void;
}
interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    col: string;
    life: number;
    max: number;
}

const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const fallEase = (t: number) => (t < 0.8 ? (t / 0.8) ** 2 : 1 - 0.06 * Math.sin(((t - 0.8) / 0.2) * Math.PI));

const makeCanvas = (w: number, h: number) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
};
const ctx2d = (c: HTMLCanvasElement) => c.getContext("2d") as CanvasRenderingContext2D;
const loadImg = (src: string) =>
    new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = src;
    });

function rr(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, r: number) {
    x.beginPath();
    x.moveTo(X + r, Y);
    x.arcTo(X + w, Y, X + w, Y + h, r);
    x.arcTo(X + w, Y + h, X, Y + h, r);
    x.arcTo(X, Y + h, X, Y, r);
    x.arcTo(X, Y, X + w, Y, r);
    x.closePath();
}

/** A picture into a size × size square at 96 %, scaled down in halving steps (sharp, no aliasing), on whole pixels. */
function drawFitted(x: CanvasRenderingContext2D, img: HTMLImageElement, size: number) {
    const W0 = img.naturalWidth || img.width;
    const H0 = img.naturalHeight || img.height;
    const k = Math.min(size / W0, size / H0) * 0.96;
    const tw = Math.max(1, Math.round(W0 * k));
    const th = Math.max(1, Math.round(H0 * k));
    let src: CanvasImageSource = img;
    let w = W0;
    let h = H0;
    while (w / 2 >= tw && h / 2 >= th) {
        const c = makeCanvas(Math.round(w / 2), Math.round(h / 2));
        const cx = ctx2d(c);
        cx.imageSmoothingEnabled = true;
        cx.imageSmoothingQuality = "high";
        cx.drawImage(src, 0, 0, c.width, c.height);
        src = c;
        w = c.width;
        h = c.height;
    }
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, w, h, Math.round((size - tw) / 2), Math.round((size - th) / 2), tw, th);
}

export function createReels(cv: HTMLCanvasElement, opts: { art: (sym: string) => string; reduced: boolean }) {
    const ctx = ctx2d(cv);
    const RM = opts.reduced;
    let L: Layout;
    let G: Geometry;
    let BS = 1;
    let BMP: Record<string, HTMLCanvasElement> = {};
    let BLUR: Record<string, HTMLCanvasElement> = {};
    let WINF: Record<string, HTMLCanvasElement> = {};
    let COLF: Record<string, HTMLCanvasElement> = {};
    let bmpToken = 0;
    let grid: string[][] = [];
    let symbols: string[] = [];
    const cols: Column[] = [];
    let frames: { c: number; r: number; color: string }[] | null = null;
    let focus: Set<number> | null = null;
    let pulse: { t0: number } | null = null;
    let parts: Particle[] = [];
    let last = 0;
    const TW: Tween[] = [];
    let SP: { clock: number; rate: number; resolve: () => void } | null = null;
    let rafOn = false;

    const tilePx = () => [Math.round(G.cw * BS), Math.round(G.ch * BS)];
    const tileR = () => Math.min(14, G.cw * 0.14);
    const setSprites = (c: number) => {
        cols[c].sprites = (grid[c] ?? []).map((sym, row) => ({ sym, row, scale: 1, alpha: 1 }));
    };

    async function renderBitmaps() {
        const tok = ++bmpToken;
        const { cw, ch } = G;
        const [TWp, THp] = tilePx();
        const px = Math.round(Math.min(cw, ch) * L.art * BS);
        const ox = Math.round((TWp - px) / 2);
        const oy = Math.round((THp - px) / 2);
        const out: typeof BMP = {};
        const blur: typeof BLUR = {};
        await Promise.all(
            symbols.map(async (sym) => {
                const ac = makeCanvas(px, px);
                await loadImg(opts.art(sym)).then(
                    (img) => drawFitted(ctx2d(ac), img, px),
                    () => console.warn("symbol art failed", sym)
                );
                const t = makeCanvas(TWp, THp);
                ctx2d(t).drawImage(ac, ox, oy); // 1:1 on whole pixels: no resampling, no blur
                out[sym] = t;
                const b = makeCanvas(t.width, t.height);
                const bx = ctx2d(b);
                const n = 14;
                const spread = t.height * 0.3; // motion blur: the average of 14 shifted copies
                for (let i = 0; i < n; i++) {
                    bx.globalAlpha = 1 / (i + 1);
                    bx.drawImage(t, 0, (i / (n - 1) - 0.5) * spread);
                }
                blur[sym] = b;
            })
        );
        if (tok !== bmpToken) return;
        BMP = out;
        BLUR = blur;
        WINF = {};
        COLF = {};
        draw(performance.now());
    }

    /** `look`: line width wide / tall, glow blur wide / tall. */
    function glowFrame(cache: Record<string, HTMLCanvasElement>, color: string, h: number, look: number[]) {
        if (cache[color]) return cache[color];
        const m = G.pad - 2;
        const c = makeCanvas((G.cw + 2 * m) * BS, (h + 2 * m) * BS);
        const x = ctx2d(c);
        x.scale(BS, BS);
        x.strokeStyle = color;
        const wide = L.name === "wide";
        x.lineWidth = wide ? look[0] : look[1];
        x.shadowColor = color;
        x.shadowBlur = (wide ? look[2] : look[3]) * BS;
        const grow = h === G.ch ? 1 : 2;
        for (let i = 0; i < 2; i++) {
            rr(x, m - grow, m - grow, G.cw + 2 * grow, h + 2 * grow, tileR() + 1.5 * grow);
            x.stroke();
        }
        cache[color] = c;
        return c;
    }

    function draw(now: number) {
        if (!G) return;
        const s = BS;
        const { pad, cw, ch, pitch, step } = G;
        const [TWp, THp] = tilePx();
        const X = (c: number) => Math.round((pad + c * step) * s);
        const Y = (r: number) => Math.round((pad + r * pitch) * s); // tiles on whole device pixels
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cv.width, cv.height);
        const beat = pulse && !RM ? Math.sin((now - pulse.t0) / 100) : 0;
        ctx.save();
        ctx.beginPath();
        ctx.rect(
            Math.round((pad - 2) * s),
            Math.round((pad - 2) * s),
            Math.round((G.w + 4) * s),
            Math.round((G.h + 4) * s)
        );
        ctx.clip();
        cols.forEach((col, c) => {
            const x = X(c);
            if (col.strip) {
                const p = col.pos;
                const set = Math.abs(col.vel) > 7 ? BLUR : BMP;
                const i0 = Math.floor(p) - 1;
                for (let i = i0; i <= i0 + 4; i++) {
                    const sym = col.strip[i];
                    if (sym && set[sym]) ctx.drawImage(set[sym], x, Math.round((pad + (i - p) * pitch) * s));
                }
            } else
                for (const sp of col.sprites) {
                    if (sp.alpha <= 0 || !BMP[sp.sym]) continue;
                    const lit = focus?.has(c * 3 + Math.round(sp.row));
                    const k = sp.scale * (lit ? 1 + 0.04 * beat : 1);
                    ctx.globalAlpha = sp.alpha * (focus && !lit ? 0.36 : 1);
                    if (k === 1 && Number.isInteger(sp.row))
                        ctx.drawImage(BMP[sp.sym], x, Y(sp.row)); // at rest: 1:1
                    else {
                        const w = TWp * k;
                        const hh = THp * k;
                        ctx.drawImage(
                            BMP[sp.sym],
                            x + (TWp - w) / 2,
                            (pad + sp.row * pitch) * s + (THp - hh) / 2,
                            w,
                            hh
                        );
                    }
                }
            ctx.globalAlpha = 1;
        });
        ctx.restore();
        ctx.setTransform(s, 0, 0, s, pad * s, pad * s); // glows and dust in stage units
        const m = pad - 2;
        cols.forEach((col, c) => {
            if (!col.glow || !col.anti) return;
            ctx.globalAlpha = 0.7 + 0.3 * Math.sin(now / 90);
            ctx.drawImage(glowFrame(COLF, col.anti, G.h, [4, 2.5, 22, 10]), c * step - m, -m, cw + 2 * m, G.h + 2 * m);
        });
        for (const f of frames ?? []) {
            ctx.globalAlpha = 0.78 + 0.22 * beat;
            ctx.drawImage(
                glowFrame(WINF, f.color, ch, [3.4, 2.3, 16, 8]),
                f.c * step - m,
                f.r * pitch - m,
                cw + 2 * m,
                ch + 2 * m
            );
        }
        for (const q of parts) {
            ctx.globalAlpha = Math.max(0, q.life / q.max);
            ctx.fillStyle = q.col;
            ctx.beginPath();
            ctx.arc(q.x, q.y, q.r, 0, 6.2832);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    /** Rows travelled t ms after the reel started: a small lift, speed up, run, then stop with a bounce. */
    function dist(col: Column, t: number) {
        if (t <= 0) return 0;
        if (t < col.lift) return -0.14 * Math.sin((Math.PI * t) / col.lift);
        const tt = t - col.lift;
        const run = col.T - col.lift;
        const { a, b, v } = col;
        if (tt < a) return (0.5 * v * tt * tt) / a;
        if (tt < run - b) return 0.5 * v * a + v * (tt - a);
        const d1 = 0.5 * v * a + v * (run - b - a);
        return d1 + (col.D - d1) * easeOutBack(Math.min(1, (tt - (run - b)) / b));
    }

    function update(now: number) {
        const dt = Math.min(50, Math.max(0, now - last));
        last = now;
        let more = false;
        if (SP) {
            SP.clock += dt * SP.rate;
            let all = true;
            cols.forEach((col, c) => {
                if (!col.strip || !SP) return;
                const np = col.D - dist(col, SP.clock);
                col.vel = dt ? ((col.pos - np) / dt) * 1000 : 0;
                col.pos = np;
                if (SP.clock >= col.T) {
                    col.strip = null;
                    col.glow = 0;
                    setSprites(c);
                } else {
                    all = false;
                    col.glow = col.anti && cols.slice(0, c).every((x) => !x.strip) ? 1 : 0;
                }
            });
            if (all) {
                const r = SP.resolve;
                SP = null;
                r();
            } else more = true;
        }
        for (let i = TW.length - 1; i >= 0; i--) {
            const tw = TW[i];
            const t = (now - tw.t0) / tw.dur;
            more = true;
            if (t < 0) continue;
            const e = tw.ease(Math.min(1, t));
            for (const k of Object.keys(tw.to) as (keyof Sprite)[]) {
                (tw.sp[k] as number) = (tw.from[k] as number) + ((tw.to[k] as number) - (tw.from[k] as number)) * e;
            }
            if (t >= 1) {
                Object.assign(tw.sp, tw.to);
                TW.splice(i, 1);
                tw.res();
            }
        }
        if (parts.length) {
            const g = 900 * L.part;
            const d = dt / 1000;
            parts = parts.filter((q) => {
                q.vy += g * d;
                q.x += q.vx * d;
                q.y += q.vy * d;
                q.life -= dt;
                return q.life > 0;
            });
            more = true;
        }
        if (pulse || frames || cols.some((c) => c.glow)) more = true;
        return more;
    }

    function frameLoop(now: number) {
        const more = update(now);
        draw(now);
        if (more) requestAnimationFrame(frameLoop);
        else rafOn = false;
    }
    function kick() {
        if (rafOn) return;
        rafOn = true;
        last = performance.now();
        requestAnimationFrame(frameLoop);
    }

    const tween = (sp: Sprite, to: Partial<Sprite>, dur: number, ease = easeOutQuad, delay = 0) =>
        new Promise<void>((res) => {
            const from: Partial<Sprite> = {};
            for (const k of Object.keys(to) as (keyof Sprite)[]) (from[k] as unknown) = sp[k];
            TW.push({ sp, from, to, dur: Math.max(1, dur), ease, t0: performance.now() + delay, res });
            kick();
        });

    /** A puff of enamel dots where a winning symbol was. */
    function burst(c: number, r: number) {
        if (RM) return;
        const cx = c * G.step + G.cw / 2;
        const cy = r * G.pitch + G.ch / 2;
        const k = L.part;
        for (let i = 0; i < 16; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = (130 + Math.random() * 330) * k;
            parts.push({
                x: cx + Math.cos(a) * 14 * k,
                y: cy + Math.sin(a) * 14 * k,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v - 140 * k,
                r: (2.2 + Math.random() * 3.6) * k,
                col: COL.dots[i % COL.dots.length],
                life: 480 + Math.random() * 300,
                max: 780,
            });
        }
        kick();
    }

    return {
        /** A new layout (or a new pixel density): rebuilds the bitmaps. */
        setLayout(layout: Layout, geometry: Geometry, scale: number, syms: string[]) {
            L = layout;
            G = geometry;
            symbols = syms;
            BS = scale;
            while (cols.length < 5) {
                cols.push({
                    sprites: [],
                    strip: null,
                    pos: 0,
                    vel: 0,
                    glow: 0,
                    anti: null,
                    T: 0,
                    lift: 0,
                    a: 0,
                    b: 0,
                    v: 0,
                    D: 0,
                });
            }
            cols.forEach((col, c) => {
                if (!col.strip && !TW.length) setSprites(c);
            });
            void renderBitmaps(); // cell size or pixel density changed: the caller only calls on a change
        },
        /** Puts a grid on the reels without motion. */
        show(next: string[][]) {
            grid = next.map((c) => c.slice());
            for (let c = 0; c < cols.length; c++) setSprites(c);
            kick();
        },
        get spinning() {
            return SP !== null;
        },
        /** Stops the spinning reels now. */
        hurry() {
            if (SP) SP.rate = 5;
        },
        /** Spins to `next`; a reel that could complete a bonus or jackpot (`tease`) spins longer and glows. */
        spin(
            next: string[][],
            o: { turbo: boolean; tease: { reel: number; color: string } | null; filler: () => string }
        ) {
            return new Promise<void>((resolve) => {
                const v0 = o.turbo ? 30 : 22;
                const base = RM ? 320 : o.turbo ? 380 : 760;
                const stg = RM ? 40 : o.turbo ? 60 : 150;
                const lift = RM || o.turbo ? 0 : 90;
                const a = 140;
                const b = o.turbo ? 220 : 340;
                let extra = 0;
                SP = { clock: 0, rate: 1, resolve };
                cols.forEach((col, c) => {
                    if (o.tease && c === o.tease.reel) extra = o.turbo ? 520 : 1150;
                    const T = base + c * stg + extra;
                    const k = a / 2 + (T - lift - a - b) + b / 4.70158;
                    const D = Math.max(4, Math.round((v0 * k) / 1000));
                    const anti = o.tease && c === o.tease.reel ? o.tease.color : null;
                    Object.assign(col, { T, lift, a, b, D, v: D / k, pos: D, vel: 0, glow: 0, anti });
                    const cur = col.sprites.map((s) => s.sym);
                    col.strip = [...next[c], ...Array.from({ length: D - 3 }, o.filler), ...cur];
                });
                grid = next.map((c) => c.slice());
                kick();
            });
        },
        /** Pops the `removed` cells (reel * 3 + row), leaving holes until `drop` fills them. */
        async pop(removed: Set<number>, fast: boolean) {
            const tExp = fast ? 150 : 240;
            const pops: Promise<void>[] = [];
            cols.forEach((col, c) => {
                for (const sp of col.sprites) {
                    if (!removed.has(c * 3 + sp.row)) continue;
                    pops.push(
                        tween(sp, { scale: 1.12 }, tExp * 0.35).then(() =>
                            tween(sp, { scale: 0.15, alpha: 0 }, tExp * 0.65)
                        )
                    );
                    burst(c, sp.row);
                }
            });
            await Promise.all(pops);
        },
        /** After `pop`: the survivors fall and the new symbols of `next` (the top of each column) drop into place. */
        async drop(removed: Set<number>, next: string[][], fast: boolean) {
            const tFall = fast ? 190 : 300;
            const falls: Promise<void>[] = [];
            cols.forEach((col, c) => {
                const keep = col.sprites.filter((sp) => !removed.has(c * 3 + sp.row)).sort((p, q) => p.row - q.row);
                const n = 3 - keep.length;
                if (!n) return;
                col.sprites = [
                    ...next[c].slice(0, n).map((sym, j) => ({ sym, row: j - n - 0.15, scale: 1, alpha: 1 })),
                    ...keep,
                ];
                col.sprites.forEach((sp, r) => {
                    const d = r - sp.row;
                    if (d > 0.001) falls.push(tween(sp, { row: r }, tFall + 55 * d, fallEase, c * (fast ? 25 : 45)));
                });
            });
            await Promise.all(falls);
            this.show(next);
        },
        focus(cells: Cell[], color: string) {
            focus = new Set(cells.map(([c, r]) => c * 3 + r));
            frames = cells.map(([c, r]) => ({ c, r, color }));
            pulse = { t0: performance.now() };
            kick();
        },
        unfocus() {
            focus = null;
            frames = null;
            pulse = null;
            kick();
        },
    };
}
