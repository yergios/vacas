# 28. Dialog keys, and the checks that hold them, after the review of change spec 0009

- Status: Accepted (implementation in the fixes to [change spec 0009](../specs/0009-the-look-for-dialogs-forms-admin-and-profile.md))
- Date: 2026-12-09
- Amends: [0026](0026-shared-controls-and-the-rest-of-the-look.md) (where a destructive
  button sits, and what the default button answers to)

## Context

The independent review of change spec 0009 (2026-12-09) found the build faithful to the spec,
with a few deviations and four questions for the owner:

- **Where a destructive button sits.** 0026 put a destructive action alone at the left.
  The build put it there only when it is not the row's last button. A confirmation's Delete
  is the confirming action, so it stays rightmost, where the spec's section on
  `ConfirmDialog` put it.
- **Other deviations:**
  - the popovers' and selects' panels kept their outline, as the spec's section C said, which
    its "Done when" grep did not allow for;
  - the large dialog size became 576 px wide (it was 768), because the form layout stretched
    across the old width;
  - the admin pages and the profile gained the header's side padding;
  - the profile page scrolls on its own.
- **Cancel after the list.** Opening one absence from a day's list and pressing Cancel closes
  the dialog, as the × does, not returning to the list.
- **The default button answered to nothing.** Its comment said it is what Return would take,
  but Return did nothing in any dialog.
- **The tests caught 3 of 24 mutations.** A Cancel, a ×, the backdrop or Escape that closes
  nothing; a confirmation that starts focus on Delete, or whose Cancel confirms; a label no
  longer tied to its field; and "Set up profile" moving when the font arrives. All passed
  every check.

## Decision

- **The deviations are accepted** as built. Spec 0009 carries a note saying so.
- **A destructive button sits at the left of a row of actions, unless it is the confirming
  action of a confirmation,** which stays rightmost, with the focus starting on Cancel.
- **Cancel closes the dialog**, as the × and Escape do, wherever it was opened from.
- **Return in a dialog's field presses its default button** when that button is enabled, as
  on a Mac. It does not when the field is a textarea, where Return is a new line, or while an
  input method is composing. A focused button answers Return itself. A confirmation's
  confirming action is never a default button, so Return there presses only what has focus,
  which starts as Cancel.
- **Tests hold what the review could break unnoticed**, under a new requirement, UI-14:
  - how a dialog closes;
  - Return;
  - a dialog's name and role;
  - where a confirmation's focus starts, and that its Cancel does not confirm;
  - that every visible field in the profile, admin and dialog forms has an accessible name.

  UI-13's test of movement while the font arrives also measures "Set up profile".

## Alternatives considered

Offered on 2026-12-09 and declined:

- **Reverting the narrower dialogs** to 768 px.
- **Cancel returning to the day's list** when the absence was opened from it.
- **Rewording the comment** and leaving Return doing nothing.
- **An end-to-end flow for the admin pages** (pagination, sorting, the people form shown only
  with `PeopleManage`). Not now. The API refuses what the form would send without the
  permission (AUTH-3), and UI-10 holds who reaches the pages.

## Consequences

- Return can save an absence from its date field. That is what the default button is for:
  Save is enabled only when the form is valid, and Escape or Cancel still leave without
  saving.
- Admin pages still have no end-to-end test of their own.
