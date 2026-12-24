# Developing with agents

How this repository is built with coding agents, told from its own history. Every claim below
cites the commit or document it comes from; `git show <hash>` has the detail. The rules an
agent follows are in [AGENTS.md](../AGENTS.md); this page is the why and the record.

## The loop

1. **A roadmap** of large steps. It is not a file in the repository; commits name its steps:
   the step 1 review (merged in `fc39c62`) covered build hygiene and CI, the step 2 review
   (`dd6aaf9`) the decision records, architecture and threat model, step 4 became change specs
   0002 to 0004 (`d19733d`), and step 5 is change spec 0005, this tooling (`67e6b55`).
2. **[SPEC.md](../SPEC.md)** says what the system must do as numbered requirements, each
   verified by a test, a CI step or review (`5a3ac31`, 86 requirements at the start). A test
   names the IDs it verifies, and `scripts/check-spec-trace.mjs` fails CI when a `[test]`
   requirement has no test and is not on the gap list, or a test cites an ID that does not
   exist (`4c35656`).
3. **A change spec** in [docs/specs](specs/README.md) turns one roadmap step into work: the
   requirements it adds or changes, the changes in order, and what "done" means. It is
   written before the code, from an interview with the user that records what they decided
   and when (each spec's "Decided" lines).
4. **A build session** works from the change spec, one commit per step, and says which step
   each commit is: "Spec 0001 step 4 (A, API side), per ADR 0014" (`32c3234`), "Spec 0001
   step 7 (H, TRC-1, TRC-2)" (`4c35656`). Its last commit updates `SPEC.md` and marks the spec
   Done.
5. **An independent review** reads the result against the spec and the code, and probes it
   by breaking code to see whether a test notices. Its findings become fix commits, an
   amended spec or a new decision record: the 0004 review produced
   [ADR 0017](decisions/0017-csp-and-budget-adjustments.md) (`1e889d1`).
6. **Hooks** make the parts that must never be skipped automatic: the full check when a
   session stops, and a privacy review of every commit that touches absence notes (change
   spec 0005, adjusted by [ADR 0018](decisions/0018-agent-tooling-adjustments.md)).

## What the process caught

### Reasons nobody had recorded

The step 2 review compared every decision record with the commits it cited, and removed the
rationale no commit, comment or note supported (`e52495b`): why the admin role was split
(`ce05498` has no message), a case against canvas rendering written after the fact, with a
claim the measurements contradicted ("every interaction within a frame", while search took 23
to 31 ms), and more. Dates and sources were corrected to the commits that made each decision.
The step 1 review before it had found the same kind of thing in the build configuration:
`.editorconfig` suppression reasons that did not match the code, and a claim that naming
rules were enforced in the build when the command-line build ignores them, which it checked
with a probe file (`e4657ba`, merged with that review's fixes in `fc39c62`).

It also removed one alternative that had been real: declining the dotnet/runtime style was a
choice made in a session and written down nowhere the reviewer could see, and it had to be
restored by hand (`d6eab30`). Hence the rule in AGENTS.md: record a decision as an ADR when it
is made.

### Tests that found production defects

- **`MapInboundClaims`.** The first tests with real signed bearer tokens found that JwtBearer
  renamed `sub` to `ClaimTypes.NameIdentifier`, so with the default username claim a signed-in
  member had no username and a profile was stored without one (AUTH-1, PPL-1). Claims now keep
  their issued names (`477ea16`). The tests fail with the mapping turned back on, and the
  changelog tells deployments that had worked around the old mapping what to change
  (`85a1828`).
- **The encoder escaping.** The CFG-6 test found that the inlined bootstrap configuration was
  serialized with `UnsafeRelaxedJsonEscaping`, so a configuration value holding `</script>`
  ended the script element early. The shell now uses the default encoder, and ADR 0004's
  consequence that said otherwise was corrected (`7187d9b`).

### The access table and the holiday source

`RouteAccessTests` reads every endpoint from the app's route table and fails on a route its
access table does not classify (`abc4828`). But it only ever started the app with
`Holidays:Source=None`, so a route mapped only when a holiday source is configured would never
have been seen. Each access test now runs under `None` and under the shipped default, `Nager`,
and takes the union of both route sets; a probe route mapped only with a source makes it fail
naming the route (`6da7d05`). Tightening the same tests from "not 403" to "below 500" turned up
three 500s, one of which, `POST /api/people` with no body, was left for change spec 0003 to
close with nullable reference types.

### Mutation probes

A test that passes whatever the code does verifies nothing, so tests are checked by breaking
the code they cover and reverting. Recorded probes:

- Four property models were made independent of the code they check, each confirmed by a
  probe: a `year % 4` leap rule, every region's holidays counted for a person, the overlap
  check not excluding the absence being updated, and the wrong letter on a stacked day. Before,
  the leap-year model called the same `DateTime.IsLeapYear` as production, and its queries met
  no century year (`55a6852`).
- Removing the 500 scrub left the ERR-2 tests green, because the default writer omits the
  detail on its own; a test handler that leaks the exception now pins it (`7870d5e`).
- Mapping an extra route with no access-table entry fails the route test (`abc4828`).
- The performance budget had been measuring nothing in two places: the region filter
  baseline timed a click on "All", which with no filter set changes nothing (`5291f63`), and
  the synthetic absences were fixed to 2026, so from 2027 every budget would have passed on an
  empty grid. A budget run now fails when it measured nothing (`8706e79`).
- The `[SEC-3]` summary test passed when run alone, without any flow having run; it now
  passes only when every flow ran and passed, and the shell's refusal of injected inline
  script is checked in the browser (`f8128d8`).
- The spec trace counted commented-out and skipped tests as coverage until its reader was
  rewritten with its own tests (`7fc36c9`).

### This tooling, built the same way

Building change spec 0005 found two things the spec's own commands would have missed:

- Git did not read the `Privacy-Review:` trailer in this repository's commit messages: it
  takes the footer's `---` line for the start of a patch and reads no trailers after it. The
  fixture tests failed, and `--no-divider` fixed it (`d4a24a4`).
- The reviewer subagent, restricted to its read tools, answered in prose and gave no verdict,
  because the schema answer goes through a tool of its own, `StructuredOutput`, which then
  has to be listed (`46c2a2c`).

Its independent review then probed the hooks the way the earlier reviews probed tests: 41
ways of running a commit fed to the commit hook, evil merges, old-base branches, repository
git settings and a prompt injection fed to the reviewer, a headless session trying to escape
the allowlist. The fixes are in [ADR 0018](decisions/0018-agent-tooling-adjustments.md) and
the commits after `01ad000`.

### A spec that asked for too few tests

Change spec 0006 listed UI-11's tests as four cases of the label function, and the build
wrote exactly those (`0ce891f`). The independent review's mutation probes showed what they
missed: dropping the `%SUPPORT_LABEL%` fill in `legal.ts`, swapping label and URL, or
reverting a placeholder in `privacy.md` or `terms.md` left every test green. So did putting
the old `mailto:support@example.com` back into `appsettings.json` (CFG-2's "no value ships"),
because the test host gave every start outside Development a contact of its own. No test
caught it because none was asked for: the spec named how to verify a helper, not the
requirement, and the builder verified what it was told. The fix tests the notices as members
read them and a Production start on only what ships (`fc52621`, `88213df`).

### A rename checked by a grep that could not see everything

Change spec 0007 renamed Foo Calendar to Vacas, and its "done" was a grep finding the old
name nowhere but the records of the rename. The grep held, yet the independent review found
`subject=Foo%20Calendar` in a test case: URL-encoded, so the pattern never matched it. Its
probes found more that a rename could quietly undo. Putting `FooCalendarDb` back in the
shipped `appsettings.json` left every test green, because each test host sets the connection
string itself, the same blind spot as 0006's shipped contact. Renaming the telemetry source
or an attribute back passed too, because the tests read those names from the constants they
were meant to check. The fix reads the shipped file and writes the operator-facing names out
in the tests (`bab4b63`), and the spec's grep now matches encoded forms.

### A look checked where someone thought to look

Change spec 0008 fixed the look and drew absences by color and pattern. Its independent
review found four things the build's checks had no way to see:

- **Forced colors.** Windows High Contrast replaces author backgrounds, and the fills, the
  hatch, the legend's swatches and the own row's tint went with them: the calendar showed no
  absences. The letters they replaced were text and had survived it. Neither the spec nor
  ADR 0023 considered the mode, so no requirement asked and no test looked. UI-13 now says
  they stay visible, and an e2e test emulates the mode and reads each one's color and
  outline (`97a65b5`).
- **The holiday surface.** The contrast test checked every pair it was given, and the list
  was written from the tokens, not from where things are drawn: a run stays painted through
  another region's holiday (HOL-9), so fills lie on its tint, which the list held only to
  ink and today's marker. Other came to 2.74:1 there. The own row was checked against
  `row-mine`, an opaque stand-in that nothing drew. The test now holds fills to the holiday
  tint and composites the own row from the grid's own percentage, and fails on any color
  token that is not a literal pair, listed or not (`fc4de45`).
- **The font race.** The header's controls were as wide as their text, so they moved when
  Source Sans 3 replaced the fallback, and the e2e driver, which measures an element in one
  round trip and presses it in the next, pressed beside a button. It passed locally because
  this machine's fallback, Noto Sans, is narrower than CI's DejaVu Sans, and four commits
  went red on master (`2f1f01a`, `5a054e4`, `c72e005`, `dc33f6b`) before `8db5808` made the
  click wait for fonts and left the movement. Nothing measured the layout, and a check that
  passes on one machine's fonts says nothing about another's. The controls now have fixed
  widths, and a test forces the fallback face and fails if anything in the header or
  toolbar moves or a label stops fitting (`1806b77`); a click that times out on fonts says
  so (`17ee23f`).
- **The drawing no test read.** UI-2's tests checked which runs exist and what they hold,
  never how they are painted: inverting the hatch, swapping two types' classes, dropping the
  fills' background or giving every "Who's off today" swatch the holiday's passed every
  test. The e2e suite now seeds each kind of absence and reads each run's and swatch's
  computed style, and each of those mutations fails it (`634c7bf`).

The owner's decisions on the first three are [ADR 0025](decisions/0025-look-adjustments-after-review.md).

### Dialogs nothing opened

Change spec 0009 carried the look to the dialogs, forms, admin pages and profile. Its
independent review broke the code in 24 ways, and the checks caught 3:

- **How a dialog behaves.** A Cancel, ×, backdrop or Escape that closed nothing, a
  confirmation that started with the focus on Delete, and one whose Cancel confirmed all
  passed every check. The spec reworked every dialog and asked for no test of any, and the
  only flows that opened one pressed its main button. UI-14 now asks, and end-to-end flows
  close the onboarding, absence and bank holiday dialogs and the profile's confirmation each
  way, check where the confirmation's focus starts and that nothing but its confirming
  action confirms (`b0960ea`). The default button's comment said Return pressed it, and
  nothing did; Return does now, with a flow that holds it (`11255e7`).
- **Labels.** A label no longer tied to its field passed too: no test read a field's name.
  The flows now read every visible field's name from the browser's accessibility tree, a
  placeholder not counting. They found no dialog with a name at all (`b0960ea`), seven
  fields on the admin pages with none (`77ff86e`), and the absence's time fields no longer
  read with their time zone once it left their labels (`e04d0f2`).
- **A Done-when that contradicted its own section.** The spec's grep for
  `border-border-strong` allowed only swatches, the theme control and the scroll buttons,
  while its section C kept the popovers' and selects' panels outlined. The build followed C,
  so the grep found what the spec had asked for. A check written as a list of exceptions has
  to be read against the sections it checks; the owner accepted the panels
  ([ADR 0028](decisions/0028-dialog-keys-and-checks-after-review.md)).
- **"Set up profile" moving as the font arrives.** UI-13's flow ran only once a profile
  existed, so the one control shown before never was measured; a flow before onboarding now
  measures it (`4c6a322`).

The review also found text drawn in a faded token no contrast pair checks, now refused by
the contrast test (`82c4eb1`), and the source list's current section lost under forced
colors (`1861608`). The owner's decisions are
[ADR 0028](decisions/0028-dialog-keys-and-checks-after-review.md).

The faded-token check looked only at text colors. Text faded with the whole element on hover
(`hover:opacity-70` on the "Delete" buttons and a clickable day's header) passed it, until a
test refusing any hover, focus or active opacity was added (`f5dd6a3`). Escape with the
region list open in a dialog closed the dialog too; a flow now holds that it closes only the
list (`ed601ef`).

**A commit with another's message.** `e04d0f2` holds the time fields' description by their
time zone; its message is an old one, from step 3 of spec 0008. Its subject should read
`fix(web): describe an absence's time fields by their time zone`. The fix session wrote its
message file and committed in one shell command. The privacy hook refused the whole command,
so the file was never written, and the commit that followed read an older file of the same
name. Its `Privacy-Review` trailer is right for its diff. The owner chose to leave
`master`'s history as it is and correct the record here. Write a message file in a step of
its own, and read it, before the commit that uses it.

### A hover no headless check could see

Change spec 0010 was six small details: margins, widths, the theme choice on the profile
page, label alignment, the required asterisk, and a hover on the search box. Its review
broke the code in 15 ways and the checks caught 7. Four of the eight it missed were the
spec's own Done-when items, measured by the build session and then held by no test: the
widths, the margins, the labels' line height, the theme control's absence from the header. Measuring a Done-when
item once is not checking it; the fixes made each a flow (`d6896fa`).

Two of the unnoticed probes went deeper than a missing assertion:

- **Hover styles never applied in the browser checks.** Headless Chrome reports
  `(hover: none)`, and Tailwind 4 puts every `hover:` utility inside `@media (hover: hover)`.
  No hover style was active in any end-to-end flow, so no flow could ever have seen one,
  right or wrong. DevTools cannot emulate that media feature; the e2e suite now launches
  Chrome with Blink settings that report a mouse, and the perf harness keeps the default so
  it stays comparable with its baseline (`d6896fa`).
- **A placeholder no contrast test read.** The browser's default placeholder is the text
  color at 50%, about 3.2:1 on `surface`, under UI-13's 4.5:1 since the first look. The
  contrast test read only tokens. Placeholders now take `secondary`, and a test refuses any
  placeholder color that is not a token held as text (`7d2b2bf`). Vitest handed the test
  an empty stylesheet until `vite.config.ts` let `index.css` through.

The review also found the theme choice out of reach without a profile, since the header
showed its Profile link only once one existed. The owner's decisions are
[ADR 0030](decisions/0030-after-the-review-of-change-spec-0010.md). During the build, CI's
restore began failing on a .NET advisory published that day against a transitive package;
it is pinned (`550a209`), as the SQLite build already was.

### Flows that only took the quick path

Change spec 0013 was built and reviewed in one session, with `/code-review` in place of a
fresh reviewer, and every new flow passed. The review found three defects that none of
them could reach, because each flow did its steps one after another with nothing in
flight:

- **"Find me" pressed while a year loads** set the scroll against the skeleton's one screen
  of rows, which the browser clamped near the top, and nothing scrolled again once the rows
  arrived.
- **Escape while the person dialog saved** unmounted it, and Vue drops an event emitted from
  an unmounted component, so the save landed and the table never reloaded.
- **Ctrl+K on the People page** left an open region panel floating with its focus gone. The
  calendar closed its panels; the shared component left that to each page, and the second
  page did not.

Each is now a flow that was seen to fail with its fix reverted: the first two hold a request
in the network with the DevTools `Fetch` domain, so the step under test happens while it is
in flight. Holding the request is what makes them deterministic, where a slowed network
would race.

### Checks that ran in one browser, or one machine

Change spec 0014 had two defects that every check here passed and that only another
machine or another browser would meet:

- **The fallback face.** The checks asked that every toolbar label fit in the face the page
  shows before the web font arrives. Here that face is Noto Sans; on CI's runner it is
  DejaVu Sans, which is wider, so the icons 0013 put in Sort and Filter cut three labels
  only in CI. It had happened once before (0025). The owner chose to drop that fit check
  ([0035](decisions/0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md)) rather than
  pin the face the browser checks use.
- **A click that does not focus.** Below 1366 px a toolbar control is wide while it has the
  focus. Chrome focuses a button on click, so a clicked icon grows under the pointer; Safari,
  and Firefox on a Mac, do not, and there the press shrank the control being left, slid the
  clicked one from under the pointer, and the click was lost. `/code-review` found it. The
  flow now imitates such a browser, cancelling the button's mousedown and taking the focus
  away, and failed until a pressed control was kept wide too.

Change spec 0015's review found the same blind spot from the other side: the flow read
"Find me"'s pulse once, right after the press, and never looked again. The pulse sat inside
the own row's overlay, which is built again whenever the row comes back, so a year loaded
or a search cleared replayed it with no press. The flow now pauses animations through the
DevTools `Animation` domain to read the pulse, lets it run out, and checks it does not come
back when the row is hidden and shown again.

### Flows that only scrolled from the middle

Change spec 0020 made the period grow as the scroll nears an end. Every flow passed and
every rule the spec named had a test that bit. The independent review still found two
defects and a test gap. Each was at an end of the period, where the flows never acted:

- **A middle-button pan near the start ran away into the past.** Chrome fires `scrollend`
  after each of the pan's instant writes, so the period grew on the left mid-pan. The pan's
  start position stayed where it was, so every mouse move landed back near the start. A
  700 px drag ended four years back.
- **A double click near an end paged 1.2 times.** The growth the second page needed cut the
  first page's smooth scroll. The carry-over written for that case was never reached in
  Chrome, so removing it failed nothing.
- **A find near an end had no flow.** The fix agent wrote one, and it found a third defect,
  one the review had missed. In the same tick, a growth reset the pulse's key and the find
  raised it, so the key came back to its old value. A pulse already running was kept rather
  than restarted. The key is now a count of finds.

The double-click flow then failed once in CI, at 1.13 pages. On a loaded machine, the first
frame of a smooth scroll can move nothing, and one quiet frame had been taken for rest.
Running the flow with the CPU throttled 4 and 8 times reproduced it, and rest now needs
three quiet frames. Running a timing flow throttled is now part of checking one.

### Two reads where one was needed

[ADR 0048](decisions/0048-end-to-end-files-run-at-once.md) split the end-to-end flows into
three files that run at once. The split passed three idle runs and a run held to four cores
here, then CI failed the no-scrollend flow once (`415b626`). The period read as grown had 19
months but ended on 2028-04-01. That is the old period's first day plus the grown period's
579 days. The helper that reads the period took the month labels and the number of days in
two DevTools evaluations, and a growth had landed between them. Nothing here caught it,
because the gap between two round trips is short on an idle machine. A runner with three
browsers and seven containers on four cores hit it. The helper now reads everything it
needs in one evaluation (`8ee62af`), and so does the one that reads where the view starts.

## Hooks and the privacy review

Advice in AGENTS.md is followed most of the time; the two things that must hold every time
are enforced by hooks in the shared [`.claude/settings.json`](../.claude/settings.json):

- **The Stop hook** runs `scripts/check.sh` (every check CI runs that does not need Docker,
  the end-to-end suite and the performance budget included, the budget only when the SPA,
  the harness or the driver changed since it last passed) when a session stops, unless
  nothing has changed since its last pass, and blocks the stop with the failing step and the
  end of its output. A check that still fails after Claude Code's cap of continuations ends
  the turn reporting the failure, not a success.
- **The commit hook** runs the `privacy-reviewer` subagent on every diff about to be
  committed that touches absence notes, as `.claude/privacy-paths.txt` defines it at HEAD,
  and lets the commit through only with a passed verdict for that exact diff, recorded in the
  message as `Privacy-Review: passed sha256:<diff hash>`. It reads every git command in a
  Bash call, however it is run, and refuses the ones that would commit something it has not
  reviewed (a rebase or cherry-pick of note commits, `git commit -a`).
- **What CI adds.** CI recomputes each pushed or pull-request commit's diff hash, merge
  commits included, and fails a commit that touches notes without a matching trailer. That
  catches a commit made outside Claude Code, or by a script the hook cannot see, that skipped
  the review without writing a trailer. It cannot tell a reviewed trailer from one computed
  by hand: `privacy-review.mjs` is public, and the hash only proves the trailer names that
  exact diff. Outside Claude Code the review is followed by convention (`privacy-review.mjs
  review`), and a pull request is read by a person before it is merged.

The note is singled out because it is the one free-text field, the one place the app's
promise to store no health data can leak ([ADR 0007](decisions/0007-no-special-category-data.md)),
and its rules (author only, never in an audit entry, a log, a trace or a metric) are easy to
break in a change that is about something else.

## Limits

- A review only sees what is written down. Decisions made in a session and not recorded can
  be removed as unsupported (`d6eab30`).
- The timing budget runs on shared CI machines: a cold load once measured 284 ms against a
  201 ms budget on a commit that changed no application code (`46c2a2c`'s run). A timing
  breach is now measured a second time before it fails, and every run's figures go to the CI
  job summary ([ADR 0018](decisions/0018-agent-tooling-adjustments.md)); the DOM budget is
  deterministic.
- The privacy reviewer is a model reading a diff. It narrows what reaches `master` unreviewed;
  it does not replace the tests that pin ABS-9, AUD-2 and the projection.
