import { clone, nativeInitExample } from "../../../tests/native-examples";
import { nativeCrashInitSchema } from "../schemas/native-crash-init.schema";
import type { DirectCrashTransportOptions } from "../types/direct-crash-transport-options.type";
import { toCrashInit } from "./to-crash-init";

const options: DirectCrashTransportOptions = {
    baseUrl: "https://api.example.com",
    sessionKey: "abc",
    game: { id: "prov-a:rocket", provider: "prov-a", clientId: "rocket" },
    demo: false,
    decimals: 2,
    bets: { min: "0.10", max: "100.00", default: "1.00" },
    capabilities: {
        lanes: 1,
        autoCashout: { min: "1.10" },
        curve: { kind: "ticks" },
        liveBets: true,
        betWhileRunning: "reject",
        freeRounds: false,
    },
};
const native = (crashInit: unknown) => nativeCrashInitSchema.parse({ ...clone(nativeInitExample), crashInit });
const autoCashoutOf = (crashInit: unknown, opts = options) =>
    toCrashInit(native(crashInit), opts).capabilities.crash.autoCashout;

describe("toCrashInit", () => {
    it("takes the auto cash-out range from crashInit", () => {
        expect(autoCashoutOf({ minAutoCashout: 1.01, maxAutoCashout: "99.99" })).toEqual({ min: "1.01", max: "99.99" });
    });

    it("keeps the game config's range for fields crashInit leaves out", () => {
        expect(autoCashoutOf(undefined)).toEqual({ min: "1.10" });
        expect(autoCashoutOf({ maxAutoCashout: 50 })).toEqual({ min: "1.10", max: "50" });
    });

    it("keeps no auto cash-out when the game config has none", () => {
        const none = { ...options, capabilities: { ...options.capabilities, autoCashout: null } };
        expect(autoCashoutOf({ minAutoCashout: 1.01, maxAutoCashout: 99.99 }, none)).toBeNull();
    });
});
