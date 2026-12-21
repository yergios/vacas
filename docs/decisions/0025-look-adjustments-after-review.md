# 25. Look adjustments after the review of change spec 0008

- Status: Accepted (implementation in the fixes to [change spec 0008](../specs/0008-a-fixed-look-and-absences-by-color.md)),
  amended by [0026](0026-shared-controls-and-the-rest-of-the-look.md) (the own row's tint) and
  [0029](0029-light-and-dark-chosen-on-the-profile.md) (the widths of Sort and Filter), and
  [0040](0040-after-the-review-of-change-spec-0017.md) (the faded end of a cut run is exempt from 3:1)
- Date: 2026-12-09
- Amends: [0023](0023-absence-types-by-color-part-days-by-pattern.md) (two fill values in
  each mode, and forced colors) and [0016](0016-own-devtools-driver-for-browser-checks.md)
  (the driver waits for fonts before it clicks)

## Context

The independent review of change spec 0008 (2026-12-09) raised four questions that were the
owner's to answer:

- **The header and toolbar move when the web font arrives.** Source Sans 3 replaces the
  fallback after the first paint (`font-display: swap`), and the header's links, the theme
  control and the Sort and Filter buttons are as wide as their text. On a first visit the
  links move by 20 to 70 px, depending on the fallback. The navigation used to have fixed
  widths; the change gave them their text's width.
- **The sign-in flow failed in CI on four pushed commits** for the same reason. The driver
  measures an element and presses it in a later round trip, and the font arrived in
  between. It passed locally because this machine's fallback is narrower than CI's. The
  build made `click` wait for `document.fonts` and left the movement as it was.
- **Fills fail UI-13 on bank holiday columns.** A run stays painted through another
  region's holiday (HOL-9), so fills sit on the holiday tint too, and the palette was checked
  against every other surface but that one: Other is 2.74:1 in light and 2.67:1 in dark,
  Vacation 2.73:1 in dark. In a holiday's header the weekday label (3.69:1, dark) and today's
  date (4.37:1 light, 3.24:1 dark) are under 4.5:1.
- **Absences vanish under forced colors.** Windows High Contrast replaces author
  backgrounds. The letters were text and survived it; the fills, the hatch, the legend's
  swatches and the own row's tint do not.

## Decision

- **The header's links, the theme control, "Sign out" and the Sort and Filter buttons have
  fixed widths**, wide enough for their longest label in either face, so the font's arrival
  changes glyphs and moves nothing. A test holds this.
- **The driver's `click` keeps waiting for fonts**, and a timeout while fonts are still
  loading says so, not that the element is missing. No assertion, budget or timeout changes.
- **The fills get stronger and the holiday tint stays.** Light: Other `#858585` becomes
  `#7a7a7a`. Dark: Vacation `#4a8cf7` becomes `#5c9cfa`, Other `#8c8c8c` becomes `#9a9a9a`.
  In a holiday's header, text is `ink`; today keeps its red outline there. The contrast test
  checks fills on the holiday tint, and the own row as it is drawn (ink at 6% over each
  stripe), not as a token nothing uses.
- **Under forced colors the fills keep their hues and hatch** (`forced-color-adjust: none`)
  and gain a 1 px outline in the system's text color. The legend's swatches, the bank holiday
  columns and their swatch do the same, and the viewer's own row is outlined again. A test
  holds this.

The new values, simulated as in 0023 (OKLab × 100):

| Pair | Light, normal | Light, weakest simulated | Dark, normal | Dark, weakest simulated |
| --- | --- | --- | --- | --- |
| Vacation and Other | 18 | 10 (tritan) | 15 | 12 (tritan) |
| Vacation and Appointment | 27 | 8 (tritan) | 30 | 7 (tritan) |
| Other and Appointment | 15 | 9 (protan, deutan) | 20 | 11 (tritan) |

## Alternatives considered

All offered on 2026-12-09 and declined:

- **Font jump: `font-display: optional`.** Nothing would ever move, but a first visit on a
  slow connection keeps the system font, and the 21 font rules would be kept by hand in
  place of the package's.
- **Font jump: leaving it**, and relying on the driver's wait.
- **Holiday columns: a softer tint** (`#fdeeba`, `#4a3505`) with the fills unchanged. Holiday
  columns become hard to tell from weekends (separation 11 to 7 in light).
- **Holiday columns: exempting them** from UI-13.
- **Forced colors: the system's text color with the letters back** in that mode alone.
- **Forced colors: leaving it**, with the type only in tooltips and accessible names.

## Consequences

- Green against gray, the weakest pair under red-green deficiency, drops from 12 to 9 in
  light mode. The pattern and the tooltip still separate an Appointment from a part-day Other
  only together with the hue; that limit, accepted in 0023, is a little tighter.
- Under forced colors the app keeps four author colors on screen. They pass 3:1 against
  the page in the mode the user's high-contrast theme selects, and the outline gives every
  fill an edge in the system's own color.
- A fixed width that is too narrow clips its label. Each width holds its longest label, and
  the Sort button's is its longest option.
