import { type CrashSession, createCrashSession } from "@fep/game-core/crash";

import { createTransport } from "./launch/create-transport";
import { readLaunchConfig } from "./launch/read-launch-config";

/**
 * Boots the game once, outside React: a second call would run a second game init (for Provider A it rotates the
 * fingerprint and locks out this tab, error 112) — which React StrictMode's double effects would do.
 */
export function bootGame(): CrashSession {
    const env = {
        VITE_GATEWAY_URL: import.meta.env.VITE_GATEWAY_URL as string | undefined,
        VITE_API_URL: import.meta.env.VITE_API_URL as string | undefined,
    };
    const transport = createTransport(readLaunchConfig(window.location.search, env, import.meta.env.DEV));
    const session = createCrashSession({ transport });
    void session.start();
    return session;
}
