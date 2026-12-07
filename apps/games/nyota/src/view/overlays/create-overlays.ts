import { BIG_WINS } from "../constants/big-wins";
import { COL } from "../constants/colors";
import { SYMBOL_NAMES } from "../constants/symbol-names";
import { svg } from "../markup/svg";
import type { GameInfo } from "../types/game-info.type";
import { bigWinTier } from "../utils/big-win-tier";

// HTML overlays over the stage, as in the prototype: choose a planet, choose a box, the big-win count-up, banners, the
// rules and paytable, the session-over notice, and the toast.

const { esc } = svg;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const art = (sym: string) => `/assets/gems/${sym}.webp`;
/** Every letter its own enamel colour. */
const multicolor = (t: string) => {
    let i = 0;
    return [...t]
        .map((ch) => (ch === " " ? " " : `<span style="color:${COL.dots[i++ % 5]}">${esc(ch)}</span>`))
        .join("");
};
const raysCss = () => {
    const stops: string[] = [];
    for (let i = 0; i < 18; i++) {
        const a = i * 20;
        stops.push(`${COL.dots[i % 6]} ${a}deg ${a + 8}deg`, `transparent ${a + 8}deg ${a + 20}deg`);
    }
    return `conic-gradient(${stops.join(",")})`;
};
const chestSvg = (i: number) => {
    const lid = [COL.red, COL.teal, COL.blue, COL.pink][i % 4];
    return `<svg viewBox="0 0 160 160" aria-hidden="true"><defs><pattern id="band${i}" width="21" height="12" patternUnits="userSpaceOnUse"><rect width="21" height="12" fill="#000"/><circle cx="3.5" cy="6" r="2.4" fill="#ffcc00"/><circle cx="10.5" cy="6" r="2.4" fill="#ff3d2e"/><circle cx="17.5" cy="6" r="2.4" fill="#00b3a4"/></pattern></defs>
    <ellipse cx="80" cy="150" rx="62" ry="7" fill="#000" opacity=".6"/>
    <rect x="18" y="68" width="124" height="76" rx="12" fill="#111" stroke="#000" stroke-width="4"/>
    <rect x="25" y="75" width="110" height="62" rx="8" fill="none" stroke="#ffcc00" stroke-width="3"/><rect x="18" y="99" width="124" height="12" fill="url(#band${i})"/>
    <circle cx="80" cy="106" r="17" fill="#ffcc00" stroke="#000" stroke-width="3.5"/><text x="80" y="114" font-size="23" text-anchor="middle" fill="#000" class="disp">?</text>
    <g class="lid"><path d="M14 70 Q16 32 80 30 Q144 32 146 70 Z" fill="${lid}" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
    <path d="M30 64 Q32 43 80 41 Q128 43 130 64" fill="none" stroke="#ffcc00" stroke-width="3"/><path d="M14 70 H146" stroke="#000" stroke-width="5"/>
    <circle cx="50" cy="54" r="3" fill="#ffcc00"/><circle cx="80" cy="50" r="3" fill="#fffdf5"/><circle cx="110" cy="54" r="3" fill="#ffcc00"/></g></svg>`;
};

export function createOverlays(root: HTMLElement, toastEl: HTMLElement, o: { reduced: boolean; onChange(): void }) {
    const RM = o.reduced;
    let current: HTMLDivElement | null = null;
    let toastTimer = 0;

    function open(html: string, cls = "") {
        const d = document.createElement("div");
        d.className = `ov ${cls}`;
        d.innerHTML = html;
        root.appendChild(d);
        current = d;
        o.onChange();
        requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("in")));
        return d;
    }
    function close(d: HTMLDivElement) {
        d.classList.remove("in");
        d.classList.add("out");
        setTimeout(() => d.remove(), 300);
        if (current === d) current = null;
        o.onChange();
    }

    const tierStyle = (b: HTMLElement, i: number, name: string, amount: string) => {
        const rv = b.querySelector<HTMLElement>(".rv");
        if (!rv) return;
        rv.style.setProperty("--c", COL.tiers[i % 4][0]);
        rv.style.setProperty("--tc", i % 4 === 3 ? "#000" : "#fff");
        (rv.querySelector("span") as HTMLElement).textContent = name;
        (rv.querySelector("b") as HTMLElement).textContent = amount;
    };

    return {
        get current() {
            return current;
        },
        /** Space taps the open overlay (skips a count-up, closes a banner). */
        tap() {
            current?.click();
        },
        closeHelp() {
            if (current?.classList.contains("help")) close(current);
        },

        toast(msg: string) {
            toastEl.textContent = msg;
            toastEl.classList.add("on");
            clearTimeout(toastTimer);
            toastTimer = window.setTimeout(() => toastEl.classList.remove("on"), 2300);
        },

        /** Count-up of a win; the title climbs the big-win tiers unless `fixed`. Tap to finish, tap again to close. */
        celebrate(
            amount: number,
            c: {
                totalBet: number;
                money(n: number): string;
                kicker?: string;
                fixed?: string;
                base?: string;
                color?: string;
            }
        ) {
            return new Promise<void>((res) => {
                const top = bigWinTier(amount, c.totalBet);
                const ti = top ? BIG_WINS.indexOf(top) : -1;
                const ms = RM ? 600 : Math.min(7000, 1700 + (ti + 1) * 900);
                const base = c.base ?? "WIN";
                const ov = open(
                    `<div class="cele"><div class="rays" style="background:${raysCss()}"></div>${c.kicker ? `<p class="kick">${esc(c.kicker)}</p>` : ""}
      <h2 class="disp ctitle"></h2><p class="camt num">${c.money(0)}</p><p class="tap">Tap to continue</p></div>`,
                    "celebrate"
                );
                const title = ov.querySelector(".ctitle") as HTMLElement;
                const amt = ov.querySelector(".camt") as HTMLElement;
                let shown = "";
                const t0 = performance.now();
                let end = false;
                let closeT = 0;
                const setTitle = (name: string) => {
                    if (name === shown) return;
                    shown = name;
                    title.innerHTML = c.color ? `<span style="color:${c.color}">${esc(name)}</span>` : multicolor(name);
                    title.classList.remove("pop");
                    void title.offsetWidth;
                    title.classList.add("pop");
                };
                const finish = () => {
                    if (closeT) return;
                    end = true;
                    amt.textContent = c.money(amount);
                    setTitle(c.fixed ?? top?.name ?? base);
                    closeT = window.setTimeout(shut, RM ? 1200 : 2300);
                };
                const shut = () => {
                    if (ov.dataset.closed) return;
                    ov.dataset.closed = "1";
                    clearTimeout(closeT);
                    close(ov);
                    setTimeout(res, 220);
                };
                const tick = (now: number) => {
                    const t = Math.min(1, (now - t0) / ms);
                    const v = end ? amount : amount * (t < 1 ? 1 - (1 - t) ** 2.2 : 1);
                    amt.textContent = c.money(v);
                    setTitle(c.fixed ?? bigWinTier(v, c.totalBet)?.name ?? base);
                    if (t < 1 && !end) requestAnimationFrame(tick);
                    else finish();
                };
                ov.addEventListener("click", () => (end ? shut() : finish()));
                setTitle(c.fixed ?? base);
                requestAnimationFrame(tick);
            });
        },

        banner(text: string, color: string, sub: string) {
            return new Promise<void>((res) => {
                const ov = open(
                    `<div class="banner cele"><div class="rays" style="background:${raysCss()}"></div><p class="kick">${esc(sub)}</p><p class="camt" style="--c:${color}">${esc(text)}</p></div>`,
                    "celebrate"
                );
                const shut = () => {
                    if (ov.dataset.closed) return;
                    ov.dataset.closed = "1";
                    close(ov);
                    setTimeout(res, 220);
                };
                ov.addEventListener("click", shut);
                setTimeout(shut, RM ? 900 : 1700);
            });
        },

        /** Choose a planet: resolves with the chosen bonus variant once the card has had its moment. */
        choosePlanet(planets: GameInfo["planets"]) {
            return new Promise<string>((res) => {
                const cards = planets
                    .map((p) => {
                        const [fill, text] = COL.planets[p.symbol] ?? [COL.yellow, COL.yellow];
                        const mults = [1, 2, 3, 4].map((m) => `<em>×${m * p.multiplier}</em>`).join("");
                        return `<button class="pcard" data-k="${esc(p.variant)}" style="--c:${fill};--t:${text}"><img src="${art(p.symbol)}" alt="${esc(SYMBOL_NAMES[p.symbol] ?? p.symbol)}"><b>${p.freespins}</b><span>FREE SPINS</span><i>${mults}</i></button>`;
                    })
                    .join("");
                const ov = open(
                    `<div class="pick"><h2 class="disp title">${multicolor("CHOOSE A PLANET")}</h2><p class="lead">Fewer spins, bigger multipliers</p><div class="pgrid">${cards}</div></div>`,
                    "choice"
                );
                let done = false;
                for (const b of ov.querySelectorAll<HTMLButtonElement>(".pcard")) {
                    b.addEventListener("click", async (e) => {
                        e.stopPropagation();
                        if (done) return;
                        done = true;
                        for (const x of ov.querySelectorAll(".pcard")) x.classList.add(x === b ? "chosen" : "dim");
                        await sleep(RM ? 300 : 950);
                        close(ov);
                        await sleep(200);
                        res(b.dataset.k ?? "");
                    });
                }
            });
        },

        /**
         * Choose a box: `pick` resolves with the box (0-based) the player opened; the overlay stays open until
         * `reveal` shows what each box held (`items[i]` = tier index and name; the picked one is the win).
         */
        chooseBox(count: number) {
            let picked: (i: number) => void = () => undefined;
            const pick = new Promise<number>((res) => (picked = res));
            const boxes = Array.from(
                { length: count },
                (_, i) =>
                    `<button class="box" data-i="${i}" aria-label="Box ${i + 1}">${chestSvg(i)}<div class="rv"><span></span><b></b></div></button>`
            ).join("");
            const ov = open(
                `<div class="pick"><h2 class="disp title">${multicolor("CHOOSE A BOX")}</h2><p class="lead">Every box holds a jackpot</p><div class="bgrid">${boxes}</div></div>`,
                "choice"
            );
            const els = [...ov.querySelectorAll<HTMLButtonElement>(".box")];
            let done = false;
            for (const b of els) {
                b.addEventListener("click", (e) => {
                    e.stopPropagation();
                    if (done) return;
                    done = true;
                    b.classList.add("shake");
                    picked(Number(b.dataset.i));
                });
            }
            return {
                pick,
                async reveal(chosen: number, items: { tier: number; name: string; amount: string }[]) {
                    await sleep(RM ? 100 : 420);
                    const mine = els[chosen];
                    if (mine && items[chosen]) {
                        tierStyle(mine, items[chosen].tier, items[chosen].name, items[chosen].amount);
                        mine.classList.add("open");
                    }
                    await sleep(RM ? 300 : 1000);
                    els.forEach((b, i) => {
                        if (i === chosen || !items[i]) return;
                        tierStyle(b, items[i].tier, items[i].name, items[i].amount);
                        b.classList.add("open", "dim");
                    });
                    await sleep(RM ? 600 : 1500);
                    close(ov);
                    await sleep(200);
                },
                /** The request failed: take the boxes away (they open afresh). */
                close() {
                    close(ov);
                },
            };
        },

        help(info: GameInfo, lineBet: number, totalBet: number) {
            if (current) return;
            const m = info.money;
            const pays = info.symbols
                .filter((s) => (info.pays[s] ?? []).some((w) => w > 0))
                .reverse()
                .map(
                    (s) => `<div class="pay"><img src="${art(s)}" alt="">
    <div><b>${esc(SYMBOL_NAMES[s] ?? s)}</b>${[5, 4, 3].map((n) => `<span><em>${n}</em>${m((info.pays[s][n - 1] ?? 0) * lineBet)}</span>`).join("")}</div></div>`
                )
                .join("");
            const planets = info.planets
                .map((p) => {
                    const [fill, text] = COL.planets[p.symbol] ?? [COL.yellow, COL.yellow];
                    return `<div style="--c:${fill};--t:${text}"><b>${p.freespins} spins</b><span>${esc(SYMBOL_NAMES[p.symbol] ?? p.symbol)} · ${[1, 2, 3, 4].map((k) => `×${k * p.multiplier}`).join(" ")}</span></div>`;
                })
                .join("");
            const jps = info.jackpots
                .map(
                    (t, i) =>
                        `<div style="--c:${COL.tiers[i % 4][0]};--t:${COL.tiers[i % 4][1]}"><b>${esc(t.name)}</b><span>×${t.x} of the bet · ${m(t.x * totalBet)}</span></div>`
                )
                .join("");
            const lines = info.lines
                .map(
                    (rows, i) =>
                        `<figure><svg viewBox="0 0 50 30">${[0, 1, 2]
                            .map((r) =>
                                [0, 1, 2, 3, 4]
                                    .map(
                                        (c) =>
                                            `<rect x="${c * 10 + 1}" y="${r * 10 + 1}" width="8" height="8" rx="2" fill="${rows[c] === r ? COL.dots[i % 6] : "rgba(255,253,245,.12)"}"/>`
                                    )
                                    .join("")
                            )
                            .join("")}</svg><figcaption>${i + 1}</figcaption></figure>`
                )
                .join("");
            const n = info.lineCount;
            const ov = open(
                `<div class="sheet" role="dialog" aria-label="Rules and paytable"><button class="x" aria-label="Close">×</button>
    <h2>${multicolor("PAYTABLE")}</h2><p class="sub">Line wins at the current bet: ${m(totalBet)} on ${n} lines, ${m(lineBet)} a line.</p>
    <div class="pays">${pays}</div>
    <h3>Wild, cascades, multiplier</h3>
    <div class="rules"><img src="${art("wild")}" alt=""><p>Wins pay from the leftmost reel, three or more in a row on any of the ${n} lines. The wild stands in for every symbol except Bonus and Jackpot and doubles the line it is on.</p></div>
    <p style="margin-top:10px">Every win clears its symbols and new ones drop in. Each drop raises the multiplier: ×1, ×2, ×3, then ×4 until the drops stop.</p>
    <h3>Bonus: choose a planet</h3>
    <div class="rules"><img src="${art("bonus")}" alt=""><p>Three Bonus symbols on one line across reels 1, 2 and 3 open the planet choice. Fewer spins carry bigger multipliers.</p></div>
    <div class="ptab">${planets}</div>
    <h3>Jackpot: choose a box</h3>
    <div class="rules"><img src="${art("jackpot")}" alt=""><p>Three Jackpot symbols on one line across reels 2, 3 and 4 open the boxes. One of them is yours.</p></div>
    <div class="ptab">${jps}</div>
    <h3>${n} lines</h3><div class="lines">${lines}</div>
  </div>`,
                "help"
            );
            ov.querySelector(".x")?.addEventListener("click", () => close(ov));
            ov.addEventListener("click", (e) => {
                if (e.target === ov) close(ov);
            });
            setTimeout(() => ov.querySelector<HTMLElement>(".x")?.focus({ preventScroll: true }), 60);
        },

        /** CRITICAL error: the session cannot go on; only a reload helps. */
        sessionOver(message: string) {
            const ov = open(
                `<div class="pick"><h2 class="disp title">${multicolor("SESSION OVER")}</h2><p class="lead">${esc(message || "Please reload the game")}</p><div class="demo"><button style="--c:${COL.yellow}">Reload</button></div></div>`,
                "choice"
            );
            ov.querySelector("button")?.addEventListener("click", () => window.location.reload());
        },
    };
}
