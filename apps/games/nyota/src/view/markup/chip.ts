import { svg } from "./svg";

const { f1, circ } = svg;

/** A casino chip: n inserts of the colour spot round its edge, a gold ring inside, a darker face. */
export function chip(cx: number, cy: number, R: number, fill: string, n: number, spot: string, cls = "") {
    const rimW = R * 0.2;
    const rm = R - rimW / 2;
    const per = (2 * Math.PI * rm) / n;
    const hx = cx - R * 0.3;
    const hy = cy - R * 0.42;
    return (
        circ(cx, cy + R * 0.09, R * 1.02, { f: "rgba(0,0,0,.5)" }) +
        `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(R)}" fill="${fill}"${cls ? ` class="${cls}"` : ""}/>` +
        `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(rm)}" fill="none" stroke="${spot}" stroke-width="${f1(rimW)}" stroke-dasharray="${f1(per * 0.42)} ${f1(per * 0.58)}" transform="rotate(${f1(-90 - (360 / n) * 0.21)} ${f1(cx)} ${f1(cy)})"/>` +
        circ(cx, cy, R * 0.8, { s: "rgba(0,0,0,.35)", sw: 1 }) +
        circ(cx, cy, R * 0.74, { s: "url(#gbGold)", sw: f1(Math.max(1.1, R * 0.05)) }) +
        circ(cx, cy, R * 0.715, { f: "rgba(0,0,0,.22)" }) +
        `<ellipse cx="${f1(hx)}" cy="${f1(hy)}" rx="${f1(R * 0.36)}" ry="${f1(R * 0.14)}" fill="#fff" opacity=".16" transform="rotate(-28 ${f1(hx)} ${f1(hy)})"/>` +
        circ(cx, cy, R + 0.5, { s: "rgba(40,18,0,.9)", sw: 1.1 })
    );
}
