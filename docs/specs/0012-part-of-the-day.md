# 0012. "Part of the day" replaces Appointment, and Other is whole days only

- Status: Done
- Date: 2026-12-15
- Requirements added or changed: ABS-1 (the types), ABS-2 (only Part of the day is
  time-based). See [SPEC.md](../../SPEC.md).
- Decisions: [0033](../decisions/0033-part-of-the-day-replaces-appointment.md)

## Goal

There is one way to record part of a day: a "Part of the day" absence. Other is whole days
only, like Vacation. Every Other that already has a time becomes a Part of the day.

## Non-goals

- Totals (ABS-10): they count whole-day absences of Vacation and Other, as now.
- The colors and their contrast (UI-13): Part of the day keeps Appointment's green.
- Audit entries already written: they keep the type they named (AUD-3).
- How time-based absences share a day, overlap or are drawn (ABS-5, UI-2): only which type
  they have changes.
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. The rename (identifier `PartOfDay`, label "Part of the day")

- **The API.** `AbsenceType.Appointment` becomes `AbsenceType.PartOfDay`, at the same
  position, so the integer stored for it does not change. The JSON value is `PartOfDay`.
- **The SPA.**
  - `AbsenceType`, `ABSENCE_TYPES` and `ABSENCE_FILL_CLASS` say `PartOfDay`.
  - A label map, `ABSENCE_TYPE_LABEL`, gives each type the words the UI shows: "Vacation",
    "Part of the day", "Other". Every place that writes a type for a reader uses it:
    - the form's options;
    - the legend;
    - the cell's tooltip and accessible name (UI-3);
    - "Off today".
  - The CSS class and token `absence-appointment` become `absence-part-of-day`, with the
    same values.
  - The absences cache key's version goes from `v2` to `v3`, since a cached row may name
    `Appointment`.
- **The tools.** The seed, the perf harness and the e2e flows say `PartOfDay`. The seed's
  notes for it keep their words.
- **The tests** that name the type change with it, and keep their requirement tags.
  `AbsenceTypeTests` asserts `Vacation`, `Other`, `PartOfDay`.

### B. Other is whole days only (ABS-2)

- **The request.** `CreateAbsenceRequest.Validate`: time-based exactly when the type is
  `PartOfDay`. A time supplied for Vacation or Other is a 400 that says the times apply only
  to a Part of the day absence.
- **The tests first.** The validation and service tests that create a time-based Other are
  changed to expect a 400, and are seen to fail before the rule changes. The property test
  in `AbsenceServicePropertyTests` draws its time-based spans as `PartOfDay` only.
- **The migration.** `ConvertTimeBasedOtherToPartOfDay` sets the type of every Other with a
  start time to `PartOfDay`, keeping dates, times and note. `Down` changes nothing, and says
  why. A test in `tests/UnitTests/Data/`, in the shape of
  `RemoveAbsenceApprovalsMigrationTests`, migrates rows from the previous migration: a
  time-based Other is converted with its fields intact; a whole-day Other, a Vacation and a
  former Appointment are unchanged.
- **The form.** The "Specific time instead of full days" checkbox goes. The time fields show
  exactly when the type is Part of the day. Editing a Part of the day still opens on its
  times.
- **The legend.** Vacation solid, Part of the day hatched, Other solid, then Bank holiday as
  now. The neutral "Part of the day" swatch goes: the hatched green one is that type.
- **The comments** that explain an Other with a time are rewritten or removed.
- **The seed** never times an Other.

### C. Documentation

- **`SPEC.md`**, ABS-1 and ABS-2, with 0033 cited.
- **`docs/user-guide.md`**, `docs/data-protection.md`, `src/Web/src/legal/privacy.md` and
  `README.md`: the types are Vacation, Part of the day and Other; only Part of the day is
  hatched.
- **`CHANGELOG.md`**, Unreleased: nothing has shipped, so the entries that name Appointment or
  a time-based Other are edited in place (as 0030 and 0032 did).
- **This spec:** status Done, its row in `docs/specs/README.md` Done, and `SPEC.md`'s pending
  list back to none.

## Order of work

Each step is its own commit and leaves `scripts/check.sh` passing. A commit the hook says
touches notes is staged in a command of its own and carries the trailer it is given
(AGENTS.md).

1. This spec and 0033, with `SPEC.md`'s pending list naming 0012.
2. A: the rename and the labels.
3. B: the tests changed and seen to fail, then the rule, the migration, the form and the
   legend.
4. C. This commit also marks this spec Done.

## Done when

- **No `Appointment`** in `src/`, `tests/` or `tools/` outside existing migrations:
  `git grep -n -i appointment -- src tests tools ':!src/Api/Migrations'` finds only the
  seed's notes, the comments that say what the type was called, and the migration test's
  note on how the type was stored.
- **An Other with a time is a 400**, and a test holds it.
- **The migration** converts a time-based Other and leaves every other row as it was, and a
  test holds it.
- **The form** has no checkbox, and shows times exactly for Part of the day.
- **The check:** `scripts/check.sh` passes, and CI is green on `master`.
- **Checked by the owner,** in light and in dark: the legend, the form, a tooltip and
  "Off today".

## Open questions

None. Answered by the owner on 2026-12-15:

- time-based Others are converted to Part of the day;
- the identifier is renamed to `PartOfDay`, not only the labels;
- Part of the day keeps the green;
- built in this session, with the review left to a fresh agent.
