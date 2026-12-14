# 30. The profile link for everyone, the wide-screen edges, placeholders, and the checks after the review of change spec 0010

- Status: Accepted (implementation in the fixes to [change spec 0010](../specs/0010-small-ui-details-after-0009.md))
- Date: 2026-12-14
- Amends: [0029](0029-light-and-dark-chosen-on-the-profile.md) (how the choice is reached
  without a profile), [0027](0027-designing-for-phones-later.md) (the header's phone menu no
  longer holds the theme choice)

## Context

The independent review of change spec 0010 (2026-12-14) found the build faithful to the
spec, and raised these:

- **The choice was hard to reach without a profile.** 0029 shows the Appearance section
  whether or not a member has a profile. But the header shows the Profile link only once a
  profile exists, so without one the page is reached only by typing `/profile`.
- **The edges disagree above 1920 px.** The header and footer put their side padding outside
  their 1920 px limit; the toolbar, the calendar and the other pages put it inside. Above
  1920 px the two drift apart by up to 24 px.
- **Placeholder contrast was too low.** Tailwind's preflight draws a placeholder at 50% of
  the text color, about 3.2:1 on `surface` in light mode, under UI-13's 4.5:1. This
  predates 0010. UI-13's test checks the tokens only, so it never saw it.
- **Eight probes went unnoticed** by the tests:
  - the theme control put back in the header;
  - the label line height reverted;
  - a field transitioning its focus border;
  - a toolbar width changed;
  - the icon growing under reduced motion;
  - an asterisk moved out of its label;
  - the theme segments too narrow for "System";
  - the calendar's padding removed.
- **Stale text.** Code comments, `docs/architecture.md` and the CHANGELOG still said the
  choice is made in the header.

## Decision

- **The header's Profile link is shown to every signed-in member.** "Set up profile" stays
  beside the links when there is no profile. The profile page already has its own no-profile
  state.
- **The header and footer put their side padding inside the 1920 px limit**, as the rest
  does. Nothing changes below 1920 px.
- **Placeholders are drawn in `secondary`**, a token UI-13's test already holds at 4.5:1 on
  every surface. This is fixed now, as a bug against UI-13, with a test that refuses a
  placeholder in any untested color.
- **Tests are added for every unnoticed probe:**
  - for 0010's "Done when":
    - no theme control in the header;
    - form labels as tall as their controls;
    - search, Sort and Filter one width, on one row at 1920 px;
    - the calendar and legend lined up with the header;
  - no `.field` transitions its border or shadow;
  - the search icon does not grow under reduced motion;
  - every required asterisk sits inside its label;
  - the theme segments fit their labels in both faces.
- **The stale text is corrected.** The CHANGELOG's unreleased entry that added the choice "in
  the header" is edited rather than contradicted, since it never shipped there.
- **The phone menu of 0027 no longer holds the theme choice.**

## Alternatives considered

Offered to the owner on 2026-12-14 and declined:

- **The choice reachable only by typing `/profile`** without a profile.
- **Keeping the 24 px offset** above 1920 px.
- **The placeholder as a separate change.**
- **A stricter fallback check for Sort**, letting only its longest label be cut in the fallback
  face rather than any of them.

## Consequences

- A member without a profile sees Home and Profile in the header, and "Set up profile".
- Every placeholder in the app is a little darker.
