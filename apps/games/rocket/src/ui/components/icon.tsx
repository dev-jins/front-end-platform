/** An icon from the sprite in index.html. */
export function Icon({ id, className = "ico" }: { id: string; className?: string }) {
    return (
        <svg className={className} aria-hidden="true">
            <use href={`#${id}`} />
        </svg>
    );
}
