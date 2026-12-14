# 0010. Small details after spec 0009: margins, widths, the theme on the profile, labels

- Status: Done
- Amended after its review by [ADR 0030](../decisions/0030-after-the-review-of-change-spec-0010.md)
  and the fixes that followed (2026-12-14):
  - accepted as built: Sort may be cut in the fallback face with its label as its tooltip;
    the no-profile state has a UI-12 flow of its own; the profile page's states share one
    column; the icon transitions `scale`; the asterisk ends about 5 px from its field;
  - the header's Profile link for everyone, the header's and footer's padding inside the
    1920 px limit, placeholders in `secondary`, and tests for what the review's probes
    broke unnoticed.
- Date: 2026-12-14
- Requirements added or changed: UI-12 (the choice is made on the profile page, not in the
  header). See [SPEC.md](../../SPEC.md).
- Decisions: [0029](../decisions/0029-light-and-dark-chosen-on-the-profile.md)

## Goal

Six details the owner asked for after spec 0009:

- the calendar page lines up with the header and footer;
- the toolbar's three left-hand controls are one width;
- light and dark are chosen on the profile page;
- the search box answers the pointer;
- a form's labels sit level with their fields;
- a required field's asterisk sits close to its field.

## Non-goals

- The two Add buttons. They are already one width, 168 px, at every window size (0029).
- The calendar grid's own geometry (`lib/gridGeometry.ts`, `CalendarGridRow.vue`).
- How the theme is stored or applied: `lib/theme.ts`, the shell's inline script and the
  `vacas:theme` key stay as [0024](../decisions/0024-light-and-dark-chosen-in-the-browser.md)
  has them.
- Phones ([0027](../decisions/0027-designing-for-phones-later.md)).
- Verifying how it looks. Visual checks are the owner's (AGENTS.md). No requirement covers
  where a label sits on its line, and none is added.

## What is wrong now, measured at a 1440 px window

- The header's and footer's contents start 24 px in (`px-6` inside `max-w-[1920px]`). The
  calendar page (`HomeView.vue`'s root) has no side padding: its scroll buttons and its
  legend start at 0, the grid at 42 px.
- Search is 224 px wide, Sort 308 px and Filter 248 px.
- The theme segments are 88, 68 and 64 px.
- `.form-grid > label` in `styles/index.css` sets `line-height: var(--control-h)` and then
  `@apply text-sm`. The `@apply` comes later, so its own line height wins, and the computed
  value is 20 px against a 30 px control. Every form label sits at the top of its row instead
  of on the control's center line.
- A required label's asterisk is part of the label, so the label column is as wide as
  "Display name*", and the asterisk sits a full 12 px column gap from its field, further than
  a label without one appears to.

## Changes

### A. The calendar page's side margins

`HomeView.vue`'s root gets the header's side padding, `px-6`. The grid, its scroll buttons,
the empty message and the legend row then start where the header's and footer's contents do.
The toolbar band still spans the whole window: its `w-screen ml-[calc(50%-50vw)]` is
measured from the padded content box, which stays centered, so it still reaches both edges.
Check that it does, and that no horizontal scrollbar appears.

### B. One width for search, Sort and Filter

- `#personSearch`, Sort's `PopoverButton` and Filter's are all `w-66` (264 px).
- Sort's button carries its label as its tooltip (`data-tooltip`), so a label cut under a
  fallback font can still be read in full. Filter keeps its tooltip as it is.
- The comment above the two buttons in `HomeView.vue` is rewritten to say this:
  - the one width;
  - why: 0029;
  - that it still keeps the font's arrival from moving anything (UI-13).
- UI-13's font-arrival test still passes unchanged.

### C. Light and dark on the profile page (UI-12)

- **The test first.** The UI-12 flow in `tools/e2e/flows.test.mjs` finds the control in the
  profile page's Appearance section, not in `header [aria-label="Theme"]`, and navigates there
  first. Run it and see it fail before moving the control.
- **A component of its own, `ThemePicker.vue`.** It takes the segmented control and its
  script (`THEME_OPTIONS`, `storedTheme`, `chooseTheme`) out of `AppHeader.vue`, unchanged
  apart from these:
  - **one width**, `w-20` (80 px), for all three segments. That holds "System" in DejaVu Sans
    bold with its padding;
  - **named by the section's heading** through `aria-labelledby`, not `aria-label="Theme"`.
  It keeps `aria-pressed` on each segment, and applies the choice on the click.
- **The profile page** gets a section headed "Appearance" (an `h5`, like "Delete profile"),
  holding the picker, with one line of secondary text under the heading: "Kept in this
  browser only." It is shown in all three of the page's states:
  - while loading, after the skeleton;
  - with a profile, between the absence totals and "Delete profile", which stays last and
    below its rule;
  - without a profile, after "Set up profile".
- **`AppHeader.vue`** loses the control, its script and the comment about it. The comment on
  the right-hand container still holds for what is left.
- **The e2e test** must exercise the no-profile state as well, if the flow can reach one
  without a new fixture. If it cannot, say so in the commit message instead.

### D. Labels level with their fields, and the asterisk close to its field

- **`.form-grid > label`** in `styles/index.css`: the line height is set after the `@apply`,
  or in the same `@apply` as `text-sm/(--control-h)`, so the computed value is the control's
  height. The comment above the rule already says it is meant to be.
- **A required mark class, `.required-mark`,** in the same layer, for the asterisk:
  - `.form-grid > label` becomes `position: relative`;
  - its `.required-mark` is placed absolutely just past the label's right edge, in the
    column gap, with `margin-left` about 1 px;
  - the label's words then line up with the other labels' words, and the asterisk sits about
    3 px from its field;
  - the color, `text-error`, moves into the class.

  All twelve spans (`class="text-error ml-0.5" data-tooltip="Required"`) use the class
  instead:
  - `ProfileForm.vue`;
  - `AddAbsenceModal.vue`;
  - `AddBankHolidayModal.vue`;
  - `AdminPeopleView.vue`.

  They keep their `data-tooltip="Required"` and stay inside the label, so each field's
  accessible name is unchanged and UI-14's test of names still passes.
- Check that the tooltip on a placed asterisk still opens on hover.

### E. The search box answers the pointer

On hover:

- the search field's background eases to `surface`;
- its magnifier icon eases from `secondary` to `ink` and grows to 110%.

The details:

- **The timing:** 150 ms, from the wrapper with `group` / `group-hover:`.
- **Only those properties are transitioned:** background color on the field, color and
  transform on the icon. `.field` deliberately transitions nothing, so that focus, drawn with
  `border-color` and `box-shadow` (the `focus-visible` rule in `index.css`), stays instant. A
  transition on either of those properties would animate focus too.
- **Under `prefers-reduced-motion: reduce`** the icon does not grow (`motion-reduce:`). The
  color change stays, because it is not motion.
- **Contrast:** the placeholder and the shortcut hint on `surface` must still pass UI-13's
  contrast test. If `secondary` on `surface` is not already among its pairs, add it.
- **No opacity:** nothing fades. The hover test of UI-13 refuses `hover:opacity-*`.

### F. Documentation

- **`SPEC.md`**, UI-12: "…unless the member chooses Light or Dark on the profile page" in
  place of "in the header", with 0029 cited beside 0024.
- **`docs/user-guide.md`**, the paragraph on light and dark: the choice is on the profile page,
  under Appearance, with or without a profile.
- **`CHANGELOG.md`**, Unreleased:
  - **Changed:** the theme's new place; the toolbar's widths; the calendar's margins; the
    search box's hover.
  - **Fixed:** label alignment; the asterisk's gap.
- **This spec:** status Done, its row in `docs/specs/README.md` Done, and `SPEC.md`'s pending
  list back to none.

## Order of work

Each step is its own commit and leaves `scripts/check.sh` passing. A commit the hook says
touches notes is staged in a command of its own and carries the trailer it is given
(AGENTS.md). `AddAbsenceModal.vue` contains the word "note", so step 4 may need the review.

1. A and B: the calendar page's padding and the toolbar's widths.
2. C: the UI-12 test changed and seen to fail, then `ThemePicker.vue`, the profile section and
   the header without it.
3. E: the search box's hover.
4. D: the label line height, `.required-mark`, and the twelve asterisks.
5. F. This commit also marks this spec Done.

## Done when

- At a 1440 px window:
  - the calendar page's scroll button, grid frame and legend start at 24 px, as the header's
    name does;
  - the toolbar band still spans the window, with no horizontal scrollbar;
  - search, Sort and Filter are each 264 px.
- At a 1920 px window, search, Sort and Filter are on one row.
- On every `.form-grid` label, the computed line height equals the control height.
- `git grep -n 'text-error ml-0.5' -- src/Web/src` finds nothing.
- `git grep -n 'aria-label="Theme"' -- src/Web/src` finds nothing, and the header has no
  theme control.
- The UI-12 end-to-end flow chooses Dark on the profile page and passes.
- `scripts/check.sh` passes, and CI is green on `master`.
- Checked by the owner, in light and in dark:
  - the margins;
  - the widths;
  - the Appearance section;
  - the labels and asterisks;
  - the search box's hover.

## Open questions

None. Answered by the owner on 2026-12-14:

- 264 px for all three, with Sort cut under a fallback font;
- the Add buttons left as they are;
- the theme on the profile page, shown with or without a profile.
