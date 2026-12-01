import { Icon } from "../icon";

/** Placeholder for an empty tab. */
export function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
    return (
        <div className="empty">
            <span className="ic sky">
                <Icon id={icon} />
            </span>
            <b>{title}</b>
            <span>{text}</span>
        </div>
    );
}
