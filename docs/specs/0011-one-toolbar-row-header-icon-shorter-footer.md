# 0011. One toolbar row, "Off today", the header icon, and a shorter footer

- Status: Done
- Amended after its review by [ADR 0032](../decisions/0032-after-the-review-of-change-spec-0011.md)
  and the fixes that followed (2026-12-15):
  - accepted as built: the component's file names kept, the header icon checked in UI-13's
    header flow, and `/LICENSE.txt` checked as still served;
  - a requirement of its own for the footer, UI-15, in place of the UI-11 tag; the
    unreleased changelog edited in place; the load error reworded; tests for the right
    group's wrapping and the icon's address under a sub-path.
- Date: 2026-12-15
- Requirements added or changed: UI-5 (the list is called "Off today"). See
  [SPEC.md](../../SPEC.md).
- Decisions: [0031](../decisions/0031-one-toolbar-row-the-header-icon-and-a-shorter-footer.md)

## Goal

Every calendar control above the grid fits on one row from a 1366 px window up. "Who's off
today" is called "Off today", and so is the sort option about it. The header shows the app's
icon. The footer carries only what a member of a hosted app needs.

## Non-goals

- "Go to today", which stays beside the legend.
- The widths of search, Sort and Filter (264 px, 0029) and of the Add buttons (168 px).
- What "Off today" lists (UI-5's rules), and what any sort does.
- The footer's attribution: the mark, the name and the copyright line stay as they are
  (0012, `NOTICE.txt`, `TRADEMARK.md`).
- Phones ([0027](../decisions/0027-designing-for-phones-later.md)).
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. The toolbar in one row (`HomeView.vue`)

- **The layout.** The toolbar row holds two groups, apart at its two ends:
  - search, Sort and Filter at the left;
  - "Off today", "+ Add absence" and "+ Add bank holiday" at the right, in that order.

  The centered middle slot and its two `flex-1` halves go. The row may still wrap below
  1366 px, and when it does the right group wraps as a whole, not one button at a time.
- **"Off today"** keeps `btn btn-default`, and gets a fixed width: as wide as "Off today"
  needs in Source Sans 3 and in DejaVu Sans, bold, with its padding. A fixed width keeps
  the font's arrival from moving anything (UI-13).
- **The comments** that explain the old centered layout are rewritten to say why the row is
  as it is now.
- **The test.** UI-13's flow that checks search, Sort and Filter on one row at 1920 px also
  checks, at a 1366 px window, that all six controls share one row and that nothing
  overflows the window. Break the layout to see it fail, for example by putting the middle
  slot back with `flex-1` halves, or by widening a button. Then restore it.

### B. "Off today" (UI-5)

- **The button and the dialog are renamed.** The button's label and `WhosOffTodayModal.vue`'s
  title become "Off today". The component's file name may stay; say so in the commit if it
  does.
- **The tests** that find it by its text (`tools/e2e/flows.test.mjs`, the UI-5 flow and any
  other) change first, and are seen to fail before the rename.
- **The docs.** `SPEC.md` UI-5, `docs/user-guide.md`, `tools/e2e/README.md`, and every other
  place in `src/`, `tools/` and `docs/` that names "Who's off today" as the UI, say "Off
  today". Decision records and finished change specs are history and keep the old name.

### C. The sort option

- **The label.** `SORT_OPTIONS`' "Absent today, then name" becomes "Off today first, then
  name". Its value stays `absentToday`: it is what `teamSortMode` stores (UI-8), and the
  perf harness's `sort-absent-today` hook is derived from it.
- **The test.** UI-13's flows on Sort's labels must still pass: every label fits in the web
  font at 264 px, and Sort may be cut in the fallback face, with its label as its tooltip
  (0029). If the new label does not fit in Source Sans 3 at 264 px, stop and report it rather
  than widening anything.

### D. The app icon in the header (`AppHeader.vue`)

- **The icon.** The full-color drawing, `public/favicon.svg`, sits before the deployment's
  name inside the same home link.
- **How it loads.** It is an `<img>` with `alt=""`, since the name beside it says everything.
  Its `src` goes through `appUrl()`, so a deployment under `ReverseProxy:PathBase` serves it
  from its sub-path. Content-Security-Policy's `img-src 'self'` already allows it; check the
  served page's console shows no refusal.
- **Its size.** Fixed, about 28 px, with a small gap before the name. It is sized in the
  markup, so the name does not move when the icon loads or when the web font arrives: UI-13's
  font-arrival flow measures the header.
- **The comments** in `AppHeader.vue` (the header is the deployment's own) and in
  `BrandMark.vue` (the full color is only the favicon) are brought in line with 0031.
- **The docs.** `TRADEMARK.md` and `docs/deployment.md` say the header shows the product's
  icon beside `Team:OrgName`, and the footer the product's attribution.

### E. The footer (`AppFooter.vue`)

- **The links.** After the attribution, in this order:
  - Help, to `docs/user-guide.md` in the repository, as Documentation was;
  - Privacy;
  - Terms;
  - Contact, kept by `Team:SupportUrl` (UI-11);
  - the version, linked to `CHANGELOG.md`, as now.

  Install, GitHub and License go, and with them any constant that only they used.
- **The test.** UI-11's flow, or the e2e flow that already reads the footer, asserts these
  links by text and order. Assert that the attribution is still there too: the mark, the
  product's name and the copyright line. Break it to see it fail, then restore it.
- **The docs.**
  - `README.md`, `docs/user-guide.md` and `docs/deployment.md` no longer mention a footer
    link that is gone.
- **What stays served.** `LICENSE.txt` is still served at `/LICENSE.txt`; nothing that serves
  it changes.

### F. Documentation

- **`SPEC.md`**, UI-5: "Off today" in place of "Who's off today", with 0031 cited.
- **`CHANGELOG.md`**, Unreleased, Changed:
  - the toolbar's row and the rename;
  - the sort label;
  - the header icon;
  - the shorter footer.
- **This spec:** status Done, its row in `docs/specs/README.md` Done, and `SPEC.md`'s pending
  list back to none.

## Order of work

Each step is its own commit and leaves `scripts/check.sh` passing. A commit the hook says
touches notes is staged in a command of its own and carries the trailer it is given
(AGENTS.md).

1. B and C: the tests changed and seen to fail, then the renames.
2. A: the toolbar's row and its test.
3. D: the header icon.
4. E: the footer and its test.
5. F. This commit also marks this spec Done.

## Done when

- **At a 1366 px window,** search, Sort, Filter, Off today and both Add buttons share one
  row, and the page has no horizontal scrollbar.
- **No "Who's off today"** in `src/`, `tools/` or the user guide:
  `git grep -n "Who's off today" -- src tools docs/user-guide.md` finds nothing.
- **The sort option** reads "Off today first, then name", and `absentToday` is still its
  value.
- **The header** shows the full-color icon before the deployment's name, and the font-arrival
  flow passes.
- **The footer's links** are Help, Privacy, Terms, Contact and the version, in that order,
  after the attribution. A test holds this.
- **The check:** `scripts/check.sh` passes, and CI is green on `master`.
- **Checked by the owner,** in light and in dark:
  - the toolbar row;
  - the header icon;
  - the footer.

## Open questions

None. Answered by the owner on 2026-12-15:

- one row from 1366 px;
- "Go to today" stays by the legend;
- the footer keeps Help, Privacy, Terms, Contact and the version;
- the full-color icon in the header.
