import type { Cell } from "../types/cell.type";
import type { Geometry } from "../types/geometry.type";

// The winning lines as lightning (E of line-versions.html): a jagged white-blue bolt runs out along each line, edge to
// edge of the reels, in 0.18 s (each line 90 ms after the one before) and re-strikes about 18 times a second; a spark
// pulses on each winning symbol. Layered strokes, no blur filter (a filter under animation stalls Safari). Reduced
// motion: one still bolt.

const f1 = (n: number) => Math.round(n * 10) / 10;
/** Glow, halo, core: colour, width (computer), opacity. */
const BOLT: [string, number, number][] = [
    ["#3aa0ff", 18, 0.2],
    ["#8fd3ff", 7.5, 0.62],
    ["#ffffff", 2.6, 1],
];

/** A jagged bolt through the points P (they stay put), only the first `frac` of its length. */
function jag(P: number[][], amp: number, seg: number, frac = 1) {
    const lens = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1]));
    let left = lens.reduce((s, x) => s + x, 0) * frac;
    let d = `M${f1(P[0][0])} ${f1(P[0][1])}`;
    for (let i = 0; i < P.length - 1 && left > 0; i++) {
        const [ax, ay] = P[i];
        const [bx, by] = P[i + 1];
        const len = lens[i];
        const use = Math.min(len, left);
        const n = Math.max(1, Math.round(use / seg));
        const nx = -(by - ay) / len;
        const ny = (bx - ax) / len;
        for (let k = 1; k <= n; k++) {
            const t = (use * k) / n / len;
            const j = k === n && use === len ? 0 : (Math.random() * 2 - 1) * amp;
            d += ` L${f1(ax + (bx - ax) * t + nx * j)} ${f1(ay + (by - ay) * t + ny * j)}`;
        }
        left -= use;
    }
    return d;
}

export function createBolts(layer: () => Element | null, opts: { reduced: boolean }) {
    let loop = 0;
    let wide = true;

    const jagOf = () => (wide ? [7.5, 13] : [4.2, 8]); // how far a kink strays, how long a step is

    function run() {
        if (loop) return;
        const tick = (now: number) => {
            const bolts = layer()?.querySelectorAll<SVGGElement>(".bolt") ?? [];
            if (!bolts.length) {
                loop = 0;
                return;
            }
            const [amp, seg] = jagOf();
            for (const g of bolts) {
                if (now - Number(g.dataset.last || 0) < 55) continue;
                g.dataset.last = String(now);
                const d = jag(
                    JSON.parse(g.dataset.p ?? "[]"),
                    amp,
                    seg,
                    Math.min(1, (now - Number(g.dataset.t0)) / 180)
                );
                for (const p of g.querySelectorAll("path")) p.setAttribute("d", d);
                g.style.opacity = (0.72 + Math.random() * 0.28).toFixed(2);
            }
            loop = requestAnimationFrame(tick);
        };
        loop = requestAnimationFrame(tick);
    }

    return {
        /** `lines`: each winning line's points (stage units), from the reels' left edge to their right edge. */
        draw(lines: number[][][], cells: Cell[], G: Geometry, isWide: boolean) {
            wide = isWide;
            const el = layer();
            if (!el) return;
            const k = wide ? 1 : 0.55;
            const now = performance.now();
            const [amp, seg] = jagOf();
            let h = `<defs><radialGradient id="boltSpk"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#8fd3ff" stop-opacity=".8"/><stop offset="1" stop-color="#3aa0ff" stop-opacity="0"/></radialGradient></defs>`;
            lines.forEach((pts, i) => {
                const P = pts.map((p) => [f1(p[0]), f1(p[1])]);
                const d = opts.reduced ? jag(P, amp, seg) : `M${P[0][0]} ${P[0][1]}`;
                h +=
                    `<g class="bolt" data-t0="${f1(now + i * 90)}" data-p='${JSON.stringify(P)}'>` +
                    BOLT.map(
                        ([c, sw, o]) =>
                            `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f1(sw * k)}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round"/>`
                    ).join("") +
                    "</g>";
            });
            for (const [c, r] of cells) {
                const cx = G.x + c * G.step + G.cw / 2;
                const cy = G.y + r * G.pitch + G.ch / 2;
                h += `<circle class="spk" cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(14 * k)}" fill="url(#boltSpk)" style="--d:${120 + c * 60}ms"/>`;
            }
            el.innerHTML = h;
            if (!opts.reduced) run();
        },
        clear() {
            const el = layer();
            if (el) el.innerHTML = "";
        },
    };
}
