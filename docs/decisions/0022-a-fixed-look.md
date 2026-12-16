# 22. A fixed look: one typeface, plain chrome, color kept for the calendar

- Status: Accepted, amended by [0035](0035-the-toolbar-on-the-page-icons-when-narrow-and-you.md) (the calendar's controls are no
  longer on a chrome band)
- Date: 2026-12-08
- Change spec: [0008](../specs/0008-a-fixed-look-and-absences-by-color.md)
- Amends: [0004](0004-runtime-configuration.md) (the theme is no longer a deployer's to
  change) and [0012](0012-elastic-license-unmodified.md) (its last consequence)

## Context

The interface was built from the defaults every generated interface shares: an indigo
primary (`#4f46e5`) with a teal accent, Nunito over Inter, 8 and 12 px radii with pill
navigation, soft two-layer shadows, icon-only popovers and wide-tracked uppercase labels.
None of them is wrong; together they are what the owner did not want the app to look like
(2026-12-08).

The owner named three references: old Apple, Basecamp and Superlogical. Read on 2026-12-08,
they agree on near-monochrome ink on a plain page, hairlines where others put elevation, one
typeface, words where others put icons, and color only where it means something.

[0004](0004-runtime-configuration.md) made the theme a build-time file a deployer re-skins,
which cost a `--brand-*` layer under every token, a radius scale and a contrast contract
written for whoever changes it.

## Decision

- **The look is fixed.** It is part of the product, like its name and mark, and no setting
  or supported seam changes it. `theme.css` stays the one place a color is defined, as a
  literal light and dark pair; the `--brand-*` layer, the radius scale and the re-skinning
  instructions go.
- **Structure from Mac OS X Snow Leopard, without its surface.** A gray chrome band for the
  header and the calendar's controls, white content under it, a cool gray names column like
  a source list, striped rows, hairline rules, 3 to 5 px corners. No gloss, gradients,
  pinstripes or bevels, and no shadow on anything that sits on the page.
- **One typeface: Source Sans 3**, bundled, in three weights. It is the nearest open
  relative of Myriad, Apple's face of that era, and has tabular figures for the day numbers.
- **Color is kept for the calendar.** Buttons are ink on the page or the page on ink, links
  are underlined ink, and the only hues are the absence types
  ([0023](0023-absence-types-by-color-part-days-by-pattern.md)), bank holidays, today's
  marker and errors.
- **Words where there were icons.** Sort and filter say what they are and what they are
  set to.

## Alternatives considered

- **Keeping the theme re-skinnable** with the new look as its default. Declined by the owner:
  the look is to be fixed.
- **The system font stack.** No dependency and no font download, but the app then looks
  different on every operating system. The owner chose one bundled open typeface.
- **IBM Plex Sans.** More distinctive, and reads as engineering more than as the references.
- **Inter alone, or Geist.** The look being left.
- **Suisse Intl**, which Superlogical uses. Not open.
- **Old Apple taken literally**: Platinum's bevels, Aqua's gel and pinstripes, a pixel
  typeface. It is costume, and it costs legibility in a grid of 365 columns. The owner chose
  the flat structure.
- **Superlogical's warm paper on every surface.** It leaves no difference between chrome and
  content, which is what the toolbar band and the names column rely on.

## Consequences

- A deployment no longer changes colors, fonts or shape by editing one file. The license
  still lets a fork change anything; nothing is arranged to make it easy, and no contrast
  contract is kept for one.
- Fewer tokens, and none that only renames another.
- Tokens are global, so the profile, the admin pages and the dialogs take the new typeface,
  colors and corners at once and keep their old layouts until they are reworked. The owner
  accepted that interim.
- Source Sans 3 runs smaller than Inter at the same size, so the three smallest text sizes
  grow by a pixel.
- Every text and fill pair the palette can produce is checked by a test
  (UI-13), where before it was a comment asking a re-skinner to keep to it.
