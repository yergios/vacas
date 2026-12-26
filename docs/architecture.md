# Architecture

How the pieces fit, in the order a reader usually needs them. Why each piece is shaped this
way is in the [decision records](decisions/README.md); this page links to them rather than
repeating them.

## The system in one picture

One process serves the API and the SPA, keeps its state in one SQLite file, and talks to at
most three outside systems, all of them configured by the deployer
([0002](decisions/0002-one-deployable-unit.md), [0003](decisions/0003-sqlite-single-instance.md)).

```mermaid
flowchart LR
    browser["Browser<br/>Vue SPA"]

    subgraph app["Vacas process (one container)"]
        direction TB
        pipeline["ASP.NET Core pipeline<br/>static files, auth, API endpoints, SPA shell"]
        services["Services<br/>absences, people, holidays, audit"]
        jobs["Background services<br/>holiday sync (weekly), retention sweep (daily)"]
        pipeline --> services
        jobs --> services
    end

    db[("SQLite file<br/>on the data volume")]
    idp["OIDC identity provider"]
    holidays["Holiday source<br/>Nager.Date API or a JSON file"]
    otel["OTLP collector<br/>(optional)"]

    browser -- "HTML, JS, JSON over HTTPS<br/>bearer token on API calls" --> pipeline
    browser -- "sign-in (authorization code flow)" --> idp
    pipeline -- "token validation keys" --> idp
    services --> db
    services -- "country codes and years only" --> holidays
    app -. "traces, metrics, logs" .-> otel
```

Nothing else leaves the process: no email, no webhooks, no analytics
([0008](decisions/0008-in-app-notifications-only.md)). Absence notes never cross any of
those arrows ([0007](decisions/0007-no-special-category-data.md)).

## Startup

`Program.cs` reads top to bottom in the order things happen.

1. **Options are bound and their validation rules attached** (`ValidateOnStart`). Two
   retired setting shapes (`Auth:AdminPermission(s)`, a scalar
   `Auth:ClaimTypes:Permissions`) and the settings of the removed approval workflow
   (`AbsenceApprovals:Enabled` other than `false`, `Auth:Permissions:AbsencesApprove`) are
   rejected on the spot.
2. **Services are registered.** The holiday source is chosen here from `Holidays:Source`
   (Nager, File, or None), and the sync job is only registered when there is a source.
3. **The dev bypass announces itself**: with `Auth:Provider=None` a warning is logged.
4. **Every option is validated**, by running the checks `ValidateOnStart` registered
   rather than waiting for the host to run them when it starts. That includes the values
   parsed only later, such as the proxy addresses and the holiday source URL.
5. **The SPA shell is prepared once**, when a frontend build is present: `index.html` is
   read, its `<base href>` rewritten for a sub-path deployment, and the bootstrap config
   inlined as `window.__bootstrap`
   ([0004](decisions/0004-runtime-configuration.md)), followed in the same script by the
   line that applies the member's stored choice of light or dark
   ([0024](decisions/0024-light-and-dark-chosen-in-the-browser.md)). Its
   Content-Security-Policy is built here too, from the SHA-256 of that same inlined
   script, so the two cannot disagree
   ([0015](decisions/0015-strict-content-security-policy.md)). A shell with no `</head>`,
   or with no `<base href>` while `ReverseProxy:PathBase` is set, stops the process here.
6. **Migrations are applied** to the SQLite file, so upgrading is pulling a newer image.
7. **The pipeline is assembled**, and the prepared shell mapped as the fallback route for
   GET and HEAD. An API path no route takes is kept from it: a 404 problem, or a 401 to
   someone not signed in.
8. **The host starts** the background services. The holiday sync runs immediately and
   then every `Holidays:SyncInterval`; the retention sweep runs immediately and then every
   `Retention:SweepInterval` (daily).

So a missing identity provider setting, a permission with no claim values, a malformed
proxy address, or `Auth:Provider=None` outside Development stops the process with a message
saying what to set, before it has touched the database or served a request.

## A request through the pipeline

Middleware order is load-bearing here, and `Program.cs` comments each step. The two
optional steps at the top exist only when a reverse proxy is configured.

```mermaid
flowchart TB
    req([request]) --> sec["Security headers<br/>nosniff and Referrer-Policy on every response"]
    sec --> fwd["Forwarded headers<br/>(only if ReverseProxy:TrustForwardedHeaders)"]
    fwd --> base["Path base<br/>(only if ReverseProxy:PathBase)"]
    base --> gzip["Response compression"]
    gzip --> errors["Exception handler, status code pages"]
    errors --> static{"Static file?<br/>(only with a frontend build)"}
    static -- "yes: /assets/* immutable,<br/>everything else default" --> done([response])
    static -- no --> routing["Routing"]
    routing --> authn["Authentication<br/>JWT bearer, or the dev bypass in Development"]
    authn --> authz{"Authorization"}
    authz -- "fallback policy: signed in,<br/>or a named permission policy" --> endpoint["API endpoint"]
    authz -- "AllowAnonymous: shell, bootstrap,<br/>/healthchecks, security.txt,<br/>API reference if enabled" --> endpoint
    authz -- denied --> deny(["401 / 403"])
    endpoint --> done
```

Why the order matters:

- **Security headers before anything that can answer**, and written as the response
  starts, so a static file, a 401 and a 500 from the exception handler carry them like any
  other response. The shell's fallback route adds its own Content-Security-Policy; the API
  reference gets a separate one, with a per-response nonce, so it cannot loosen the
  shell's (`SecurityHeaders`).
- **Forwarded headers first**, so everything after sees the original caller's scheme, host
  and address rather than the proxy's.
- **Path base before routing.** Left implicit, ASP.NET Core inserts routing at the very
  start, where it would match paths before the prefix is stripped and send every sub-path
  API call to the SPA fallback. Routing is therefore placed explicitly.
- **Static files before routing**, so assets are served without consulting routing or
  authentication. They are public build output.
- **Authorization is closed by default.** An endpoint that says nothing requires a signed-in
  user; permissions are policies named after them
  ([0006](decisions/0006-fail-closed-per-permission-authorization.md)).
- **Domain errors become problem details.** Services throw a `DomainException`:
  `InvalidInputException` (400), `NotOwnerException` (403), `NotFoundException` (404) or
  `ConflictException` (409). `DomainExceptionHandler` answers it with its status and the
  rule's message. Anything else is a 500 that carries no exception detail, in Development
  too, and is logged.

## Backend layout

```
src/Api/
├── Program.cs         composition root: options, services, auth, pipeline, in that order
├── Configuration/     typed options, each validated at startup; the permission list
├── Endpoints/         minimal-API route groups; thin, they resolve the caller and delegate
├── Services/          the domain logic, one service per concern, plus the holiday sources,
│                      background jobs and small helpers (CSV, region codes, LIKE escaping)
├── Interfaces/        what endpoints and tests depend on
├── Data/              EF Core context, entities, the bundled region name table
├── Migrations/        EF Core migrations, applied at startup
├── Dtos/              request and response records; request validation lives on them
└── Infrastructure/    SPA shell, dev auth bypass, exception mapping, OpenAPI transformer
```

The domain services take each other through interfaces, which is what lets the unit tests
swap a collaborator for a recording fake while running real queries against SQLite.

## Absences and overlaps

An absence has no lifecycle beyond existing: it is in effect from the moment its owner
creates it until they delete it, and only its owner can change it
([0014](decisions/0014-remove-absence-approvals.md)). What `AbsenceService` does enforce
is which absences may coexist for one person:

| A new or edited absence | Overlaps an existing whole-day absence | Overlaps an existing time-based one |
| --- | --- | --- |
| Whole-day | Conflict (409) | Conflict (409) |
| Time-based (one day, start and end time) | Conflict (409) | Allowed, times unchecked |

- **Overlap means sharing a day.** Ranges are inclusive, so an absence starting on the day
  another ends overlaps it. Other people's absences never conflict.
- **The check and the write are atomic.** Both run inside a serializable transaction,
  which on SQLite takes the write lock up front, so two concurrent requests cannot both
  pass the check and land overlapping absences.
- **An edit is checked against everything but itself.**

## Tags

A tag is a name people carry, any number of them, to group themselves however a team does
([0050](decisions/0050-tags-carried-by-people.md)). `Tag` holds the name as written and a
`NormalizedName`, its upper-case form, uniquely indexed, so `backend` and `Backend` are one
tag; `PersonTag` joins it to a person, cascading from both sides. `TagNames` cleans a name
(trimmed, inner whitespace collapsed, at most 40 characters, no control characters) and
bounds a profile to 20.

Tags follow their carriers, as regions do
([0009](decisions/0009-regions-follow-the-team.md)): there is no endpoint to create or
delete one. Saving a profile resolves its names to tags, making any that do not exist, and
removing a person or a tag from a profile prunes every tag nobody carries any more, in the
same serializable transaction, so two saves cannot make the same tag twice or prune one the
other just gave someone. The only change made to a tag itself is a rename, `TagService`'s,
which refuses another tag's name with a 409 rather than merging the two.

The people list carries every tag and each person's tag ids, so the calendar filters by tag
in the browser, as it does by region; the admin people list filters by one server-side,
with its paging. A tag grants nothing: no permission, route or visibility depends on one.

## Frontend

```
src/Web/src/
├── main.ts         applies the stored light or dark choice, reads the inlined bootstrap
│                   config, starts OIDC, mounts the app
├── auth/           oidc-client-ts setup, sign-in and sign-out, the dev bypass, the token
│                   and permission store
├── router/         routes; the guard signs in, and checks permissions only where a route asks
├── api/            one module per API area; apiFetch attaches the bearer token
├── stores/         Pinia stores for config, people, the signed-in person
├── composables/    small shared behaviours (floating panels, stale-response guards, today
│                   moving at midnight, the grid's days and its cache of each row's runs)
├── layouts/        the signed-in shell and the admin shell with its sidebar
├── types/          DTO and config types shared across the app
├── styles/         theme.css, the fixed palette, typeface and radii, with its contrast
│                   test; index.css, the base rules, the shared controls and the absence
│                   fills
├── lib/            framework-free logic, unit tested: the period, segments, geometry,
│                   caching, dates, and theme.ts, the member's choice of light or dark
├── components/     CalendarGrid is the windowed grid; the rest are views' building blocks
├── views/          pages, with admin sections behind their own permissions
└── legal/          the privacy notice and terms, filled in per deployment and served at
                    /privacy and /terms; the rest of the documentation is in the
                    repository (0019)
```

Two designs carry most of the frontend's performance:

- **The calendar is a windowed grid.** Only the rows in view are rendered, and only the day
  headers, month labels, day columns and absence segments of the months in view and one
  either side. Pointer events resolve by arithmetic over fixed geometry, so the DOM stays
  under 2,000 nodes at 1000 people whatever the team size or the number of days shown, three
  years included ([0010](decisions/0010-windowed-calendar-grid.md),
  [0039](decisions/0039-a-period-around-today.md),
  [0045](decisions/0045-the-period-follows-the-scroll.md)).
- **Data paints from cache, then revalidates.** `localStorage` entries per calendar quarter
  render immediately; a background refetch is reconciled into the existing objects, so an
  unchanged response re-renders nothing ([0011](decisions/0011-client-side-stale-while-revalidate.md)).

The grid shows a period rather than a calendar year: from three months before today's month
to the end of the twelfth after it, opened on every visit, and around the first day of a day,
a month or a year by Find date when the period shown does not hold it (`lib/period.ts`,
`lib/findDate.ts`, [0039](decisions/0039-a-period-around-today.md),
[0042](decisions/0042-find-date-and-the-year-in-the-grid.md)). The period then follows the
scroll: as the view comes within two months of an end, `CalendarGrid` asks for the period
`periodForView` gives, a quarter more that way, up to 36 months and then shifting
([0045](decisions/0045-the-period-follows-the-scroll.md)). A change at the end moves nothing on
screen and is made at once; one at the start moves the scroll position by its width in the
same frame. Change spec 0020 measured that this write cuts a smooth `scrollBy` in flight,
and did not cut synthesized wheel events, a wheel gesture or a touch fling, but could not
make a real trackpad's, so it waits for the scroll to rest: `scrollend`, or three frames
with no scroll where the browser has none or a page is still short of where it is going.
The arrows' pages, holds and middle-button drags, which scroll by script, make it themselves
before or between their frames, a page's target and a drag's start moving with the days
([0047](decisions/0047-after-the-review-of-change-spec-0020.md)). Today moves to the next
day at local midnight while the page is open, and the period stays the one opened
(`composables/useToday.ts`, UI-29): today is found among the period's days, so a new day
rebuilds no day and clears no row's cached runs (`composables/usePeriodDays.ts`). `HomeView` keeps what it knows per quarter
(`lib/quarterData.ts`, which merges the quarters into the lists the grid draws and patches
them on a save or delete), paints the quarters it has, and reads the ones the network has
not confirmed since the page loaded in the fewest ranges of at most `ReadRange.MaxDays`
days, so a growth reads one quarter, and a quarter already being read is not read again; a
range whose read fails leaves its quarters unconfirmed, and they are read again when the grid
says the scroll has come to rest. It
keeps the quarters a growth or a shift dropped while they are within a year of the period
(`quartersKept`), so coming back to them reads nothing, lets farther ones go, so a page open
all day holds at most a year either side however far it was scrolled
([0047](decisions/0047-after-the-review-of-change-spec-0020.md)), and forgets them all when
the period starts again or a save patches only the period's. The API is unchanged.

`tools/perf/harness.mjs` measures both against a running build; its README holds the
baseline, and CI holds every build to it (see [Checks](#checks)).

The look is fixed ([0022](decisions/0022-a-fixed-look.md)). `styles/theme.css` is Tailwind's
theme itself: one `@theme` block whose `--color-*`, `--radius-*`, `--font-sans` and
`--text-*` variables are what the utilities (`bg-ink`, `rounded-control`, `text-sm`) resolve
to, with no layer of variables under it. `index.css` imports Tailwind, then that file. Every
color is a literal `light-dark()` pair, and `theme.spec.ts` reads the pairs out of the file
and holds each text and fill pair to its contrast in both modes (UI-13). An absence is
filled by a class per type, hatched for part of a day
([0023](decisions/0023-absence-types-by-color-part-days-by-pattern.md)); those classes are
in `index.css`, since markup can carry no inline style under the shell's policy.

Every button, field, form, row of form actions and list table is drawn by a shared class in
`index.css`: `.btn` with `.btn-default` or `.btn-destructive`, `.field`, `.form-grid`,
`.form-actions` and `.list-table`. Components use them rather than rebuilding a control from
utilities, and a utility beside one (a fixed width, room for an icon) still wins
([0026](decisions/0026-shared-controls-and-the-rest-of-the-look.md)). Every button and field
takes its height and horizontal padding from two properties on `:root`, `--control-h` and
`--control-px`, which is where touch sizing for phones will go, as an override of those two
([0027](decisions/0027-designing-for-phones-later.md)). `AppModal` alone decides a dialog's
size and position, and keeps its title band, scrolling body and button band apart, so that
full-screen dialogs on a phone are a change to it alone
([0026](decisions/0026-shared-controls-and-the-rest-of-the-look.md),
[0027](decisions/0027-designing-for-phones-later.md)). It also holds what every dialog has
in common: it is named by its title, Escape closes it, and Return in one of its fields
other than a textarea presses its `.btn-default` while that is enabled
([0028](decisions/0028-dialog-keys-and-checks-after-review.md)). It marks itself
`aria-modal`, which is how `SearchField`, the one search box of the calendar and the admin
pages, knows to leave Ctrl+K alone while a dialog is open
([0034](decisions/0034-one-search-box-find-me-and-the-person-dialog.md)), and the
calendar's `FindDateField` Ctrl+G (`lib/shortcut.ts`,
[0042](decisions/0042-find-date-and-the-year-in-the-grid.md)).

Light or dark follows the system through `color-scheme`, unless the member chooses one on
the profile page, which `ThemePicker` offers with or without a profile. `lib/theme.ts` keeps
that choice in `localStorage` and sets `data-theme` on the root element; the shell's inline
script sets it first, before anything paints
([0024](decisions/0024-light-and-dark-chosen-in-the-browser.md),
[0029](decisions/0029-light-and-dark-chosen-on-the-profile.md)).

The shell runs under a strict Content-Security-Policy: scripts only from the app's origin
plus the inlined bootstrap script by its hash, styles only from the app's origin,
connections only to the app, the identity provider and any extra provider origins the
deployment names, and no frames to the provider
([0015](decisions/0015-strict-content-security-policy.md),
[0017](decisions/0017-csp-and-budget-adjustments.md)). `index.html` itself is never served
from disk, only as the prepared shell. Vue's style bindings set
properties through the CSSOM, which the policy does not restrict, so nothing in the SPA
needs inline styles; a dependency that starts injecting style or script elements fails the
end-to-end suite.

## Background jobs and telemetry

The holiday sync and the retention sweep are hosted services that wake on a
`PeriodicTimer`. A country the sync cannot fetch is logged and reported while the others
carry on; a failed sweep is logged and retried on the next tick. Because nobody watches
them run, they report through OpenTelemetry under
the app's own activity source and meter, `Vacas` (`Infrastructure/AppTelemetry.cs`):

- spans `holiday_sync` (one per year synced) with a `holiday_sync.country` child per
  country, and `retention_sweep`;
- metrics `vacas.holiday_sync.runs`, `vacas.holiday_sync.failed_countries`,
  `vacas.holiday_sync.duration` (bucketed in seconds),
  `vacas.retention.deleted_rows` and `vacas.retention.failed_sweeps`.

A sync stopped by shutdown is marked cancelled rather than failed, so stopping the app never
reads as the holiday source failing.

Their attributes are region and country codes, years, counts, outcomes and exception types,
never a username, a name or a note (OBS-3). [Deployment](deployment.md#the-apps-own-spans-and-metrics)
lists every attribute.

## Checks

Every push and pull request runs `.github/workflows/ci.yml`, and `scripts/check.sh` runs the
same checks locally, the end-to-end suite and the performance budget included. What each
one fails on is in the [developer guide](development.md#checking-a-change).

## Where to look next

- [Threat model](threat-model.md): trust boundaries, what is exposed, and the accepted gaps.
- [Data protection](data-protection.md): every personal-data field and where data goes.
- [Developer guide](development.md): running it, seeding, debugging, the checks and the
  changes with a set procedure.
- [Deployment](deployment.md), [Access control](access-control.md),
  [Regions and holidays](regions-and-holidays.md), [Administration](administration.md):
  operating it.
