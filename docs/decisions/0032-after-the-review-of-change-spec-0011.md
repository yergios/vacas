# 32. A requirement for the footer, and the changelog, after the review of change spec 0011

- Status: Accepted (implementation in the fixes to [change spec 0011](../specs/0011-one-toolbar-row-header-icon-shorter-footer.md))
- Date: 2026-12-15

## Context

The independent review of change spec 0011 (2026-12-15) found no blocking defect. It raised
these:

- **Two layouts no test held.** Nothing checked that the toolbar's right group wraps as a
  whole. Nothing checked that the header icon's address goes through `appUrl()`, so a
  deployment under `ReverseProxy:PathBase` could show a broken image unnoticed.
- **A claim that was not true.** The footer's comment and a changelog line said the install
  guide is "a click from Help". The user guide links nowhere, so the deployment guide is two
  clicks from it on GitHub.
- **The footer has no requirement.** The flow that holds the attribution (the licensor's
  notice) and the links is tagged UI-11, which is about the privacy notice and terms naming
  the operator's contact.
- **The old name was left in places.**
  - The unreleased changelog still describes "Who's off today" and the footer's Install and
    GitHub links, none of which ever shipped.
  - Inside the dialog titled "Off today", the load error still says "Failed to load who's off
    today".
- **`tools/e2e/README.md`'s list of flows was stale.**

## Decision

- **A new requirement, UI-15.** The footer shows the product's mark, name and copyright
  line, which no setting removes, then Help, Privacy, Terms, Contact and the version. The
  footer's flow is tagged with it.
- **The unreleased changelog is edited in place,** as [0030](0030-after-the-review-of-change-spec-0010.md)
  did. Entries describe what will ship, "Off today" and the short footer. The entries that
  only record a change between two unreleased states are dropped.
- **The load error reads "Failed to load today's absences. Please try again."**
- **The claim is reworded,** not made true. The footer comment and the changelog say only
  that the repository is a click from Help. The user guide stays the members' guide and gains
  no links for deployers.
- **Tests hold the two layouts:**
  - at a 1280 px window, the right group's three controls share one row below the left
    group, and the last ends at the right margin;
  - the header icon's address is the one `appUrl()` gives, absolute against the document's
    base.

## Alternatives considered

Offered to the owner on 2026-12-15 and declined:

- **Leaving the changelog as written**, with the history of the unreleased work.
- **Keeping the UI-11 tag** with no requirement of the footer's own.
- **"Failed to load Off today"**, or keeping the old wording.
- **Linking the deployment guide and the repository from the user guide**, so the claim
  would hold.

## Consequences

- Removing or hiding the attribution now fails a test tagged with a requirement, not only one
  borrowed from another.
- The changelog's unreleased section reads as one release, not as a log of the work.
