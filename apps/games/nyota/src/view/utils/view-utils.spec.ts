import type { InitResponse } from "@fep/protocol/slot";

import { createMockTransport } from "../../dev/create-mock-transport";
import { bigWinTier } from "./big-win-tier";
import { readGameInfo } from "./read-game-info";
import { triggerCells } from "./trigger-cells";

const LINES = [
    [1, 1, 1, 1, 1],
    [0, 1, 2, 1, 0],
];

describe("view utils", () => {
    it("triggerCells: bonus on reels 1–3, jackpot on reels 2–4, of one line", () => {
        const grid = [
            ["a", "bonus", "a"],
            ["a", "bonus", "jackpot"],
            ["a", "bonus", "jackpot"],
            ["a", "jackpot", "a"],
            ["a", "a", "a"],
        ];
        expect(triggerCells(grid, LINES, "bonus")).toEqual([
            [0, 1],
            [1, 1],
            [2, 1],
        ]);
        expect(triggerCells(grid, LINES, "jackpot")).toBeNull();
        expect(triggerCells(grid, [[0, 2, 2, 1, 0]], "jackpot")).toEqual([
            [1, 2],
            [2, 2],
            [3, 1],
        ]);
    });

    it("bigWinTier: the highest tier reached, null below 11× or without a bet", () => {
        expect(bigWinTier(10, 1)).toBeNull();
        expect(bigWinTier(11, 1)?.name).toBe("BIG WIN");
        expect(bigWinTier(60, 1)?.name).toBe("MEGA WIN");
        expect(bigWinTier(5000, 1)?.name).toBe("INCREDIBLE WIN");
        expect(bigWinTier(100, 0)).toBeNull();
    });

    it("readGameInfo: lines 0-based, paytable, planets, jackpots by size, money in the currency", async () => {
        const init = await createMockTransport({ latency: 0 }).init();
        const info = readGameInfo(init);
        expect(info.lineCount).toBe(20);
        expect(info.lines[0]).toEqual([1, 1, 1, 1, 1]);
        expect(info.pays.elder).toEqual([0, 0, 50, 200, 750]);
        expect(info.planets.map((p) => p.symbol)).toEqual(["blue", "green", "yellow", "red"]);
        expect(info.jackpots.map((j) => j.name)).toEqual(["MINI", "MAJOR", "MEGA", "EPIC"]);
        expect(info.money(1250)).toBe("$1,250.00");

        const bare: InitResponse = {
            ...init,
            lines: null,
            bonusParameters: undefined,
            jackpotParameters: undefined,
            slot: { ...init.slot, params: { ...init.slot.params, lines: null, symbols: null, linesCount: 10 } },
        };
        expect(readGameInfo(bare)).toMatchObject({ lineCount: 10, lines: [], symbols: [], planets: [], jackpots: [] });
    });
});
