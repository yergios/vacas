import { describe, expect, it } from "vitest";

// The stylesheet's own text (?raw), not a copy of its values: a color changed in theme.css
// is checked here without anyone having to remember this file.
import css from "./theme.css?raw";

type Mode = "light" | "dark";
type Pair = Record<Mode, string>;

const TOKENS = [
  "background",
  "chrome",
  "sidebar",
  "surface",
  "row-alt",
  "row-mine",
  "ink",
  "secondary",
  "border",
  "border-strong",
  "today",
  "holiday",
  "absence-vacation",
  "absence-other",
  "absence-appointment",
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

// What is drawn, then every surface it is drawn on.
const TEXT: [Token, Token[]][] = [
  ["ink", ["background", "chrome", "sidebar", "surface", "row-alt", "row-mine", "holiday"]],
  ["secondary", ["background", "chrome", "sidebar", "surface", "row-alt"]],
  // A filled button: the page's color on ink.
  ["background", ["ink"]],
  ["today", ["background", "chrome", "surface"]],
  ["error", ["background", "error-bg"]],
  ["on-error", ["error-solid"]],
  ["green", ["background"]],
];
// Fills, outlines and the marker carry no text, so they need 3:1, not 4.5:1.
const NON_TEXT: [Token, Token[]][] = [
  ["absence-vacation", ["background", "row-alt", "row-mine"]],
  ["absence-other", ["background", "row-alt", "row-mine"]],
  ["absence-appointment", ["background", "row-alt", "row-mine"]],
  ["border-strong", ["background", "chrome"]],
  ["today", ["holiday"]],
];

/** Every pair that falls short of `minimum`, in either mode, as a line that names it. */
function shortfalls(pairs: [Token, Token[]][], minimum: number): string[] {
  const found: string[] = [];
  for (const [foreground, surfaces] of pairs) {
    for (const surface of surfaces) {
      for (const mode of ["light", "dark"] as const) {
        const front = pairOf(css, foreground)?.[mode];
        const back = pairOf(css, surface)?.[mode];
        // A pair that cannot be read counts as failing, so these never pass on nothing.
        const ratio = front && back ? contrast(front, back) : 0;
        if (ratio < minimum)
          found.push(`${foreground} on ${surface}, ${mode}: ${ratio.toFixed(2)}:1`);
      }
    }
  }
  return found;
}

describe("theme.css", () => {
  it("[UI-13] defines every color as a literal light and dark pair", () => {
    expect(TOKENS.filter((token) => pairOf(css, token) === null)).toEqual([]);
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

  it("[UI-13] gives absence fills, input outlines and today's marker 3:1, in both modes", () => {
    expect(shortfalls(NON_TEXT, 3)).toEqual([]);
  });
});
