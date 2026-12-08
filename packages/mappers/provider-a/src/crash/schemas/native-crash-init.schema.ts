import { balanceSchema } from "@fep/protocol";
import { z } from "zod";

import { nativeAmountSchema } from "./native-amount.schema";

/** Crash part of `GET /game/{sessionKey}`. Calling it rotates the fingerprint: once per game start. */
export const nativeCrashInitSchema = z.object({
    /** Crash bodies take it as optional; sent back when init returns one. */
    fingerprint: z.string().optional(),
    server: z.object({
        /** Mercure hub URL. */
        url: z.string(),
        publicTopic: z.string(),
        playerTopic: z.string(),
        subscriberToken: z.string(),
    }),
    /**
     * Top-level, as the live API sends it: its `crashInit` is myStats without `balance` and `lastEvent`. The opening
     * snapshot comes from the myStats call `subscribe` makes on connect, not from `crashInit`.
     */
    balance: balanceSchema,
    /** Only the auto cash-out range is read; absent fields keep the game config's. */
    crashInit: z
        .object({ minAutoCashout: nativeAmountSchema.optional(), maxAutoCashout: nativeAmountSchema.optional() })
        .optional(),
});
