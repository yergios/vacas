# 50. Tags: flat, carried by people, made by anyone, and the calendar filters by one

- Status: Accepted (implementation in [change spec 0021](../specs/0021-tags.md))
- Date: 2026-12-26
- Amends: [0031](0031-one-toolbar-row-the-header-icon-and-a-shorter-footer.md) and
  [0034](0034-one-search-box-find-me-and-the-person-dialog.md) where they bear on "Off today"
  and "Find me": Off today follows the grid's filters, and Find me keeps a tag the member
  carries

## Context

Within one deployment people sit in teams, and teams in larger teams. The owner asked
(2026-12-26) for a way to group people that fits any grouping a deployment needs, picked on
a profile, with a filter on the calendar for one group at a time and the group's name in the
grid's corner, where "Team" is written now. A deployment is expected to have a handful of
groups, never hundreds.

Two words were already taken. "Team" is the whole deployment: the `Team:*` settings, "it
serves the members of one team", and the docs' "the team" for everyone. "Group" is what the
identity provider calls the claim that grants permissions (`docs/access-control.md`), so an
operator reading it would ask whether these are the provider's groups, and what they grant.

## Decision

- **They are called tags.** A tag is a name a person carries. A person carries any number of
  tags, none included.
- **Tags are flat.** No tag contains another. A tag that should cover several ("Engineering"
  over "Backend" and "Frontend") is a tag of its own that each of them also carries.
- **Tags follow the people who carry them**, as regions do (0009). A tag comes into being when
  a profile is saved with a name no tag has, and is gone when the last person carrying it
  drops it or is deleted. There is no page to create or delete a tag, and no empty tag.
- **Anyone defines tags, on their own profile.** A member sets their own tags, when the
  profile is made and later. A holder of `PeopleManage` sets anyone's, as with every other
  field of a profile (PPL-5), and by import. A member sets no other member's tags.
- **Renaming is `PeopleManage`'s.** A rename changes the profiles of everyone carrying the
  tag at once, which is what that permission is for. A rename to a name another tag has is
  refused, not merged.
- **A tag grants nothing.** No permission, no visibility, no route. That is what makes it safe
  for anyone to tag themselves with anything.
- **The calendar filters by one tag at a time**, in a section of the Filter popover under
  Region, a list picked once with "Everyone" first and no search box. The region and tag
  filters narrow each other. The corner shows the chosen tag's name in place of "Team".
- **Off today follows the grid's filters**, region and tag, and says so when one is set. The
  search box does not narrow it.
- **Find me clears the tag filter only when the member does not carry the tag.** Otherwise
  their row is there to find, and the tag stays.
- **Tags are not sorted by.** A person carrying several has no one place in such an order.

## Alternatives considered

- **"Team", "Group", "Unit", "Circle".** "Team" and "Group" for the clashes above; "Unit"
  reads as an org chart and is odd for a lunch crew; "Circle" and its like carry a flavour.
  "Tag" says it is a label and nothing more.
- **Nested tags**, a tag with a parent, the parent's filter including its children. It
  would save entering a member twice, at the cost of preventing cycles, deciding what a
  parent's deletion does to its children, a tree in the profile, the filter and the admin
  page, and a path for the corner. Flat tags carried several at a time cover the same
  groupings by hand. A nullable parent can be added later, by an ADR reversing this one.
- **A defined set of tags managed by `PeopleManage`**, with members only picking from it.
  It prevents duplicates and typos, but puts every new team behind an admin. The owner chose
  that anyone may define tags.
- **A new `GroupsManage` permission.** AUTH-5 refuses to start when a permission has no
  claim value configured, so every deployment would fail on upgrade until its operator
  added one, for a rename that `PeopleManage` already covers.
- **Tags from the identity provider's `groups` claim.** A token carries only its own holder's
  groups, so nobody would see another person's until they signed in; the values are often
  GUIDs; and it would tie the feature to one provider's setup.
- **Names on the join table, no tag table.** Simpler, but a rename would change what a
  browser saved as its filter, and the filter would be lost. Tags have ids, and the filter
  saves the id.
- **A control of its own for the tag filter, with a fuzzy search box.** With a handful of
  tags a search box saves nothing, and another control costs a slot in a toolbar that is
  one row (0031) and shrinks to icons below 1366 px (UI-18).
- **Multiple tags in the filter.** One tag at a time keeps the corner to one name. A filter
  over several is a tag that all of them carry.
- **Off today following the tag alone**, or neither filter. Following one filter and not
  the other in the same panel would need a reason a user could follow; following both is one
  rule: Off today is about the people the grid shows.

## Consequences

- A deployment can grow duplicate or misspelt tags. Each is visible to everyone, and
  `PeopleManage` can rename a misspelt one; merging two is not offered.
- Which tags a person carries is personal data that every member sees, as their region is.
  `docs/data-protection.md` lists it. The owner does not count tags as sensitive, and no
  rule restricts what a tag may say.
- The corner shows "Team" only when no tag is chosen, so UI-28 no longer fixes the word.
- Off today's question changes from "who in the deployment" to "who of those shown", and
  its panel names the filter so a narrowed answer is not taken for the whole team.
