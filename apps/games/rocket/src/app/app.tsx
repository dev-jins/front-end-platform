import type { CrashSession } from "@fep/game-core/crash";

import { RocketGame } from "../ui/rocket-game";

export function App({ session }: { session: CrashSession }) {
    return <RocketGame session={session} />;
}

export default App;
