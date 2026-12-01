// Pixi-free part of the crash renderer: per-frame multiplier math for skins that draw without Pixi (DOM, canvas 2D).
// The `./crash` barrel pulls in pixi.js, whose entry is side-effectful, so it cannot be tree-shaken away.
export * from "./motion/tick-interpolator";
export type * from "./types/crash-frame.type";
export * from "./utils/to-crash-frame";
