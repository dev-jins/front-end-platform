import { formatX } from "../../utils/format-x";
import type { Toast } from "../types/toast.type";
import { Icon } from "./icon";

/** Up to three toasts over the stage, newest first. */
export function Toasts({ toasts, money }: { toasts: Toast[]; money(amount: string): string }) {
    return (
        <div className="toasts">
            {toasts.map((toast) =>
                toast.kind === "win" ? (
                    <div key={toast.id} className="toast win">
                        <span className="t-ico">{formatX(toast.x ?? 1)}</span>
                        <span className="t-lines">
                            <b>{toast.title}</b>
                            <small>{toast.text}</small>
                        </span>
                        <span className="t-amt">+{money(toast.win ?? "0")}</span>
                    </div>
                ) : (
                    <div key={toast.id} className={`toast ${toast.kind}`}>
                        <span className={`t-ico${toast.kind === "err" ? " gloss" : ""}`}>
                            <Icon id={toast.kind === "err" ? "i-warning" : "i-check"} />
                        </span>
                        <span className="t-lines">
                            <b>{toast.title}</b>
                            <small>{toast.text}</small>
                        </span>
                    </div>
                )
            )}
        </div>
    );
}
