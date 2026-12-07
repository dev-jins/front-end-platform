import type { Layout } from "./layout.type";

/** Reel block geometry in stage units: cell size and the distance from one cell to the next. */
export type Geometry = Layout["reels"] & { cw: number; ch: number; pitch: number; step: number; pad: number };
