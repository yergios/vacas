# 34. One search box everywhere, "Find me", and the person form in a dialog

- Status: Accepted (implementation in [change spec 0013](../specs/0013-search-find-me-person-dialog.md)),
  amended by [0035](0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md) (no check that a label fits in the fallback face)
  and [0036](0036-go-to-today-keeps-the-row-and-find-me-pulses-it.md) ("Find me" pulses the row)
- Date: 2026-12-15
- Amends: [0029](0029-light-and-dark-chosen-on-the-profile.md) (Sort's longest label is cut in
  the web font too)

## Context

The calendar's search box shows a magnifier, answers the pointer and is reached with Ctrl+K
(⌘K on a Mac). The People and Audit log pages have plain text fields that do none of that.
On the People page the add and edit form sits beside the table, and the table's vertical
scroll bar is drawn over it. A member looking for their own row in a large team has to
scroll for it, or type their own name.

The owner asked (2026-12-15) for the three search boxes to match, for the person form to
be a dialog, for a "Find me" button, for icons in Sort and Filter, and for Ctrl+A and Ctrl+B
to add an absence and a bank holiday, with the shortcut in each button's tooltip.

## Decision

- **One search box component**, used by the calendar, the People page and the Audit log:
  the magnifier, the hover, the Ctrl+K hint while it is empty, Escape to clear, and Ctrl+K
  from anywhere on the page, except while a dialog is open. Each page keeps its own width
  and its own search rules (PPL-7, AUD-4).
- **"Find me"**, beside "Go to today", clears the search box and the region filter, keeps
  the sort and the year, and scrolls the grid so the member's own row is in view. It
  leaves the horizontal position alone: that is "Go to today"'s job. Without a profile it
  is disabled and says why, like the Add buttons.
- **Adding and editing a person is a dialog**, opened by "+ Add person" in the table's
  toolbar row and by a row's Edit. The table takes the page's whole width.
- **No Ctrl+A or Ctrl+B.** The Add buttons get no shortcut and no shortcut tooltip.
- **Icons in Sort and Filter**, before the label: up and down arrows, and a funnel. The icon
  takes 24 px of the 264 px, and Sort's longest label, "Sort: Off today first, then name",
  is then 5 px too long in the web font. It is cut there as it already was in the fallback
  face, and its tooltip gives it in full (owner, 2026-12-15). Every other label still fits.

## Alternatives considered

- **Ctrl+A and Ctrl+B, skipped while typing in a field.** Ctrl+A is select-all in every
  browser and Ctrl+B is bold, or the bookmarks, depending on the browser. Taking them over
  outside fields would leave select-all working in one place and not another. Declined by
  the owner: no shortcuts for the Add buttons.
- **Ctrl+A and Ctrl+B everywhere.** Breaks select-all in the search box. Declined.
- **"Find me" disabled while a search or a filter hides the row.** The member would have to
  find and undo what hides it before the button worked. Declined by the owner.
- **Only adding a person in a dialog, editing still beside the table.** The scroll bar would
  still cover the form while editing, and one form would be in two places. Declined by the
  owner.
- **Dropping "Sort: " from Sort's label**, since the icon says what the button is. Every
  label would fit, but the words would no longer say what the button is to someone who
  does not read the icon. Declined by the owner.
- **Widening search, Sort and Filter** to about 272 px. It amends 0029 and 0031's width
  budget for a 5 px shortfall. Declined by the owner.
- **A smaller icon and gap.** It fits by about a pixel, so the next label change breaks it.
  Declined by the owner.

## Consequences

- The People page no longer lays out side by side, so 0027's note on wrapping no longer
  applies to it.
- The People page's form is out of the page until a dialog opens, so a check that waited
  for it as the page's sign of having loaded waits for the region filter instead.
- "Find me" writes the cleared region filter to the browser cache, like any change to it.
