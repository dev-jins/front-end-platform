import { CHIP_AT } from "../constants/chip-at";
import { COL } from "../constants/colors";
import type { BetView } from "../types/bet-view.type";
import type { Geometry } from "../types/geometry.type";
import type { Layout } from "../types/layout.type";
import { chip } from "./chip";
import { svg } from "./svg";

// The stage in SVG, the prototype's precious-stones look: jackpot plaques on top, the engraved frame round the reels on
// purple velvet with gold threads between the columns, Turbo / Spin / Auto (shields and the crowned ruby), the bottom
// band with balance · bet chip · win, ? / home / sound in graphite and gold. `#tinga` and its plain parts were not ported.

const { f1, rect, circ, txt, path, image } = svg;
const asset = (p: string) => `/assets/${p}`;

const UI_DEFS = `<defs>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <linearGradient id="jpRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".35" stop-color="#f2c14e"/><stop offset=".7" stop-color="#a8701a"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>
  <linearGradient id="jpGraph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a47"/><stop offset="1" stop-color="#0d0d14"/></linearGradient>
  <linearGradient id="gbGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".35" stop-color="#f2c14e"/><stop offset=".7" stop-color="#a8701a"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>
  <radialGradient id="gbEnamel" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#34343f"/><stop offset="1" stop-color="#0b0b12"/></radialGradient>
  <radialGradient id="shGlow"><stop offset=".5" stop-color="#ff3048" stop-opacity=".65"/><stop offset="1" stop-color="#ff3048" stop-opacity="0"/></radialGradient>
  <radialGradient id="shRed" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="#ff5468"/><stop offset=".55" stop-color="#b3122c"/><stop offset="1" stop-color="#3d000c"/></radialGradient>
  <linearGradient id="shBlack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34343f"/><stop offset="1" stop-color="#07070c"/></linearGradient>
  <linearGradient id="clGold" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6b3f0c"/><stop offset=".4" stop-color="#ffe7a0"/><stop offset=".65" stop-color="#f2c14e"/><stop offset="1" stop-color="#6b3f0c"/></linearGradient>
  ${[
      "Blue:#6ea2ff:#1f55d8:#0a2470",
      "Red:#ff6b7c:#c8102e:#55000f",
      "Green:#5fe08e:#13914a:#033d1b",
      "Black:#5a5a68:#1d1d26:#06060a",
      "Purple:#c39bff:#6d28d9:#2a0a5e",
  ]
      .map((s) => s.split(":"))
      .map(
          ([id, a, b, c]) =>
              `<radialGradient id="bc${id}" cx=".4" cy=".34" r=".8"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`
      )
      .join("")}
  <radialGradient id="fanShadeG"><stop offset="0" stop-color="#000" stop-opacity=".8"/><stop offset=".55" stop-color="#000" stop-opacity=".52"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>`;

const SH_E = "rgba(40,18,0,.9)";
const SH_EDGE = "rgba(20,8,0,.92)";
const SH_GOLD = "#e9b949";
const HUD_LAB = "#e9c46a";
const JP_IMG = ["spin-emerald", "spin-sapphire", "spin-ruby", "spin-diamond"];

const glyph = {
    help: (cx: number, cy: number, r: number) => txt(cx, cy + r * 0.36, "?", { size: r * 1.02, w: 800 }),
    home: (cx: number, cy: number, r: number) => {
        const k = r / 22;
        return (
            path(
                `M${f1(cx - 9 * k)} ${f1(cy + 1 * k)} L${cx} ${f1(cy - 8 * k)} L${f1(cx + 9 * k)} ${f1(cy + 1 * k)} M${f1(cx - 6.4 * k)} ${f1(cy - 1.4 * k)} V${f1(cy + 8 * k)} H${f1(cx + 6.4 * k)} V${f1(cy - 1.4 * k)}`,
                { s: COL.ink, sw: 2.3 * k }
            ) +
            path(`M${f1(cx - 2 * k)} ${f1(cy + 8 * k)} V${f1(cy + 3 * k)} H${f1(cx + 2 * k)} V${f1(cy + 8 * k)}`, {
                s: COL.ink,
                sw: 2 * k,
            })
        );
    },
    sound: (cx: number, cy: number, r: number) => {
        const k = r / 22;
        const cross = `M${f1(cx - 10 * k)} ${f1(cy - 10 * k)} L${f1(cx + 10 * k)} ${f1(cy + 10 * k)}`;
        return (
            `<ellipse cx="${f1(cx - 3.6 * k)}" cy="${f1(cy + 6 * k)}" rx="${f1(4.2 * k)}" ry="${f1(3.1 * k)}" transform="rotate(-20 ${f1(cx - 3.6 * k)} ${f1(cy + 6 * k)})" fill="${COL.ink}"/>` +
            path(
                `M${f1(cx + 0.4 * k)} ${f1(cy + 5.6 * k)} V${f1(cy - 9 * k)} Q${f1(cx + 8.6 * k)} ${f1(cy - 6.5 * k)} ${f1(cx + 6.4 * k)} ${f1(cy - 0.5 * k)}`,
                { s: COL.ink, sw: 2.3 * k }
            ) +
            `<g id="sndX">${path(cross, { s: "#000", sw: 5 * k })}${path(cross, { s: COL.red, sw: 2.4 * k })}</g>`
        );
    },
};

/** ? / home / sound: graphite in a gold ring. */
const iconBtn = (id: keyof typeof glyph, cx: number, cy: number, r: number, label: string) =>
    `<g id="${id}" class="btn" role="button" tabindex="0" aria-label="${label}">${circ(cx, cy, r + 4, { s: COL.yellow, sw: 2, cls: "focus" })}
  <g class="press" style="transform-origin:${cx}px ${cy}px">${circ(cx, cy, r, { f: "url(#gbEnamel)" })}${circ(cx, cy, r * 0.935, { s: "url(#gbGold)", sw: f1(r * 0.13) })}${circ(cx, cy, r + 0.5, { s: "rgba(40,18,0,.9)", sw: 1 })}${glyph[id](cx, cy, r)}</g></g>`;

/** The shield's signs: white over a dark edge (classes ie / ief the edge, ii / iif the white). */
function shieldIcon(id: "turbo" | "auto", cx: number, cy: number, s: number) {
    const k = s / 22;
    const line = (d: string, cls: string, c: string, w: number) =>
        `<path class="${cls}" d="${d}" fill="none" stroke="${c}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (id === "turbo") {
        const d = `M${f1(cx - 8.5 * k)} ${f1(cy - 7 * k)} L${f1(cx - 1.5 * k)} ${f1(cy)} L${f1(cx - 8.5 * k)} ${f1(cy + 7 * k)} M${f1(cx + 1.5 * k)} ${f1(cy - 7 * k)} L${f1(cx + 8.5 * k)} ${f1(cy)} L${f1(cx + 1.5 * k)} ${f1(cy + 7 * k)}`;
        return line(d, "ie", SH_EDGE, 5.6 * k) + line(d, "ii", "#fffdf5", 3.2 * k);
    }
    const R = 8.4 * k;
    const a0 = -Math.PI / 3;
    const a1 = (Math.PI * 4) / 3;
    const h = 4.6 * k;
    const p0 = [cx + R * Math.cos(a0), cy + R * Math.sin(a0)];
    const p1 = [cx + R * Math.cos(a1), cy + R * Math.sin(a1)];
    const t = [-Math.sin(a1), Math.cos(a1)];
    const n = [-t[1], t[0]];
    const arc = `M${f1(p0[0])} ${f1(p0[1])} A${f1(R)} ${f1(R)} 0 1 1 ${f1(p1[0])} ${f1(p1[1])}`;
    const tri = `M${f1(p1[0] + n[0] * h * 0.85)} ${f1(p1[1] + n[1] * h * 0.85)} L${f1(p1[0] + t[0] * h * 1.1)} ${f1(p1[1] + t[1] * h * 1.1)} L${f1(p1[0] - n[0] * h * 0.85)} ${f1(p1[1] - n[1] * h * 0.85)}Z`;
    return (
        line(arc, "ie", SH_EDGE, 5.2 * k) +
        `<path class="ief" d="${tri}" fill="${SH_EDGE}" stroke="${SH_EDGE}" stroke-width="${f1(2.4 * k)}" stroke-linejoin="round"/>` +
        line(arc, "ii", "#fffdf5", 2.9 * k) +
        `<path class="iif" d="${tri}" fill="#fffdf5"/>`
    );
}

/** The shield's outline: two curves from point to point, w wide and h tall. */
const shieldPath = (cx: number, cy: number, w: number, h: number) => {
    const c = w * 0.68;
    return `M${f1(cx)} ${f1(cy - h / 2)} C${f1(cx + c)} ${f1(cy - h * 0.36)} ${f1(cx + c)} ${f1(cy + h * 0.36)} ${f1(cx)} ${f1(cy + h / 2)} C${f1(cx - c)} ${f1(cy + h * 0.36)} ${f1(cx - c)} ${f1(cy - h * 0.36)} ${f1(cx)} ${f1(cy - h / 2)}Z`;
};

/** Turbo / Auto as African shields (v34): black, gold chevrons, red and glowing when on. */
function shieldBtn(id: "turbo" | "auto", cx: number, cy: number, r: number, label: string, ls: number) {
    const w = r * 1.72;
    const h = r * 2.5;
    const sp = (k: number) => shieldPath(cx, cy, w * k, h * k);
    const mr = w * 0.3;
    const gs = w * 0.2;
    let chev = "";
    for (const dir of [-1, 1])
        for (let j = 0; j < 2; j++) {
            const y = cy + dir * (mr + h * (0.07 + j * 0.085));
            const hw = w * (0.25 - j * 0.05);
            const dy = dir * h * 0.05;
            chev += `M${f1(cx - hw)} ${f1(y + dy)} L${f1(cx)} ${f1(y)} L${f1(cx + hw)} ${f1(y + dy)} `;
        }
    const ridge = `M${f1(cx)} ${f1(cy - h / 2 + h * 0.1)} V${f1(cy - mr - h * 0.03)} M${f1(cx)} ${f1(cy + mr + h * 0.03)} V${f1(cy + h / 2 - h * 0.1)}`;
    return (
        `<g id="${id}" class="btn rb" role="button" tabindex="0" aria-label="${label}" aria-pressed="false">` +
        `<path d="${sp(1.12)}" fill="none" stroke="${COL.yellow}" stroke-width="2" class="focus"/>` +
        `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(w * 1.05)}" ry="${f1(h * 0.66)}" fill="url(#shGlow)" class="shHalo"/>` +
        `<g class="press" style="transform-origin:${f1(cx)}px ${f1(cy)}px"><path d="${shieldPath(cx, cy + r * 0.08, w * 1.03, h * 1.01)}" fill="rgba(0,0,0,.45)"/>` +
        `<path d="${sp(1)}" fill="url(#shBlack)"/><path d="${sp(1)}" fill="url(#shRed)" class="shField"/>` +
        `<path d="${ridge}" fill="none" stroke="${SH_GOLD}" stroke-width="${f1(w * 0.05)}" stroke-linecap="round"/>` +
        `<path d="${chev}" fill="none" stroke="${SH_GOLD}" stroke-width="${f1(w * 0.04)}" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>` +
        circ(cx - w * 0.34, cy, w * 0.035, { f: SH_GOLD }) +
        circ(cx + w * 0.34, cy, w * 0.035, { f: SH_GOLD }) +
        `<path d="${sp(1)}" fill="none" stroke="url(#gbGold)" stroke-width="${f1(r * 0.085)}"/><path d="${sp(0.85)}" fill="none" stroke="rgba(242,193,78,.45)" stroke-width="1"/>` +
        `<path d="${sp(1)}" fill="none" stroke="${SH_E}" stroke-width="1.1"/>` +
        [cy - h / 2 + gs * 0.3, cy + h / 2 - gs * 0.3]
            .map((y) => image(asset("lines/citrine.webp"), cx - gs / 2, y - gs / 2, gs, gs))
            .join("") +
        circ(cx, cy, mr, { f: "url(#gbEnamel)" }) +
        circ(cx, cy, mr - 1.2, { s: "url(#gbGold)", sw: 2.4 }) +
        circ(cx, cy, mr + 0.5, { s: SH_E, sw: 1 }) +
        `<g class="gl" style="transform-origin:${f1(cx)}px ${f1(cy)}px">${shieldIcon(id, cx, cy, mr * 1.3)}</g></g>` +
        txt(cx, cy + h / 2 + ls * 1.5, label.toUpperCase(), {
            size: ls,
            f: "#ffd76a",
            w: 800,
            ls: 1.2,
            cls: "rbl",
            s: "rgba(20,8,0,.9)",
            sw: 3.4,
        }) +
        "</g>"
    );
}

/** Spin: a ruby crowned with small gems in an engraved gold ring; ▶ at rest, ■ while the reels run or Auto is on. */
function spinBtn(cx: number, cy: number, r: number) {
    const R = r * 1.17;
    const ed = "rgba(50,0,10,.92)";
    const h = r * 0.66;
    const w = h * 0.9;
    const x0 = cx - w / 2 + w * 0.09;
    const s = r * 0.5;
    const o = `style="transform-origin:${cx}px ${cy}px"`;
    const tri = `M${f1(x0)} ${f1(cy - h / 2)} L${f1(x0 + w)} ${f1(cy)} L${f1(x0)} ${f1(cy + h / 2)} Z`;
    const sq = (f: string, sw: number) =>
        `<rect x="${f1(cx - s / 2)}" y="${f1(cy - s / 2)}" width="${f1(s)}" height="${f1(s)}" rx="${f1(s * 0.16)}" fill="${f}" stroke="${f}" stroke-width="${f1(sw)}" stroke-linejoin="round"/>`;
    return `<g id="spin" class="btn" role="button" tabindex="0" aria-label="Spin">${circ(cx, cy, R + 6, { s: COL.yellow, sw: 2, cls: "focus" })}
    ${circ(cx, cy + R * 0.05, R * 1.03, { f: "rgba(0,0,0,.45)" })}<g id="spinRing" style="transform-origin:${cx}px ${cy}px"></g>
    <g class="press" style="transform-origin:${cx}px ${cy}px">${image(asset("btn/spin-crown.webp"), cx - R, cy - R, 2 * R, 2 * R, ' id="spinDisc"')}
    <g class="icoPlay" ${o}><path d="${tri}" fill="${ed}" stroke="${ed}" stroke-width="${f1(r * 0.14)}" stroke-linejoin="round"/><path d="${tri}" fill="${COL.ink}" stroke="${COL.ink}" stroke-width="${f1(r * 0.05)}" stroke-linejoin="round"/></g>
    <g class="icoStop" ${o}>${sq(ed, r * 0.14)}${sq(COL.ink, r * 0.05)}</g></g></g>`;
}

/** Jackpot plaques (v24): graphite in gold, a gem medallion — on the phone on the plaque's corner. */
function jack(i: number, name: string, x: number, y: number, w: number, h: number) {
    const cx = x + w / 2;
    const small = w < 150;
    const R = small ? 8 : 12;
    const ls = Math.max(8.5, h * 0.19);
    const vs = f1(h * 0.36);
    const medal = (mx: number, my: number, m: number) =>
        image(asset(`btn/${JP_IMG[i]}.webp`), mx - m / 2, my - m / 2, m, m);
    // on the computer the plaque starts under the medallion's middle, so its left corners hide behind the stone
    const ms = h * 0.62;
    const mr = h * 0.56;
    const px = small ? x : x + h * 0.5;
    const pw = w - (px - x);
    const tx = small ? cx : (px + mr + x + w) / 2;
    return (
        `<g id="jp${i}" class="jp" style="transform-origin:${f1(cx)}px ${f1(y + h / 2)}px">` +
        rect(px, y, pw, h, { rx: R, f: "url(#jpGraph)" }) +
        rect(px + 2, y + 2, pw - 4, h - 4, { rx: R - 2, s: "url(#jpRim)", sw: small ? 3 : 4 }) +
        rect(px, y, pw, h, { rx: R, s: "rgba(40,18,0,.95)", sw: 1.2 }) +
        (small ? "" : medal(px, y + h / 2, mr * 2)) +
        txt(tx, y + h * 0.37, name, { size: ls, f: COL.tiers[i][1], w: 900, ls: 1.4 }) +
        txt(tx, y + h * 0.8, "", { size: vs, f: "#fffdf5", w: 900, id: `jpv${i}`, cls: "num" }) +
        (small ? medal(x + ms * 0.2, y + ms * 0.2, ms) : "") +
        "</g>"
    );
}

/** One engraved gold frame round the reel block, over purple velvet; gold threads between the columns, a gem at each end. */
function frame(L: Layout, G: Geometry, x: number, y: number, w: number, h: number) {
    const img = (k: string) => image(asset(`engraved/${k}-${L.name}.webp`), x, y, w, h, ' preserveAspectRatio="none"');
    const wide = L.name === "wide";
    const band = wide ? 16 : 9;
    const lw = wide ? 2 : 1.2;
    const s = wide ? 22 : 12;
    const y0 = y + band / 2;
    const y1 = y + h - band / 2;
    let under = "";
    let over = "";
    ["ruby", "sapphire", "citrine", "amethyst"].forEach((gem, i) => {
        const cx = G.x + (i + 1) * G.step - G.gap / 2;
        under += `<rect x="${f1(cx - lw / 2)}" y="${f1(y0)}" width="${lw}" height="${f1(y1 - y0)}" fill="url(#clGold)"/>`;
        over += [y0, y1].map((cy) => image(asset(`lines/${gem}.webp`), cx - s / 2, cy - s / 2, s, s)).join("");
    });
    return `<g id="rf">${img("velvet")}${under}${img("frame")}${over}</g>`;
}

const hudDia = (cx: number, cy: number, s: number) =>
    `<path d="M${f1(cx)} ${f1(cy - s)} L${f1(cx + s)} ${f1(cy)} L${f1(cx)} ${f1(cy + s)} L${f1(cx - s)} ${f1(cy)} Z" fill="url(#jpRim)" stroke="rgba(40,18,0,.9)" stroke-width=".8"/>`;
const hudVal = (id: string, cx: number, ly: number, vy: number, ls: number, vs: number, vcol: string, label: string) =>
    txt(cx, ly, label, { size: ls, f: HUD_LAB, w: 800, ls: 1.6, id: `${id}L` }) +
    txt(cx, vy, "", { size: vs, f: vcol, w: 800, id: `${id}V`, cls: "num" });

/** The bet's chip: BET and the sum; on the computer it opens the fan, on the phone it only shows the bet (v40). */
function betChip(wide: boolean, bet: BetView) {
    const [cx, cy, R] = wide ? CHIP_AT.wide : CHIP_AT.tall;
    const face = `<g id="betChip">${chip(cx, cy, R, `url(#bc${bet.tier(bet.selected)})`, 8, "#f4ead2", "chipFace")}</g>`;
    if (!wide)
        return `<g id="betOpen" class="chipShow">${face}${hudVal("bet", cx, cy - 6, cy + 10.5, 7.5, 11.5, COL.ink, "BET")}</g>`;
    return (
        `<g id="betOpen" class="btn chipOpen" role="button" tabindex="0" aria-label="Choose the bet" aria-haspopup="true" aria-expanded="false">` +
        circ(cx, cy, R + 5, { s: COL.yellow, sw: 2, cls: "focus" }) +
        `<g class="press" style="transform-origin:${cx}px ${cy}px">${face}${hudVal("bet", cx, cy - 8, cy + 16, 10.5, 19, COL.ink, "BET")}</g></g>`
    );
}

/** The phone's fast amounts (v40): always open in a row beside the chip, three a side. */
function betRowTall(bet: BetView) {
    const [cx, cy, R] = CHIP_AT.tall;
    const n = bet.fast.length;
    const sp = 37;
    const r = 15.5;
    const d0 = R + 6 + r;
    const fs = 8;
    const ring = 3;
    const e = (x: number, y: number, a: number, b: number) =>
        `M${f1(x - a)} ${f1(y)}A${f1(a)} ${f1(b)} 0 1 0 ${f1(x + a)} ${f1(y)}A${f1(a)} ${f1(b)} 0 1 0 ${f1(x - a)} ${f1(y)}Z`;
    let g = `<path class="fanShade" d="${e(cx, cy, d0 + 2 * sp + 40, 34)}" fill="url(#fanShadeG)"/>`;
    const half = Math.ceil(n / 2);
    bet.fast.forEach((idx, k) => {
        const left = k < half;
        const j = left ? half - 1 - k : k - half;
        const x = cx + (left ? -1 : 1) * (d0 + j * sp);
        const sel = idx === bet.selected;
        g +=
            `<g class="btn fanChip${sel ? " sel" : ""}" data-i="${idx}" role="button" tabindex="0" aria-label="Bet ${bet.aria(idx)}" aria-pressed="${sel}">` +
            circ(x, cy, r + ring + 2.5, { s: COL.yellow, sw: 1.6, cls: "focus" }) +
            `<g class="press" style="transform-origin:${f1(x)}px ${f1(cy)}px">${circ(x, cy, sp / 2, { f: "rgba(0,0,0,0)" })}` +
            circ(x, cy, r + ring, { s: "#ffe08a", sw: 1.8, cls: "selRing" }) +
            chip(x, cy, r, `url(#bc${bet.tier(idx)})`, 6, "#f4ead2") +
            txt(x, cy + fs * 0.36, bet.label(idx), { size: fs, w: 800 }) +
            "</g></g>";
    });
    return `<g id="betRow" role="group" aria-label="Bet">${g}</g>`;
}

function uiWide(L: Layout, G: Geometry, bet: BetView, jackpots: string[]) {
    return (
        jackpots
            .slice(0, 4)
            .map((name, i) => jack(i, name, 292 + i * 220, 26, 196, 72))
            .join("") +
        `<g id="fsBox" style="display:none">${txt(101, 238, "FREE SPINS", { size: 11, f: COL.ink2, w: 800, ls: 1.2 })}${txt(101, 296, "1", { size: 58, id: "fsN", cls: "disp num", style: "transform-origin:101px 278px" })}${txt(101, 322, "OF 20", { size: 12, f: COL.ink2, w: 800, ls: 1.2, id: "fsOf" })}</g>` +
        frame(L, G, 234, 170, 942, 552) +
        shieldBtn("turbo", 1324, 262, 40, "Turbo", 11) +
        spinBtn(1324, 446, 70) +
        shieldBtn("auto", 1324, 630, 40, "Auto", 11) +
        `<g id="dia1">${hudDia(0, 796, 6)}</g><g id="dia2">${hudDia(0, 796, 6)}</g>` +
        hudVal("bal", 449, 776, 814, 12, 32, COL.ink, "BALANCE") +
        betChip(true, bet) +
        hudVal("win", 991, 776, 814, 12, 32, COL.yellow, "WIN") +
        iconBtn("help", 62, 802, 22, "Rules and paytable") +
        iconBtn("home", 122, 802, 22, "Home") +
        iconBtn("sound", 1378, 802, 22, "Sound")
    );
}

function uiTall(L: Layout, G: Geometry, bet: BetView, jackpots: string[]) {
    return (
        iconBtn("help", 24, 34, 15, "Rules and paytable") +
        iconBtn("home", 60, 34, 15, "Home") +
        iconBtn("sound", 366, 34, 15, "Sound") +
        `<g id="fsBox" style="display:none">${rect(80, 58, 230, 40, { rx: 20, f: "rgba(0,0,0,.78)", s: COL.yellow, sw: 2.5, cls: "fo" })}
    ${txt(195, 84.5, "FREE SPIN 1 / 20", { size: 18, id: "fsN", cls: "disp num", ls: 1, style: "transform-origin:195px 78px" })}</g>` +
        jackpots
            .slice(0, 4)
            .map((name, i) => jack(i, name, 10 + i * 94, 114, 88, 46))
            .join("") +
        frame(L, G, 10, 174, 370, 296) +
        hudDia(195, 513, 4.5) +
        hudVal("bal", 102, 500, 527, 9, 20, COL.ink, "BALANCE") +
        hudVal("win", 288, 500, 527, 9, 20, COL.yellow, "WIN") +
        betRowTall(bet) + // the row first: its shade lies under the chip
        betChip(false, bet) +
        shieldBtn("auto", 68, 694, 30, "Auto", 10) +
        spinBtn(195, 694, 62) +
        shieldBtn("turbo", 322, 694, 30, "Turbo", 10)
    );
}

/** The two SVG layers of the stage: `ui` under the reels canvas, `fx` (win lines, the win popup) over it. */
export function stageMarkup(L: Layout, G: Geometry, bet: BetView, jackpots: string[]) {
    const { pop } = L;
    const ui = UI_DEFS + (L.name === "wide" ? uiWide(L, G, bet, jackpots) : uiTall(L, G, bet, jackpots));
    const fx = `<defs><filter id="glowFx" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="${L.name === "wide" ? 4 : 2.5}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    <g id="lines"></g><g id="pop" style="transform-origin:${pop.x}px ${pop.y}px"><text id="popT" x="${pop.x}" y="${f1(pop.y + pop.size * 0.34)}" font-size="${pop.size}" class="disp num" text-anchor="middle" fill="${COL.yellow}" stroke="#000" stroke-width="${f1(pop.size * 0.17)}" stroke-linejoin="round" paint-order="stroke"></text>
    <g id="popM">${rect(pop.x - pop.size * 0.6, pop.y + pop.size * 0.62, pop.size * 1.2, pop.size * 0.56, { rx: pop.size * 0.28, f: "#000", s: COL.yellow, sw: 2.5 })}${txt(pop.x, pop.y + pop.size * 1.03, "", { size: f1(pop.size * 0.42), f: COL.yellow, id: "popMt", cls: "disp" })}</g></g>`;
    return { ui, fx };
}
