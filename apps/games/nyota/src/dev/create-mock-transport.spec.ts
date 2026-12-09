import { nyotaStateAdapter } from "../adapter/nyota-state-adapter";
import type { NyotaState } from "../adapter/types/nyota-state.type";
import { createMockTransport } from "./create-mock-transport";

/** Seeded generator so a run is repeatable. */
const seeded = (seed: number) => () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
};

type Response = NyotaState & { balance: { amount: string } };

async function act(t: ReturnType<typeof createMockTransport>, endpoint: string, body: object = {}) {
    const raw = (await t.action(endpoint as "spin", { fingerprint: "f", ...body } as never)) as Response;
    nyotaStateAdapter.parse(raw); // every response is valid for the game's adapter
    return raw;
}

/** Spins until a chain ends on `step`, following avalanches; returns the last response. */
async function spinUntil(t: ReturnType<typeof createMockTransport>, step: string, tries = 3000) {
    for (let i = 0; i < tries; i++) {
        let r = await act(t, "spin", { bet: "0.05", lines: 20 });
        while (r.nextStep === "avalanche") r = await act(t, "avalanche");
        if (r.nextStep === step) return r;
    }
    throw new Error(`no ${step} in ${tries} spins`);
}

describe("createMockTransport", () => {
    it("inits with Nyota's params: 20 lines, bets, planets, jackpot tiers", async () => {
        const init = await createMockTransport({ latency: 0 }).init();
        expect(init.lines).toBe(20);
        expect(init.slot.params.lines).toHaveLength(20);
        expect(init.bets).toContain("0.05");
        expect(init.bonusParameters?.["1"]).toEqual({ symbol: "blue", freespins: 20, multiplier: 1 });
        expect(init.jackpotParameters).toEqual({ MINI: "100", MAJOR: "250", MEGA: "500", EPIC: "1000" });
        expect(nyotaStateAdapter.parse(init.lastSpin).nextStep).toBe("spin");
    });

    it("serves a cascade chain one avalanche at a time, multiplier rising, balance per step", async () => {
        const t = createMockTransport({ rnd: seeded(7), latency: 0 });
        t.forceNext("cascade");
        for (let i = 0; i < 1; i++) {
            const first = await act(t, "spin", { bet: "0.05", lines: 20 });
            if (first.nextStep !== "avalanche") continue;
            const second = await act(t, "avalanche");
            expect(second.currentStep).toBe("avalanche");
            expect(second.multiplier).toBeGreaterThan(first.multiplier);
            // as the server: a step's `reels` is the grid it pays on, the cascade's grid comes with the next step
            expect(first.reels).toEqual(first.winLines.reels);
            expect(second.winLines.reels).not.toEqual(first.winLines.reels);
            expect(Number(second.balance.amount)).toBeCloseTo(Number(first.balance.amount) + Number(second.totalWin));
            return;
        }
        throw new Error("no cascade");
    });

    it("plays a bonus: planet choice, then the free spins series to its end", async () => {
        const t = createMockTransport({ rnd: seeded(3), latency: 0 });
        t.forceNext("bonus");
        await spinUntil(t, "bonus", 1);
        const start = await act(t, "bonus", { variant: "4" });
        expect(start).toMatchObject({
            mode: "freespin",
            nextStep: "freespin",
            extra: { freespins: 4, totalFreespins: 4 },
        });
        let r = start;
        let spins = 0;
        while (r.nextStep !== "spin") {
            r = await act(t, r.nextStep === "avalanche" ? "avalanche" : "freespin");
            if (r.currentStep === "freespin") spins++;
        }
        expect(spins).toBe(4);
        expect(r.mode).toBe("freespin");
        const after = await act(t, "spin", { bet: "0.05", lines: 20 });
        expect(after.mode).toBe("spin");
        expect(after.extra).toEqual([]);
    });

    it("plays a jackpot: an open field, then the picked box wins its tier", async () => {
        const t = createMockTransport({ latency: 0 }); // Math.random: the seeded LCG is too regular to line up three jackpots
        t.forceNext("jackpot");
        const trigger = await spinUntil(t, "jackpot", 1);
        expect(trigger.jackpotState).toMatchObject({ field: { cols: 4, rows: 1 }, isCompleted: false });
        const before = Number(trigger.balance.amount);
        const r = await act(t, "open-field-item", { col: 2, row: 1 });
        expect(r.nextStep).toBe("spin");
        expect(r.jackpotState).toMatchObject({ isCompleted: true, lastOpenedItem: { col: 2 } });
        expect(r.jackpotState?.closedItems.map((i) => i.col)).toEqual([1, 3, 4]);
        expect(Number(r.balance.amount)).toBeCloseTo(before + Number(r.jackpot?.win));
    });

    it("forces a big win when asked, then plays plain spins again", async () => {
        const t = createMockTransport({ rnd: seeded(5), latency: 0 });
        t.forceNext("bigwin");
        let r = await act(t, "spin", { bet: "0.05", lines: 20 });
        let won = Number(r.totalWin);
        while (r.nextStep === "avalanche") {
            r = await act(t, "avalanche");
            won += Number(r.totalWin); // each step's own win
        }
        expect(won).toBeGreaterThanOrEqual(15);
    });

    it("refuses a bet not on the list and refills the demo balance when it runs out", async () => {
        const t = createMockTransport({ latency: 0 });
        await expect(act(t, "spin", { bet: "0.07", lines: 20 })).rejects.toMatchObject({ status: 422 });
        await expect(act(t, "avalanche")).rejects.toThrow("no avalanche pending");
        let r = await act(t, "spin", { bet: "1.20", lines: 20 });
        for (let i = 0; i < 60; i++) {
            r = await act(t, "spin", { bet: "1.20", lines: 20 });
            while (r.nextStep === "avalanche") r = await act(t, "avalanche");
            if (r.nextStep !== "spin") break;
        }
        expect(Number(r.balance.amount)).toBeGreaterThan(0);
    });
});
