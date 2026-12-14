# 24. Light and dark follow the system, with a choice kept in the browser

- Status: Accepted, amended by [0029](0029-light-and-dark-chosen-on-the-profile.md) (the choice
  is made on the profile page)
- Date: 2026-12-08
- Change spec: [0008](../specs/0008-a-fixed-look-and-absences-by-color.md)
- Amends: [0004](0004-runtime-configuration.md) (which of the two modes shows was a
  build-time line in `theme.css`)

## Context

Every color already had a light and a dark value, and one line in `theme.css`,
`color-scheme: light`, picked which the whole deployment showed. The owner wants the app in
either (2026-12-08).

A choice that differs from the system's has to be in effect before the first paint, or every
load flashes the other mode. The shell's Content-Security-Policy allows one inline script,
by its hash ([0015](0015-strict-content-security-policy.md)).

## Decision

- **The app follows the operating system by default** (`color-scheme: light dark`).
- **A member can choose System, Light or Dark in the header.** Light or Dark is kept in
  `localStorage` under the app's prefix, as `vacas:theme`; System removes the key.
- **The inlined bootstrap script applies the stored choice**, by setting `data-theme` on the
  root element, so it is in effect before any stylesheet paints. The script's hash is
  computed from its own text, so the policy follows without being relaxed. The SPA applies
  the same choice when it starts, which is what the Vite dev server has in place of a shell.
- **Sign-out removes the choice** with everything else under the prefix (UI-9). The next
  sign-in starts from the system's setting.

## Alternatives considered

- **Following the system only.** One line and no state, but no way to differ from the
  system for this app alone.
- **Applying the choice from the bundle.** Nothing changes in the API, and whoever chose the
  mode their system does not use sees the other one flash on every load.
- **A small script file in the page's head**, blocking, in place of the inline line. Keeps
  the logic out of C#, and puts a request in front of every first paint.
- **Keeping the choice on the server, per person.** It needs a column, a migration and an
  endpoint for a preference that belongs to a screen more than to a person.
- **Exempting the choice from sign-out.** UI-9 is categorical so that sign-out can remove
  everything by prefix; an exception to it is not worth a preference two clicks restore.

## Consequences

- Two places name the storage key, the script the API inlines and the SPA. A test on each
  side pins the same literal.
- The key is written as JSON, like every other value under the prefix, so the inline script
  parses it.
- A deployment can no longer pin one mode for everyone.
