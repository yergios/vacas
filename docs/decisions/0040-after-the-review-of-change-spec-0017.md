# 40. The fade, the cache's ceiling and the tests, after the review of change spec 0017

- Status: Accepted (implementation in the fixes to [change spec 0017](../specs/0017-a-period-around-today.md))
- Date: 2026-12-21
- Amends: [0011](0011-client-side-stale-while-revalidate.md) (the cache holds quarters, and
  its ceiling is lower), [0025](0025-look-adjustments-after-review.md) (UI-13's 3:1 for fills
  exempts the faded end of a cut run)

## Context

The independent review of change spec 0017 (2026-12-21) found no functional defect, and
`scripts/check.sh` passed. It raised these:

- **Rules no test holds.** Breaking any of these failed no test: merging absences by id
  across quarters; patching every quarter an absence touches on a save or delete; a
  recurring holiday in both years of the period; the stale-load guard; a revalidation that
  confirms the cache re-rendering nothing (UI-7); reading only the quarters a step adds; the
  year control showing the year at the center rather than the left edge; the one-month
  margin either side of the days in view; and two edge cases of the cut flags (a period
  starting on a weekend, an absence starting on the period's first day).
- **The fade against UI-13.** A cut run fades to 20% toward the period's edge, under the 3:1
  every absence fill must hold, under forced colors too. A screen reader is not told the
  absence goes on.
- **The cache's ceiling.** ADR 0011 says the cache is per year and fills at about 450
  people. It now holds about 16 months, an absence spanning quarters once per quarter, so it
  fills sooner; past the quota, some quarters are kept and the rest silently are not.
- **Keyboard focus lost at the ends.** The scroll arrow is replaced by the edge button, so
  focus falls to the page body on reaching an end and after each step.
- **A slower year switch.** 67 to 95 ms against about 50 before. A period change likely
  renders twice: once with the old month window's indexes over the new months, then after
  the window is recomputed.
- **A flow that can hang.** `driver.once` in `tools/browser/driver.mjs` has no timeout, so
  the person dialog flow's wait for a paused request hung CI on `523ff6f` until the file's
  timeout, with nothing diagnosed.
- Stale comments that still speak of a year, and UI-1 still marked `[review]` though a flow
  verifies it.

## Decision

- **The fade stays, and UI-13 exempts its faded end.** The run's full-strength part still
  holds 3:1 and names the type by its color. Under forced colors there is no fade. A cut
  run's accessible name and tooltip say it continues before or after the shown period.
- **The lower ceiling is accepted.** Quarters past the quota load from the network, as a
  year past it did; 0011 now says the cache holds quarters and that it fills sooner.
- **Every rule the review broke unnoticed gets a test**, each seen to fail with the code
  broken as the review broke it.
- **Focus stays on the control at the ends.** Reaching an end or stepping leaves the focus
  on a button at that end.
- **A period change renders once.** The month window is computed for the scroll position
  the change is going to, before the render.
- **`driver.once` takes a timeout,** as every other driver call does, in a tooling commit of
  its own.
- **UI-1 is marked `[test]`.**

## Alternatives considered

Weighed against the owner's choices of 2026-12-21:

- **A fade that stops at 3:1**, or another mark for a cut run, so UI-13 needs no exemption.
- **Storing each absence in one quarter only**, to keep the ceiling closer to 0011's.
- **Leaving the year switch as it is**, held to the DOM budget only.
- **The "Off today first" sort following today** while the period is elsewhere. It is
  empty there, as it was in another year, and is left so.

## Consequences

- A cut run's end is the one absence fill allowed under 3:1.
- Breaking any rule of spec 0017 the review named now fails a test.
