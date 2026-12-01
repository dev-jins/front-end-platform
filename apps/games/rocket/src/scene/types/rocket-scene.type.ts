import type { RoundHandlers } from "../../round/types/round-handlers.type";
import type { SceneElements } from "./scene-elements.type";

/** The flight scene: curve, rocket, particles, pins and the per-frame readout (multiplier, countdown). */
export interface RocketScene extends Required<RoundHandlers> {
    /** Starts the frame loop and layout observers; returns the cleanup. */
    mount(elements: SceneElements): () => void;
    /** Animation setting: off stops the flight motion, flame and explosions. */
    setAnim(on: boolean): void;
    /** Called every frame with the multiplier on screen (2 decimals, floored) while the rocket flies. */
    onFrame(listener: (multiplier: number) => void): () => void;
}
