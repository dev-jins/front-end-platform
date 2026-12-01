/** The prototype's glass rim on the stage, as its capsule fallback (the squircle SVG masks are not ported). */
export function StageGlass() {
    return (
        <div className="m27-glass m27-glass--medium m27-glass--lite m27-glass--capsule" aria-hidden="true">
            {["shadow", "under", "refract", "frost", "f1", "f2", "f3"].map((part) => (
                <span key={part} className={`m27-glass__${part}`} />
            ))}
            {["ring", "side-l", "side-r"].map((part) => (
                <span key={part} className={`m27-burn m27-glass__${part}`} />
            ))}
            {["glint-m", "rim", "light-t1", "light-t2", "light-b1", "light-b2"].map((part) => (
                <span
                    key={part}
                    className={`m27-glass__${part}${part.startsWith("light") ? " m27-glass__band" : ""}`}
                />
            ))}
        </div>
    );
}
