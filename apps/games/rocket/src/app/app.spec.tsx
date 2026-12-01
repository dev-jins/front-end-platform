import { createCrashSession } from "@fep/game-core/crash";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { createDevCrashTransport } from "../dev/create-dev-crash-transport";
import App from "./app";

async function setup() {
    vi.useFakeTimers();
    const session = createCrashSession({ transport: createDevCrashTransport() });
    render(<App session={session} />);
    await act(() => session.start());
    // Let the dev timeline reach the first countdown.
    await act(() => vi.advanceTimersByTimeAsync(1000));
    return session;
}

afterEach(() => vi.useRealTimers());

describe("App", () => {
    it("renders the Rocket skin with the dev balance", async () => {
        const session = await setup();
        expect(screen.getByText("$1,000.00")).toBeTruthy();
        expect(screen.getByRole("img", { name: "Rocket" })).toBeTruthy();
        session.stop();
    });

    it("places a bet in the countdown and shows it in Live Bets and My bets", async () => {
        const session = await setup();
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /Place bet/ }));
        });
        expect(session.store.getState().lanes[1]?.myBet?.amount).toBe("1.00");
        expect(screen.getByText("$999.00")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Cancel bet" })).toBeTruthy();
        expect(screen.getAllByText("You").length).toBeGreaterThan(0);

        fireEvent.click(screen.getByRole("tab", { name: "My" }));
        expect(screen.getAllByText("in play").length).toBeGreaterThan(0);
        fireEvent.click(screen.getByRole("tab", { name: "Top" }));
        expect(screen.getByText("No big wins yet")).toBeTruthy();
        session.stop();
    });

    it("steps the amount within the limits and opens the rules", async () => {
        const session = await setup();
        fireEvent.click(screen.getByRole("button", { name: "+$4" }));
        expect(screen.getByRole("button", { name: /Place bet, \$5/ })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "$1 less" }));
        expect(screen.getByRole("button", { name: /Place bet, \$4/ })).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "How does it work?" }));
        expect(screen.getByText("Bet range")).toBeTruthy();
        session.stop();
    });
});
