# 38. Indigo and teal for the calendar's colors

- Status: Accepted
- Date: 2026-12-19
- Amends: [0023](0023-absence-types-by-color-part-days-by-pattern.md) (the values of the
  calendar's five colors and their color vision distances)

## Context

The calendar's colors, chosen in 0023 and adjusted in 0025, read as dated to the owner:
a system blue, a flat gray, a forest green and a mustard holiday. The owner asked
(2026-12-19) for a more modern palette that keeps the contrast the grid has today, and chose
from five candidates drawn side by side on a copy of the grid.

## Decision

The calendar's five colors become, light then dark:

| Token | Light | Dark |
| --- | --- | --- |
| `absence-vacation` | `#4f5ee8` indigo | `#97a1fd` |
| `absence-part-of-day` | `#0b6b63` teal | `#3ddcc8` |
| `absence-other` | `#7a8699` slate | `#838c9c` |
| `holiday` | `#fdeab0` butter | `#3f330f` |
| `today` | `#be123c` rose | `#fb7185` |

Everything else in 0023 holds: hue says the type and the hatch says part of a day; Other is
the quietest and never red; warm hues are kept for the bank holiday. Indigo stays on the
blue side of violet, and teal on the green side of cyan, so the types keep the roles 0023
gave blue and green. The surfaces, the text colors and the own row's 4% tint are unchanged.

Every pair UI-13 holds passes in both modes. The tightest fill is Other under the own row's
tint on a bank holiday, 3.02:1 in light; the tightest in dark is 3.47:1, where it was 3.03:1.
Today's rose on a bank holiday rises from 4.37:1 to 5.26:1 in light and from 3.24:1 to
4.61:1 in dark.

Distances in OKLab × 100, against a simulation of protanopia, deuteranopia and tritanopia
(Machado et al. 2009, full severity), as 0023 measured them. The previous palette, measured
by the same script, is in brackets; the script's figures for it differ from 0023's table by a
point or two, so the brackets are what to compare with:

| Pair | Light, normal | Light, weakest simulated | Dark, normal | Dark, weakest simulated |
| --- | --- | --- | --- | --- |
| Vacation and Other | 19 (18) | 10 tritan (10) | 15 (15) | 11 tritan (12) |
| Vacation and Part of the day | 23 (27) | 9 tritan (8) | 21 (30) | 12 tritan (7) |
| Other and Part of the day | 16 (15) | 12 protan (9) | 21 (20) | 17 deutan (11) |

The weakest pair overall rises from 7 to 9.

## Alternatives considered

- **Keeping the current palette.** It passes, but the owner found it dated.
- **Nordic** (steel blue, sage, stone, sand): the calmest and most muted, further from the
  modern look asked for than this one.
- **Ocean and lime** (ocean blue, lime green, zinc, lemon): the brightest, but Vacation and
  Part of the day fall to 7 under tritanopia in light.
- **Cobalt and jade** (cobalt, jade, blue graphite, apricot): close to this one, with an
  apricot holiday; not the owner's pick.
- **A first indigo and teal** with a mid teal (`#0e8a80`): Part of the day and Other were 2
  apart under deuteranopia, the same lightness in another hue. The teal was darkened until
  the two differ in lightness as well.

## Consequences

- A fill's color is less easily named ("blue", "green") than before; the legend, the
  tooltips and the accessible names are what say the type, as before.
- Light mode's tightest fill drops from 3.12:1 to 3.02:1, so a later change to the own row's
  tint or to the bank holiday's light value has less room than before.
