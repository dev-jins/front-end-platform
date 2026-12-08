import type { CrashInit } from "@fep/protocol/crash";

import type { DirectCrashTransportOptions } from "../types/direct-crash-transport-options.type";
import type { NativeCrashInit } from "../types/native-crash-init.type";

/** Native init + launch / game config → canonical init. Provider A has no session expiry, so `expiresAt` is null. */
export function toCrashInit(native: NativeCrashInit, options: DirectCrashTransportOptions): CrashInit {
    const { autoCashout } = options.capabilities;
    const range = native.crashInit;
    return {
        session: { token: options.sessionKey, expiresAt: null, demo: options.demo },
        game: { ...options.game, family: "crash" },
        money: {
            balance: native.balance.amount,
            currency: native.balance.currency,
            decimals: options.decimals,
        },
        bets: options.bets,
        capabilities: {
            crash: {
                ...options.capabilities,
                // The API's range wins over the game config; no auto cash-out in the config stays none.
                autoCashout: autoCashout && {
                    ...autoCashout,
                    ...(range?.minAutoCashout && { min: range.minAutoCashout }),
                    ...(range?.maxAutoCashout && { max: range.maxAutoCashout }),
                },
            },
        },
        stream: { kind: "sse", url: native.server.url },
    };
}
