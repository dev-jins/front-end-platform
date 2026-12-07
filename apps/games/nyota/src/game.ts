import { createSlotSession, type SlotSession } from "@fep/game-core/slot";
import { createSlotHttpTransport } from "@fep/protocol/slot";

import { nyotaStateAdapter } from "./adapter/nyota-state-adapter";
import type { NyotaState } from "./adapter/types/nyota-state.type";
import { createMockTransport } from "./dev/create-mock-transport";
import { readLaunchConfig } from "./launch/read-launch-config";
import { showFatal } from "./utils/show-fatal";
import { createNyotaView } from "./view/create-nyota-view";

type View = ReturnType<typeof createNyotaView>;

function createTransportFactory() {
    const config = readLaunchConfig(
        window.location.search,
        import.meta.env.VITE_API_URL as string | undefined,
        import.meta.env.DEV
    );
    if (config) {
        return {
            sessionKey: config.sessionKey,
            createTransport: (key: string) => createSlotHttpTransport({ baseUrl: config.apiUrl, sessionKey: key }),
        };
    }
    // dev mock: keys 1–4 (or ?force=) set what the next spin brings, as the prototype's demo row did
    const mock = createMockTransport();
    const forces = ["cascade", "bonus", "jackpot", "bigwin"] as const;
    const asked = forces.find((f) => f === new URLSearchParams(window.location.search).get("force"));
    if (asked) mock.forceNext(asked);
    window.addEventListener("keydown", (e) => {
        const kind = forces[Number(e.key) - 1];
        if (kind) mock.forceNext(kind);
    });
    return { sessionKey: "mock", createTransport: () => mock };
}

/**
 * Boots the game once: a second call would run a second game init, rotate the fingerprint and lock out this tab
 * (error 112). The view is built as soon as init lands; rounds a reload resumes wait for it.
 */
export function bootGame(): SlotSession<NyotaState> {
    let resolveView: (view: View) => void = () => undefined;
    const viewReady = new Promise<View>((resolve) => (resolveView = resolve));

    const session = createSlotSession({
        ...createTransportFactory(),
        adapter: nyotaStateAdapter,
        present: async (round) => (await viewReady).present(round),
    });

    const unsubscribe = session.store.subscribe(({ init, displayed, error }) => {
        if (!init || !displayed) {
            if (error) showFatal(error.message || "The game could not start");
            return;
        }
        unsubscribe();
        resolveView(createNyotaView(session, init));
        void session.loaded();
    });

    void session.start();
    return session;
}
