# 49. No features for screen readers alone

- Status: Accepted
- Date: 2026-12-26
- Amends: [0044](0044-after-the-review-of-change-spec-0019.md) (a refusal is no longer
  heard; the tooltip is no longer the field's description), and UI-14, UI-25 and the
  dialogs' and time fields' descriptions that the flows read

## Context

The owner's accessibility requirement was read as covering screen readers, and features
were built and tested for them:

- **Find date's refusal was heard.** A hidden live region spoke why Enter refused a text,
  and was also the field's accessible description, keyed per refusal so a second Enter
  spoke again (0044).
- **A tooltip was its anchor's description.** `AppTooltip` added its id to the anchor's
  `aria-describedby` while shown, and took it off again, keeping any id the anchor had of
  its own.
- **Dialogs and the time fields were described.** A confirmation's message was its dialog's
  description, and each time field was described by the time zone shown beside it.

On 2026-12-26 the owner said that the requirement meant an interface that is intuitive,
with good contrast and clear animations and effects. It did not mean that blind people
would use the app with a screen reader, and it should not add complexity. A screen-reader
announcement of where a find went, asked for that day, was taken out again before it was
committed.

## Decision

- **Nothing is built for screen readers alone.** No live regions, no text hidden for
  screen readers, and no descriptions wired up for them. New work and reviews do not ask
  for them.
- **Removed:**
  - Find date's live region and its description. A refusal is still shown: the field turns
    red and the preview says why.
  - The tooltip's `aria-describedby` bookkeeping in `AppTooltip`. Tooltips show as before.
  - `AppModal`'s `describedBy` and the confirmation's use of it.
  - The time fields' `aria-describedby`. The zone is still written beside each one.
  - The flows' checks of what is said and of descriptions. They now check what is shown
    instead.
- **Kept, because it costs nothing and the checks find controls by it:**
  - the names of fields and icon buttons (UI-14), and `aria-invalid`, which draws the red
    border;
  - the grid's roles, counts and indexes, which the flows and the perf harness read;
  - the two labels that are only there to name a control ("Year in view", "Region");
  - `role="dialog"` and `aria-modal`, which the flows find dialogs by.
- **Still in scope:** contrast, forced colors, focus that can be seen, the keyboard, and
  reduced motion.

## Alternatives considered

- **Removing every ARIA attribute,** names and grid roles included: the checks find
  controls by name, read the period from the grid's counts, and measure it through them.
  Every hook would need rewriting, for no gain to anyone.
- **Keeping what was built,** and adding nothing more: the live region, the description
  bookkeeping and their tests have to be maintained for an audience the app does not have.

## Consequences

- Find date, the tooltip and the dialogs have less code. The flows assert what a sighted
  user sees.
- A screen-reader user gets less than before: no spoken refusal, and no tooltip text or
  confirmation message as a description. That is the owner's choice.
