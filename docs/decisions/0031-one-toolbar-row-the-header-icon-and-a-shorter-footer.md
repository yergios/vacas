# 31. One toolbar row, the app icon in the header, and a shorter footer

- Status: Accepted (implementation in [change spec 0011](../specs/0011-one-toolbar-row-header-icon-shorter-footer.md)),
  amended by [0035](0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md) (below 1366 px the left controls shrink to icons
  before the row wraps)
- Date: 2026-12-15
- Amends: [0019](0019-documentation-in-the-repository.md) (which repository links the footer
  carries), [0021](0021-the-product-is-called-vacas.md) and
  [0012](0012-elastic-license-unmodified.md) (where the mark appears: the header shows the
  product's icon beside the deployment's name)

## Context

The owner asked for four changes after spec 0010:

- "Who's off today" renamed "Off today" and moved beside the Add buttons, so that every
  calendar control fits on one row;
- the sort option "Absent today, then name" renamed "Off today first, then name";
- the Vacas app icon beside the header's title;
- the footer cut down to what a hosted app needs.

Today the toolbar's left group holds search, Sort and Filter, at 264 px each. "Who's off
today" sits centered, and the two Add buttons, 168 px each, sit at the right. At 1440 px,
Filter wraps to a second row.

The footer carries the product's attribution, then eight links:
- Documentation, Install and GitHub, from 0019;
- Privacy and Terms;
- License;
- Contact (UI-11);
- the version, linked to the changelog.

The attribution is the mark, the name and the copyright line. It is one of the licensor's
notices under the Elastic License's Notices section (0012, `NOTICE.txt`, `TRADEMARK.md`), so
it stays.

The header shows `Team:OrgName`, the deployment's own name. 0012 and 0021 kept the product's
identity in the footer, with the one-ink mark there and the full-color drawing only as the
favicon.

## Decision

- **The toolbar is one row from a 1366 px window up.** Search, Sort and Filter are at the
  left, at their 264 px. Off today, "+ Add absence" and "+ Add bank holiday" are at the
  right, in that order. Below 1366 px it may wrap. "Go to today" stays beside the legend.
- **"Who's off today" becomes "Off today"**, on the button and as its dialog's title. Its
  button keeps its fixed width, sized for its new label in either face.
- **The sort option reads "Off today first, then name".** Its stored value, `absentToday`,
  is unchanged, so a member's saved sort still applies.
- **The header shows the full-color app icon before the deployment's name.** It is the
  favicon's drawing, decorative, with no text of its own, since the name follows it. The
  header still names the deployment; the icon says which app this is.
- **The footer keeps the attribution and these links, in this order:**
  - Help, to the user guide in the repository;
  - Privacy;
  - Terms;
  - Contact;
  - the version, linked to the changelog.

  Install, GitHub and License go. Install and GitHub are for whoever deploys the app, not
  for the members using it, and the repository is one click from Help. The Elastic License
  does not require a hosted app to link it. The license file still ships with the software,
  and the app still serves it at `/LICENSE.txt`.

## Alternatives considered

Offered to the owner on 2026-12-15 and declined:

- **One row from 1280 px**, with search, Sort and Filter narrowed to 248 px. Sort's longest
  label would barely fit even in the web font.
- **"Go to today" in the toolbar.** The row would then need about 1,430 px.
- **Privacy, Terms and Contact only.** That drops Help and the version, which is what a member
  quotes when reporting a problem. A variant would have linked the attribution's name to the
  repository.
- **Privacy, Terms, Contact and Help**, without the version.
- **The one-ink mark in the header.** It matches light and dark by itself, but reads as
  decoration rather than as the app's icon.

## Consequences

- A member on a 1280 px window still sees the toolbar on two rows.
- The header now carries the product's icon as well as the deployment's name. The
  attribution in the footer is still what the notices clause protects.
- Anyone looking for the source or the install guide from the app goes through Help.
