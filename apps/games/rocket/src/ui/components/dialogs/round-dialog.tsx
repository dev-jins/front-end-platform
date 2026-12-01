import type { RoundResult } from "@fep/protocol/crash";

import { formatX } from "../../../utils/format-x";
import { tierOf } from "../../../utils/tier-of";
import { Modal } from "./modal";
import { Summary } from "./summary";

const RANGES = ["Instant crash", "Below 2x", "2x to 10x", "10x to 100x", "100x and up"];

/** One past round. */
export function RoundDialog({ round, onClose }: { round: RoundResult; onClose(): void }) {
    const x = Number(round.crashPoint);
    const t = tierOf(x);
    return (
        <Modal title={`Round #${round.roundId}`} onClose={onClose}>
            <Summary
                label="Crashed at"
                big={formatX(x)}
                right={
                    <>
                        <span className="msum-lb">Range</span>
                        <span className="chip-x" data-t={t}>
                            {RANGES[t]}
                        </span>
                    </>
                }
            />
            <dl className="facts">
                <div>
                    <dt>Ended</dt>
                    <dd>{new Date(round.ts).toLocaleTimeString("en-GB")}</dd>
                </div>
                <div>
                    <dt>Date</dt>
                    <dd>{new Date(round.ts).toLocaleDateString("en-GB")}</dd>
                </div>
            </dl>
        </Modal>
    );
}
