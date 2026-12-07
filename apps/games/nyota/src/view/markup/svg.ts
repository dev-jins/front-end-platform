import type { ShapeOptions } from "../types/shape-options.type";

// SVG as strings, as the prototype builds its stage: small helpers that skip empty attributes.

type Value = string | number | null | undefined | false;

const f1 = (n: number) => Math.round(n * 10) / 10;
const esc = (s: unknown) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const attrs = (o: Record<string, Value>) =>
    Object.entries(o)
        .filter(([, v]) => v !== undefined && v !== null && v !== false && v !== "")
        .map(([k, v]) => `${k}="${v}"`)
        .join(" ");

const common = (o: ShapeOptions) => ({
    fill: o.f ?? "none",
    stroke: o.s,
    "stroke-width": o.sw,
    opacity: o.o,
    id: o.id,
    class: o.cls,
    filter: o.filter,
});

export const svg = {
    f1,
    esc,
    rect: (x: number, y: number, w: number, h: number, o: ShapeOptions = {}) =>
        `<rect ${attrs({ x: f1(x), y: f1(y), width: f1(w), height: f1(h), rx: o.rx ?? 10, ...common(o) })}/>`,
    circ: (cx: number, cy: number, r: number, o: ShapeOptions = {}) =>
        `<circle ${attrs({ cx: f1(cx), cy: f1(cy), r: f1(r), ...common(o) })}/>`,
    txt: (x: number, y: number, t: string, o: ShapeOptions = {}) =>
        `<text ${attrs({
            x: f1(x),
            y: f1(y),
            "font-size": o.size ?? 14,
            fill: o.f ?? "#fffdf5",
            "font-weight": o.w ?? 700,
            "text-anchor": o.a ?? "middle",
            "letter-spacing": o.ls,
            id: o.id,
            class: o.cls,
            opacity: o.o,
            stroke: o.s,
            "stroke-width": o.sw,
            "stroke-linejoin": o.s ? "round" : undefined,
            "paint-order": o.s ? "stroke" : undefined,
            style: o.style,
        })}>${esc(t)}</text>`,
    path: (d: string, o: ShapeOptions = {}) =>
        `<path ${attrs({ d, ...common(o), "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`,
    image: (href: string, x: number, y: number, w: number, h: number, extra = "") =>
        `<image href="${href}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}"${extra}/>`,
};
