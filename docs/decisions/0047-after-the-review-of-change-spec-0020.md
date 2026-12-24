# 47. A pan like a hold, a year of quarters kept, a failed read retried and the growths budgeted, after the review of change spec 0020

- Status: Accepted (implementation in the fixes to [change spec 0020](../specs/0020-the-period-follows-the-scroll.md))
- Date: 2026-12-24
- Amends: [0045](0045-the-period-follows-the-scroll.md) (a pan moves the start as a hold
  does; quarters far from the period are let go; a failed read is retried at rest; the
  growths and the shift have timing baselines)

## Context

The independent review of change spec 0020 (2026-12-24) found A to F as written. The trace
check, the period flows, `period.spec.ts` and the performance budget at 1000 people passed.
Breaking the lead, the cap, the shift, the wait for rest on the left, keeping the view still,
sharing a read in flight and windowing the runs by month each failed a test. It raised these:

- **A middle-button pan near the start runs away into the past.** Chrome fires `scrollend`
  after each of the pan's instant writes, so the period grows on the left mid-pan and the
  view is moved by a quarter. The pan's start position is not moved with it, so the next
  mouse move lands back inside the lead. A 700 px drag from 15 November 2026 ended in
  January 2023.
- **A double click on the left arrow near the start pages about 1.2 times, not twice.** The
  growth the second page needs moves `scrollLeft`, which cuts the first page's smooth
  scroll. The `scrollend` that follows clears the page's target, so the second page starts
  from where the view stopped. The carry-over meant for this case is never reached in
  Chrome. The right arrow at the cap, where the shift drops at the start, is likely the
  same.
- **A long gesture still meets an end.** On the left, any gesture longer than the lead
  reaches the start, because the left waits for rest. On the right, one that starts within
  the last quarter over the cap reaches the end. The spec allows both. The user guide says
  you never reach the end.
- **Every quarter read stays in memory** for the life of the page, those the period has let
  go included. A hold adds about one every 3 seconds.
- **A failed read shared by two loads fails both,** and its quarter stays empty until the
  period changes again. Before reads were shared, the later load read it again itself.
- **The growths and the shift have no timing baseline,** so only the DOM budget holds them.
  The shift blocks for about 54 ms when the scroll comes to rest.
- **Rules no test holds:**
  - a find in the period's first or last two months, which needs a growth before its scroll
    and pulse (breaking the order left no pulse, and every find flow passed);
  - a hold to the left past the start;
  - the double click near either end;
  - the fallback where `scrollend` does not exist.

## Decision

- **A long gesture may meet an end, as the spec has it.** The next gesture goes on, since
  the period grows when the scroll comes to rest. The user guide says so, rather than that
  you never reach the end.
- **A pan is a scroll the grid makes itself, like a hold.** It writes the scroll position at
  once, so a growth on the left cuts nothing, and the start may move during it. The pan's
  start position moves with the period, as a page's target does, so the view stays under
  the pointer.
- **A double click near either end pages twice,** whatever a growth or shift on that side
  does to the first page's smooth scroll.
- **Quarters more than a year from the period are let go.** Scrolling back to them reads
  them again. Those within a year are shown again without waiting, as before.
- **A failed read is retried once the scroll next comes to rest.** Its quarter is marked
  for reading again, and not left empty until the period changes.
- **`period-grow-later`, `period-grow-earlier` and `period-shift-later` get baselines** in
  `tools/perf/baseline.json`, from today's measurements, and the usual timing budget: the
  larger of three times the baseline and 16 ms.

## Alternatives considered

All offered on 2026-12-24 and declined:

- **Letting the period run more than a quarter over the cap while a gesture runs,** trimmed
  at rest. Since change spec 0020's step D the DOM no longer grows with the period's length,
  so the cap no longer protects it. It still leaves the left stopping at the start.
- **Growing on the left during a gesture too:** step A measured that this cuts a smooth
  `scrollBy`, and a real trackpad's momentum could not be measured.
- **A pan that waits for rest on the left,** stopping at the start until the button is let
  go.
- **Keeping every quarter read** for the life of the page.
- **Leaving a failed quarter** until the period next changes.
- **Holding the growths and the shift to the DOM budget only.**

## Consequences

- A pan near the start keeps the view under the pointer and reaches back as far as it is
  dragged.
- A page open all day holds the period and at most a year of quarters either side of it,
  however far it was scrolled.
- A quarter that failed to load fills in at the next rest, without a reload.
- A regression in the cost of a growth or a shift fails the budget, as one in any other
  interaction does.
