import type { BetView } from "../types/bet-view.type";
import { chip } from "./chip";
import { svg } from "./svg";

const { f1, circ, txt } = svg;

/** The computer's bet fan (v35): the fast amounts on an arc above the bet's chip at (cx, cy, R), smaller ones left. */
export function fanMarkup([cx, cy, R]: number[], bet: BetView) {
    const n = bet.fast.length;
    const ellipse = (x: number, y: number, a: number, b: number) =>
        `M${f1(x - a)} ${f1(y)}A${f1(a)} ${f1(b)} 0 1 0 ${f1(x + a)} ${f1(y)}A${f1(a)} ${f1(b)} 0 1 0 ${f1(x - a)} ${f1(y)}Z`;
    const rad = 144;
    const a0 = 150;
    const step = n > 1 ? (2 * a0 - 180) / (n - 1) : 0;
    const r = 27;
    const fs = 13;
    // v38: a mask cuts the bet's own chip out of the shade (the even-odd hole alone filled the chip below the ellipse)
    let g =
        `<mask id="fanShadeM" maskUnits="userSpaceOnUse"><rect x="${f1(cx - 400)}" y="${f1(cy - 400)}" width="800" height="800" fill="#fff"/>${circ(cx, cy, R + 0.5, { f: "#000" })}</mask>` +
        `<path class="fanShade" d="${ellipse(cx, cy - rad * 0.7, rad * 1.55, rad * 0.85)}${ellipse(cx, cy, R + 0.5, R + 0.5)}" fill-rule="evenodd" fill="url(#fanShadeG)" mask="url(#fanShadeM)"/>`;
    bet.fast.forEach((idx, k) => {
        const a = ((a0 - k * step) * Math.PI) / 180;
        const x = cx + rad * Math.cos(a);
        const y = cy - rad * Math.sin(a);
        const sel = idx === bet.selected;
        g +=
            `<g class="btn fanChip${sel ? " sel" : ""}" data-i="${idx}" role="button" tabindex="0" aria-label="Bet ${bet.aria(idx)}">` +
            `<g class="fanFly" style="--dx:${f1(cx - x)}px;--dy:${f1(cy - y)}px;transform-origin:${f1(x)}px ${f1(y)}px"><g class="press" style="transform-origin:${f1(x)}px ${f1(y)}px">` +
            (sel ? circ(x, y, r + 4.5, { s: "#ffe08a", sw: 2.5 }) : "") +
            chip(x, y, r, `url(#bc${bet.tier(idx)})`, 6, "#f4ead2") +
            txt(x, y + fs * 0.36, bet.label(idx), { size: fs, w: 800 }) +
            "</g></g></g>";
    });
    return g;
}
