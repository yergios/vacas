# 35. The toolbar on the page, its controls as icons when narrow, and "You" on your own row

- Status: Accepted (implementation in [change spec 0014](../specs/0014-toolbar-icons-admin-scroll-you.md))
- Date: 2026-12-16
- Amends: [0022](0022-a-fixed-look.md) (the calendar's controls are no longer on a chrome
  band), [0023](0023-absence-types-by-color-part-days-by-pattern.md) (today's red also marks
  "You"), [0029](0029-light-and-dark-chosen-on-the-profile.md) and
  [0034](0034-one-search-box-find-me-and-the-person-dialog.md) (no check that a label fits in
  the fallback face), [0031](0031-one-toolbar-row-the-header-icon-and-a-shorter-footer.md)
  (below 1366 px the left controls shrink to icons before the row wraps)

## Context

The push of change spec 0013 failed in CI. In DejaVu Sans, CI's fallback face, the icons
0034 put in Sort and Filter leave too little room: "Sort: Me first, then name" runs 21 px
past its box, "Sort: Region, then name" 15 px and "Filter: 2027, 12 regions" 7 px. Here
the fallback is Noto Sans, which is narrower, so the check passed before the push. 0025
records the same thing happening once before.

The owner then asked (2026-12-16) for:

- "Find me" and "Go to today" at one width;
- the calendar's search box, Sort and Filter to become single icons when the toolbar has no
  room for them, the focused one growing back to full size;
- the admin pages' scroll bar at the window's right edge, past the page's padding;
- the calendar toolbar's row to lose the header's gray, so that it sits on the page as the
  grid does;
- a more eye-catching mark on the member's own row, chosen from a list of options.

## Decision

- **No check that a label fits in the fallback face.** The owner's call: a fallback face
  shows only until Source Sans 3 arrives, so a label cut there is cut for a moment, and the
  tooltip has it in full. The checks still hold that nothing in the header and the toolbar
  moves or changes width when the web font arrives (UI-13), and that every label but Sort's
  longest fits in the web font (0034).
- **"Find me" and "Go to today" are one width**, as wide as "Go to today" needs, fixed like
  the toolbar's buttons.
- **Below a 1366 px window, search, Sort and Filter shrink to their icons**, each a square
  as tall as a control, and the toolbar stays one row. A control takes its full 264 px back
  while it has the focus, while its panel is open, and, for the search box, while it holds
  text: a query out of sight would be a filter out of sight. The width changes at once
  rather than easing, since a panel opened from a button still growing would be placed
  where the button had been. Collapsed, Sort and Filter
  carry a dot when they are set away from their defaults ("Me first, then name", and the
  current year with no region), and each says its full label in its tooltip, as the search
  box says its name and shortcut in its own. The row still wraps, its right group whole,
  when even the icons do not fit (below about 640 px). Only the calendar's controls
  collapse: the admin pages' search boxes keep their width.
- **The admin pages scroll in one region reaching the window's right edge and the header
  and footer**, so its scroll bar is where the window's own would be. Its content stays
  where the page's padding put it.
- **The calendar's toolbar is a row on the page**, on the page's own background like the
  grid under it, not a gray band joined to the header. Its controls keep their fills and
  borders, and the row keeps its edges, aligned with the header's and the grid's.
- **The member's own row carries an ink bar down the left edge of its name cell and a
  "You" tag after the name**, its text and outline in today's red. The 4% tint and the bold
  name stay. Red now marks two things in the calendar, today and you, both "here". The tag
  is text, so a screen reader reads it with the name.

## Alternatives considered

Offered to the owner on 2026-12-16 and declined:

- **Shorter sort labels** ("Me first", "Region first", ...), which fit in both faces. They
  rename what a member knows the options by, and Filter would still be 7 px over.
- **Wider boxes, 288 px.** The toolbar no longer fits one row at 1366 px.
- **Wrapping first, then collapsing**: keeping the right group's move to a second row below
  1366 px, and collapsing only when the left group alone does not fit.
- **Only the controls losing their fill**, all six or the left three, the row keeping its
  gray. The owner meant the row.
- **For the own row:** the name cell inverted, as the admin sidebar marks its section; a
  2 px ink outline round the whole row; the row pinned to the top or bottom of the grid
  while it is scrolled out of view.

Not offered:

- **Making the browser checks use DejaVu Sans here, as CI does**, through a fontconfig file
  for the browser they start. With no fit check left in the fallback face, what remains
  (nothing moves) holds in either face.

## Consequences

- A member whose web font is slow may read a Sort or Filter label cut for a moment.
- The toolbar no longer reads as part of the header; the header's own lower border is the
  line between them.
- Focusing the search box on a window between about 640 and 870 px wide moves the toolbar's
  right group to a second row while the box is open.
- Red is no longer only today's marker in the calendar.
