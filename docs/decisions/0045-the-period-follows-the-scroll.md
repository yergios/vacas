# 45. The period follows the scroll: it grows to three years, then shifts, and the arrows only scroll

- Status: Accepted (implementation in [change spec 0020](../specs/0020-the-period-follows-the-scroll.md)), amended by [0047](0047-after-the-review-of-change-spec-0020.md)
- Date: 2026-12-24
- Amends: [0039](0039-a-period-around-today.md) (stage two: the period moves on its own as
  the view nears an end, and grows before it shifts), [0041](0041-arrows-year-control-find-today.md)
  (no edge step and no double click), [0043](0043-after-the-review-of-change-spec-0018.md)
  (no double click, so no click after a hold to tell from one)

## Context

Since 0041 an edge step scrolls on into the quarter it added, so the button at a period's
end, a double chevron saying "Three months later", does what the arrow does everywhere else.
The owner asked (2026-12-24) why the user should know there is a period at all: the next
months should load without being asked for. 0039 deferred this as stage two, "once the cost
of a quarter's move has been measured"; it has been, at about 40 ms longest for an edge step
at 1000 people (0043's review, 0019's build).

Two costs were known. Adding days on the left moves every day right, so the scroll position
must move by their width in the same frame to keep the view still, and in Chrome a scroll
set by script stops a smooth scroll in flight (0043), and may stop a trackpad's fling. And
an absence's runs are not windowed by day (0039), so a longer period draws more runs per
row in view.

## Decision

- **The period follows the scroll.** When the days in view come near either end of the
  period, by any means (the wheel, a trackpad, the scroll bar, the keyboard, the arrows or a
  hold), the next quarter that way is added. The user is never asked to load anything.
- **It grows to three years, then shifts.** The period opens as now, around today (16
  months, UI-22), and grows a quarter at a time up to 36 months. Past that, a quarter is
  added at one end as one is dropped at the other, so the scroll never meets an end.
- **A change that moves the scroll position waits for the scroll to rest,** if the build's
  first measurement shows that it cuts a gesture short: adding on the left, and dropping on
  the left when shifting right. Until then the period may run a quarter over its cap.
  Adding on the right, and dropping on the right, move nothing on screen and happen as the
  view nears the end. The arrows and a hold are driven by the app, which moves the scroll
  itself in the same frame, so they never wait.
- **The arrows only scroll.** One chevron and one name each, "Scroll left" and "Scroll
  right", at every position; a click pages and a hold scrolls on, across where the period
  ended. The edge step (UI-23) goes, and so does the double click to the end (UI-26), which
  would land on an end the user no longer knows of: Find date goes anywhere far.
- **A find outside the period shown starts again** from the period around what it finds
  (UI-27), which then grows as any period does. A find inside it only scrolls.

## Alternatives considered

- **The arrows alone hide the period** (one chevron, a hold carrying on past the end), the
  wheel, trackpad and scroll bar still stopping at it. Cheap, but the period still shows to
  everyone who scrolls any other way.
- **Two years, or five, as the cap.** Two reaches the shift sooner; five draws about four
  times today's runs per row, nearer the DOM budget at 1000 people.
- **Stopping at the cap,** with Find date for anything farther: no scroll position moved by
  a drop, but an end to meet again, which is what this removes.
- **Adding on the left mid-gesture whatever it costs,** a fling stopping dead when months
  arrive; or **opening with more months on the left** so its end is rarely met, which moves
  the cost rather than removing it.
- **Keeping the double click** with a new meaning, a year that way: Find date does that
  with the year typed, and a double click that pages twice as far is hard to discover.

## Consequences

- The cost of the grid grows with how far one has scrolled, up to the cap; past it, it stays
  there. The DOM budget at 1000 people must hold at 36 months, or the runs are windowed by
  month as the days are.
- More quarters are held in memory and in the browser cache; past the cache's quota, as
  0040 accepted, quarters load from the network.
- A fade at an end of the period (UI-2) is seen only while a quarter is on its way, or on
  the left until the scroll rests and the quarter is added.
- The performance harness measures a growth at either end in place of the edge step.
