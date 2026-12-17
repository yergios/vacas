# 0016. No absences on weekends

- Status: Draft
- Date: 2026-12-17
- Requirements added or changed: ABS-13 (no absence starts or ends on a weekend), UI-4 (no
  add from an empty weekend day; the dialog refuses a weekend date). See
  [SPEC.md](../../SPEC.md).
- Decisions: [0037](../decisions/0037-no-absence-starts-or-ends-on-a-weekend.md)

## Goal

An absence cannot start, end or, for a Part of the day, fall on a Saturday or Sunday: the
grid does not offer it, the dialog refuses it, and the API rejects it.

## Non-goals

- Bank holidays: adding one on a weekend is unchanged.
- Stored absences on a weekend: left as they are (0037).
- How a weekend inside an absence is drawn (UI-2), or what totals count (ABS-10).

## Changes

### A. The API (`CreateAbsenceRequest.cs`, ABS-13)

- `Validate` adds an error when `StartDate` or `EndDate` is a Saturday or Sunday, naming the
  field. A Part of the day has one date, so it is covered. Create and update share the
  request, so both are.
- Unit tests in `CreateAbsenceRequestTests`: a weekend start, a weekend end, a Part of the
  day on a Sunday, each an error; a Thursday to Tuesday vacation, none. An integration test:
  creating one on a Saturday is a 400, and updating an absence onto a Sunday is a 400.
- Any existing test, seed or flow that writes an absence on a weekend moves to weekdays.

### B. The grid (`CalendarGrid.vue`, UI-4)

- An empty weekend day in the member's own row shows no "click to add" tooltip (a holiday's
  name still shows), no pointer, and a click on it does nothing. A weekend day inside an
  absence still opens it.
- A flow: hovering an empty weekend day in your row shows no add tooltip and no pointer, and
  a click opens no dialog.

### C. The dialog (`AddAbsenceModal.vue`, `lib/dates.ts`, UI-4)

- The default button is disabled while the start or end date, or the Part of the day's day,
  is a Saturday or Sunday, and its tooltip says "An absence can't start or end on a
  weekend."
- A new absence's default day, today when opened from the toolbar, moves to the next
  weekday when it is a weekend. No flow holds this: it turns on today's date, which the
  browser checks do not set.
- The day list's "Add another for this day" is left as it is: the list shows only for a day
  holding several parts of a day, which no longer fall on a weekend, and for one saved
  before this rule the form's refusal says why.
- `isWeekend(iso)` in `lib/dates.ts`, for the dialog. The grid already holds each day's.
- A flow: a Saturday start, then a Sunday end, then a Part of the day on a Saturday each
  disable "Add absence" with that tooltip; weekdays enable it.

### D. Documentation

- `SPEC.md`: ABS-13, UI-4.
- `docs/user-guide.md`, `CHANGELOG.md`, and the API's own description of the request if it
  lists the rules.

## Order of work

1. This spec and 0037, with `SPEC.md`'s pending list naming 0016.
2. A: its tests seen to fail, then the rule.
3. B: its flow seen to fail, then the change.
4. C: its flow seen to fail, then the change.
5. D. This commit also marks this spec Done.

## Done when

- `scripts/check.sh` passes, and CI on the pushed commits.
- Each new test was seen to fail before its change.
- `/code-review` has run on the result and what it found is fixed or answered.

## Open questions

None. The owner chose the grid, the dialogs and the API (2026-12-17). That an absence may
still span a weekend, that the rule has no exception for an existing absence's dates, and
the default day are recorded in 0037 for the owner to overrule.
