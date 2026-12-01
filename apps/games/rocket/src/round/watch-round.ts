import type { CrashState } from "@fep/game-core/crash";
import type { LaneId, MyBet } from "@fep/protocol/crash";
import type { StoreApi } from "zustand/vanilla";

import type { RoundHandlers } from "./types/round-handlers.type";

/**
 * Turns store updates for one lane into round moments. The player's riding bet is remembered during the flight, so a
 * loss is still reported when the provider settles (and clears) the bet before the crash event arrives.
 */
export function watchRound(store: StoreApi<CrashState>, lane: LaneId, handlers: RoundHandlers): () => void {
    let riding: MyBet | null = null;

    return store.subscribe((state, previous) => {
        const current = state.lanes[lane];
        if (!current) return;
        const before = previous.lanes[lane];
        const sameRound = before?.roundId === current.roundId;
        const beforePhase = sameRound ? before?.phase : undefined;

        if (!sameRound) {
            riding = null;
            handlers.onRoundOpen?.(current.roundId);
        }

        const bet = current.myBet?.roundId === current.roundId ? current.myBet : null;
        if (bet && !bet.cashout) riding = bet;
        else if (current.phase === "starting" || current.phase === "countdown") riding = null;

        if (current.phase === "running" && beforePhase !== "running") handlers.onLaunch?.(riding);

        if (bet?.cashout && !(sameRound && before?.myBet?.cashout)) {
            riding = null;
            handlers.onCashOut?.(bet.cashout, bet);
        }

        if (sameRound && before && current.bets !== before.bets) {
            const cashedBefore = new Set(before.bets.filter((b) => b.multiplier !== null).map((b) => b.id));
            const fresh = current.bets.filter((b) => b.multiplier !== null && !cashedBefore.has(b.id));
            if (fresh.length) handlers.onOtherCashOut?.(Math.max(...fresh.map((b) => Number(b.multiplier))));
        }

        if (current.phase === "crashed" && beforePhase !== "crashed") {
            handlers.onCrash?.(Number(current.crashPoint ?? current.multiplier), riding);
            riding = null;
        }
    });
}
