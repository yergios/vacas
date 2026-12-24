# 48. The end-to-end flows in three files that run at once

- Status: Accepted
- Date: 2026-12-24
- Follows: [0046](0046-a-faster-check.md), which left the end-to-end flows to be looked at
  separately

## Context

On 5b369e9, `scripts/check.sh` took 127 s on an idle 16-core machine with the performance
step skipped, over the Stop hook's 120 s. The end-to-end step took 88 s of it:
`tools/e2e/flows.test.mjs`, one file, one browser, 65 flows in order. Most of that time is
the app's own timing, smooth scrolls, held arrows and pulses, not fixed waits, and most of
it is in the flows of the period and of the arrows beside the grid: the eight slowest of
them took 52 s.

## Decision

- **The flows are in three files that `node --test` runs at once,** each in a process of its
  own with a browser of its own, grouped by what they depend on and balanced by time:
  `flows.test.mjs` keeps the app's main flows, onboarding and the sign-in flows included
  (29 s); `period.test.mjs` has the period's flows: how it opens, grows and shifts with the
  scroll, a drag or a find, reads, and stays across midnight, and the days and runs it
  renders (28 s); `arrows.test.mjs` has the arrows beside the grid paging the view (32 s).
  What they share is in `tools/e2e/support.mjs`. The step's `--test-concurrency` is the
  number of files, so they run at once on a machine with fewer cores than that too.
- **Each file that changes data has an instance and a database of its own,** so no flow sees
  another file's people, absences or profile: two more instances, on 18085 and 18086 in the
  check and 8085 and 8086 in CI. `period.test.mjs` and `arrows.test.mjs` set the profile up
  through the API before their first flow, which needs it only as a precondition;
  onboarding through the dialog stays a flow of `flows.test.mjs`.
- **Every flow keeps its name, tags and body.** Each file has its `[SEC-3]` summary, which
  holds when every flow of that file ran and passed.
- **The browser takes a free DevTools port** (`--remote-debugging-port=0`) and the driver
  reads it from the profile, since two browsers that picked the same random port at once
  would share one session.

The step went from 88 s to 32 s and the check from 127 s to 72 to 75 s on the same machine,
and to 33 s and 85 s with the whole check held to four of its cores (`taskset -c 0-3`); CI's
step went from 92 s to 41 s on its 4 vCPUs.

## Alternatives considered

- **Two files,** the period's and the arrows' flows together beside the rest: 52 s against
  36 s, a 52 s step.
- **Four or more files:** the arrows' three slowest flows alone take 25 s, so a fourth file
  saves a few seconds for another instance and browser; not now.
- **One instance for the period's and the arrows' files,** since the arrows' flows only read:
  both set up the same dev identity's profile, and the period's flows add people and
  absences under the arrows' view.
- **Shortening the app's own timing under test,** such as instant scrolls: it would change
  what the flows verify, which is that the view scrolls smoothly and pages as it does for a
  member.
- **Raising the Stop hook's limit:** declined in [0046](0046-a-faster-check.md).
