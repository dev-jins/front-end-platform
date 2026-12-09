import type { EngineSpin } from "../types/engine-spin.type";

// The prototype's maths (docs/nyota.html, ENGINE): 5 × 3, 20 lines left to right, cascades ×1→×4, wild ×2, bonus on
// reels 1–3, jackpot on reels 2–4; RTP ≈ 96.5 % by the prototype's simulation. Dev only: the server owns the real maths.

const SYMBOLS = [
    "battery",
    "tablet",
    "cube",
    "blue",
    "green",
    "yellow",
    "red",
    "alien",
    "woman",
    "man",
    "wild",
    "bonus",
    "jackpot",
] as const;

/** × line bet for 3 / 4 / 5 in a row. */
const PAY: Record<string, [number, number, number]> = {
    battery: [5, 20, 75],
    tablet: [8, 25, 100],
    cube: [10, 30, 125],
    blue: [10, 40, 150],
    green: [15, 50, 200],
    yellow: [20, 60, 250],
    red: [25, 75, 300],
    alien: [30, 100, 400],
    woman: [40, 150, 500],
    man: [50, 200, 750],
};

/** 0-based rows, one per reel. */
const LINES = [
    [1, 1, 1, 1, 1],
    [0, 0, 0, 0, 0],
    [2, 2, 2, 2, 2],
    [0, 1, 2, 1, 0],
    [2, 1, 0, 1, 2],
    [0, 0, 1, 2, 2],
    [2, 2, 1, 0, 0],
    [1, 0, 0, 0, 1],
    [1, 2, 2, 2, 1],
    [1, 0, 1, 2, 1],
    [1, 2, 1, 0, 1],
    [0, 1, 1, 1, 0],
    [2, 1, 1, 1, 2],
    [0, 1, 0, 1, 0],
    [2, 1, 2, 1, 2],
    [1, 1, 0, 1, 1],
    [1, 1, 2, 1, 1],
    [0, 0, 2, 0, 0],
    [2, 2, 0, 2, 2],
    [0, 2, 2, 2, 0],
];

/** Bonus branches: key = variant. */
const PLANETS: Record<string, { symbol: string; freespins: number; multiplier: number }> = {
    "1": { symbol: "blue", freespins: 20, multiplier: 1 },
    "2": { symbol: "green", freespins: 10, multiplier: 2 },
    "3": { symbol: "yellow", freespins: 5, multiplier: 4 },
    "4": { symbol: "red", freespins: 4, multiplier: 5 },
};

/** × total bet, with the chance of each tier. */
const TIERS = [
    { name: "MINI", x: 100, p: 0.6 },
    { name: "MAJOR", x: 250, p: 0.25 },
    { name: "MEGA", x: 500, p: 0.1 },
    { name: "EPIC", x: 1000, p: 0.05 },
];

type Weight = number | ((reel: number) => number);
type Table = { list: [string, number][]; total: number }[];

const W_BASE: Record<string, Weight> = {
    battery: 23,
    tablet: 21,
    cube: 18,
    blue: 11,
    green: 10,
    yellow: 9,
    red: 8,
    alien: 6,
    woman: 5,
    man: 4,
    wild: (c) => (c > 0 ? 4 : 0),
    bonus: (c) => (c < 3 ? 7.8 : 0),
    jackpot: (c) => (c > 0 && c < 4 ? 3.4 : 0),
};
const W_FS: Record<string, Weight> = {
    battery: 18,
    tablet: 16,
    cube: 15,
    blue: 11,
    green: 10,
    yellow: 9,
    red: 8,
    alien: 7,
    woman: 6,
    man: 5,
    wild: (c) => (c > 0 ? 9 : 0),
};

const table = (weights: Record<string, Weight>): Table =>
    [0, 1, 2, 3, 4].map((c) => {
        const list = SYMBOLS.map((s): [string, number] => {
            const w = weights[s] ?? 0;
            return [s, typeof w === "function" ? w(c) : w];
        }).filter(([, w]) => w > 0);
        return { list, total: list.reduce((a, [, w]) => a + w, 0) };
    });

const special = (s: string) => s === "bonus" || s === "jackpot";

export function createEngine(rnd: () => number = Math.random) {
    const BASE = table(W_BASE);
    const FS = table(W_FS);

    const pick = (t: Table[number]) => {
        let x = rnd() * t.total;
        for (const [s, w] of t.list) {
            x -= w;
            if (x < 0) return s;
        }
        return t.list[0][0];
    };

    /** n new symbols for one reel; never two bonus or two jackpot symbols on one reel. */
    function drawCol(t: Table[number], n: number, keep: string[]): string[] {
        const out: string[] = [];
        while (out.length < n) {
            const s = pick(t);
            if (special(s) && (keep.includes(s) || out.includes(s))) continue;
            out.push(s);
        }
        return out;
    }

    /** lineBet and the result in cents. */
    function evaluate(grid: string[][], lineBet: number, mult: number) {
        const wins: EngineSpin["steps"][number]["wins"] = [];
        LINES.forEach((L, li) => {
            let base: string | null = null;
            let n = 0;
            let wild = false;
            for (let c = 0; c < 5; c++) {
                const s = grid[c][L[c]];
                if (special(s)) break;
                if (s === "wild") {
                    wild = true;
                    n++;
                    continue;
                }
                if (base === null || s === base) {
                    base = s;
                    n++;
                    continue;
                }
                break;
            }
            if (n < 3) return;
            const sym = base ?? "man"; // a run of wilds pays as the top symbol
            const amount = PAY[sym][n - 3] * lineBet * (wild ? 2 : 1) * mult;
            wins.push({ line: li + 1, sym, count: n, amount, cells: L.slice(0, n).map((r, c) => c * 3 + r) });
        });
        return wins;
    }

    function trigger(grid: string[][]): "bonus" | "jackpot" | null {
        if (LINES.some((L) => [0, 1, 2].every((c) => grid[c][L[c]] === "bonus"))) return "bonus";
        if (LINES.some((L) => [1, 2, 3].every((c) => grid[c][L[c]] === "jackpot"))) return "jackpot";
        return null;
    }

    /** One paid (or free) spin with all its cascades, worked out up front as a server would. */
    function spin({ lineBet, fs = false, step = 1 }: { lineBet: number; fs?: boolean; step?: number }): EngineSpin {
        const t = fs ? FS : BASE;
        let grid = [0, 1, 2, 3, 4].map((c) => drawCol(t[c], 3, []));
        const steps: EngineSpin["steps"] = [];
        let trig: EngineSpin["trigger"] = null;
        for (let level = 0; level < 40; level++) {
            const mult = step * Math.min(level + 1, 4);
            trig ??= trigger(grid);
            const wins = evaluate(grid, lineBet, mult);
            if (!wins.length) {
                steps.push({ grid, wins, win: 0, mult, next: grid });
                break;
            }
            const removed = new Set(wins.flatMap((w) => w.cells));
            const next = grid.map((col, c) => {
                const keep = col.filter((_, r) => !removed.has(c * 3 + r));
                return [...drawCol(t[c], 3 - keep.length, keep), ...keep];
            });
            steps.push({ grid, wins, win: wins.reduce((a, w) => a + w.amount, 0), mult, next });
            grid = next;
        }
        return { steps, trigger: trig };
    }

    function jackpotTier() {
        let x = rnd();
        for (const t of TIERS) {
            x -= t.p;
            if (x < 0) return t;
        }
        return TIERS[0];
    }

    return { SYMBOLS, PAY, LINES, PLANETS, TIERS, spin, jackpotTier };
}
