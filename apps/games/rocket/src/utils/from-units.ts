/** `150` with 2 decimals → `"1.50"`: the numeric string the protocol takes. */
export const fromUnits = (units: number, decimals: number): string => (units / 10 ** decimals).toFixed(decimals);
