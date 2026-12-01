const COUNT = 20;
const BACKGROUNDS = [
    "#bfe5a2",
    "#d8b6ee",
    "#f9ab9f",
    "#f7c99d",
    "#8edbe6",
    "#fbd07e",
    "#c9bff2",
    "#ffbfc4",
    "#a8e3c8",
    "#ffcb98",
];

/** A stable avatar picture and background for a player name (FNV-1a hash). */
export function avatarOf(name: string): { src: string; background: string } {
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) {
        h ^= name.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    h >>>= 0;
    return {
        src: `/assets/avatars/a${String((h % COUNT) + 1).padStart(2, "0")}.png`,
        background: BACKGROUNDS[(h >>> 7) % BACKGROUNDS.length] ?? "#c9bff2",
    };
}
