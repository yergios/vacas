# 37. No absence starts or ends on a weekend

- Status: Accepted (implementation in [change spec 0016](../specs/0016-no-absences-on-weekends.md))
- Date: 2026-12-17

## Context

The calendar never paints an absence on a Saturday or Sunday: a run is split at the weekend,
which stays unpainted (UI-2), and totals count weekdays only (ABS-10). Yet an empty weekend
day in a member's own row offers "Click to add absence", with a pointer, and the dialog and
the API accept an absence that starts, ends or falls entirely on a weekend, which then
shows as nothing at all. The owner asked (2026-12-17) for that to be impossible in the
grid, the dialogs and the API.

## Decision

- **An absence must not start or end on a Saturday or Sunday**, and a Part of the day must
  not fall on one. It may still span a weekend: a Thursday to Tuesday vacation is one
  absence, its weekend unpainted as before. The API answers 400, as for every other shape
  rule of ABS-2.
- **Weekends are Saturday and Sunday**, as everywhere else in the app (the grid's tint, the
  painting, the totals). No setting changes them.
- **The rule is the same for creating and updating, and has no exception for dates an
  absence already has.** An absence saved before this rule, on a weekend, can still be
  deleted; to save a change to it, its weekend dates have to move.
- **No stored absence is changed.** Ones on a weekend stay, unpainted, until someone moves or
  deletes them.
- **In the grid, an empty weekend day in the member's own row offers nothing**: no pointer,
  no "click to add" tooltip, and a click does nothing. A weekend day inside an absence still
  opens it, since that edits an absence rather than adding one.
- **The dialog refuses a weekend date before sending it**: its default button is disabled,
  saying why, as it is for any other incomplete form. A new absence opened on a weekend,
  from "+ Add absence", starts on the next weekday rather than on a date it would refuse.

## Alternatives considered

- **The grid alone, or the grid and the dialog alone.** Offered to the owner first; the owner
  chose all three, so that no client can create what the calendar does not show.
- **Rejecting any absence that covers a weekend day.** A week's vacation would then have to
  be two absences, Monday to Friday each, and the weekend inside would split what is one
  leave.
- **Letting an update keep a weekend date the absence already has.** It needs the stored
  absence to judge the request, where every other shape rule is judged from the request
  alone, and keeps alive dates the calendar does not show.
- **Deleting or moving stored weekend absences** in a migration. It would change members'
  data without them; none is lost by leaving them.

## Consequences

- A member with an absence saved on a weekend before this rule must move or delete it to
  change it.
- A client that sends a weekend date gets a 400 naming the rule.
