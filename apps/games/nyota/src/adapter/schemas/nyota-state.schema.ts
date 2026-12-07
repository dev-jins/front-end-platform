import { numericStringSchema } from "@fep/protocol";
import {
    freespinExtraSchema,
    gameStateSchema,
    modeSchema,
    reelSchema,
    stepSchema,
    winLineSchema,
} from "@fep/protocol/slot";
import { z } from "zod";

/**
 * Nyota's state: the Space Infinity shape (API doc, "Game specific state"). `winLines.reels` is the grid the wins were
 * paid on, `reels` the grid after this step's cascade, so a step is presented on its own: show the wins, drop to `reels`.
 */
export const nyotaStateSchema = z.object({
    reels: z.array(reelSchema),
    bet: numericStringSchema.nullable(),
    lines: z.int().nullable(),
    totalBet: numericStringSchema.nullable(),
    /** Win of this spin's cascade chain so far (the jackpot's win on a jackpot step). */
    totalWin: numericStringSchema,
    winLines: z.object({ lines: z.array(winLineSchema), reels: z.array(reelSchema) }),
    mode: modeSchema,
    currentStep: stepSchema,
    nextStep: stepSchema,
    /** `[]` in the base game; during free spins the freespin fields, `totalWin` being the series' win so far. */
    extra: z.union([
        z.tuple([]),
        freespinExtraSchema.partial().extend({
            currentBonusStep: z.int().nullish(),
            previousBonusStep: z.int().nullish(),
        }),
    ]),
    /** Cascade multiplier of this step (× the planet's step in free spins). */
    multiplier: z.int(),
    jackpot: gameStateSchema.shape.jackpot,
    /** Nyota's boxes: one row, a box per tier; the opened box is the win, `closedItems` what the others held. */
    jackpotState: gameStateSchema.shape.jackpotState,
});
