# 0018. The grid's arrows, the year control in the toolbar, and "Find today"

- Status: Done
- Amended before step C was built (2026-12-23): step C is withdrawn. The year control
  stays under the grid until [0019](0019-find-date-and-the-year-in-the-grid.md) replaces it
  with "Find date" ([0042](../decisions/0042-find-date-and-the-year-in-the-grid.md)), and
  UI-25 is not amended here.
- Amended after its review (2026-12-23): a pulse plays only on a press. Any change of period
  but Find today's ends today's pulse and drops one waiting on a load, and Find me's ends
  when its row goes, so neither plays again, unasked, once today or the row is back. A click
  right after a hold pages as a single click does, never as the second of a double click
  ([0043](../decisions/0043-after-the-review-of-change-spec-0018.md)). Tests now hold what
  the review broke unnoticed: a click from the keyboard in the middle of the period paging,
  the pulses' repeat count, another change of period dropping a Find today that waits on a
  load, the double click's and the edge step's scrolls being smooth, and a double click at
  the left end.
- Date: 2026-12-23
- Requirements added or changed: UI-17 (beside "Find today"), UI-21 ("Find today", and its
  pulse), UI-23 (an edge step scrolls on, as a click of the arrow does), UI-26 (the grid's
  arrows: a page, a hold, and a double click to the end). See [SPEC.md](../../SPEC.md).
- Decisions: [0041](../decisions/0041-arrows-year-control-find-today.md)

## Goal

A double click on either of the grid's arrows goes to that end of the period. Moving the
period at an end loads the next three months and scrolls on into them, as a click of the
arrow would. "Go to today" becomes "Find today", and pulses today's column as "Find me"
pulses the member's row.

## Non-goals

- Moving the period automatically while scrolling (stage two of 0039).
- The period's length, its cache, or how a period change renders (0039, 0040).
- What "Find me" does, beyond the name of the button it sits beside.
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. A double click goes to the end (`CalendarGrid.vue`, UI-26)

- The second click of a double click on either arrow (a click whose `detail` is 2 or more)
  scrolls the grid to that side's end of the period, smoothly, as a page click does. It
  never moves the period: at the end, the first click steps (B) and the second goes on to
  the new end.
- A click from the keyboard (`detail` 0) and a single click are unchanged: a page that way,
  or at the end a step of the period. The click that ends a hold still does nothing.
- UI-26 states what the arrows already do (a click pages, holding scrolls on) with the
  double click, so the three are held by one requirement.
- A flow: a double click on the right arrow, from the middle of the period, ends with the
  grid scrolled to its right end and the period unchanged; the same to the left.

### B. An edge step scrolls on (`CalendarGrid.vue`, UI-23)

- At an end, the button moves the period a quarter that way, keeping its length, as now.
  Once the new period has rendered, with the days in view where they were, the grid scrolls
  a page that way, smoothly, as a click of the arrow does. The vertical position is kept.
- The page is the arrow's own (`scrollByPage`), so the two never drift apart.
- The UI-23 flow changes first and is seen to fail: after a step to the right, the days in
  view are about a page later than before the step, and the step read only the quarter it
  added; the same to the left. The focus flow is unchanged.

### C. The year control in the toolbar (`HomeView.vue`, UI-25, UI-18): withdrawn

Withdrawn before it was built; see the amendment above. Kept as it was written:

- The year control leaves the row under the grid for the toolbar, immediately after Filter.
  It does not shrink to an icon below 1366 px; the toolbar keeps to one row where it did
  (UI-18), which its existing flow at 1280 px holds.
- Its behaviour, its `data-perf` attributes and its fixed-width year are unchanged.
- The UI-25 flow finds it in the toolbar, and the UI-18 flow still holds one row.

### D. "Find today" (`HomeView.vue`, `CalendarGrid.vue`, UI-21, UI-17)

- "Go to today" is renamed "Find today", everywhere it is named: the button, `SPEC.md`,
  the user guide, the changelog's unreleased entries, comments, and the flows. Decision
  records keep the name they were written with.
- It does what "Go to today" did: the period around today, today's column in view, the
  vertical position kept. Once today's column is in view, and after the period has loaded
  if it had to, it pulses today's column, header and body, twice in one second with the
  hover's tint, as "Find me" pulses a row (0036). Under reduced motion it is not started.
  Once it has run it is removed. Each press restarts it.
- "Find me" and "Find today" stay one width.
- The UI-21 flow changes first and is seen to fail: it presses "Find today" by its name,
  reads the pulse's opacity keyframes peaking twice and at most three a second, and under
  reduced motion reads none; from another period, the pulse runs once the period has loaded.

### E. Documentation

- `SPEC.md`: UI-17, UI-21 and UI-23 amended; UI-26 added.
- `docs/user-guide.md`, `CHANGELOG.md` (Unreleased), `tools/perf/README.md` if it names the
  year control's place.

## Order of work

1. This spec and 0041, with `SPEC.md`'s pending list naming 0018.
2. A: its flow seen to fail, then the change.
3. B: its flow changed and seen to fail, then the change.
4. C: withdrawn.
5. D: its flow changed and seen to fail, then the change.
6. E. This commit also marks this spec Done.

## Done when

- `scripts/check.sh` passes, and CI on the pushed commits.
- Each new or changed flow was seen to fail before its change.
- The `perf` skill reports no interaction over its budget at 1000 people, the edge step
  included.
- A full independent review has run on the result, and what it found is fixed or answered.

## Open questions

None. The owner asked for all four on 2026-12-23. Two readings are this spec's, for the
owner to overturn before the build: "beside the filter input" is read as immediately after
the Filter button; and a double click at the period's end steps once and then goes to the
new end, rather than stepping twice.
