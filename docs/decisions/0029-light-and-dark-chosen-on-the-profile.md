# 29. Light and dark chosen on the profile page, and the toolbar's controls at one width

- Status: Accepted (implementation in [change spec 0010](../specs/0010-small-ui-details-after-0009.md)),
  amended by [0030](0030-after-the-review-of-change-spec-0010.md) (the Profile link for everyone)
  and [0034](0034-one-search-box-find-me-and-the-person-dialog.md) (Sort's longest label is cut
  in the web font too) and [0035](0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md) (no check that a label fits in the
  fallback face)
- Date: 2026-12-14
- Amends: [0024](0024-light-and-dark-chosen-in-the-browser.md) (where the choice is made),
  [0025](0025-look-adjustments-after-review.md) (the widths of the toolbar's Sort and Filter)

## Context

After spec 0009, the owner asked for a set of small details:

- the System, Light and Dark choice moved from the header to the profile page;
- the search box, Sort and Filter at one width;
- the three theme segments at one width.

0024 put the choice in the header, outside the profile check, because light or dark is about
this screen, not about a profile. Someone without a profile sees only "You don't have a
profile yet" on the profile page.

0025 gave Sort and Filter fixed widths so the web font's arrival moves nothing, with Sort as
wide as its longest label needs in DejaVu Sans, the widest fallback the checks meet: about
290 px for "Sort: Absent today, then name", which needs 232 px in Source Sans 3. Three boxes
that wide take 940 px, and the toolbar's left half has 842 px at a 1920 px window, so Filter
would wrap even there.

## Decision

- **The choice is made on the profile page**, in a section of its own, "Appearance", shown
  whether or not the member has a profile. It takes effect on the click, with no Save, and is
  still kept in this browser only, as 0024 says. The header no longer carries it.
- **Its three segments are one width**, as wide as "System" needs in DejaVu Sans.
- **The search box, Sort and Filter are one width, 264 px.** Every label fits in Source Sans 3,
  so a member normally sees nothing cut. Under a fallback font, Sort's longest label is cut,
  with the full label in its tooltip, as Filter's already is. All three in one row still fit
  at a 1920 px window, and the font's arrival still moves nothing (UI-13).

## Alternatives considered

Offered to the owner on 2026-12-14 and declined:

- **308 px for all three**, as wide as Sort is now. Nothing is ever cut, but Filter falls to
  a second row on any window narrower than about 2100 px.
- **Shorter sort labels**, so a narrower common width fits them all. It renames what a member
  already knows the options by.
- **The choice only once a profile exists.** Someone who never sets one up would have no way
  to differ from the system.
- **Changing the two Add buttons.** They are already the same width, 168 px, at every window
  size.

## Consequences

- The header has one control fewer, which is also one fewer to fold into the phone menu of
  [0027](0027-designing-for-phones-later.md).
- Choosing light or dark is one click further away: through Profile.
- With a fallback font, Sort's longest label reads cut until the tooltip is opened.
