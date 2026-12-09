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
 * Nyota's state: the Space Infinity shape (API doc, "Game specific state"). `reels` and `winLines.reels` are both the grid
 * this step pays on (seen on the develop API); the grid after its cascade comes with the next, `avalanche`, step.
 */
export const nyotaStateSchema = z.object({
    reels: z.array(reelSchema),
    bet: numericStringSchema.nullable(),
    lines: z.int().nullable(),
    totalBet: numericStringSchema.nullable(),
    /** This step's win alone, not the chain's (the jackpot's win on a jackpot step). */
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
