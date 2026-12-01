import { type CrashLaneState, createCrashStore } from "@fep/game-core/crash";
import type { MyBet } from "@fep/protocol/crash";

import { watchRound } from "./watch-round";

const lane: CrashLaneState = {
    lane: 1,
    roundId: "r-1",
    phase: "countdown",
    countdownEndsAt: 1,
    startAt: null,
    multiplier: "1.00",
    crashPoint: null,
    myBet: null,
    bets: [],
    pending: null,
};
const bet: MyBet = { roundId: "r-1", lane: 1, amount: "1.00", currency: "USD", autoCashout: null, cashout: null };
const other = { id: "b1", username: "kai", amount: "2.00", currency: "USD", multiplier: null, win: null };

function setup() {
    const store = createCrashStore();
    const handlers = {
        onRoundOpen: vi.fn(),
        onLaunch: vi.fn(),
        onCashOut: vi.fn(),
        onOtherCashOut: vi.fn(),
        onCrash: vi.fn(),
    };
    watchRound(store, 1, handlers);
    const patch = (p: Partial<CrashLaneState>) =>
        store.setState((s) => ({ lanes: { 1: { ...(s.lanes[1] ?? lane), ...p } } }));
    return { handlers, patch };
}

describe("watchRound", () => {
    it("reports a round from open to crash, with the riding bet lost", () => {
        const { handlers, patch } = setup();
        patch({});
        expect(handlers.onRoundOpen).toHaveBeenCalledWith("r-1");
        patch({ myBet: bet });
        patch({ phase: "running" });
        expect(handlers.onLaunch).toHaveBeenCalledWith(bet);
        // The provider settles the lost bet before the crash event: still reported as lost.
        patch({ myBet: null });
        patch({ phase: "crashed", crashPoint: "1.42" });
        expect(handlers.onCrash).toHaveBeenCalledWith(1.42, bet);
        expect(handlers.onCashOut).not.toHaveBeenCalled();
    });

    it("reports a cash-out once and nothing lost at the crash", () => {
        const { handlers, patch } = setup();
        patch({ myBet: bet, phase: "running" });
        const cashout = { multiplier: "2.00", win: "2.00" };
        patch({ myBet: { ...bet, cashout } });
        patch({ multiplier: "2.10" });
        expect(handlers.onCashOut).toHaveBeenCalledOnce();
        expect(handlers.onCashOut).toHaveBeenCalledWith(cashout, { ...bet, cashout });
        patch({ phase: "crashed", crashPoint: "3.00" });
        expect(handlers.onCrash).toHaveBeenCalledWith(3, null);
    });

    it("forgets a cancelled bet, and reports other players' cash-outs by their highest multiplier", () => {
        const { handlers, patch } = setup();
        patch({ myBet: bet, bets: [other, { ...other, id: "b2" }] });
        patch({ myBet: null });
        patch({ phase: "running" });
        expect(handlers.onLaunch).toHaveBeenCalledWith(null);
        patch({
            bets: [
                { ...other, multiplier: "1.50", win: "3.00" },
                { ...other, id: "b2", multiplier: "1.80", win: "3.60" },
            ],
        });
        expect(handlers.onOtherCashOut).toHaveBeenCalledWith(1.8);
    });
});
