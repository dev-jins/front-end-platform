import type { StateAdapter } from "@fep/game-core/slot";

import { nyotaStateSchema } from "./schemas/nyota-state.schema";
import type { NyotaState } from "./types/nyota-state.type";

/** Nyota is a Space Infinity variant game, so it parses its own state instead of the standard adapter's. */
export const nyotaStateAdapter: StateAdapter<NyotaState> = {
    parse(raw) {
        const state = nyotaStateSchema.parse(raw);
        const { nextStep, mode, totalWin, jackpotState } = state;
        return jackpotState ? { state, nextStep, mode, totalWin, jackpotState } : { state, nextStep, mode, totalWin };
    },
};
