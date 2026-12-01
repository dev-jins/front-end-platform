import type { CrashBet } from "@fep/protocol/crash";

import { formatX } from "../../../utils/format-x";
import { tierOf } from "../../../utils/tier-of";
import { Avatar } from "./avatar";
import { EmptyState } from "./empty-state";

/** The "Top" tab: a podium for the three biggest wins, then the rest. */
export function TopWins({ topWins, money }: { topWins: CrashBet[]; money(amount: string): string }) {
    const items = topWins
        .filter((t) => t.win !== null && t.multiplier !== null)
        .map((t) => ({ key: t.id, name: t.username ?? "Hidden", win: t.win ?? "0", x: Number(t.multiplier) }))
        .sort((a, b) => Number(b.win) - Number(a.win));
    if (!items.length) {
        return <EmptyState icon="i-ticket" title="No big wins yet" text="The biggest wins show up here." />;
    }
    const podium = items.length >= 3 ? [items[1], items[0], items[2]] : [];
    const rest = items.slice(podium.length);
    return (
        <>
            {podium.length > 0 && (
                <div className="tp-pod">
                    {podium.map((t, k) => {
                        if (!t) return null;
                        const place = [2, 1, 3][k];
                        return (
                            <div key={t.key} className={`tp-p p${place}`}>
                                <span className="tp-medal">{place}</span>
                                <Avatar name={t.name} />
                                <b>{t.name}</b>
                                <span className="tp-w">+{money(t.win)}</span>
                                <span className="tp-x" data-t={tierOf(t.x)}>
                                    {formatX(t.x)}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
            {rest.map((t, k) => (
                <div key={t.key} className="tp-row">
                    <span className="tp-rank">{k + podium.length + 1}</span>
                    <Avatar name={t.name} />
                    <span className="tp-nm">
                        <b>{t.name}</b>
                    </span>
                    <span className="tp-r">
                        +{money(t.win)}
                        <small data-t={tierOf(t.x)}>{formatX(t.x)}</small>
                    </span>
                </div>
            ))}
        </>
    );
}
