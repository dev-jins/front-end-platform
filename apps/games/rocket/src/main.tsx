import { StrictMode } from "react";
import * as ReactDOM from "react-dom/client";

import App from "./app/app";
import { bootGame } from "./game";
import { sound } from "./sound/sound";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

try {
    const session = bootGame();
    sound.unlockOnGesture();
    root.render(
        <StrictMode>
            <App session={session} />
        </StrictMode>
    );
} catch (error) {
    root.render(<p role="alert">{error instanceof Error ? error.message : String(error)}</p>);
}
