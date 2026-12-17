import { describe, expect, it } from "vitest";

// The stylesheet's own text (?raw), not a copy of its values: a color changed in theme.css
// is checked here without anyone having to remember this file. The grid's, likewise, for
// how strongly it tints the viewer's own row.
import grid from "@/components/CalendarGrid.vue?raw";

import index from "./index.css?raw";
import css from "./theme.css?raw";

// Every component's and module's own text, for the classes that draw text: a token at less
// than full strength is a color the contrast test below never checked.
const SOURCES = import.meta.glob<string>(["@/**/*.{vue,ts}", "!@/**/*.spec.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

type Mode = "light" | "dark";
type Pair = Record<Mode, string>;

const TOKENS = [
  "background",
  "chrome",
  "sidebar",
  "surface",
  "row-alt",
  "ink",
  "secondary",
  "border",
  "border-strong",
  "today",
  "holiday",
  "absence-vacation",
  "absence-other",
  "absence-part-of-day",
  "error",
  "error-bg",
  "error-solid",
  "on-error",
  "green",
] as const;
type Token = (typeof TOKENS)[number];

/** A token's two values, or null when the file does not define it as a literal
 * `light-dark(#rrggbb, #rrggbb)`: a value derived from another could not be read here. */
function pairOf(source: string, token: string): Pair | null {
  const match = new RegExp(
    `--color-${token}:\\s*light-dark\\(\\s*(#[0-9a-f]{6})\\s*,\\s*(#[0-9a-f]{6})\\s*\\)\\s*;`,
    "i",
  ).exec(source);
  return match ? { light: match[1]!, dark: match[2]! } : null;
}

/** Every `--color-*` the source declares that is not a literal pair: a token the contrast
 * test was never told about is held to this as much as one it checks. */
function nonLiteral(source: string): string[] {
  const declared = [...source.matchAll(/--color-([a-z0-9-]+)\s*:/gi)].map((m) => m[1]!);
  return declared.filter((token) => pairOf(source, token) === null);
}

/** How opaque the ink is that CalendarGrid.vue lays over the viewer's own row, or null when
 * it is not drawn as `color-mix(in srgb, var(--color-ink) N%, transparent)`. */
function mineOpacity(source: string): number | null {
  const match =
    /\.calendar-mine\s*\{\s*background:\s*color-mix\(in srgb, var\(--color-ink\) (\d+(?:\.\d+)?)%, transparent\);/.exec(
      source,
    );
  return match ? Number(match[1]) / 100 : null;
}

const MINE = mineOpacity(grid);

/** `front` at `alpha` laid over the opaque `back`, per channel in sRGB as stored, which is
 * how the browser composites it. */
function over(front: string, alpha: number, back: string): string {
  const channel = (hex: string, offset: number) => parseInt(hex.slice(offset, offset + 2), 16);
  const mixed = [1, 3, 5].map((offset) =>
    Math.round(alpha * channel(front, offset) + (1 - alpha) * channel(back, offset)),
  );
  return `#${mixed.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** A token, or a token as it is drawn in the viewer's own row: under the row's ink tint,
 * which lies over everything in it, the names column and the fills included. */
type Drawn = Token | `mine over ${Token}`;

function colorOf(drawn: Drawn, mode: Mode): string | null {
  if (!drawn.startsWith("mine over ")) return pairOf(css, drawn)?.[mode] ?? null;
  const under = pairOf(css, drawn.slice("mine over ".length))?.[mode];
  const ink = pairOf(css, "ink")?.[mode];
  return under && ink && MINE !== null ? over(ink, MINE, under) : null;
}

// WCAG 2.1's relative luminance and contrast ratio.
function luminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

// What is drawn, then every surface it is drawn on. The own row's names are on the sidebar,
// and its days on the page and its stripe.
const TEXT: [Drawn, Drawn[]][] = [
  [
    "ink",
    [
      "background",
      "chrome",
      "sidebar",
      "surface",
      "row-alt",
      "holiday",
      "mine over background",
      "mine over row-alt",
      "mine over sidebar",
    ],
  ],
  ["secondary", ["background", "chrome", "sidebar", "surface", "row-alt", "mine over sidebar"]],
  // A filled button: the page's color on ink.
  ["background", ["ink"]],
  // "You" on the own row's name cell (docs/decisions/0035).
  ["today", ["background", "chrome", "surface", "mine over sidebar"]],
  ["error", ["background", "error-bg"]],
  ["on-error", ["error-solid"]],
  ["green", ["background"]],
];
// Fills, outlines and the marker carry no text, so they need 3:1, not 4.5:1. A run stays
// painted through another region's bank holiday (HOL-9), so fills lie on its tint too; in
// the viewer's own row the tint covers fill and surface alike, and so a run of the viewer's
// own crossing that holiday is drawn on the holiday under the tint.
const NON_TEXT: [Drawn, Drawn[]][] = [
  ["absence-vacation", ["background", "row-alt", "holiday"]],
  ["absence-other", ["background", "row-alt", "holiday"]],
  ["absence-part-of-day", ["background", "row-alt", "holiday"]],
  [
    "mine over absence-vacation",
    ["mine over background", "mine over row-alt", "mine over holiday"],
  ],
  ["mine over absence-other", ["mine over background", "mine over row-alt", "mine over holiday"]],
  [
    "mine over absence-part-of-day",
    ["mine over background", "mine over row-alt", "mine over holiday"],
  ],
  ["border-strong", ["background", "chrome"]],
  ["today", ["holiday"]],
];

/** Every pair that falls short of `minimum`, in either mode, as a line that names it. */
function shortfalls(pairs: [Drawn, Drawn[]][], minimum: number): string[] {
  const found: string[] = [];
  for (const [foreground, surfaces] of pairs) {
    for (const surface of surfaces) {
      for (const mode of ["light", "dark"] as const) {
        const front = colorOf(foreground, mode);
        const back = colorOf(surface, mode);
        // A pair that cannot be read counts as failing, so these never pass on nothing.
        const ratio = front && back ? contrast(front, back) : 0;
        if (ratio < minimum)
          found.push(`${foreground} on ${surface}, ${mode}: ${ratio.toFixed(2)}:1`);
      }
    }
  }
  return found;
}

/** Every text color in `sources` given with an opacity modifier (`text-secondary/70`), as
 * "file: class". The contrast pairs above are the tokens at full strength; a fainter one is
 * a color no pair checks. A line height (`text-sm/6`) names no token and is not one. */
function fainterText(sources: Record<string, string>): string[] {
  const fainter = new RegExp(`\\btext-(?:${TOKENS.join("|")})/[\\w.\\[\\]]+`, "g");
  return Object.entries(sources).flatMap(([file, source]) =>
    [...source.matchAll(fainter)].map((m) => `${file.replace(/^.*\/src\//, "")}: ${m[0]}`),
  );
}

/** Every class in `sources` that fades an element while it is hovered, focused or pressed
 * (`hover:opacity-70`), as "file: class". Its text, whatever color it is drawn in, then
 * falls below the pairs above in that state. A disabled control is exempt from contrast and
 * may fade: `disabled:opacity-40` is not one. */
function fadedOnInteraction(sources: Record<string, string>): string[] {
  const faded = /\b(?:hover|focus|focus-visible|active):opacity-[\w.[\]]+/g;
  return Object.entries(sources).flatMap(([file, source]) =>
    [...source.matchAll(faded)].map((m) => `${file.replace(/^.*\/src\//, "")}: ${m[0]}`),
  );
}

// A field's own background, and surface, which the search box eases to on hover.
const PLACEHOLDER_ON: Drawn[] = ["background", "surface"];

/** The tokens the pairs above hold as text on every surface a placeholder is drawn on. */
const PLACEHOLDER_TOKENS = TEXT.filter(([, surfaces]) =>
  PLACEHOLDER_ON.every((surface) => surfaces.includes(surface)),
).map(([token]) => token);

/** What is wrong with how `stylesheet` and `sources` color a placeholder, as lines that name
 * it. Tailwind's preflight draws one at half the strength of its field's text, a color no
 * pair above checks, so the stylesheet has to give every placeholder a color, and that color
 * has to be one of `tokens`, at full strength: in a `::placeholder` rule as
 * `var(--color-token)`, or in markup as `placeholder:text-token`. */
function placeholderProblems(
  stylesheet: string,
  sources: Record<string, string>,
  tokens: readonly string[],
): string[] {
  const colors = [...stylesheet.matchAll(/::placeholder[^{]*\{([^}]*)\}/g)].flatMap((rule) =>
    [...rule[1]!.matchAll(/(?:^|[;{\s])color:\s*([^;]+);/g)].map((m) => m[1]!.trim()),
  );
  const found = colors.length === 0 ? ["no ::placeholder color in the stylesheet"] : [];
  found.push(...colors.filter((color) => !tokens.some((t) => color === `var(--color-${t})`)));
  for (const [file, source] of Object.entries(sources))
    for (const [utility] of source.matchAll(/\bplaceholder:[\w./[\]-]+/g))
      if (!tokens.some((t) => utility === `placeholder:text-${t}`))
        found.push(`${file.replace(/^.*\/src\//, "")}: ${utility}`);
  return found;
}

describe("theme.css", () => {
  it("[UI-13] defines every color as a literal light and dark pair", () => {
    expect(TOKENS.filter((token) => pairOf(css, token) === null)).toEqual([]);
    expect(nonLiteral(css)).toEqual([]);
  });

  it("[UI-13] refuses any color token that is not a literal pair, named here or not", () => {
    const source = `--color-ink: light-dark(#1a1a1a, #e6e6e6);
      --color-new: var(--color-ink);
      --color-mixed: color-mix(in srgb, var(--color-ink) 50%, transparent);`;
    expect(nonLiteral(source)).toEqual(["new", "mixed"]);
  });

  it("[UI-13] reads the own row's tint from the grid and composites it as the browser does", () => {
    expect(MINE).not.toBeNull();
    expect(mineOpacity(".calendar-mine { background: var(--color-surface); }")).toBeNull();
    expect(over("#000000", 0.5, "#ffffff")).toBe("#808080");
    expect(over("#1a1a1a", 0, "#f5f8fc")).toBe("#f5f8fc");
    expect(over("#1a1a1a", 1, "#f5f8fc")).toBe("#1a1a1a");
  });

  it("[UI-13] refuses a color that is missing or derived", () => {
    expect(pairOf("--color-ink: light-dark(#1a1a1a, #e6e6e6);", "ink")).toEqual({
      light: "#1a1a1a",
      dark: "#e6e6e6",
    });
    expect(pairOf("--color-border: light-dark(#d0d0d0, #3a3a3a);", "ink")).toBeNull();
    expect(pairOf("--color-ink: var(--color-secondary);", "ink")).toBeNull();
    expect(pairOf("--color-ink: #1a1a1a;", "ink")).toBeNull();
    expect(
      pairOf("--color-ink: color-mix(in srgb, light-dark(#1a1a1a, #e6e6e6) 85%, black);", "ink"),
    ).toBeNull();
  });

  it("[UI-13] computes contrast as WCAG 2.1 does", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff")).toBe(1);
    // The published ratio of #767676 on white, the lightest gray that passes 4.5:1.
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  it("[UI-13] gives text 4.5:1 on every surface it is placed on, in both modes", () => {
    expect(shortfalls(TEXT, 4.5)).toEqual([]);
  });

  it("[UI-13] draws no text in a token made fainter, which the pairs above would not hold", () => {
    expect(fainterText(SOURCES)).toEqual([]);
    expect(
      fainterText({
        "a.vue": `<span class="text-secondary/70">x</span><b class="hover:text-ink/50 text-ink">y</b>`,
        "b.ts": `const ok = "text-secondary bg-ink/8 text-sm/6";`,
      }),
    ).toEqual(["a.vue: text-secondary/70", "a.vue: text-ink/50"]);
  });

  it("[UI-13] fades no text while it is hovered, focused or pressed", () => {
    expect(fadedOnInteraction(SOURCES)).toEqual([]);
    expect(
      fadedOnInteraction({
        "a.vue": `<button class="text-error hover:opacity-70 disabled:opacity-40">x</button>`,
        "b.ts": `const ok = "opacity-20 disabled:opacity-40 hover:underline";`,
      }),
    ).toEqual(["a.vue: hover:opacity-70"]);
  });

  it("[UI-13] draws every placeholder in a token held at 4.5:1 on the fields it is in", () => {
    expect(PLACEHOLDER_TOKENS).toContain("secondary");
    expect(placeholderProblems(index, SOURCES, PLACEHOLDER_TOKENS)).toEqual([]);
    expect(placeholderProblems("input { color: var(--color-ink); }", {}, ["secondary"])).toEqual([
      "no ::placeholder color in the stylesheet",
    ]);
    expect(
      placeholderProblems(
        `::placeholder { opacity: 1; color: var(--color-border); }
        input::placeholder { color: color-mix(in srgb, var(--color-secondary) 50%, transparent); }
        textarea::placeholder { color: var(--color-secondary); }`,
        {
          "a.vue": `<input class="placeholder:text-secondary/60 placeholder:text-ink" />`,
          "b.ts": `const ok = "placeholder:text-secondary";`,
        },
        ["secondary"],
      ),
    ).toEqual([
      "var(--color-border)",
      "color-mix(in srgb, var(--color-secondary) 50%, transparent)",
      "a.vue: placeholder:text-secondary/60",
      "a.vue: placeholder:text-ink",
    ]);
  });

  it("[UI-13] gives absence fills, input outlines and today's marker 3:1, in both modes", () => {
    expect(shortfalls(NON_TEXT, 3)).toEqual([]);
  });
});
