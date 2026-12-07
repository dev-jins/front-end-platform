/** The prototype's palette (Tingatinga enamel on black). */
export const COL = {
    yellow: "#ffcc00",
    red: "#ff3d2e",
    teal: "#00b3a4",
    blue: "#2563eb",
    green: "#16a34a",
    pink: "#ff6fb5",
    ink: "#fffdf5",
    ink2: "#d8d2c0",
    wire: "rgba(255,253,245,.3)",
    /** Enamel dots: particles, multicoloured titles. */
    dots: ["#ffcc00", "#ff3d2e", "#00b3a4", "#ff6fb5", "#5b8cff", "#3fd273"],
    /** Planet symbol → fill, and a lighter hue for text on black. */
    planets: {
        blue: ["#2563eb", "#6d9bff"],
        green: ["#16a34a", "#3fd273"],
        yellow: ["#ffcc00", "#ffcc00"],
        red: ["#ff3d2e", "#ff5a4d"],
    } as Record<string, [string, string]>,
    /** Jackpot tiers in order (MINI MAJOR MEGA EPIC): block colour, text on graphite. */
    tiers: [
        ["#16a34a", "#3fd273"],
        ["#2563eb", "#6d9bff"],
        ["#ff3d2e", "#ff5a4d"],
        ["#ffcc00", "#ffcc00"],
    ],
} as const;
