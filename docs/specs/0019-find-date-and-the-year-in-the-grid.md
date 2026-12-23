# 0019. "Find date", the year in the grid's corner, and each month's year on hover

- Status: Done
- Amended after its review (2026-12-24): months, their tooltips, weekdays and Find date's
  preview are in the app's English, not the browser's language, and Find date takes English
  month names (full, three letters or "Sept") and no word for today; its placeholder names
  the forms left. Enter or Escape while an input method composes does nothing; a refusal's
  reason is the field's description and is announced on Enter. Ctrl+G and Ctrl+K leave a
  press with Shift to the browser ([0044](../decisions/0044-after-the-review-of-change-spec-0019.md)).
  Tests now hold what the review broke unnoticed: a pulse ended and one waiting dropped by
  an edge step, the year of each find, a bare month after the view has moved to another
  year, the Alt guard, the selection on a focus that is no click, the month's and the year's
  pulses restarted and removed once run, and a find in the period shown starting no read.
- Date: 2026-12-23
- Requirements added or changed: UI-21 (a change of period by Find date), UI-24 (a month's
  label names its year in its tooltip), UI-25 (Find date replaces the year control), UI-27
  (what a find goes to and pulses), UI-28 (the year in view in the grid's corner). See
  [SPEC.md](../../SPEC.md).
- Decisions: [0042](../decisions/0042-find-date-and-the-year-in-the-grid.md)
- Withdraws: step C of [0018](0018-arrows-year-control-find-today.md) (the year control in
  the toolbar)

## Goal

The year control under the grid becomes "Find date": a field beside "Find me" and "Find
today" that takes a day, a month or a year, typed year first, and goes there. The year in
view moves into the grid, in its corner above the names, level with the month labels. Each
month's label names its year on hover. The row under the grid is where you look, the toolbar
who is shown (0042).

## Non-goals

- A team selector, or anything else in the corner's second row, which stays "Team". A
  selector is planned beside Filter in the toolbar, with the toolbar wrapping to two rows
  when narrow, in a change spec of its own.
- Wider day columns, or any other change to the grid's density.
- One box for people and dates, or a command palette.
- A calendar popup on the field, and single-key shortcuts.
- Any form of date but those in C: no day and month order other than year first, no day
  with a month name ("15 March 2027"), no relative words other than today, no day names.
- `YearPicker` on the profile and People pages, which stays as it is.
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. The year in the grid's corner (`CalendarGrid.vue`, UI-28)

- The corner cell above the names is split into the grid's two header bands. Level with the
  month labels it shows the year in view: the year of the day at the center of the day
  area, following the scroll, as the year control did. Level with the day header it keeps
  "Team" and the column's resize grip.
- The corner's column header keeps "Team" as its accessible name. The year is not part of
  it: it is named as the year in view on its own.
- Its year is a fixed width of tabular digits, so its change while scrolling moves nothing.
- The UI-25 flow's helper that reads the year control's year (`yearsShown`) reads the
  corner's instead, and a UI-28 flow holds that it follows the scroll across a 1 January.

### B. Each month's year on hover (`CalendarGrid.vue`, UI-24)

- Every month label carries a tooltip naming its month and year in the browser's language,
  as the labels are formatted ("March 2027"), whether or not the label itself names the
  year. What the labels show is unchanged.
- The UI-24 flow reads each rendered label's tooltip as its month and year.

### C. Find date (`lib/findDate.ts`, a new field component, `HomeView.vue`, UI-25)

- **The forms it takes**, ignoring surrounding white space and case:
  - `yyyy`, `yyyy/M` and `yyyy/M/d`, the year four digits, month and day one or two, each
    separator `/` or `-`. No other order is read: `12/12/2026` is refused, never guessed.
  - A month's name, long or short as `Intl.DateTimeFormat` gives them in the browser's
    language (`month: "long"` and `"short"`, those the labels use), alone, followed by a
    year, or after one: `march`, `Mar 2027`, `2027 march`. Names are compared as the search
    compares names (`normalizeForSearch`: no case, no diacritics), and a trailing period is
    ignored, as some languages write short months ("sept.").
  - Today's word, as `Intl.RelativeTimeFormat` with `numeric: "auto"` gives it in the
    browser's language for a day of 0 ("today").
  - A month without a year is the month in the year in view (A).
  - The year must be from 1900 to 2999, the API's `RequestYear` bounds, so no find loads a
    period the API would refuse. The day must exist in its month.
- **The parser** is a function of the text, the browser's language and the year in view, in
  `lib/findDate.ts`, unit tested on every form above and the refusals, tagged UI-25. It
  answers what was asked (a day, a month or a year, and which) or why the text is refused:
  not a date, no such day, a year out of range.
- **The field** replaces `YearPicker` in the row under the grid, before "Find me":
  - A text input (`type="text"`, so no browser clear button) with `.field` and the search
    box's hover, a calendar icon where the search box has its magnifier, and the accessible
    name "Find date".
  - Its placeholder shows the forms: `yyyy/mm/dd, month or today`.
  - A fixed width that holds the placeholder and the hint in Source Sans 3 and in DejaVu
    Sans, so the web font's arrival moves nothing in the row (0035).
  - While it is empty it shows its shortcut, as the search box does (D). While it holds
    text it shows a live preview, muted, at its right: what Enter would find, in the
    browser's language ("→ 15 March 2027", "→ March 2027", "→ 2027"), or why it would not
    ("not a date", "no such day", "1900 to 2999"), and the `↵` hint when there is something
    to find.
  - Its tooltip names it, its shortcut and the forms it takes, which the tooltip also gives
    it as its description.
  - Enter finds (UI-27). With a refused text, Enter marks the field invalid
    (`aria-invalid`, the danger border) and moves nothing; editing it clears the mark. An
    empty Enter does nothing. `enterkeyhint="go"`.
  - After a find the text stays; focusing the field selects it. Escape clears it.
  - `data-perf="find-date"`.
- The UI-25 flow changes first and is seen to fail: it types each form and presses Enter,
  reading the period and the place it goes to (UI-27); it reads the preview of a day, a
  month, a bare month (with the year in view) and a refusal; it reads that a refused text
  moves nothing and marks the field invalid; and that `12/12/2026` is refused.

### D. Its shortcut (`HomeView.vue` or the field, UI-25)

- Ctrl+G (⌘G on a Mac) focuses the field and selects its text, from anywhere on the page,
  except while a dialog is open, under the same guards as Ctrl+K: lower or upper case, Alt
  not held, the browser's own default prevented, and any open toolbar panel closed first.
- Ctrl+G is the browser's "find next" for a page's find bar. Pressed inside the find bar it
  still is: the page sees no keys there. Only a press with the focus on the page is taken.
- The UI-25 flow presses it from the grid, reads the field focused with its text selected,
  and reads that with a dialog open it does nothing.

### E. What a find goes to and pulses (`HomeView.vue`, `CalendarGrid.vue`, `lib/period.ts`, UI-27, UI-21)

- A find shows the period around the first day of what was asked, as "Find today" shows
  the period around today (`periodAround`), keeping the grid's vertical position (UI-21).
  A find whose period is the one shown only scrolls.
- **A day**: its column centered in the view, as today's is by "Find today", and its column
  pulsed, header and body, as today's is.
- **A month**: its 1st at the left edge of the day area, and its label pulsed.
- **A year**: its 1 January at the left edge of the day area, and the corner's year (A)
  pulsed.
- **Today's word** is the day today, which is what "Find today" does: "Find today" becomes
  a find of today, one path for both.
- Every pulse is "Find today"'s: twice in one second with the hover's tint, after the period
  has loaded if it had to, not under reduced motion, removed once it has run, and started
  again by each find (0036, 0041).
- `periodFromYear` and the `"start"` place go; the place for a month or a year is a day at
  the left edge.
- A UI-27 flow is written first and seen to fail: from another period, a day, a month and a
  year each end with the period around their first day, the day centered or the 1st at the
  left edge, the pulse on the column, the label or the corner's year, and the vertical
  position kept; from today's period, a find of a day in it does not change the period.
- Every flow that drives `year-previous` or `year-next` drives the field instead; the
  "[UI-21] [UI-25] a year's read answered after Find today" flow types a year.

### F. The performance harness (`tools/perf/harness.mjs`)

- `year-switch-prev` and `year-switch-next` become `find-date-prev-year` and
  `find-date-next-year`: the field takes the year before the one in view, then the year
  after it, and the Enter is measured as the year switch's click was (30 frames to settle),
  under the budget the year switch had. The baseline's entries are renamed with them,
  keeping their values until the `perf` skill measures them again.
- `tools/perf/README.md` names the new hook (`find-date`) in place of `year-previous` and
  `year-next`.

### G. Documentation

- `SPEC.md`: UI-21, UI-24 and UI-25 amended; UI-27 and UI-28 added; the pending list names
  0019 after 0018.
- `docs/user-guide.md`: the year in the corner, the month tooltip, Find date and its
  shortcut, in place of the year control.
- `CHANGELOG.md` (Unreleased).

## Order of work

1. This spec and 0042, with `SPEC.md`'s pending list naming 0019 after 0018, and step C of
   0018 marked withdrawn.
2. 0018's remaining step E and its review, so this one starts from 0018 Done.
3. A: its flow changed and seen to fail, then the change.
4. B: its flow changed and seen to fail, then the change.
5. C and D: the parser's tests first and seen to fail, then the parser; the UI-25 flow
   changed and seen to fail, then the field and its shortcut.
6. E: the UI-27 flow seen to fail, then the change, with the flows that drove the year
   control moved to the field.
7. F.
8. G. This commit also marks this spec Done.

## Done when

- `scripts/check.sh` passes, and CI on the pushed commits.
- Each new or changed flow, and the parser's tests, were seen to fail before their change.
- The `perf` skill reports no interaction over its budget at 1000 people, the finds
  included.
- A full independent review has run on the result, and what it found is fixed or answered.

## Open questions

None. The owner confirmed Ctrl+G (⌘G on a Mac) as the shortcut on 2026-12-23, before the
build. Why it and not another is in 0042.
