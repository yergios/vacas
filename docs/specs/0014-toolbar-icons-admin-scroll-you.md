# 0014. The toolbar on the page, icons when narrow, the admin scroll bar, and "You"

- Status: Done
- Amended after its `/code-review` (2026-12-17): a control being pressed keeps its full width
  too, since Safari and Firefox on a Mac do not focus a button on click. The UI-18 flow
  imitates such a click.
- Date: 2026-12-16
- Requirements added or changed: UI-18 (the toolbar's controls shrink to icons), UI-19 (the
  own row's bar and "You" tag), UI-20 (the admin pages' scroll bar). See
  [SPEC.md](../../SPEC.md).
- Decisions: [0035](../decisions/0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md)

## Goal

CI passes again. On a narrow window the calendar's toolbar stays one row, with search, Sort
and Filter as icons that grow when used. The toolbar sits on the page rather than on the
header's gray. The admin pages scroll at the window's edge. A member's own row is easier to
spot.

## Non-goals

- The widths of search, Sort and Filter on a wide window (264 px, 0029), and what each label
  says.
- The admin pages' search boxes, which keep their width (UI-16).
- Phones ([0027](../decisions/0027-designing-for-phones-later.md)).
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. No fit check in the fallback face (`tools/e2e/flows.test.mjs`)

- `assertHoldsStill` stops asserting that labels fit in the fallback face; it still asserts
  that every control keeps its place and width in both faces, and fits in the web font.
- The Sort and Filter flow stops asserting anything about the fallback face's fit.

### B. "Find me" and "Go to today" at one width (`HomeView.vue`)

- Both take one fixed width, as wide as "Go to today" needs in either face. A flow asserts
  the two widths are equal.

### C. The toolbar on the page (`HomeView.vue`)

- The toolbar is a `header` row in the page's column, no longer a full-window band: no
  chrome background, no lower border, no negative margins. It sits 16 px under the app
  header, as the grid sits 16 px under it. Its controls are unchanged.
- The flow that measures the toolbar asserts its background is transparent.

### D. Icons when narrow (`HomeView.vue`, `SearchField.vue`, `PopoverButton.vue`, UI-18)

- Below a 1366 px window, search, Sort and Filter are each a square of the control height,
  showing only their icon, centered. The toolbar stays one row.
- A control is full width while the focus is in it, while its panel is open, and (the
  search box) while it holds text. The width changes at once, not eased: a panel is placed
  when it opens, and one opened while its button still grew would open where the button
  had been.
- What shows at the narrow width follows the control's own width (a container query), so
  the components know nothing of 1366 px: the page sets the widths. The label, the chevron,
  the placeholder and the shortcut hint are not drawn while the control is narrow. Sort's
  and Filter's buttons keep their label as their accessible name.
- Collapsed, Sort shows a dot when its setting is not "Me first, then name", and Filter
  when it is narrowed (its label is not "Filter"). Below 1366 px Filter's tooltip is its
  label even when that is "Filter", and the search box's tooltip is its name and shortcut.
- The row wraps, its right group whole, only when the icons do not fit either.
- The UI-13 toolbar flow changes: at 1280 px the six controls are one row, the left three
  squares; with the search box focused it is 264 px and the row is still one row; at 600 px
  the right group wraps whole. A UI-18 flow covers the rest: each control growing while
  focused, open or holding text, the dots, the tooltips, Ctrl+K growing the box.

### E. The admin scroll bar (`AdminLayout.vue`, UI-20)

- The section's scroll region reaches the window's right edge, the header's lower edge and
  the footer's upper edge, with padding that keeps its content where it was. The sidebar
  does not move.
- A flow asserts the region's right edge is the window's, its top the header's bottom, and
  that the People table's right edge is where it was: 24 px inside the window at 1920 px,
  and the margin that holds the page to 1920 px besides at 2400 px.

### F. "You" on the own row (`CalendarGrid.vue`, UI-19)

- The own row's name cell has a 3 px ink bar down its left edge, and a "You" tag after the
  name: `text-xs`, today's red for text and a 1 px outline, the control radius. The name is
  cut before the tag is. Under forced colors the row keeps its outline (UI-13).
- `theme.spec.ts` holds today's red as text on the own row's name cell ("mine over
  sidebar") to 4.5:1.
- A flow asserts the tag is on the member's row only, reads "You", is in today's color, and
  the bar is there.

### G. Documentation

- `SPEC.md`: UI-18, UI-19, UI-20.
- `docs/user-guide.md`: the narrow toolbar and the "You" tag.
- `CHANGELOG.md`, Unreleased.
- `tools/e2e/README.md`: the flow list.

## Order of work

1. This spec and 0035, with `SPEC.md`'s pending list naming 0014.
2. A: CI passes again. Pushed on its own.
3. B and C.
4. D: its flow seen to fail, then the change.
5. E: its flow seen to fail, then the change.
6. F: its flow seen to fail, then the change.
7. G. This commit also marks this spec Done.

## Done when

- `scripts/check.sh` passes, and CI on the pushed commits.
- Each new flow was seen to fail before its change.
- `/code-review` has run on the result and what it found is fixed or answered.

## Open questions

None. The owner answered on 2026-12-16: drop the fallback fit check, collapse before
wrapping, the row's gray rather than the controls' fills, and the bar and "You" tag in
today's red.
