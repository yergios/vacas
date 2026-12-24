# 0020. The period follows the scroll, and the arrows only scroll

- Status: Pending
- Date: 2026-12-24
- Requirements added or changed: UI-1 (the DOM held at the cap), UI-2 (where a fade can be
  seen), UI-21 (a change of period by growth keeps the vertical position), UI-22 (the period
  grows and shifts), UI-26 (the arrows: a page and a hold, no double click), UI-27 (a find
  inside the period only scrolls), UI-30 (the period follows the scroll); UI-23 (the edge
  step) retired. See [SPEC.md](../../SPEC.md).
- Decisions: [0045](../decisions/0045-the-period-follows-the-scroll.md)

## Goal

Scrolling the calendar, however it is done, never meets the end of what is loaded: as the
view nears either end, the next quarter that way is added, up to three years in all, and
past that the period shifts. The arrows only scroll, with one chevron and one name, and the
double click to the end goes. Nothing on screen says there is a period.

## Non-goals

- The period the calendar opens on (16 months around today, UI-22), and what a find opens
  outside the period shown (the period around what it finds, UI-27).
- How a period's quarters are cached or read (UI-22, 0040), beyond the reads a growth makes.
- Windowing the absence runs by day, unless the DOM budget at the cap asks for it (D).
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. The measurement first (a spike, no code kept)

Before anything is built on the left, measure in Chrome, with the production build at 1000
people, on a throwaway branch or in the scratchpad:

- Whether adding a quarter on the left, with the scroll position moved by its width in the
  same frame (as an edge step's "keep" does now), stops (1) a smooth `scrollBy` in flight
  and (2) a wheel or touchpad gesture with momentum, synthesized through CDP
  (`Input.synthesizeScrollGesture`, or `Input.dispatchMouseEvent` wheel events at a fling's
  rate). And whether CSS scroll anchoring (`overflow-anchor`) keeps the view still on a
  horizontal prepend by itself, which would need no scroll set by script.
- The time a growth takes at either end (longest task and busy time), and the DOM at 36
  months against the 5000-node budget.

The result decides the left side's mode (B) and whether D is needed. Record it in this
spec's "Measured" section below, with the numbers, in the step's commit. If it shows a
gesture is not cut, adding and dropping on the left happen mid-scroll like the right;
otherwise they wait for the scroll to rest (0045).

### B. The period follows the scroll (`CalendarGrid.vue`, `HomeView.vue`, `lib/period.ts`, UI-30, UI-22, UI-21)

- **When:** as the days in view come within a lead of either end of the period, by any
  scroll (wheel, trackpad, scroll bar, keyboard, arrows, hold), the next quarter that way is
  added. The lead is one setting, at least two months to start, set from A's measurement so
  a fling toward the right does not reach the end before the quarter is drawn.
- **Growing:** the period grows a quarter at a time up to 36 months (`MAX_MONTHS`, one
  setting in `lib/period.ts` beside `MONTHS_BEFORE` and `MONTHS_AFTER`).
- **Shifting:** at 36 months, a quarter added at one end drops one at the other, so the
  length stays 36 months.
- **The scroll position:** a change on the right (adding when going right, dropping when
  going left) moves nothing on screen and happens at once. A change on the left (adding when
  going left, dropping when shifting right) moves the scroll position by its width in the
  same frame, so the days in view stay where they are on screen; if A found that this cuts
  a gesture, it waits for the scroll to rest (`scrollend`, or no scroll for a frame where
  that event is missing), and meanwhile the period may run one quarter over 36 months. The
  arrows and a hold set the scroll themselves, so a change during them never waits.
- **Reads:** a growth reads only the quarter it adds, from the cache or the network, as an
  edge step does now; a dropped quarter stays in what HomeView knows of quarters, so coming
  back to it reads nothing new while it is known. The vertical position is kept (UI-21) and
  no skeleton is shown for a growth: the rows are there, and the added quarter's absences
  draw when they arrive.
- **Opening and finds:** the calendar opens on the period around today (UI-22). A find whose
  first day is inside the period shown only scrolls there; one outside it starts again from
  the period around what it finds (UI-27), 16 months, which then grows as any period does.
- A UI-30 flow is written first and seen to fail: scrolling right by setting the scroll
  near the end grows the period by a quarter, reading only that quarter, with the days in
  view unmoved; the same to the left (once at rest, if B waits); repeated growth stops at 36
  months and then shifts, the length staying 36 months; a hold carries on across where the
  period ended; the vertical position is kept throughout. If B waits on the left, the flow
  reads that a quarter is not added mid-gesture and is added at rest.

### C. The arrows only scroll (`CalendarGrid.vue`, UI-26; UI-23 retired)

- Each arrow keeps one chevron and one name, "Scroll left" and "Scroll right", and no
  tooltip, at every scroll position. Its `data-perf` hooks for the edge step go.
- A click pages smoothly, as now, from the keyboard too. A hold scrolls on, as now, and no
  longer stops where the period ended: it carries on as the period grows or shifts, until
  released. The click that ends a hold still does nothing.
- The double click to the end goes, and with it 0043's rule for a click after a hold: every
  click is a page, whatever its `detail`.
- `stepPeriod`, the `move-period` event and `shiftPeriod`'s use by the edge step go, unless B
  uses them.
- The UI-26 flow changes first and is seen to fail: a double click pages twice (once per
  click) rather than going to the end; the arrows' names and chevrons are the same at every
  position, at the start, in the middle and where the period ended. The UI-23 flows are
  removed with the requirement, and what they held that still applies (reads of only the
  added quarter, the focus staying on the arrow) moves to UI-30 and UI-26.

### D. The DOM at the cap (UI-1)

- The `perf` skill at 1000 people, with the period grown to 36 months, holds the DOM budget.
- If it does not, the absence runs are windowed by month as the days are (0039), in this
  step, with UI-1 saying so; if it does, this step only adds the measurement (E) and UI-1's
  amendment that the budget holds at the cap.

### E. The performance harness (`tools/perf/harness.mjs`)

- `edge-step-later` and `edge-step-earlier` become `period-grow-later` and
  `period-grow-earlier`: a scroll to within the lead of either end, measuring the growth as
  the edge step was measured, held to the DOM budget as it was. A measure at the cap,
  `period-shift-later`, after growing to 36 months.
- `tools/perf/README.md` names the new measures and drops `period-earlier` and
  `period-later`.

### F. Documentation

- `SPEC.md`: UI-1, UI-2, UI-21, UI-22, UI-26 and UI-27 amended; UI-30 added; UI-23 retired
  (kept in the retired list the trace check reads).
- `docs/user-guide.md`, `CHANGELOG.md` (Unreleased), `docs/architecture.md` where it
  describes the period and its edges.

## Order of work

1. This spec and 0045, with `SPEC.md`'s pending list naming 0020.
2. A: the measurement, recorded in "Measured" below; no code kept.
3. C: its flow changed and seen to fail, then the change (the arrows first, so B's flows
   drive a scroll that is the arrow's own).
4. B: its flow seen to fail, then the change, with the UI-23 flows retired.
5. D: the DOM at the cap measured, and the runs windowed if it asks.
6. E.
7. F. This commit also marks this spec Done.

## Done when

- `scripts/check.sh` passes, and CI on the pushed commits.
- Each new or changed flow was seen to fail before its change.
- The `perf` skill reports no interaction over its budget at 1000 people, a growth and a
  shift included, and the DOM within budget at 36 months.
- A full independent review has run on the result, and what it found is fixed or answered.

## Measured

To be filled in by step 2.

## Open questions

None. The owner chose on 2026-12-24: the period follows any scroll, grows to three years
and then shifts, the left side waits for the scroll to rest if a gesture would be cut, and
the double click goes. Two readings are this spec's, for the owner to overturn before the
build: a find inside the period shown only scrolls rather than starting again; and the lead
is at least two months.
