# 36. "Go to today" keeps your place, and "Find me" pulses your row

- Status: Accepted (implementation in [change spec 0015](../specs/0015-go-to-today-keeps-the-row-find-me-pulses.md)),
  amended by [0041](0041-arrows-year-control-find-today.md): "Go to today" is "Find today",
  and pulses today's column
- Date: 2026-12-17
- Amends: [0034](0034-one-search-box-find-me-and-the-person-dialog.md) ("Find me" also
  marks the row it brings into view)

## Context

The owner reported (2026-12-17) that "Go to today" does not keep the grid's vertical
position. It does within the current year. From another year it changes the year, the year
loads with the skeleton in the grid, and the skeleton, one screen of rows tall, clamps the
scroll to the top; once the rows are back the grid shows the top of the team. A year
changed in the Filter panel loses the place the same way.

The owner also asked for "Find me" to flash the hover highlight twice on the member's row,
and whether that is an accessibility hazard.

## Decision

- **The grid keeps its vertical position across a year's load**, whatever changed the year,
  and puts it back once the rows are there. A "Find me" pressed during the load still wins:
  it asks for a row of its own.
- **"Find me" pulses the row twice**, with the hover's own tint, in one second, fading in
  and out, once the row is in view. Pressed again, it pulses again.
- **Not under reduced motion.** There the row is brought into view and not pulsed; its bar
  and "You" tag ([0035](0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md)) still
  mark it.

Why it is not a hazard. WCAG 2.3.1 allows at most three flashes in any one second, and
counts a change as a general flash only when it is strong enough and large enough:

- **How many.** Two pulses in a second, under the three it allows.
- **How strong.** In dark mode the row changes by about 2% relative luminance, under the
  10% that counts. In light mode it does count: the own row, already tinted, goes from
  about 0.92 to 0.78, across WCAG's 0.80 and by about 14%.
- **How large.** A flash counts only over a quarter of any 10° of the visual field, about
  341 by 256 px at the distance WCAG assumes. The row is 36 px tall, about a seventh of
  that, so even the light mode's pulse is not a general flash. Neither mode's red is
  involved: the tint is the ink's gray.

Reduced motion is honored as well, because a moving highlight is what a member who asks for
less motion asked not to see; WCAG 2.3.3 (AAA) asks that of animation started by an
interaction.

## Alternatives considered

- **Restoring the position only for "Go to today".** A year changed in the Filter panel
  would still lose it, by the same cause.
- **One steady highlight under reduced motion**, shown and then removed. Shown and removed
  at once is itself a flash; faded, it is the animation reduced motion asks to avoid.
- **Three pulses.** At the limit, where two already say it.

## Consequences

- Changing the year from the Filter panel keeps the rows where they were, where before it
  went back to the top.
- While the row pulses, it is as dark as it is when hovered, which the hover already is.
