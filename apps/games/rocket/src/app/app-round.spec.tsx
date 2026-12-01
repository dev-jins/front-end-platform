import { createCrashSession } from "@fep/game-core/crash";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { createDevCrashTransport } from "../dev/create-dev-crash-transport";
import App from "./app";

// random 0.6: every dev round crashes at 2.47x after a 5 s countdown; other players cash out at 2.40x.
async function setup() {
    vi.useFakeTimers();
    const session = createCrashSession({ transport: createDevCrashTransport({ random: () => 0.6 }) });
    render(<App session={session} />);
    await act(() => session.start());
    await act(() => vi.advanceTimersByTimeAsync(1000));
    return session;
}
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const bet = () => act(async () => fireEvent.click(screen.getByRole("button", { name: /Place bet/ })));

afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
});

describe("a round", () => {
    it("cash out: win toast, result on the slip, other players' cash-outs in Live Bets", async () => {
        const session = await setup();
        await bet();
        await wait(5000); // running
        const cashout = screen.getByRole("button", { name: "Cash out" });
        await act(async () => fireEvent.click(cashout));
        expect(screen.getByText("You won")).toBeTruthy();
        expect(screen.getByText("Cashed out")).toBeTruthy();
        await wait(8500); // others cash out at 2.40x, then the crash at 2.47x
        expect(screen.getAllByText("2.40x").length).toBeGreaterThan(0);

        fireEvent.click(screen.getByRole("tab", { name: "My" }));
        expect(screen.getAllByText(/crashed at/).length).toBeGreaterThan(0);
        session.stop();
    });

    it("loss: the slip shows the lost bet, then the history opens round details", async () => {
        const session = await setup();
        await bet();
        await wait(13_600); // crashed at 2.47x
        expect(screen.getAllByText("Bet lost").length).toBeGreaterThan(0);

        const chip = screen.getByRole("button", { name: /crashed at 2.47x/ });
        fireEvent.mouseEnter(chip);
        fireEvent.mouseLeave(chip);
        fireEvent.click(chip);
        expect(screen.getByText("Range")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        fireEvent.click(screen.getByRole("button", { name: "Round history" }));
        const dialog = screen.getByText("Reached 2x").closest("dialog") as HTMLElement;
        fireEvent.click(within(dialog).getByRole("button", { name: /Crash/ }));
        fireEvent.click(within(dialog).getByRole("button", { name: /Time/ }));
        fireEvent.click(within(dialog).getByRole("button", { name: /Round r-1/ }));
        expect(screen.getByText("Range")).toBeTruthy();
        session.stop();
    });

    it("autobet places a bet each round; cancel and settings work", async () => {
        const session = await setup();
        fireEvent.click(screen.getByRole("button", { name: "Auto" }));
        await wait(100);
        expect(session.store.getState().lanes[1]?.myBet).not.toBeNull();
        await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel bet" })));
        expect(session.store.getState().lanes[1]?.myBet).toBeNull();

        fireEvent.click(screen.getByRole("switch", { name: "Cash out automatically" }));
        const cashAt = screen.getByRole("textbox", { name: "Cash out at multiplier" });
        fireEvent.focus(cashAt);
        fireEvent.keyDown(cashAt, { key: "ArrowUp" });
        fireEvent.change(cashAt, { target: { value: "3.5" } });
        fireEvent.blur(cashAt);
        expect((cashAt as HTMLInputElement).value).toBe("3.50");

        const amount = screen.getByRole("textbox", { name: "Bet amount, USD" });
        fireEvent.focus(amount);
        fireEvent.change(amount, { target: { value: "500" } });
        fireEvent.blur(amount);
        expect((amount as HTMLInputElement).value).toBe("100"); // clamped to the max

        fireEvent.click(screen.getByRole("switch", { name: "Animation" }));
        expect(screen.getByRole("switch", { name: "Animation" }).getAttribute("aria-checked")).toBe("false");
        fireEvent.click(screen.getByRole("button", { name: "Turn sound off" }));
        expect(screen.getByRole("button", { name: "Turn sound on" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Hide Live Bets" }));
        expect(screen.getAllByRole("button", { name: "Show Live Bets" }).length).toBe(2);
        session.stop();
    });

    it("a refused command shows an error toast; session over shows a reload dialog", async () => {
        const session = await setup();
        await wait(5000); // running: the dev mock answers "Betting is closed"
        const lane = session.store.getState().lanes[1];
        if (lane) act(() => session.store.setState({ lanes: { 1: { ...lane, phase: "countdown" } } }));
        await act(() => session.bet(1, "1.00"));
        expect(screen.getByText("Betting is closed")).toBeTruthy();
        expect(session.store.getState().error).toBeNull(); // dismissed, so the next intent is allowed
        act(() => session.store.setState({ phase: "over", error: { code: null, level: "CRITICAL", message: "Gone" } }));
        expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
        session.stop();
    });
});
