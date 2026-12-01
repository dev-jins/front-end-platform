/** Which dialog is open. */
export type RocketModal = { kind: "rules" } | { kind: "history" } | { kind: "round"; roundId: string } | null;
