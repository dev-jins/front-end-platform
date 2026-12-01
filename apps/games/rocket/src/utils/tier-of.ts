/** Colour tier of a multiplier, as the skin's `data-t`: 0 instant crash, 1 below 2x, 2 to 10x, 3 to 100x, 4 above. */
export const tierOf = (x: number): 0 | 1 | 2 | 3 | 4 => (x < 1.01 ? 0 : x < 2 ? 1 : x < 10 ? 2 : x < 100 ? 3 : 4);
