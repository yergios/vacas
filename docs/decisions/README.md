# Architecture decision records

Why the system is shaped the way it is, including what was considered and rejected. The
format and conventions are in [0001](0001-record-architecture-decisions.md).

| # | Decision | Date | Status |
| --- | --- | --- | --- |
| [1](0001-record-architecture-decisions.md) | Record architecture decisions | 2026-11-22 | Accepted |
| [2](0002-one-deployable-unit.md) | One process serves both the API and the SPA | 2026-08-11 | Accepted |
| [3](0003-sqlite-single-instance.md) | SQLite, and exactly one instance | 2026-08-11 | Accepted |
| [4](0004-runtime-configuration.md) | Deployment settings at runtime, the theme at build time, the name nowhere | 2026-08-12 | Accepted, amended by 22 and 24 |
| [5](0005-oidc-only-authentication.md) | Authentication only through an OIDC provider | 2026-09-03 | Accepted |
| [6](0006-fail-closed-per-permission-authorization.md) | Authorization is closed by default and granted per permission | 2026-08-15 | Accepted, amended by 14 |
| [7](0007-no-special-category-data.md) | Store no special-category data, and keep notes inside the app | 2026-09-02 | Accepted, amended by 14 |
| [8](0008-in-app-notifications-only.md) | Notifications stay inside the app: no email, no webhooks | 2026-09-03 | Accepted, amended by 14 |
| [9](0009-regions-follow-the-team.md) | Tracked regions follow where people are | 2026-08-13 | Accepted |
| [10](0010-windowed-calendar-grid.md) | Render the calendar as a windowed grid of absence segments | 2026-09-02 | Accepted, extended by 39 |
| [11](0011-client-side-stale-while-revalidate.md) | Cache in the client with stale-while-revalidate | 2026-09-02 | Accepted, amended by 40 |
| [12](0012-elastic-license-unmodified.md) | Elastic License 2.0, unmodified, with attribution carried by trademark | 2026-08-12 | Accepted, amended by 22 and 31 |
| [13](0013-strict-static-analysis.md) | Every analyzer rule on, warnings fail the build | 2026-11-22 | Accepted |
| [14](0014-remove-absence-approvals.md) | Remove absence approvals | 2026-11-22 | Accepted |
| [15](0015-strict-content-security-policy.md) | A strict Content-Security-Policy, with the bootstrap script hashed at startup | 2026-11-23 | Accepted, amended by 17 |
| [16](0016-own-devtools-driver-for-browser-checks.md) | Browser checks run on the repo's own DevTools driver | 2026-11-23 | Accepted, amended by 17 and 25 |
| [17](0017-csp-and-budget-adjustments.md) | Adjust the CSP for real providers, and floor the timing budget at a frame | 2026-11-23 | Accepted, amended by 18 |
| [18](0018-agent-tooling-adjustments.md) | Agent tooling adjustments after review | 2026-11-25 | Accepted, amended by 46 |
| [19](0019-documentation-in-the-repository.md) | Documentation lives in the repository; the app serves only the deployment's notices | 2026-11-25 | Accepted, amended by 31 |
| [20](0020-operator-contact-required.md) | The operator's contact is required, and nothing ships in its place | 2026-11-25 | Accepted |
| [21](0021-the-product-is-called-vacas.md) | The product is called Vacas, and its mark is a cow | 2026-11-29 | Accepted, amended by 31 |
| [22](0022-a-fixed-look.md) | A fixed look: one typeface, plain chrome, color kept for the calendar | 2026-12-08 | Accepted |
| [23](0023-absence-types-by-color-part-days-by-pattern.md) | Absence types by color, part of a day by pattern | 2026-12-08 | Accepted, amended by 25, 33 and 38 |
| [24](0024-light-and-dark-chosen-in-the-browser.md) | Light and dark follow the system, with a choice kept in the browser | 2026-12-08 | Accepted, amended by 29 |
| [25](0025-look-adjustments-after-review.md) | Look adjustments after the review of change spec 0008 | 2026-12-09 | Accepted, amended by 26, 29 and 40 |
| [26](0026-shared-controls-and-the-rest-of-the-look.md) | Shared controls, and the look carried to dialogs, forms, admin and the profile | 2026-12-09 | Accepted, amended by 28 |
| [27](0027-designing-for-phones-later.md) | Designing for phones, later, and what is decided for it now | 2026-12-09 | Accepted, amended by 30 |
| [28](0028-dialog-keys-and-checks-after-review.md) | Dialog keys, and the checks that hold them, after the review of change spec 0009 | 2026-12-09 | Accepted |
| [29](0029-light-and-dark-chosen-on-the-profile.md) | Light and dark chosen on the profile page, and the toolbar's controls at one width | 2026-12-14 | Accepted, amended by 30 |
| [30](0030-after-the-review-of-change-spec-0010.md) | The profile link for everyone, the wide-screen edges, placeholders, and the checks after the review of change spec 0010 | 2026-12-14 | Accepted |
| [31](0031-one-toolbar-row-the-header-icon-and-a-shorter-footer.md) | One toolbar row, the app icon in the header, and a shorter footer | 2026-12-15 | Accepted |
| [32](0032-after-the-review-of-change-spec-0011.md) | A requirement for the footer, and the changelog, after the review of change spec 0011 | 2026-12-15 | Accepted |
| [33](0033-part-of-the-day-replaces-appointment.md) | "Part of the day" replaces Appointment, and Other is whole days only | 2026-12-15 | Accepted |
| [34](0034-one-search-box-find-me-and-the-person-dialog.md) | One search box everywhere, "Find me", and the person form in a dialog | 2026-12-15 | Accepted |
| [35](0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md) | The toolbar on the page, its controls as icons when narrow, and "You" on your own row | 2026-12-16 | Accepted |
| [36](0036-go-to-today-keeps-the-row-and-find-me-pulses-it.md) | "Go to today" keeps your place, and "Find me" pulses your row | 2026-12-17 | Accepted, amended by 41 |
| [37](0037-no-absence-starts-or-ends-on-a-weekend.md) | No absence starts or ends on a weekend | 2026-12-17 | Accepted |
| [38](0038-indigo-and-teal-calendar-palette.md) | Indigo and teal for the calendar's colors | 2026-12-19 | Accepted |
| [39](0039-a-period-around-today.md) | The calendar shows a period around today, not a calendar year | 2026-12-20 | Accepted, amended by 41, 42 and 45 |
| [40](0040-after-the-review-of-change-spec-0017.md) | The fade, the cache's ceiling and the tests, after the review of change spec 0017 | 2026-12-21 | Accepted |
| [41](0041-arrows-year-control-find-today.md) | The grid's arrows, the year control in the toolbar, and "Find today" | 2026-12-23 | Accepted, amended by 42, 43 and 45 |
| [42](0042-find-date-and-the-year-in-the-grid.md) | "Find date", the year in the grid's corner, and each month's year on hover | 2026-12-23 | Accepted, amended by 44 |
| [43](0043-after-the-review-of-change-spec-0018.md) | A pulse only on a press, a click after a hold, and smoothness tested, after the review of change spec 0018 | 2026-12-23 | Accepted, amended by 45 |
| [44](0044-after-the-review-of-change-spec-0019.md) | English names, no word for today, the refusal heard, and no Shift, after the review of change spec 0019 | 2026-12-24 | Accepted, amended by 49 |
| [45](0045-the-period-follows-the-scroll.md) | The period follows the scroll: it grows to three years, then shifts, and the arrows only scroll | 2026-12-24 | Accepted, amended by 47 |
| [46](0046-a-faster-check.md) | A faster check: the performance step skipped when what it measures has not changed | 2026-12-24 | Accepted |
| [47](0047-after-the-review-of-change-spec-0020.md) | A pan like a hold, a year of quarters kept, a failed read retried and the growths budgeted, after the review of change spec 0020 | 2026-12-24 | Accepted |
| [48](0048-end-to-end-files-run-at-once.md) | The end-to-end flows in three files that run at once, each against instances of its own | 2026-12-24 | Accepted |
| [49](0049-no-screen-reader-only-features.md) | No features for screen readers alone | 2026-12-26 | Accepted |
| [50](0050-tags-carried-by-people.md) | Tags: flat, carried by people, made by anyone, and the calendar filters by one | 2026-12-26 | Accepted |

To add one, copy the shape of an existing record, take the next number, and add a row here.
