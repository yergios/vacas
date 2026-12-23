# 42. "Find date", the year in the grid's corner, and each month's year on hover

- Status: Accepted (implementation in [change spec 0019](../specs/0019-find-date-and-the-year-in-the-grid.md)),
  amended by [0044](0044-after-the-review-of-change-spec-0019.md): English month names and no
  word for today in Find date, English names in the grid, and Ctrl+G without Shift
- Date: 2026-12-23
- Amends: [0041](0041-arrows-year-control-find-today.md) (the year control is not moved to
  the toolbar; it is replaced), [0039](0039-a-period-around-today.md) (the year control,
  and a year's period from 1 January, give way to Find date and the period around what is
  found)

## Context

Before 0041's move of the year control to the toolbar was built, the owner reconsidered it
(2026-12-23):

- The year control is a place to go, like "Find me" and "Find today" beside it, and belongs
  with them, not with the toolbar's controls that decide who is shown.
- Going by year alone is coarse: the owner wants to go to a month or a day as directly.
- The year in view is still worth seeing, and so is which year a month belongs to: a
  label names its year only on January and on the period's first month (UI-24).

## Decision

- **"Find date" replaces the year control**, in its place under the grid. It is a text
  field that takes a day, a month or a year, typed year first (`2027`, `2027/3`,
  `2027/3/15`, `-` or `/`), a month's name in the browser's language with or without a
  year, or today's word. A month without a year is the one in the year in view. Years run
  from 1900 to 2999, the API's bounds. A live preview says what Enter would find, or why it
  would not.
- **A find shows the period around the first day of what was asked**, as "Find today" does
  for today: a day centered and its column pulsed, a month or a year from its first day at
  the left edge, with its label or the corner's year pulsed. "Find today" is a find of
  today.
- **The year in view is in the grid's corner**, level with the month labels, above "Team".
  The corner's second row is kept for "Team", where a team selector may go later, or not.
- **Every month label names its month and year in its tooltip.**
- **Ctrl+G (⌘G on a Mac) focuses the field.** "Go to" in spreadsheets and editors. It is
  also the browser's "find next", which keeps working from the find bar itself, the page
  seeing no keys there; F3 and Enter do the same.
- **The row under the grid is where you look; the toolbar is who is shown.** The toolbar
  keeps search, Sort and Filter, and is where a team selector would go.

## Alternatives considered

- **The year control in the toolbar, after Filter** (0041). It would have put a place to
  go among the controls that narrow the rows, and kept it to years.
- **Day and month in the browser's order** (`12/12/2026` read as the user's locale writes
  it). The same text means different days in different browsers; year first is never
  ambiguous, and a text that is not year first is refused rather than guessed.
- **A native date input.** It takes only a whole day, and as a year is typed into it the
  browser reports a valid date at each digit (years 2, 20, 202), so going on its change
  would load a period per digit.
- **A month input.** Not supported by every browser the app runs in.
- **A calendar popup on the field.** A component of its own to make accessible, to show
  what the grid behind it already is.
- **One box for people and dates.** The search filters as it is typed and a find moves on
  Enter; month names are names too ("Julio", "Abril", "Mar" before "Marta"), and a typed
  date would empty the team until Enter. A command palette that lists both would avoid
  that, by making the search a finder instead of a filter: a change of 0034, not a part of
  this one.
- **Partial dates as their first day**, all found as a day. One path, but a pulse on
  1 January does not say "here is 2027"; the pulse is on what was asked.
- **Keeping a year's period from 1 January** (`periodFromYear`) beside the period around a
  day. Two rules for one field; around the first day, the end of the year before is in the
  period too.
- **Single-key shortcuts** (`/`, `d`, `t`). WCAG 2.1.4 asks for a way to turn them off or
  remap them, or for them to work only while their component has the focus: a setting of
  their own, for a later change if they are wanted.
- **Other shortcuts.** Ctrl+L, Ctrl+D and Ctrl+J are the browser's address bar, bookmark
  and downloads; Ctrl+Alt is AltGr on Windows, which types characters on many European
  layouts; Alt with a letter types characters on a Mac and opens menus elsewhere.
- **The year on every month label.** The clutter UI-24 left out.

## Consequences

- The year control and its arrows leave the calendar; `YearPicker` stays on the profile and
  People pages, where the year is the statistics' year.
- `periodFromYear` and the `"start"` place go. The performance harness measures a find of
  the year before and after in place of the year control's clicks.
- A find whose period is not the one shown renders the period once, as a year switch did.
- Ctrl+G no longer moves to the next match while the focus is on the calendar page.
- Decision records before this one say "the year control"; they are history and keep it.
