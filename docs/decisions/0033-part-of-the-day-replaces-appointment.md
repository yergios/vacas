# 33. "Part of the day" replaces Appointment, and Other is whole days only

- Status: Accepted (implementation in [change spec 0012](../specs/0012-part-of-the-day.md))
- Date: 2026-12-15
- Amends: [0023](0023-absence-types-by-color-part-days-by-pattern.md) (the green hue names
  part of a day, and the legend needs no neutral hatch)

## Context

Part of a day can be recorded two ways today: as an Appointment, which is always time-based,
or as an Other with a start and end time. The two look almost alike on the calendar: both
are hatched, one green and one gray. 0023 accepted that green against gray is its weakest
pair for someone with a red-green deficiency, and that only the tooltip tells them apart.
The legend needs a fourth, neutral hatch to explain that an Other may be either.

The owner wants one way to record part of a day (2026-12-15).

## Decision

- **Appointment becomes "Part of the day"**, and it is the only type that is time-based.
  Its identifier, in the API, the code and the styles, is `PartOfDay`. The UI writes it
  "Part of the day".
- **Other is whole days only**, like Vacation. A request for an Other with a time is a 400.
- **Existing Others with a time are converted to Part of the day** by a migration, keeping
  their dates, times and note. The conversion writes no audit entry. Audit entries already
  written keep the type they named (AUD-3).
- **Part of the day keeps Appointment's green, always hatched.** Pattern alone now says the
  type of a part-day run, so the green-against-gray limit in 0023 no longer applies. The
  legend shows Vacation solid, Part of the day hatched and Other solid; its neutral hatch
  goes.
- **The stored value does not change.** The database keeps the type as an integer, and
  `PartOfDay` takes Appointment's. Only the name changes, so no row moves for the rename.

## Alternatives considered

- **Leaving the old time-based Others as they are.** ABS-2 would need an exception for old
  rows, the calendar would keep its gray hatch for them, and editing one would have to force
  a choice. Declined by the owner.
- **Keeping `Appointment` as the identifier and changing only the labels.** It is the smaller
  diff, but every reader of the code, the API and the audit log would have to translate
  between two names for one thing. Declined by the owner.
- **A new color for Part of the day.** Green already passes UI-13's contrast checks in both
  modes, and members have learned it. Declined by the owner.

## Consequences

- The API's `type` value `Appointment` is gone. The SPA is the only client, and it ships with
  the API, but a browser's cached absences from before the change name the old type, so the
  cache key's version is raised.
- An audit entry written after the change names the type `PartOfDay`; one written before
  names `Appointment` or `Other`.
- Totals (ABS-10) do not change: they count whole-day absences only, and the converted rows
  were all time-based.
- The migration cannot be undone exactly: once converted, a former Other with a time is
  indistinguishable from any other Part of the day. Its `Down` leaves the rows as they are.
