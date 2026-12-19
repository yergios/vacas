# 23. Absence types by color, part of a day by pattern

- Status: Accepted, amended by [0025](0025-look-adjustments-after-review.md): two fill values
  in each mode, and fills keep their hues under forced colors; and by
  [0033](0033-part-of-the-day-replaces-appointment.md): Appointment is "Part of the day", the
  only part-day type, and Other is whole days only; and by
  [0035](0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md): today's red also marks "You";
  and by [0038](0038-indigo-and-teal-calendar-palette.md): indigo, teal and slate
- Date: 2026-12-08
- Change spec: [0008](../specs/0008-a-fixed-look-and-absences-by-color.md)

## Context

Every absence was painted in one color and told apart by a letter, V, A or O, with a legend
of letters under the calendar. The owner wants the letters gone and a color per type
(2026-12-08).

Hue alone is a weak channel: about one man in twelve does not see red against green as
others do. And the data holds a second distinction the letters never showed: a Vacation is
always whole days, an Appointment is always part of one day, and an Other is either
(`CreateAbsenceRequest`).

## Decision

- **Hue says the type.** Vacation is blue, Other is a neutral gray, Appointment is green.
  Blue and graphite were Aqua's own two appearance colors.
- **Pattern says how much of the day.** A run covered by a whole-day absence is a solid
  fill; a run holding only time-based absences is hatched. Three hues give four looks.
- **Other is the quietest of the three, and never red.** It is where illness is recorded
  ([0007](0007-no-special-category-data.md)), so it must not be the one that draws the eye
  or reads as an alarm.
- **A day holding several time-based absences takes the first one's type**, as it took the
  first one's letter. The tooltip lists them all.
- **The type stays in words** in each cell's accessible name and tooltip, in "Who's off
  today" and in the legend, which now shows swatches.

The values were chosen on 2026-12-08 against a simulation of protanopia, deuteranopia and
tritanopia (Machado et al. 2009, full severity; distances in OKLab × 100):

| Pair | Light, normal | Light, weakest simulated | Dark, normal | Dark, weakest simulated |
| --- | --- | --- | --- | --- |
| Vacation and Other | 19 | 11 (tritan) | 17 | 11 (tritan) |
| Vacation and Appointment | 27 | 8 (tritan) | 33 | 10 (tritan) |
| Other and Appointment | 17 | 12 (protan, deutan) | 21 | 14 (tritan) |

## Alternatives considered

- **Keeping the letters** on the new colors. Declined by the owner.
- **Color alone.** Leaves a part-day Other looking like a day off, and gives someone who
  cannot tell two of the hues apart nothing else to go by.
- **Splitting a cell** between the types stacked on it. A day column is 28 px wide; two
  halves of it read as noise.
- **Violet for Appointment.** It sits beside blue for the common red-green deficiencies.
- **A warm color for Vacation or Appointment.** It would meet the bank holidays' amber.
- **A second hatch direction** to tell a part-day Other from an Appointment without hue. It
  is one more thing for the legend to explain, for the rarest of the four looks.

## Consequences

- Color now carries meaning nothing else in the cell repeats. Green against gray stays the
  weakest pair under red-green deficiency (12, where 2 is a just-noticeable difference): an
  Appointment and a part-day Other are both hatched, and only the tooltip and the accessible
  name settle it. That limit is accepted.
- A fill carries no text, so it needs 3:1 against what it sits on, not 4.5:1 under a label,
  in both modes (UI-13).
- Hatching is a repeating gradient. Time-based absences are single days, so few elements
  carry one; the performance budget is what confirms it.
