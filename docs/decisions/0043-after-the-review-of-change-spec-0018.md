# 43. A pulse only on a press, a click after a hold, and smoothness tested, after the review of change spec 0018

- Status: Accepted (implementation in the fixes to [change spec 0018](../specs/0018-arrows-year-control-find-today.md)),
  amended by [0045](0045-the-period-follows-the-scroll.md): no double click, so no click after
  a hold to tell from one
- Date: 2026-12-23
- Amends: [0041](0041-arrows-year-control-find-today.md) (a click after a hold is no double
  click; the smooth scrolls are tested)

## Context

The independent review of change spec 0018 (2026-12-23) found A, B, D and E as written,
`scripts/check.sh` passing and the performance budget held at 1000 people. It raised these:

- **A pulse with no press.** Today's pulse is drawn while today is in the period and its key
  is raised, and only the end of its animation lowers the key. A period change within the
  second the pulse runs, to a period without today, removes the pulse before it ends; back
  in a period with today, it plays again, unasked. A probe flow showed it.
- **Rules no test holds.** Breaking any of these failed no test: a click from the keyboard,
  in the middle of the period, going to the end instead of paging; the pulse playing four
  times instead of two; another change of period cancelling a Find today waiting on a load;
  and the double click's and the edge step's scrolls being smooth. A double click at the
  left end was not exercised.
- **A click after a hold.** The click that ends a hold does nothing, but the browser counts
  it: a click soon after it arrives as the second of a double click and goes to the end.
- **A programmatic scroll stops a smooth one** in Chrome. An edge step never shows the
  skeleton today, so the vertical position put back after a load never meets the step's
  smooth scroll; a step that did load from nothing would have it cut short.

## Decision

- **A pulse runs only on a press.** Its key is lowered when the pulse cannot finish: when
  the period no longer holds today, or the period changes by anything but Find today.
- **A click after a hold is never a double click.** Only two clicks with no hold before
  them go to the end; a click right after a hold pages, as a single click does.
- **The smooth scrolls are tested,** the double click's and the edge step's: a flow reads a
  position between the start and the end while the scroll runs. It is behaviour, the way
  the view moves, not the look, which stays the owner's to check.
- **Every rule the review broke unnoticed gets a test**, each seen to fail with the code
  broken as the review broke it, and a double click at the left end is exercised.
- **The cut-short smooth scroll is noted, not changed,** for change spec 0019: a find that
  loads from nothing and then scrolls smoothly must put the vertical position back before
  the smooth scroll starts, or not scroll smoothly.

## Alternatives considered

Weighed against the owner's choices of 2026-12-23:

- **The browser's click count left as it is,** so a quick click after a hold could go to the
  end.
- **Smoothness left to the owner's visual check,** as AGENTS.md leaves the look. A scroll
  made instant changes what the view does, not only how it looks, and no test noticed it.

## Consequences

- Breaking any rule of spec 0018 the review named now fails a test.
- The flows that read a scroll in motion depend on Chrome's smooth scroll taking more than
  a frame.
