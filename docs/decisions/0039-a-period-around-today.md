# 39. The calendar shows a period around today, not a calendar year

- Status: Accepted (implementation in [change spec 0017](../specs/0017-a-period-around-today.md)),
  amended by [0041](0041-arrows-year-control-find-today.md): an edge step scrolls on, and the
  year control is in the toolbar; and by [0042](0042-find-date-and-the-year-in-the-grid.md):
  "Find date" replaces the year control, and a find shows the period around what it finds;
  and by [0045](0045-the-period-follows-the-scroll.md): the period follows the scroll,
  growing to three years and then shifting
- Date: 2026-12-20
- Extends: [0010](0010-windowed-calendar-grid.md) (days are windowed as well as rows)

## Context

The grid showed one calendar year, picked in the Filter panel. An absence crossing
31 December was cut in two, each half in a different year, and in late December today sat
at the grid's last column with nothing after it. The owner asked (2026-12-20) to see an
absence whole, without the page-by-page breaks of most calendar apps, with today in view
and room either side.

The grid already places everything by a day's index (`lib/gridGeometry.ts`), and the API
already returns every absence overlapping a range with its real dates: the cut was the
clamp to the year, not the data. The grid windowed rows but rendered every day's header
cell and column, so a longer span would grow the DOM.

## Decision

- **A period around today.** From the 1st of the month three months before today's month
  to the end of the twelfth month after it, about 16 months, opened on every visit. Lined up
  on months, so the period, and its cache, change once a month rather than every day. The
  length is one setting, to be shortened if performance asks for it.
- **The edges move by a quarter.** At either end a button moves the period three months,
  keeping its length, so the cost of the grid never grows with how far one has gone.
- **Cached per quarter, fetched in ranges.** The cache holds quarters, so a moved period
  reuses most of what it stored; the missing quarters are fetched in as few ranges as fit
  `ReadRange.MaxDays`. The API does not change.
- **Days windowed as well as rows.** Day headers, month labels and day columns render only
  for the months in view and one either side, changing as a month boundary crosses the
  view's edge. The period's length then costs the DOM nothing.
- **The year is a place to go, not a filter.** It leaves the Filter panel for a control
  beside "Go to today". It shows the year at the center of the view; picking one starts the
  period on its 1 January.
- **A cut absence fades** toward the edge that cut it, saying it goes on beyond.
- **Months name their year** on each January and on the period's first month.

Moving the period on its own as the view nears an edge is stage two, to be specified once
the cost of a quarter's move has been measured here.

## Alternatives considered

- **A year with a margin either side** (December before to January after). Removes the cut
  at the year's end, the only one there was, but not the year as the unit, and does not
  center today.
- **Endless scrolling now.** Days added on the left shift every index mid-gesture, and a
  growing range grows the DOM unless days are windowed. Deferred as stage two, on top of the
  windowing done here.
- **Raising the DOM budget** for about 120 more days of header cells and columns. Windowing
  the days removes the cost instead of accepting it, and makes stage two cheaper.
- **A third header row for years.** Changes `HEADER_H` and the geometry everywhere, where a
  year in January's label says the same.
- **The year last picked in the year control.** A 16-month period always spans two years,
  and after "Go to today" or an edge step the last pick no longer describes the view.

## Consequences

- An absence inside the period is one run, across months and years.
- "Filter: 2025" no longer appears; the Filter button names regions only.
- The cache key version goes up, and a first visit after the change paints from the network.
- Per-year totals (ABS-10) are unaffected: the year stays the unit for reporting.
