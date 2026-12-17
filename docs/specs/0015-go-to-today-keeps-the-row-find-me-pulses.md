# 0015. "Go to today" keeps your place, and "Find me" pulses your row

- Status: Done
- Amended after its `/code-review` (2026-12-17): the pulse is removed once it has run, so a
  rebuilt row overlay does not replay it, and under reduced motion it is never started
  rather than started without an animation; a Find me during a load that finds no row puts
  the position back; a load starting before the last one's position is back keeps that
  position. The flow covers the first two.
- Date: 2026-12-17
- Requirements added or changed: UI-17 (the pulse), UI-21 (the vertical position kept
  across a year's load). See [SPEC.md](../../SPEC.md).
- Decisions: [0036](../decisions/0036-go-to-today-keeps-the-row-and-find-me-pulses-it.md)

## Goal

"Go to today" from another year leaves the grid scrolled where it was. "Find me" shows
which row it found with two pulses of the hover tint, except under reduced motion.

## Non-goals

- Where "Go to today" scrolls sideways, or what "Find me" clears.
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. The position kept across a load (`CalendarGrid.vue`, UI-21)

- When a load starts, the grid notes its vertical scroll; when the rows are back, it puts
  it back, unless a "Find me" is waiting, which scrolls to the member's row instead.
- A flow, with enough people to scroll: scrolled down in the next year, "Go to today" leaves
  the same position once the current year has loaded, and today's column in view.

### B. The pulse (`CalendarGrid.vue`, UI-17)

- Once `scrollToMine` has scrolled, an overlay on the own row runs one animation: the
  hover's tint fading in and out twice in one second. Each "Find me" restarts it.
- Under `prefers-reduced-motion: reduce` it is not started. Once it has run it is removed.
- The UI-17 flow reads the animation the overlay runs: its opacity keyframes peak twice,
  and its peaks per second are at most three; under reduced motion it runs none.

### C. Documentation

- `SPEC.md`: UI-17 amended, UI-21 added.
- `docs/user-guide.md`, `CHANGELOG.md`.

## Order of work

1. This spec and 0036, with `SPEC.md`'s pending list naming 0015.
2. A: its flow seen to fail, then the change.
3. B: its flow seen to fail, then the change.
4. C. This commit also marks this spec Done.

## Done when

- `scripts/check.sh` passes, and CI on the pushed commits.
- Each new flow step was seen to fail before its change.
- `/code-review` has run on the result and what it found is fixed or answered.

## Open questions

None. The owner asked for both on 2026-12-17; reduced motion follows the app's rule for
motion (UI-13's hover test, 0035).
