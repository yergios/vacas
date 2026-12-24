# 46. A faster check: the performance step skipped when what it measures has not changed

- Status: Accepted
- Date: 2026-12-24
- Amends: [0018](0018-agent-tooling-adjustments.md) (what the Stop hook's check runs), and
  AGT-1, which had `scripts/check.sh` run the performance budget every time

## Context

By the end of change spec 0020, `scripts/check.sh` took 117 to 127 s, and 122 s on a machine
doing nothing else. The Stop hook stops it after 120 s, so a stop was blocked by a timeout
with nothing wrong in the tree. That happened four times on 2026-12-24 before it happened
with the machine idle.

Where the 122 s went (2026-12-24, warm caches):

| Step | Time |
| --- | --- |
| End-to-end tests | 52 s |
| Performance budget at 1000 people | 18 s |
| Script tests | 16 s |
| .NET tests | 12 s |
| Everything else together | 24 s |

- **The performance step** measures the calendar's main-thread cost in the browser. Only the
  SPA (`src/Web`), the harness (`tools/perf`) and the DevTools driver it runs on
  (`tools/browser`) decide what it measures. A change to docs, the API, the scripts or the
  end-to-end flows cannot move its numbers, yet it ran on all of them.
- **The script tests** took 16 s, ten of them in one hook test. That test sends SIGINT to the
  Stop hook and waits out the 10 s grace the hook gives a check before killing it. It was
  testing the kill, not the wait.
- **The end-to-end flows** are mostly time the app takes on purpose: smooth scrolls, a held
  arrow, pulses that run a second, a refusal that stays a moment. The six slowest flows take
  34 s of the 52. The fixed waits in the file add up to about 6 s.

## Decision

- **The performance step is skipped when nothing it measures has changed since it last
  passed.** "Nothing" means that the paths and contents of every file under `src/Web`,
  `tools/perf` and `tools/browser` that git tracks or could track (untracked, not ignored)
  are the same as in the last run where the step passed. The working tree is what counts, not
  HEAD. A skip says so, with when the step passed. The hash is recorded only when the tree
  did not change while the check ran. The record is in the git directory, shared by the
  worktrees. CI still runs the budget on every push.
- **The hook's grace is a setting for the tests,** `STOP_CHECK_GRACE_SECONDS`, like the
  timeout's `STOP_CHECK_TIMEOUT_SECONDS`. The signal tests give it 1 s. The hook still waits
  10 s by default.
- **The Stop hook's 120 s limit stays.**
- **The end-to-end flows are looked at separately,** once the review of change spec 0020 and
  its fixes are done with `tools/e2e/flows.test.mjs`.

`tools/browser` goes beyond what was asked for, which was `src/Web` and `tools/perf`. The
harness drives the browser through it, so a change there can change what is measured.

## Alternatives considered

- **Raising the Stop hook's limit to 240 s:** offered on 2026-12-24 and declined in favour of
  a shorter check.
- **Leaving it as it was,** with a blocked stop whenever the machine is busy: declined.
- **Skipping the performance step only when HEAD is unchanged:** that would run it again on
  every commit, docs included. It would also miss an uncommitted change to the SPA.
- **Watching more paths** (`src/Api`, the pinned browser's version): the budget measures the
  browser's main thread, which the API's own speed does not reach. A new browser is a CI
  matter first, through the pinned version in `ci.yml`.

## Consequences

- A change outside the SPA, the harness and the driver saves the performance step's 18 s.
  The script tests save about 9 s on every run.
- A check run can now pass without measuring the performance of the tree it checked. That is
  only true when an identical `src/Web`, `tools/perf` and `tools/browser` passed before on the
  same machine. To measure anyway, delete `check-perf-pass` from the git directory
  (`git rev-parse --git-common-dir`), or run the harness on its own (the `perf` skill).
- A noisy machine that once passed the budget is not asked again until the SPA changes. The
  budget's retry (0018) already accepts a noisy run.
