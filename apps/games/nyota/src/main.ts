import "./nyota.css";

import { bootGame } from "./game";
import { showFatal } from "./utils/show-fatal";

try {
    bootGame();
} catch (error) {
    showFatal(error instanceof Error ? error.message : String(error));
}
