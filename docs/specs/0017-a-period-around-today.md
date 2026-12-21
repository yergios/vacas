# 0017. The calendar shows a period around today, not a calendar year

- Status: Done
- Amended after its review (2026-12-21): a run cut by the period's edge says in its
  accessible name and tooltip that the absence continues before or after the period shown,
  and does not fade under forced colors; UI-13's 3:1 exempts its faded end
  ([0040](../decisions/0040-after-the-review-of-change-spec-0017.md)). Each end's arrow is one
  button that changes what it does, so the focus stays on it as the end is reached and as
  the period steps. A change of period renders once, its month window worked out for where
  the view goes before the render, and stores only the quarters that changed. The cut flags
  skip a weekend at the period's start and spare an absence starting on its first day. Tests
  now hold what the review broke unnoticed: an absence held by two quarters drawn once, a
  save or delete patching every quarter, a recurring holiday kept in both years, the
  revalidation keeping identity (UI-7), the stale-load guard, an edge step reading only the
  quarter it adds, the year control's center, and the month either side of the view.
- Date: 2026-12-20
- Requirements added or changed: UI-1 (columns rendered only in view), UI-2 (clamped to the
  period, faded where cut), UI-17 (keeps the period), UI-21 (today's period, the position
  kept across any change of period), UI-22 (the period), UI-23 (moving it at its edges),
  UI-24 (months name their year), UI-25 (the year control). See [SPEC.md](../../SPEC.md).
- Decisions: [0039](../decisions/0039-a-period-around-today.md)

## Goal

The calendar opens on a period around today, from three months before today's month to
twelve months after it, so an absence that crosses a month or a year is drawn whole. At
either end of the period a button moves it by a quarter. The year is no longer a filter but
a control that moves the period to a year. Only the days in view are rendered, so the
period's length costs the DOM nothing.

This is stage one. Moving the period on its own as the grid nears an edge is stage two,
left for a later spec (0039).

## Non-goals

- Moving the period automatically while scrolling (stage two).
- Per-year totals: ABS-10, the People page, the profile and the stats stay per year.
- The API. Every request stays within `ReadRange.MaxDays`.
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. The period as logic (`lib/period.ts`, UI-22, UI-23, UI-25)

- `periodAround(today)`: the 1st of the month three months before today's month to the last
  day of the twelfth month after it. About 16 months.
- `periodFromYear(year)`: the same length, starting on 1 January of `year`.
- `shiftPeriod(period, quarters)`: the same length, moved by three months per quarter.
- `quartersOf(period)` and `requestRanges(quarters)`: the calendar quarters a period
  touches, and the fewest contiguous ranges of at most `ReadRange.MaxDays` days that cover
  the ones missing from the cache.
- Vitest tests tagged with the IDs: the period for a today in January, in December and on
  29 February; a shift either way keeps the length; the ranges never exceed 366 days.

### B. Only the days in view (`CalendarGrid.vue`, UI-1)

- The header's day cells, its month labels and the body's day columns render only the
  months in view, with one month either side. They change when a month boundary crosses
  the edge of the view, never per scroll event.
- The pointer, today's outline and the segments keep working from `dayX`, as now. Segments
  stay one element per run for the whole period: a run is cheap, a day cell is not.
- Each rendered day header carries `aria-colindex`; `aria-colcount` stays the whole
  period's count.
- Done on the current year first, so this step is measured on its own.
- `tools/perf/harness.mjs` gains a horizontal sweep across several months, held to the
  `scroll` baseline. The baseline is not refreshed in this change.
- A flow: scrolled across several months, the rendered day headers cover the view and
  carry the right column indexes, and their count does not grow with the distance scrolled.

### C. The grid on the period (`HomeView.vue`, `CalendarGrid.vue`, UI-2, UI-22, UI-24)

- `HomeView` holds a period instead of a year. The grid builds its days from it.
- Loading: the quarters the period touches are read from the cache per quarter, painted,
  and revalidated with the ranges from A. Absences arriving in several quarters are merged
  by id. The cache key version goes up (`.v4`) and the older keys are swept (UI-8). Only the
  displayed period's quarters stay cached.
- A save or delete outside the period changes nothing on screen, as a save outside the year
  does now.
- Absences are clamped to the period. A run cut by the period's edge fades out toward it.
- Month labels name the year on each January and on the period's first month.
- `tools/perf/harness.mjs` answers the synthetic absences for whatever range the page asks.
- Flows: on load the grid spans today's period; an absence crossing 31 December is one
  segment; one crossing the period's edge carries the fade on that side only; January's
  label names its year.

### D. The edge buttons (`CalendarGrid.vue`, UI-23)

- Scrolled to an end of the period, a button at that end moves the period a quarter that
  way, keeping its length. The days in view stay at the same place on screen, and the
  vertical position is kept (UI-21).
- The harness drives it as an interaction held to the DOM budget only, like the year switch.
- A flow: at the right end, the button moves the period three months later and the last day
  that was in view is still at the same x; the same at the left end.

### E. The year control (`HomeView.vue`, `YearPicker.vue`, UI-17, UI-21, UI-25)

- The year leaves the Filter panel, which then holds the regions only. Its button names
  regions only.
- The year control stands beside "Go to today" and "Find me". It shows the year of the day
  at the center of the day area in view, updating as the grid scrolls. Its previous and next
  move the period to `periodFromYear` of the year before or after the one shown, with
  1 January at the left edge of the day area. It keeps `year-previous` and `year-next` as
  its `data-perf` attributes.
- "Go to today" restores today's period with today's column in view. "Find me" keeps the
  period.
- The UI-21 flow moves to the year control and the edge buttons; the region filter flow no
  longer expects the year in the Filter button.

### F. Documentation

- `SPEC.md`: UI-1, UI-2, UI-17, UI-21 amended; UI-22 to UI-25 added; the pending list
  emptied.
- `docs/architecture.md` (the period, columns windowed), `docs/user-guide.md`,
  `CHANGELOG.md`, `tools/perf/README.md`.

## Order of work

1. This spec and 0039, with `SPEC.md`'s pending list naming 0017.
2. A: its tests seen to fail, then the logic.
3. B: its flow seen to fail, then the change, then a `perf` run against the baseline.
4. C: its flows seen to fail, then the change.
5. D: its flow seen to fail, then the change.
6. E: its flows seen to fail, then the change.
7. F, after a last `perf` run. This commit also marks this spec Done.

## Done when

- `scripts/check.sh` passes, and CI on the pushed commits.
- Each new test and flow was seen to fail before its change.
- The `perf` skill reports no interaction over its budget at 1000 people, the horizontal
  sweep and the edge step included.
- A full independent review has run on the result, and what it found is fixed or answered.

## Open questions

None. The owner settled them on 2026-12-20: three months back and twelve forward, reduced
if performance asks for it; the period opens on today's on every visit; the edge moves it a
quarter and keeps its length; a picked year starts on 1 January at the left; the year
control shows the year at the center of the view; "Filter: 2025" goes; days are windowed
rather than the DOM budget raised; a cut run fades.
