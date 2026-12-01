import type { CrashInit } from "@fep/protocol/crash";

/** Compact money for tight spots (slips, pins, lists): no trailing zero decimals, `$12` / `$0.5`. */
export function shortMoney(amount: string, money: CrashInit["money"]): string {
    const digits = { minimumFractionDigits: 0, maximumFractionDigits: money.decimals };
    const value = amount as `${number}`;
    try {
        return new Intl.NumberFormat("en-US", { style: "currency", currency: money.currency, ...digits }).format(value);
    } catch {
        return `${new Intl.NumberFormat("en-US", digits).format(value)} ${money.currency}`;
    }
}
