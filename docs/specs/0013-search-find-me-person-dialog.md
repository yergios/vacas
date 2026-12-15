# 0013. One search box everywhere, icons in Sort and Filter, "Find me", and the person dialog

- Status: Done
- Amended after its `/code-review` (2026-12-15): "Find me" pressed while a year loads scrolls
  once the rows are there; the person dialog does not close while it saves; Ctrl+K closes
  the People page's open region panel. Each has a flow.
- Date: 2026-12-15
- Requirements added or changed: UI-16 (the search shortcut), UI-17 ("Find me"); UI-14's
  dialogs now include the person dialog. See [SPEC.md](../../SPEC.md).
- Decisions: [0034](../decisions/0034-one-search-box-find-me-and-the-person-dialog.md)

## Goal

The calendar, People and Audit log search boxes look and behave alike and are each reached
with Ctrl+K. Sort and Filter carry an icon. "Find me" brings the member's own row into view.
Adding or editing a person happens in a dialog, so nothing sits under the table's scroll
bar.

## Non-goals

- What a search matches (PPL-7, PPL-9, AUD-4, the calendar's fuzzy match).
- The widths of the calendar's search, Sort and Filter (264 px, 0029), and the toolbar's
  one row (0031).
- What the person form asks for, or who may use it (PPL-5).
- Shortcuts for the Add buttons (0034).
- Phones ([0027](../decisions/0027-designing-for-phones-later.md)).
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. One search box (`SearchField.vue`, UI-16)

- **The component.** The calendar's search box moves into its own component: the input
  (`type=search`), the magnifier, the hover (surface background, the icon to ink and a
  little larger, not larger under reduced motion), the shortcut hint while empty, and Escape
  to clear. It takes the input's id, its accessible name and placeholder, and its width.
- **The shortcut.** The component binds Ctrl+K (⌘K on a Mac, and either modifier on any
  machine), focuses and selects the box, and shows the key its own machine wants. It does
  nothing while a dialog is open, which it asks of the page (every dialog is an `AppModal`,
  marked `aria-modal`), so a dialog a page adds later is covered without a change here. It
  emits an event before it focuses, which the calendar uses to close an open Sort or Filter
  panel.
- **Where.** The calendar (`#personSearch`, as now, for the perf harness and the checks),
  the People page and the Audit log, each with its present width, name and placeholder.
- **The tests first.** A flow tagged UI-16 presses Ctrl+K on each of the three pages and
  asserts the search box has the focus; with a dialog open, it asserts the focus stays in
  the dialog. Seen to fail on the admin pages before the change. UI-13's hover flow checks
  the icon on each page.

### B. Icons in Sort and Filter (`PopoverButton.vue`)

- **The slot.** `PopoverButton` takes an optional icon, drawn before the label, the label
  still truncated and the chevron still at the right edge.
- **The icons.** Sort gets up and down arrows, Filter a funnel, both in the secondary color
  like the magnifier, both `aria-hidden`, so the buttons' names do not change.
- **The test.** UI-13's flows on Sort's and Filter's labels still pass: every label fits in
  the web font at 264 px. If one no longer fits, stop and report it rather than widening
  anything. Reported: Sort's "Off today first, then name" was 5 px too long, and the owner
  chose to let it be cut in the web font as in the fallback face (0034). The flow allows that
  one label, and no other, to be cut.

### C. "Find me" (`HomeView.vue`, `CalendarGrid.vue`, UI-17)

- **The button**, `btn`, left of "Go to today". Without a profile it is disabled and its
  wrapper's tooltip says "Set up your profile first!", as the Add buttons do.
- **What it does.** Clears the search box and the region filter, keeps the sort and the year,
  and scrolls the grid vertically so the member's own row is centered in it, or as near as
  the grid's ends allow. The horizontal position stays.
- **The grid.** `CalendarGrid` exposes `scrollToMine()`, beside `scrollToToday()`.
- **The tests first.** A flow tagged UI-17 types a search that hides the member's row, and
  sets a region filter that hides it, clicks "Find me", and asserts the box is empty, the
  filter is cleared and the row is inside the grid's visible area. Seen to fail before the
  button exists. UI-13's page edges flow still finds the legend's row.

### D. The person dialog (`AdminPeopleView.vue`, `PersonDialog.vue`)

- **The dialog.** The add and edit form moves into an `AppModal`, titled "Add person" or
  "Edit person", with Cancel and the default button in its footer, as the absence and bank
  holiday dialogs have. Its fields and their ids stay.
- **Opening it.** "+ Add person" sits at the right of the table's toolbar row, before the
  stats year, only with `PeopleManage`. A row's Edit opens the dialog on that person. The
  side panel goes, and the table takes the page's width.
- **After saving** the dialog closes and the table and the people store reload, as now. An
  error stays in the dialog.
- **The tests.** A flow tagged UI-14 opens the dialog, asserts it is named by its title,
  names its fields and closes each way it offers without adding anyone. UI-14's admin
  fields flow waits for the region filter, not the form.

### E. Documentation

- **`SPEC.md`**: UI-16 and UI-17, each added with the step whose test names it, since the
  trace check refuses a test that names an unknown ID; UI-14 unchanged in words.
- **`docs/user-guide.md`**: Ctrl+K, "Find me", and the admin People page's dialog.
- **`CHANGELOG.md`**, Unreleased: Added, "Find me" and Ctrl+K on the admin pages; Changed,
  the admin search boxes, the icons, the person dialog.
- **This spec:** status Done, its row in `docs/specs/README.md` Done, and `SPEC.md`'s pending
  list back to none.

## Order of work

Each step is its own commit and leaves `scripts/check.sh` passing.

1. This spec and 0034, with `SPEC.md`'s pending list naming 0013.
2. A: the UI-16 flow seen to fail, then the component on the three pages.
3. B: the icons.
4. C: the UI-17 flow seen to fail, then the button.
5. D: the dialog and its flow.
6. E. This commit also marks this spec Done.

## Done when

- **Ctrl+K** focuses the search box on the calendar, People and Audit log pages, and not
  while a dialog is open, and a test holds it.
- **"Find me"** clears the search and region filter and brings the member's row into view,
  and a test holds it.
- **The person form** is a dialog that meets UI-14, and a test holds it.
- **The check:** `scripts/check.sh` passes, and CI is green on `master`.
- **Checked by the owner,** in light and in dark: the three search boxes, Sort and Filter's
  icons, "Find me", and the person dialog.

## Open questions

None. Answered by the owner on 2026-12-15:

- no Ctrl+A or Ctrl+B, and so no shortcut tooltips on the Add buttons;
- "Find me" clears the search and the region filter;
- "+ Add person" in the toolbar row, and Edit in the same dialog;
- built in this session, reviewed with `/code-review`.
