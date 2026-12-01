/** `"1.50"` with 2 decimals → `150`: integer minor units for the slip's steppers and clamping. */
export const toUnits = (amount: string, decimals: number): number => Math.round(Number(amount) * 10 ** decimals);
