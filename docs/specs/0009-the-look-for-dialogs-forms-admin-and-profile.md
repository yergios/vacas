# 0009. The look carried to dialogs, forms, the admin pages and the profile

- Status: Done
- Amended after its review by [ADR 0028](../decisions/0028-dialog-keys-and-checks-after-review.md)
  and the fixes that followed (2026-12-09):
  - accepted as built: the panels of the popovers and selects keep their `border-strong`
    outline, as C says, so the "Done when" grep finds them too; the large dialog is
    `max-w-xl`; the admin pages and the profile have the header's side padding, and the
    profile scrolls on its own;
  - B, D: a `.btn-destructive` goes to the left of `.form-actions` unless it is the row's
    last button, a confirmation's confirming action;
  - D: Return in a dialog's field presses its enabled default button, and the tests of
    UI-14 (added) hold how dialogs close, their names, a confirmation's focus and every
    field's accessible name.
- Date: 2026-12-09
- Requirements added or changed: none. UI-13 already requires 3:1 for every fill on bank
  holiday columns, which the viewer's own row does not yet meet in dark mode; A makes it
  hold (see [SPEC.md](../../SPEC.md)).
- Decisions: [0026](../decisions/0026-shared-controls-and-the-rest-of-the-look.md),
  [0027](../decisions/0027-designing-for-phones-later.md)

## Goal

Every page looks like the calendar and the header: the dialogs, the forms, the admin pages
and the profile lose the structure left from the generated look. Every button and field in
the app is drawn by one set of shared classes. Choices made now leave the later phone change
a change in one place, not a rewrite.

## Non-goals

- Phones. No breakpoint, no `(pointer: coarse)` rule, no menu in place of the header's
  items, no full-screen dialogs. What this change does for phones is limited to the
  preparations [0027](../decisions/0027-designing-for-phones-later.md) lists.
- The calendar grid (`CalendarGrid.vue`, `CalendarGridRow.vue`, `lib/gridGeometry.ts`), except
  the one value in A. Its scroll buttons keep their own classes.
- A new color, token, typeface or radius. The palette of
  [0022](../decisions/0022-a-fixed-look.md) and [0025](../decisions/0025-look-adjustments-after-review.md)
  is unchanged.
- Changing what any form submits, what any endpoint returns, who may see a page, or what a
  dialog does on confirm.
- Removing what is shown only on hover today (the reasons on disabled buttons, the asterisk's
  "Required", the calendar's tooltip). That is the phone change's work; this change adds no
  more of it.
- Verifying how it looks. Visual checks are the owner's (AGENTS.md).

## Changes

### A. The viewer's own row over a bank holiday (UI-13)

- `theme.spec.ts`: `NON_TEXT` gains `"mine over holiday"` among the surfaces of each of the
  three `"mine over absence-…"` entries, the comment above it saying why: a run of the
  viewer's own stays painted through another region's holiday (HOL-9), and the row's tint
  covers both. At the current 6% the test fails, in dark mode, with Vacation and Other at
  2.93:1. Change the test first and see it fail.
- `CalendarGrid.vue`: `.calendar-mine` becomes ink at 4%. The test then passes: the lowest
  pair is Other at 3.03:1, dark. Nothing else in the grid changes.

### B. Shared controls

In `src/Web/src/styles/index.css`, in `@layer components`, beside the absence fills. Every
value comes from a token in `theme.css` or from the two properties below. Each class has a
comment saying what it is for, and the set's comment cites
[0026](../decisions/0026-shared-controls-and-the-rest-of-the-look.md) and
[0027](../decisions/0027-designing-for-phones-later.md).

**Control size.** On `:root`: `--control-h: 1.875rem` (30 px) and `--control-px: 0.75rem`.
Every button and field below takes its height and horizontal padding from them and from
nothing else. The comment says that touch sizing will be an override of these two and
nothing more ([0027](../decisions/0027-designing-for-phones-later.md)).

| Class | What | Look |
| --- | --- | --- |
| `.btn` | A plain button | Inline flex, centered; height `--control-h`, padding `--control-px`; `text-sm` semibold; `background` fill, 1 px `border-strong` outline, `ink` text, `rounded-control`; `surface` on hover; disabled at 40% opacity with no hover change |
| `.btn-default` | With `.btn`: the action Return would take on a Mac | `ink` fill, `background` text, transparent outline; ink at 85% on hover |
| `.btn-destructive` | With `.btn`: delete and the like | `error` text and outline on `background`; `error` at 10% on hover. Never filled, so a destructive action is never what the eye lands on first |
| `.field` | Text, number, date and time inputs, selects, and a button standing in for a select (`.select-trigger`) | Height `--control-h`, padding `--control-px`; `text-sm`; `background` fill, 1 px `border-strong` outline, `ink` text, `rounded-control`. On a `textarea`, the height is its rows' and the padding the same on all sides |
| `.form-grid` | A form, Mac preference-pane style | A grid of two columns, `max-content` and `minmax(0, 1fr)`. A label is in the first column, right-aligned, `text-sm` `ink`, vertically centered on its control's first line. The control is in the second. Whatever belongs under a control (a hint, a checkbox row, the actions) is in the second column too |
| `.form-actions` | A row of buttons ending a form or a dialog | Flex, right-aligned, a small gap; each `.btn` at least 5.5 rem wide; a `.btn-destructive` in it pushed to the left edge |
| `.list-table` | On the element around a `<table>`: a list, Mac style | The element has a 1 px `border` outline, `rounded-panel`, and scrolls sideways when the table is wider than it. The header row is on `chrome` with a hairline under it, `text-xs` semibold `secondary`. Rows have no rules and alternate `background` and `row-alt`. Cells have `--control-px` of horizontal padding. A cell with `.num` is right-aligned with tabular figures |

The `input { @apply text-base }` rule in `@layer base` goes: a field's size is `.field`'s.
The focus rule in `@layer utilities` is unchanged and still has to beat the outline color, so
`.field` sets its border color in the components layer, where the utilities layer outranks
it.

**Viewport height.** `h-screen` and `min-h-screen` become `h-dvh` and `min-h-dvh` in
`AppLayout.vue`, `ErrorLayout.vue`, `LegalView.vue` and `main.ts`. `AppModal`'s `80vh`
becomes `80dvh` (D). On a desktop these are the same height.

### C. The header, the toolbar and the shared pieces

The classes replace the utilities that drew the same thing. Every fixed width that UI-13 and
[0025](../decisions/0025-look-adjustments-after-review.md) set stays, as a utility beside
the class. The UI-13 end-to-end test that measures movement while the font arrives must still
pass unchanged.

- **`AppHeader.vue`**: "Set up profile" is `.btn`. The theme control keeps its segmented look,
  with its height from `--control-h`. The navigation links and "Sign out" are unchanged.
  Everything right of the deployment's name stays in one container, which is what will fold
  into a menu ([0027](../decisions/0027-designing-for-phones-later.md)). A comment there says
  so.
- **`HomeView.vue`'s toolbar**:
  - "Who's off today" is `.btn .btn-default`.
  - "+ Add absence", "+ Add bank holiday", "Go to today" and the legend's button are `.btn`.
  - The search field is `.field`, keeping its room for the icon and the shortcut hint.
- **`PopoverButton.vue`**: the trigger is `.btn`; the caret, the label and the `data-perf`
  hooks stay as they are.
- **`YearPicker.vue`**: the two arrows are `.btn`, square at `--control-h`. Their labels and
  `data-perf` hooks are unchanged.
- **`RegionSelect.vue`, `RegionFilterSelect.vue`**: the trigger is `.field .select-trigger`.
  Their panels are unchanged.
- **`AppSkeleton`** placeholders standing in for a field are `--control-h` tall, not `h-10`.

### D. Dialogs

**`AppModal.vue`**:

- It is a window: `background`, 1 px `border` outline, `rounded-panel`, `shadow-overlay`, at
  most `80dvh` tall. The backdrop is black at 40%, as now. It alone decides a dialog's width,
  height and position; no dialog sets its own.
- **Title band**: on `chrome`, with a hairline under it. The title is centered, `text-sm`
  bold `ink`. The × stays at the right, as a plain square icon button (`secondary`, `ink` and
  `surface` on hover, no outline), still labelled "Close". Its height comes from
  `--control-h`.
- **Body**: scrolls on its own, as now.
- **Button band**: on `background`, no hairline. It holds the `footer` slot, whose content is
  a `.form-actions` row.
- The unused `tabs` slot goes. Escape, the ×, the backdrop and the `close` event are
  unchanged, and so are `role` and `aria-modal`.

**The dialogs**: in every footer, the buttons have their natural width (at least 5.5 rem),
not a share of the row. A wrapper that carries a disabled button's tooltip wraps only that
button and takes its width.

- **`ConfirmDialog.vue`**: Cancel, then the confirming action, rightmost. Cancel is `.btn` and
  keeps the focus on open. The confirming action is `.btn .btn-destructive` when
  `destructive`, otherwise `.btn .btn-default`. The comment on why a destructive action is not
  filled stays, updated to the new order.
- **`AddBankHolidayModal.vue`**:
  - The fields are a `.form-grid`; "Repeats every year" is a checkbox row in its second
    column.
  - The footer has Delete (`.btn .btn-destructive`, left, when editing), Cancel (`.btn`, which
    emits `close`), and Add or Save (`.btn .btn-default`).
- **`AddAbsenceModal.vue`**, a privacy path: its commit goes through the privacy review.
  - The form view's fields are a `.form-grid`. The type's swatch stays beside the select.
  - "Specific time instead of full days" is a checkbox row in the second column.
  - Start and end time are two rows. The time zone is written after each time field in
    `text-xs` `secondary` (UI-6), not inside its label.
  - The long date under "When?" stays under its field.
  - The note's textarea is `.field`.
  - The footer has Delete (left, when editing), Cancel, and Add or Save, as in the bank
    holiday dialog.
  - **The list view**:
    - Each absence is a row, as now. Its delete control is the word "Delete" as a small text
      button in `error`, replacing the × with a "Delete" tooltip, so the window's × is the only
      × in it.
    - "+ Add another for this day" is unchanged.
    - The note and the time range in a row are unchanged: what a row shows, and to whom, does
      not change.
- **`WhosOffTodayModal.vue`**: no footer; the × closes it, as now. The list is unchanged
  apart from taking the new spacing.
- **`OnboardingModal.vue`**: the profile form (E), whose own actions row holds "Get started".
  No Cancel: the × closes it, as now.

### E. Forms and the profile

- **`ProfileForm.vue`**:
  - A `.form-grid`: Display name, then the region picker's two rows.
  - The error alert spans the second column.
  - A `.form-actions` row holds the submit button, `.btn .btn-default`, at its natural width.
- **`RegionPicker.vue`**: its two label and field pairs become rows of the grid it is placed
  in (`display: contents` or two rows, the build's choice), not a nested stack. The skeletons
  are `--control-h` tall.
- **`ProfileView.vue`**: one column, at most `max-w-xl`, left-aligned under a left-aligned
  heading like the admin pages'. The `-w-xlg` class, which Tailwind does not know and which
  left the column unbounded, goes. In order:
  1. The form, with "Save changes".
  2. A section headed "Absences in {year}", with the year picker, then a plain list of two
     rows: "Vacation" and "Other", each with its count in tabular figures: "1 day" or
     "N days". No tiles.
  3. Below a hairline, a section headed "Delete profile". One sentence says it removes the
     profile and cannot be undone, then the button, `.btn .btn-destructive`, at its natural
     width. The confirm dialog is unchanged.
  - The loading skeleton follows the same layout.
  - The "Set up profile" state's button is `.btn`.

### F. The admin pages

- **`AdminLayout.vue`**: the navigation is a source list:
  - a `sidebar` panel with a 1 px `border` outline and `rounded-panel`, still `w-44`;
  - items in `text-sm`, with no pills. The current item is `ink` with `background` text
    (inverted), the others `ink` text with ink at 8% on hover;
  - the content column shrinks, `min-w-0`.
- **`AdminPeopleView.vue`**:
  - The cards around the list and the form go.
  - The list and the form sit side by side only while they fit. Each has a basis and wraps
    under the other below it (flex with wrap, no breakpoint); the form's `mr-8` goes.
  - The filter row's search is `.field`; the year picker as in C.
  - The table is in a `.list-table`. The Vacation and Other columns are `.num`, header
    included; the sort buttons stay as they are.
  - "Edit" and "Delete" in a row stay text buttons.
  - Pagination's buttons are `.btn`.
  - The form is headed "Add person" or "Edit person" in `text-sm` bold, then a `.form-grid`,
    then a `.form-actions` row: Cancel (`.btn`, when editing) and Add or Save
    (`.btn .btn-default`).
- **`AdminAuditView.vue`**:
  - The card goes.
  - The filter row's search, action select and two dates are `.field`.
  - The table is in a `.list-table`; the sort buttons stay.
  - Pagination as on People.
- **`AdminBankHolidaysView.vue`**:
  - The year and region are `.field`; Sync is `.btn .btn-default`.
  - The results are unchanged.

### G. Documentation

- `docs/architecture.md`, where it describes `styles/`: the shared control classes in
  `index.css` and the two size properties, and that `AppModal` alone sizes a dialog, each
  citing [0026](../decisions/0026-shared-controls-and-the-rest-of-the-look.md) and
  [0027](../decisions/0027-designing-for-phones-later.md).
- `CHANGELOG.md`, under Unreleased, Changed:
  - dialogs, forms, the admin pages and the profile in the new look;
  - dialogs with a default action gain Cancel;
  - the profile's totals as a list, and deleting the profile in its own section.
- `docs/user-guide.md` needs no change: nothing it says about the profile, the dialogs or the
  admin pages stops being true. Check that, and do not commit an empty change.

## Order of work

Each step is its own commit and leaves `scripts/check.sh` passing. A commit the hook says
touches notes is staged in a command of its own and carries the trailer it is given
(AGENTS.md).

1. A: the contrast pair, seen to fail at 6%, and the tint at 4% (UI-13).
2. B and C: the classes, the size properties, `dvh`, and the header, toolbar and shared
   pieces moved onto them. Run the `perf` skill after this step and put its figures in the
   commit message.
3. D, except `AddAbsenceModal.vue`: `AppModal` and the other dialogs.
4. D: `AddAbsenceModal.vue`, through the privacy review.
5. E: the profile form, the region picker and the profile page.
6. F: the admin pages.
7. G. This commit also sets this spec's status to Done, its row in `docs/specs/README.md` to
   Done, and `SPEC.md`'s pending list back to none.

## Done when

- `theme.spec.ts` checks the own row's fills on a bank holiday, and the tint is 4%.
- In `src/Web/src`, `git grep -nE 'py-2\.5|\bh-(9|10)\b|-w-xlg|h-screen|[0-9]vh\b'` finds
  nothing.
- `git grep -n 'border-border-strong' -- 'src/Web/src/*.vue' 'src/Web/src/**/*.vue'` names
  only swatches (the legend's and "Who's off today"'s), the header's theme control and
  `CalendarGrid.vue`'s two scroll buttons.
- Every `<button>` in the SPA carries `.btn`, except these, which keep their own look:
  - the header's navigation links, "Sign out" and the theme control's segments;
  - `CalendarGrid.vue`'s scroll buttons;
  - `SortButton`;
  - the options inside popovers and selects;
  - the dialogs' × and the absence list's text "Delete";
  - text buttons drawn as links ("Edit", "Delete" in a table row, "+ Add another for this
    day").
- Every text, number, date or time input, select and textarea carries `.field`.
- No dialog sets its own width, height or position; `AppModal` has no `tabs` slot.
- The performance budget passes, and the `perf` skill's comparison with
  `tools/perf/baseline.json` shows no interaction slower than its budget allows.
- `scripts/check.sh` passes, and CI is green on `master`.
- Checked by the owner, in light and in dark:
  - the dialogs as windows, with the button order;
  - the forms' aligned labels;
  - the admin source list and tables;
  - the profile's single column;
  - the toolbar and header unchanged apart from control height.

## Open questions

None. Answered by the owner on 2026-12-09:

- shared classes, not components or classes repeated in each file;
- centered windows that keep the ×;
- Mac button order with a Cancel;
- the preference-pane form layout;
- the source list and striped tables;
- the profile's totals as a list, with deletion apart;
- the own row at 4%;
- phones as a change of their own, with the answers in
  [0027](../decisions/0027-designing-for-phones-later.md), prepared for here wherever that
  costs nothing on the desktop;
- the blurred background on phones only.

The control height (30 px), the title band on `chrome` with the × on the right, the inverted
current item in the source list, and right-aligned figures in tables follow from those
answers. They were set in this spec on the same day.
