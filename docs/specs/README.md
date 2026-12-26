# Change specs

[SPEC.md](../../SPEC.md) describes what the system must do. A change spec describes one change
to that: which requirements it adds, changes or retires, the work in order, and how it will be
verified. It is written before the code and is what a build session works from.

- Write one with the `/spec` command, which interviews for it, or by hand in the shape of an
  existing one. Number it with the next free number.
- A change spec is done when its "Done when" list holds. The commit that finishes it updates
  `SPEC.md` and sets the spec's status to Done.
- A change that settles a question with alternatives worth remembering also gets a
  [decision record](../decisions/README.md).

| # | Change | Status |
| --- | --- | --- |
| [0001](0001-remove-approvals-and-close-review-gaps.md) | Remove approvals and close the review gaps | Done |
| [0002](0002-test-every-route-and-the-hard-cases.md) | Test every route and the hard cases | Done |
| [0003](0003-nullable-types-and-domain-errors.md) | Nullable types and domain errors | Done |
| [0004](0004-headers-telemetry-performance-e2e.md) | Headers, telemetry, performance and end-to-end checks | Done |
| [0005](0005-agent-tooling.md) | Agent tooling: one check, enforced hooks, automatic privacy review | Done |
| [0006](0006-operator-contact-required.md) | The operator's contact is required | Done |
| [0007](0007-rename-to-vacas.md) | Rename the product to Vacas | Done |
| [0008](0008-a-fixed-look-and-absences-by-color.md) | A fixed look, light and dark, and absences told apart by color | Done |
| [0009](0009-the-look-for-dialogs-forms-admin-and-profile.md) | The look carried to dialogs, forms, the admin pages and the profile | Done |
| [0010](0010-small-ui-details-after-0009.md) | Small details after spec 0009: margins, widths, the theme on the profile, labels | Done |
| [0011](0011-one-toolbar-row-header-icon-shorter-footer.md) | One toolbar row, "Off today", the header icon, and a shorter footer | Done |
| [0012](0012-part-of-the-day.md) | "Part of the day" replaces Appointment, and Other is whole days only | Done |
| [0013](0013-search-find-me-person-dialog.md) | One search box everywhere, icons in Sort and Filter, "Find me", and the person dialog | Done |
| [0014](0014-toolbar-icons-admin-scroll-you.md) | The toolbar on the page, icons when narrow, the admin scroll bar, and "You" | Done |
| [0015](0015-go-to-today-keeps-the-row-find-me-pulses.md) | "Go to today" keeps your place, and "Find me" pulses your row | Done |
| [0016](0016-no-absences-on-weekends.md) | No absences on weekends | Done |
| [0017](0017-a-period-around-today.md) | The calendar shows a period around today, not a calendar year | Done |
| [0018](0018-arrows-year-control-find-today.md) | The grid's arrows, the year control in the toolbar, and "Find today" | Done |
| [0019](0019-find-date-and-the-year-in-the-grid.md) | "Find date", the year in the grid's corner, and each month's year on hover | Done |
| [0020](0020-the-period-follows-the-scroll.md) | The period follows the scroll, and the arrows only scroll | Done |
| [0021](0021-tags.md) | Tags: people carry them, and the calendar filters by one | Pending |
