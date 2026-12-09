# 26. Shared controls, and the look carried to dialogs, forms, admin and the profile

- Status: Accepted, amended by [0028](0028-dialog-keys-and-checks-after-review.md) (a
  confirmation's destructive action stays rightmost; Return presses the default button)
- Date: 2026-12-09
- Change spec: [0009](../specs/0009-the-look-for-dialogs-forms-admin-and-profile.md)
- Amends: [0025](0025-look-adjustments-after-review.md) (the viewer's own row is tinted with
  ink at 4%, not 6%)

## Context

[0022](0022-a-fixed-look.md) fixed the look and carried it to the header and the calendar.
The profile page, the admin pages and the dialogs took the new colors and typeface and kept
their old layouts, an interim the owner accepted on 2026-12-08. What is left of the
generated look is in their structure:

- Dialogs are rounded cards with a corner ×. Their buttons stretch to share the footer, in an
  order that differs from one dialog to the next.
- The admin navigation is a column of rounded pills. Its tables sit in bordered cards, with
  rule lines between rows.
- The profile shows its totals as big-number tiles. "Delete profile" is a full-width red
  button directly under the form's Save.
- Every file builds its own controls. A filled button's classes are repeated in six files,
  and fields are 36, 40 or 44 px tall depending on the file.

The review of 0008 also left one case of UI-13 unmet. The viewer's own row is ink at 6% over
everything in it. Where one of their absences crosses another region's bank holiday, that
tint darkens fill and holiday alike, and in dark mode Vacation and Other fall to 2.93:1
against the holiday.

## Decision

- **Controls are a few shared classes** in `index.css`: a plain button, a default button, a
  destructive button, a field, a form layout, a row of form actions and a list table. Their
  sizes come from two custom properties, a control's height and its horizontal padding.
  Components use the classes and do not rebuild them from utilities.
- **Dialogs are centered windows and keep their ×.** The title sits in a band on `chrome`.
  Buttons sit at the bottom right at their natural width, in Mac order:
  - Cancel, then the default action, rightmost and filled;
  - a destructive action, when a dialog has one, alone at the left.

  A dialog with a default action gains a Cancel. Escape, the × and the backdrop still close
  every dialog.
- **Forms take the Mac preference-pane layout.** Labels are right-aligned in a column, with
  the controls in a column beside them and the actions right-aligned under the controls.
- **The admin pages get a source list and list tables.**
  - The navigation is a `sidebar` panel whose current item is inverted, ink with the page's
    color as text.
  - Tables lose their cards and rule lines and gain a header band, striped rows and
    right-aligned figures. Each scrolls sideways in its own frame when it is wider than its
    column.
- **The profile is a single column:**
  - the form;
  - the year's totals as a plain list;
  - then, apart from both, deleting the profile.
- **The viewer's own row is tinted with ink at 4%.** The contrast test checks the row's fills
  on another region's holiday as drawn.

## Alternatives considered

Offered on 2026-12-09:

- **Classes kept in each file**, as now. Declined: the drift that left the pages half
  converted would continue, and the next change to a control would touch twenty files.
- **Vue components for controls** (`AppButton`, `AppField`). Declined: a prop for every
  variant and a wrapper element around every control, where the problem is five kinds of
  control with one look each.
- **Mac sheets** dropping from under the header band. Declined for centered windows: new
  positioning and motion, and odd for a dialog as tall as the absence form.
- **No ×, as on a Mac sheet**, closed only by Cancel and Escape. Declined by the owner.
- **Stacked labels, as now.** Kept only for phones, later
  ([0027](0027-designing-for-phones-later.md)).
- **Keeping the profile's tiles.** Declined: big figures in tiles are the dashboard look being
  left.
- **Exempting the own row over a holiday from UI-13**, keeping 6%. Declined: 4% passes in
  both modes, with 3.03:1 the lowest.

## Consequences

- One stylesheet holds what a control looks like, and the control-size properties are where
  touch sizing will go ([0027](0027-designing-for-phones-later.md)).
- Fields and buttons are denser than before: about 30 px tall where they were 36 to 44.
- Dialogs with a default action have a Cancel that does what the × does. Mac windows had both
  too.
- The own row is a little quieter. Its name stays bold, which is what marks it.
