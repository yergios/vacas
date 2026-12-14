# 21. The product is called Vacas, and its mark is a cow

- Status: Accepted, amended by [0031](0031-one-toolbar-row-the-header-icon-and-a-shorter-footer.md): the full-color drawing also sits in the header
- Date: 2026-11-29
- Change spec: [0007](../specs/0007-rename-to-vacas.md)

## Context

"Foo Calendar" was a placeholder. The product may be marketed, so it needs a name that is
its own: [0012](0012-elastic-license-unmodified.md) carries attribution by trademark, and
`TRADEMARK.md` forbids forks a name "confusingly similar" to it, which only means something
if nobody else in the category already uses that name.

The name wanted was an everyday noun with two meanings, one of them about time off, the way
"Sheets" is both a spreadsheet's pages and bed linen.

Nothing has been released: there is no tag and the changelog has only an Unreleased
section. No deployment depends on the database path, the settings' names, the browser
storage prefix or the telemetry names, so this is the cheapest moment they will ever have
to change.

## Decision

- **The product is called Vacas.** In Spanish it is everyday slang for holidays ("me voy de
  vacas") and it means cows. English readers hear "vacays", their own slang for holidays.
- **Every form of the old name changes**, not only the visible one, so the code never
  carries two names:

  | Was | Becomes |
  | --- | --- |
  | `Foo Calendar` | `Vacas` |
  | `foo-calendar` | `vacas` |
  | `FooCalendar` | `Vacas` |
  | `FooCalendarDb` | `VacasDb` |
  | `foo_calendar.` (telemetry) | `vacas.` |
  | `FOO_CALENDAR_` | `VACAS_` |

- **The mark is a cow's head**, replacing the calendar mark, drawn once and used in the same
  places and variants as before: full color for the favicon, one ink for the mask icon and
  the footer.
- **The repository and its local folder are renamed with it** (`yergios/vacas`).

## Alternatives considered

Searched on 2026-11-29 for products already using each name, by web search only:

- **Leaves** (time off; tree leaves; a book's leaves). Rejected: two leave-management
  products on sale under that exact name, "Leaves" in Saaslivery's suite and "Leaves" in
  Akaunting's app store. Ours would be the confusingly similar name.
- **Keep Leaves and drop the trademark policy.** Rejected: it stops us claiming a name
  others use, but does nothing about their rights in it, which come from use as well as
  registration. It would also undo the attribution 0012 relies on.
- **Leaves Calendar.** Rejected: a word that only describes the product does not tell two
  names apart, and Saaslivery sells both a Leaves app and a Calendar app.
- **Leaffall, Loose Leaves, Offing** (English). No product found under them. Not chosen:
  Vacas was preferred, and it works in two languages.
- **Puente** (a long weekend made by bridging to a holiday; bridge) and **Libro** ("libro
  el viernes", I'm off on Friday; book). Not chosen: Libro is too common a word to protect,
  and Puente is a likely name for integration software.
- **징검다리** (holidays spaced like stepping stones; stepping stones) and **휴** (rest;
  "phew"). Not chosen: hard to read or say outside Korean.
- **Rename only the visible name.** Rejected: the code would carry the old name forever, in
  every setting and metric an operator types, and changing them later would break
  deployments that exist by then.
- **A mark of four falling leaves**, picked while the name was Leaves. Dropped with the
  name.
- **Refuse the old connection string at startup, and remove browser storage under the old
  prefix.** Rejected: nothing runs the app yet, so the code would protect nobody and stay
  forever.

## Consequences

- A web search is not a trademark clearance. The registers (OEPM for Spain, EUIPO for the
  EU, classes 9 and 42) were not checked, by the owner's choice, since the product is not
  marketed yet. Checking them comes before marketing it, and anything they turn up
  supersedes this record.
- A local setup made before the rename (`.env`, the development database, a Docker volume)
  is renamed by hand; nothing in the app looks for the old names.
- Links to `github.com/yergios/foo-calendar` keep working through GitHub's redirect, as long
  as no new repository takes that name.
- "Vaca" can be an insult in some places. As a plural product name with a cow for a mark it
  reads as a joke about holidays, which is the intent.
