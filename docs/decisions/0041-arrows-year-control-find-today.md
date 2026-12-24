# 41. The grid's arrows, the year control in the toolbar, and "Find today"

- Status: Accepted (implementation in [change spec 0018](../specs/0018-arrows-year-control-find-today.md)),
  amended by [0042](0042-find-date-and-the-year-in-the-grid.md): the year control is not
  moved to the toolbar but replaced by "Find date" under the grid; and by
  [0043](0043-after-the-review-of-change-spec-0018.md): a click after a hold is no double
  click, and the smooth scrolls are tested; and by
  [0045](0045-the-period-follows-the-scroll.md): no edge step and no double click
- Date: 2026-12-23
- Amends: [0039](0039-a-period-around-today.md) (an edge step scrolls on, and the year
  control is in the toolbar), [0036](0036-go-to-today-keeps-the-row-and-find-me-pulses-it.md)
  ("Go to today" is "Find today", and pulses today's column)

## Context

After using the period around today (0039, 0040), the owner asked (2026-12-23) for four
changes:

- Going from one end of a 16-month period to the other takes many clicks of an arrow, or a
  long hold.
- At an end, moving the period kept the days in view where they were, so a click there
  loaded three months and showed nothing new; a click of the arrow anywhere else moves on.
- The year control sat under the grid, away from the toolbar where the view is set.
- "Go to today" moved the view without showing where today is, where "Find me" pulses the
  row it found.

## Decision

- **A double click on an arrow goes to that end of the period**, smoothly, as a page click
  scrolls. It is the second click of the double click (`detail` 2 or more) that does it, so
  the first click has already paged, or at the end stepped, and the double click never moves
  the period on its own.
- **An edge step scrolls on.** The period moves a quarter and renders with the days in view
  where they were, as 0040 made it; then the grid scrolls a page that way, as a click of the
  arrow does.
- **The year control is in the toolbar,** immediately after Filter. It does not shrink to an
  icon when the toolbar narrows: its year is the control.
- **"Go to today" is "Find today"** and pulses today's column, header and body, as "Find me"
  pulses a row: twice in one second, the hover's tint, not under reduced motion.

Why the column's pulse is not a hazard either. By 0036's reckoning: two pulses in a second,
under WCAG 2.3.1's three; and a column 28 px wide covers at most 28 by 256 px of the 341 by
256 px area that counts, about a twelfth of it, where the row was about a seventh.

## Alternatives considered

- **A double click steps the period twice at an end.** A double click would then load six
  months with no way to see the three between, and the same gesture would mean "go to the
  end" in the middle and "load more" at the end.
- **Instant jumps** for the double click and the step. A smooth scroll is what a click of
  the arrow already does, and shows which way the view went.
- **The year control before Filter, or inside it again.** Inside, it would be a filter
  again (0039); before, it would split the search box from the controls that narrow the
  rows.
- **"Find today" pulsing only the header cell.** Smaller still, but the column is what the
  eye has to find on a long team.

## Consequences

- An edge step costs a page's smooth scroll after the render, on top of the step itself.
- The toolbar is wider by the year control; UI-18's flow at 1280 px holds that it still fits
  one row.
- Decision records before this one say "Go to today"; they are history and keep the name.
