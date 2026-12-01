import { type ReactNode, useEffect, useId, useRef } from "react";

import { Icon } from "../icon";

export interface ModalProps {
    title: string;
    /** Omit for a dialog that cannot be dismissed (session over). */
    onClose?(): void;
    children: ReactNode;
}

/** The Rock design's dialog: a native `<dialog>` opened modal, closed by its button, Esc or a backdrop click. */
export function Modal({ title, onClose, children }: ModalProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog || dialog.open) return;
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", ""); // no modal support (older browsers, jsdom)
        return () => (typeof dialog.close === "function" ? dialog.close() : dialog.removeAttribute("open"));
    }, []);

    return (
        // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click; Esc closes it from the keyboard (onCancel)
        <dialog
            ref={ref}
            className="modal"
            aria-labelledby={titleId}
            onCancel={(event) => {
                event.preventDefault();
                onClose?.();
            }}
            onClick={(event) => event.target === ref.current && onClose?.()}
        >
            <div className="m-head">
                <h2 id={titleId}>{title}</h2>
                {onClose && (
                    <button className="m-close" type="button" aria-label="Close" onClick={onClose}>
                        <Icon id="i-close" />
                    </button>
                )}
            </div>
            <div className="m-body">{children}</div>
        </dialog>
    );
}
