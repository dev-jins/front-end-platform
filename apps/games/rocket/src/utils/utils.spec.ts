import { avatarOf } from "./avatar-of";
import { fromUnits } from "./from-units";
import { shortMoney } from "./short-money";
import { tierOf } from "./tier-of";
import { toUnits } from "./to-units";

describe("skin utils", () => {
    it("tierOf: the colour band of each range", () => {
        expect([1, 1.5, 2, 10, 100].map(tierOf)).toEqual([0, 1, 2, 3, 4]);
    });

    it("shortMoney: no trailing zeros; non-ISO currencies after the number", () => {
        expect(shortMoney("12.00", { currency: "USD", decimals: 2, balance: "0" })).toBe("$12");
        expect(shortMoney("0.50", { currency: "USD", decimals: 2, balance: "0" })).toBe("$0.5");
        expect(shortMoney("1.5", { currency: "USDTT", decimals: 2, balance: "0" })).toBe("1.5 USDTT");
    });

    it("units round-trip and avatars are stable per name", () => {
        expect(fromUnits(toUnits("1.25", 2) + 10, 2)).toBe("1.35");
        expect(avatarOf("kai")).toEqual(avatarOf("kai"));
        expect(avatarOf("kai").src).toMatch(/^\/assets\/avatars\/a\d{2}\.png$/);
    });
});
