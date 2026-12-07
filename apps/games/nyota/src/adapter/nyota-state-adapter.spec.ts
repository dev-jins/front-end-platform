import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { nyotaStateAdapter } from "./nyota-state-adapter";

/** The Space Infinity example of the API doc: the JSON block after "Example:" under its heading. */
function spaceInfinityExample(): unknown {
    const doc = readFileSync(resolve(import.meta.dirname, "../../../../../docs/Test Game Front API.md"), "utf8");
    const section = doc.slice(doc.indexOf("#### Space Infinity"));
    const start = section.indexOf("```json", section.indexOf("Example:")) + "```json".length;
    return JSON.parse(section.slice(start, section.indexOf("```", start)));
}

describe("nyotaStateAdapter", () => {
    it("parses the API doc's Space Infinity example", () => {
        const round = nyotaStateAdapter.parse(spaceInfinityExample());
        expect(round).toMatchObject({ nextStep: "spin", mode: "spin", totalWin: "80" });
        expect(round.state.winLines.lines[0]).toMatchObject({ number: 2, symbol: "sym1", length: 3 });
        expect(round.state.extra).toEqual({ currentBonusStep: 1, previousBonusStep: 1 });
        expect(round.jackpotState).toBeUndefined();
    });

    it("keeps an open jackpot field on the round", () => {
        const example = spaceInfinityExample() as Record<string, unknown>;
        const jackpotState = {
            field: { cols: 4, rows: 1, items: [] },
            lastOpenedItem: null,
            isCompleted: false,
            winItemType: null,
            closedItems: [],
        };
        const round = nyotaStateAdapter.parse({ ...example, extra: [], nextStep: "jackpot", jackpotState });
        expect(round.jackpotState).toEqual(jackpotState);
    });

    it("rejects the standard state shape (winLines as an array)", () => {
        const example = spaceInfinityExample() as Record<string, unknown>;
        expect(() => nyotaStateAdapter.parse({ ...example, winLines: [] })).toThrow();
    });
});
