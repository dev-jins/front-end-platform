import { formatMoney } from "@fep/hud/slot";
import type { InitResponse } from "@fep/protocol/slot";

import type { GameInfo } from "../types/game-info.type";

/** Reads what the view draws from game init: bets, lines, paytable, planets, jackpot tiers, money format. */
export function readGameInfo(init: InitResponse): GameInfo {
    const { params } = init.slot;
    const { currency, rounding } = init.currencyData;
    return {
        bets: init.bets.map(String),
        lineCount: init.lines ?? params.linesCount ?? params.lines?.length ?? 0,
        lines: (params.lines ?? []).map((line) => line.positions.map((row) => row - 1)),
        symbols: (params.symbols ?? []).map((s) => s.name),
        pays: Object.fromEntries((params.symbols ?? []).map((s) => [s.name, s.wins])),
        planets: Object.entries(init.bonusParameters ?? {}).map(([variant, p]) => ({ variant, ...p })),
        jackpots: Object.entries(init.jackpotParameters ?? {})
            .map(([name, x]) => ({ name, x: Number(x) }))
            .sort((a, b) => a.x - b.x),
        // display only: count-ups interpolate in numbers, the server's strings are what is paid
        money: (amount) => formatMoney(amount.toFixed(rounding), { currency, rounding, locale: "en-US" }),
        homeUrl: init.homeUrl,
    };
}
