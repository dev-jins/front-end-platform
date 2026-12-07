import type { Cell } from "../types/cell.type";

/** Three bonus symbols on one line across reels 1–3, or three jackpot symbols across reels 2–4; null when none. */
export function triggerCells(grid: string[][], lines: number[][], kind: "bonus" | "jackpot"): Cell[] | null {
    const reels = kind === "bonus" ? [0, 1, 2] : [1, 2, 3];
    const line = lines.find((rows) => reels.every((c) => grid[c]?.[rows[c]] === kind));
    return line ? reels.map((c): Cell => [c, line[c]]) : null;
}
