import { avatarOf } from "../../../utils/avatar-of";

/** A player's avatar; the player's own bet gets the brand badge. */
export function Avatar({ name, me }: { name: string; me?: boolean }) {
    if (me) {
        return (
            <span className="av">
                <svg viewBox="0 0 40 40" aria-hidden="true">
                    <rect width="40" height="40" fill="url(#g-shield)" />
                    <image href="/assets/logo-fox.png" x="5" y="5" width="30" height="30" />
                </svg>
            </span>
        );
    }
    const { src, background } = avatarOf(name);
    return (
        <span className="av">
            <img src={src} alt="" width="128" height="128" decoding="async" style={{ background }} />
        </span>
    );
}
