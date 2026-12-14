# 27. Designing for phones, later, and what is decided for it now

- Status: Accepted, amended by [0030](0030-after-the-review-of-change-spec-0010.md) (the theme
  choice is no longer among the header's items)
- Date: 2026-12-09
- Change spec: [0009](../specs/0009-the-look-for-dialogs-forms-admin-and-profile.md) (the
  preparations below)

## Context

The app has only ever been laid out for a desktop window. No component has a breakpoint.
The calendar is driven by a mouse: hold to scroll, hover for the absence tooltip, which is
where UI-2 puts an absence's type in words. Its geometry, a 220 px names column and 28 px
days, leaves about five days on a phone. The header's fixed widths (UI-13) add up to more
than a phone is wide.

The owner wants Vacas usable on a phone. On 2026-12-09 they decided that this will be a
change of its own, and that changes made before it should prepare for it wherever doing so
costs nothing on the desktop.

## Decision

For the phone change, as answered by the owner on 2026-12-09:

- **The smallest supported width is 360 px.**
- **Control sizes follow the input type, not the screen's width.** A coarse pointer gets
  touch-sized controls, through a `(pointer: coarse)` override of the control-size properties
  ([0026](0026-shared-controls-and-the-rest-of-the-look.md)). A narrow desktop window keeps the
  Mac density. Fields there have text of at least 16 px, so that Safari on iOS does not zoom
  into a field when it is focused.
- **The header folds** its navigation, theme choice and "Sign out" into one menu button.
  UI-13's fixed width applies to that button.
- **Dialogs are full screen on phones,** keeping the title band and the ×, over a
  translucent, blurred background. On the desktop, dialogs stay centered windows over a plain
  dimmed backdrop.
- **The admin pages need only be usable on phones.** Their tables scroll sideways in their
  own frame.
- **The calendar's touch interaction is part of that change:** swiping in place of holding
  the scroll buttons, a tap to read an absence, and geometry for a narrow screen.

Until then, every change keeps to these:

- No breakpoints and no touch sizing.
- Controls take their size from the shared properties, never from a size of their own.
- `AppModal` alone decides a dialog's outer size and position. Its title band, scrolling body
  and button band stay separate parts.
- Heights tied to the viewport use `dvh`, which on a phone is the visible area. `vh` there
  includes the space under the browser's toolbars.
- Tables scroll sideways in their own frame, never the page.
- The header's right-hand items stay in one container.
- Forms use the shared form layout, so stacking labels on a phone is one rule.
- New layouts have no fixed page width and lay out side by side only where they can wrap.
- Nothing new is shown only on hover. What already is, the phone change has to give another
  way:
  - the calendar's absence tooltip (UI-3);
  - the reason a disabled button gives;
  - "Required" on a field's asterisk;
  - the full filter, behind the Filter button's ellipsis.

## Alternatives considered

- **Phones in the same change as the dialogs and admin pages.** Declined: the calendar on a
  touch screen is a feature of its own, with its own interaction, geometry and performance
  check.
- **375 or 390 px as the smallest width.** Declined: 360 px is common on Android.
- **Sizing controls by the screen's width.** Declined: a touch laptop would get small targets,
  and a narrow desktop window large ones.
- **A blurred backdrop on the desktop as well.** Declined for now: text over a blurred
  calendar has no contrast that can be checked, and blurring about 3,300 elements behind a
  dialog costs time on every frame.

## Consequences

- The phone change starts from these answers, not from questions.
- Until then, a phone shows the desktop layout. Admin tables scroll inside their frames, and
  the rest of the page is as wide as the desktop's.
- Removing what is shown only on hover is work for the phone change; the list above is where
  it starts.
