import type { ReactNode } from "react";

export interface SummaryProps {
    label: string;
    big: string;
    right: ReactNode;
    /** 0–1: a 10-segment bar under the summary. */
    share?: number;
}

/** The headline block at the top of a dialog. */
export function Summary({ label, big, right, share }: SummaryProps) {
    return (
        <div className="msum">
            <div>
                <span className="msum-lb">{label}</span>
                <b className="msum-big">{big}</b>
            </div>
            <div className="msum-r">{right}</div>
            {share !== undefined && (
                <div className="msum-bar" aria-hidden="true">
                    {Array.from({ length: 10 }, (_, k) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: fixed segments
                        <i key={k} className={k < Math.round(share * 10) ? "on" : undefined} />
                    ))}
                </div>
            )}
        </div>
    );
}
