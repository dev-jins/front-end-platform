import { GameApiError } from "@fep/protocol";
import type { InitResponse, SlotTransport } from "@fep/protocol/slot";

import { createEngine } from "./engine/create-engine";
import type { EngineSpin } from "./types/engine-spin.type";

// Dev-only stand-in for the Game API, so the game runs without a backend: the prototype's maths served in the Space
// Infinity shape the nyota adapter reads. Demo money: with less than the bet the balance refills to $1,250 (as v37 did).

const LINE_COUNT = 20;
const REFILL = 125_000;
/** Bet per line in cents; the total is × 20. */
const BETS = [1, 2, 3, 4, 5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120];
const START_GRID = [
    ["woman", "green", "tablet"],
    ["battery", "green", "yellow"],
    ["bonus", "wild", "jackpot"],
    ["red", "blue", "man"],
    ["tablet", "cube", "alien"],
];

type Force = "cascade" | "bonus" | "jackpot" | "bigwin";
const FORCES: Record<Force, (s: EngineSpin, totalBet: number) => boolean> = {
    cascade: (s) => s.steps.length >= 3 && !s.trigger,
    bonus: (s) => s.trigger === "bonus",
    jackpot: (s) => s.trigger === "jackpot",
    bigwin: (s, tb) => s.steps.reduce((a, x) => a + x.win, 0) >= 15 * tb && !s.trigger,
};

const money = (cents: number) => (cents / 100).toFixed(2);
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const toReels = (grid: string[][]) => grid.map((symbols, i) => ({ number: i + 1, symbols }));

export function createMockTransport({ rnd = Math.random, latency = 150 } = {}): SlotTransport & {
    /** What the next paid spin brings (the prototype's keys 1–4 and `?force=`). */
    forceNext(kind: Force | null): void;
} {
    const engine = createEngine(rnd);
    let force: Force | null = null;
    let balance = REFILL;
    let grid = START_GRID;
    let lineBet = BETS[4];
    /** Steps of the current cascade chain still to be served by /avalanche. */
    let queue: (() => Record<string, unknown>)[] = [];
    let fs: { variant: number; left: number; total: number; step: number; win: number } | null = null;

    const totalBet = () => lineBet * LINE_COUNT;
    const balanceOf = () => ({ sessionKey: "mock", currency: "USD", amount: money(balance) });

    function state(fields: Record<string, unknown>) {
        return {
            reels: toReels(grid),
            bet: money(lineBet),
            lines: LINE_COUNT,
            totalBet: money(totalBet()),
            totalWin: "0.00",
            winLines: { lines: [], reels: toReels(grid) },
            mode: fs ? "freespin" : "spin",
            currentStep: "spin",
            nextStep: "spin",
            extra: fs
                ? {
                      freespins: fs.left,
                      totalFreespins: fs.total,
                      currentFreespins: fs.total - fs.left,
                      totalWin: money(fs.win),
                      variant: fs.variant,
                      multiplier: fs.step,
                  }
                : [],
            multiplier: 1,
            collectedSymbol: null,
            collection: [],
            ...fields,
        };
    }

    /** One response per step that pays, or the first step alone when nothing pays. */
    function chain(spin: EngineSpin, currentStep: "spin" | "freespin") {
        const paying = spin.steps.filter((s) => s.wins.length);
        const steps = paying.length ? paying : spin.steps.slice(0, 1);
        const last = !fs ? (spin.trigger ?? "spin") : fs.left > 0 ? "freespin" : "spin";
        let chainWin = 0;
        return steps.map((s, i) => {
            chainWin += s.win;
            const total = chainWin;
            return () => {
                balance += s.win;
                if (fs) fs.win += s.win;
                grid = s.next;
                const response = state({
                    reels: toReels(s.next),
                    winLines: {
                        lines: s.wins.map((w) => ({
                            number: w.line,
                            symbol: w.sym,
                            win: money(w.amount),
                            length: w.count,
                            direction: "normal",
                        })),
                        reels: toReels(s.grid),
                    },
                    totalWin: money(total),
                    multiplier: s.mult,
                    currentStep: i === 0 ? currentStep : "avalanche",
                    nextStep: i < steps.length - 1 ? "avalanche" : last,
                });
                if (fs?.left === 0 && i === steps.length - 1) fs = null; // the series ends with its last step
                return response;
            };
        });
    }

    function play([first, ...rest]: (() => Record<string, unknown>)[]) {
        queue = rest;
        return first();
    }

    const actions: Record<string, (body: Record<string, unknown>) => Record<string, unknown>> = {
        spin(body) {
            const bet = Math.round(Number(body.bet) * 100);
            if (!BETS.includes(bet) || body.lines !== LINE_COUNT) {
                throw new GameApiError(422, { kind: "business", code: 4, level: "ALERT", message: "Bad bet" });
            }
            lineBet = bet;
            if (balance < totalBet()) balance = REFILL;
            balance -= totalBet();
            let spin = engine.spin({ lineBet });
            const wanted = force && FORCES[force];
            force = null;
            for (let i = 0; wanted && !wanted(spin, totalBet()) && i < 600_000; i++) spin = engine.spin({ lineBet });
            return play(chain(spin, "spin"));
        },
        avalanche() {
            const next = queue.shift();
            if (!next) throw new Error("Mock transport: no avalanche pending");
            return next();
        },
        bonus(body) {
            const variant = String(body.variant);
            const planet = engine.PLANETS[variant];
            if (!planet) throw new Error(`Mock transport: no bonus variant ${variant}`);
            fs = {
                variant: Number(variant),
                left: planet.freespins,
                total: planet.freespins,
                step: planet.multiplier,
                win: 0,
            };
            return state({ currentStep: "bonus", nextStep: "freespin", multiplier: planet.multiplier });
        },
        freespin() {
            if (!fs) throw new Error("Mock transport: no free spins");
            fs.left--;
            return play(chain(engine.spin({ lineBet, fs: true, step: fs.step }), "freespin"));
        },
        "open-field-item"(body) {
            const tier = engine.jackpotTier();
            const win = tier.x * totalBet();
            balance += win;
            const col = Number(body.col);
            const others = engine.TIERS.filter((t) => t !== tier);
            const item = { col, row: 1, item: tier.name };
            return state({
                currentStep: "jackpot",
                totalWin: money(win),
                jackpot: { win: money(win), type: tier.name },
                jackpotState: {
                    field: { cols: 4, rows: 1, items: [item] },
                    lastOpenedItem: item,
                    isCompleted: true,
                    winItemType: tier.name,
                    closedItems: [1, 2, 3, 4]
                        .filter((c) => c !== col)
                        .map((c, i) => ({ col: c, row: 1, item: others[i].name })),
                },
            });
        },
    };

    function withJackpotField(response: Record<string, unknown>) {
        if (response.nextStep !== "jackpot") return response;
        const field = { cols: 4, rows: 1, items: [] };
        return {
            ...response,
            jackpotState: { field, lastOpenedItem: null, isCompleted: false, winItemType: null, closedItems: [] },
        };
    }

    const init: InitResponse = {
        user: null,
        fingerprint: "mock-fingerprint",
        sessionKey: "mock",
        locale: "en",
        translationsUrl: "",
        fallbackTranslationsUrl: "",
        bets: BETS.map(money),
        bonusCoefficient: 100,
        lines: LINE_COUNT,
        mode: "spin",
        lastSpin: state({}),
        slot: {
            id: 102,
            name: "Nyota",
            systemName: "nyota",
            isActive: true,
            createdAt: "2026-12-01T10:00:00+00:00",
            updatedAt: "2026-12-06T10:00:00+00:00",
            params: {
                enableSecondBet: false,
                info: { rtp: "96.50", maxWinMultiplier: 5000, jackpot: {} },
                reelsSizes: [3, 3, 3, 3, 3],
                reelsCount: 5,
                linesCount: LINE_COUNT,
                symbolsCount: engine.SYMBOLS.length,
                lines: engine.LINES.map((rows, i) => ({ number: i + 1, positions: rows.map((r) => r + 1) })),
                symbols: engine.SYMBOLS.map((name) => ({
                    isJackpot: name === "jackpot",
                    isScatter: name === "bonus",
                    isWild: name === "wild",
                    name,
                    wins: engine.PAY[name] ? [0, 0, ...engine.PAY[name]] : [0, 0, 0, 0, 0],
                })),
                bigwin: null,
            },
        },
        homeUrl: null,
        balance: balanceOf(),
        currency: "USD",
        currencyMultiplier: 1,
        clientSettings: null,
        externalFreespins: null,
        socials: { needToRequestNickname: false },
        operatorData: {
            hasLobby: false,
            clientSettings: null,
            showHomeButton: false,
            hasSlowMode: false,
            hasCollections: false,
        },
        currencyData: { currency: "USD", multiplier: 1, rounding: 2, iconUrl: "", iconBorderUrl: "" },
        jackpotParameters: Object.fromEntries(engine.TIERS.map((t) => [t.name, String(t.x)])),
        bonusParameters: engine.PLANETS,
        tournaments: [],
        tournamentStartPopup: null,
        tournamentWinnerPopup: null,
    };

    return {
        async init() {
            await delay(latency);
            return structuredClone(init);
        },

        async action(endpoint, body) {
            await delay(latency);
            const action = actions[endpoint];
            if (!action) throw new Error(`Mock transport: ${endpoint} is not scripted`);
            const response = withJackpotField(action(body as Record<string, unknown>));
            return { ...response, balance: balanceOf(), externalFreespins: null };
        },

        async tournaments() {
            return { tournaments: [] };
        },

        async stat() {
            return undefined;
        },

        forceNext(kind) {
            force = kind;
        },
    };
}
