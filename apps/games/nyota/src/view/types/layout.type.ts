export interface Layout {
    name: "wide" | "tall";
    W: number;
    H: number;
    reels: { x: number; y: number; w: number; h: number; gap: number };
    /** Room round the reels on the canvas, for glows. */
    pad: number;
    /** Symbol size in its cell. */
    art: number;
    pop: { x: number; y: number; size: number };
    toast: { x: number; y: number };
    /** Particle scale. */
    part: number;
}
