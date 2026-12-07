import type { Layout } from "../types/layout.type";

/** Design stages, scaled to fit the window: wide (computer) and tall (phone). */
export const LAYOUTS: Record<Layout["name"], Layout> = {
    wide: {
        name: "wide",
        W: 1440,
        H: 900,
        reels: { x: 256, y: 192, w: 898, h: 508, gap: 10 },
        pad: 18,
        art: 0.9,
        pop: { x: 705, y: 446, size: 66 },
        toast: { x: 705, y: 652 },
        part: 1,
    },
    tall: {
        name: "tall",
        W: 390,
        H: 844,
        reels: { x: 20, y: 186, w: 350, h: 272, gap: 6 },
        pad: 10,
        art: 0.98,
        pop: { x: 195, y: 322, size: 34 },
        toast: { x: 195, y: 436 },
        part: 0.45,
    },
};
