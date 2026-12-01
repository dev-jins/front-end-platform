/** A toast over the stage: a win, a notice, or an error. */
export interface Toast {
    id: number;
    kind: "win" | "ok" | "err";
    title: string;
    text?: string;
    /** Win toasts: the cash-out multiplier and amount. */
    x?: number;
    win?: string;
}
