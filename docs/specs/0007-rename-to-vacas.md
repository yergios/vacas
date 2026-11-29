# 0007. Rename the product to Vacas

- Status: Done
- Date: 2026-11-29
- Requirements added or changed: CFG-2 (`ConnectionStrings:VacasDb`) (see
  [SPEC.md](../../SPEC.md))
- Decision: [0021](../decisions/0021-the-product-is-called-vacas.md)

## Goal

The product is called Vacas everywhere, and its mark is a cow. No form of "Foo Calendar"
is left in the repository except where a record says what the product used to be called.

## Non-goals

- Changing what the app does. Every test keeps its assertions; only the names in them
  change.
- The deployment's own name: `Team:OrgName` still names a deployment in the header.
- Changing the colors, fonts or shape of the theme.
- Localizing the interface into Spanish.
- Compatibility with the old names. Nothing runs this app yet (the owner, 2026-11-29), so
  no setting, path or browser storage key under the old name is read, refused or cleaned
  up.

## Changes

### Before the build: the repository's name

The owner renames the GitHub repository to `vacas` (`gh repo rename vacas`) and points
`origin` at `git@github.com:yergios/vacas.git`. Doing this first means every link the build
writes resolves as soon as it is pushed, and GitHub redirects the old ones.

### A. API, configuration and telemetry

- `src/Api/Configuration/ProductInfo.cs`: `Name = "Vacas"`. `Directory.Build.props`:
  `<Product>Vacas</Product>`.
- `src/Api/Data/ConnectionStrings.cs`: `VacasDb = "VacasDb"`, and every use of it, including
  the startup message in `Program.cs` (`ConnectionStrings:VacasDb must be configured.`).
- `src/Api/appsettings.json`: `"VacasDb": "Data Source=vacas.db"`, and `Team:IssueUrl` to
  `https://github.com/your-org/vacas/issues`.
- `Program.cs`'s example admin role in the permission messages: `APP_VACAS_ADMIN`.
- `src/Api/Infrastructure/AppTelemetry.cs`: the source and meter are `Vacas`; every metric
  and attribute name starts with `vacas.` (`vacas.holiday_sync.runs`, ...).
- The tests that name any of these: `TelemetryTests`, `ErrorResponseTests`, `StartupTests`,
  `TestApp`, `TestIdentityProvider`, `SecurityHeaderTests`, `RouteAccessTests`,
  `UnmatchedApiRequestTests`, `ClaimsPrincipalExtensionsTests`, `ConcurrentWriteTests`.
- `tools/Seed/Program.cs`, including the repo-root lookup by solution file name.
- `FooCalendar.slnx` becomes `Vacas.slnx` (`git mv`), with every reference to it.

### B. SPA name and links

- `src/Web/src/lib/productInfo.ts`: `PRODUCT_NAME = "Vacas"`, `REPOSITORY_URL =
  "https://github.com/yergios/vacas"`.
- `src/Web/index.html`: `<title>Vacas</title>`.
- `src/Web/package.json` `name`: `vacas`, with `pnpm-lock.yaml` regenerated, not edited.
- `src/Web/src/auth/index.spec.ts`: the OIDC client id in its fixtures.

### C. The mark: a cow

- A cow's head, seen from the front: the head, two horns, two ears, a muzzle with two
  nostrils, and one or two patches. Drawn from simple shapes on the existing 32×32 viewBox,
  so it still reads at 16 px in a browser tab.
- Full color, for the favicon: the current mark's palette (`#0C2972`, `#1177E0`, `#E8A317`,
  `#CCE4E5`, white).
- One ink, for the mask icon and `BrandMark.vue`: the same drawing in `currentColor` (or
  `black` for the mask icon), with the muzzle at reduced opacity the way the current mark
  dims its second day. The two variants stay the same drawing, as `index.html` and
  `BrandMark.vue` already say.
- Where it goes: the `icon` and `mask-icon` data URLs in `src/Web/index.html`,
  `src/Web/src/components/BrandMark.vue`, and `src/Web/public/favicon.svg`.
- The comments that call it "the calendar mark" call it "the cow mark".
- Visual checks are the owner's (AGENTS.md): the build does not try to verify the drawing.

### D. Browser storage prefix

- `src/Web/src/lib/browserCache.ts`: `STORAGE_PREFIX = "vacas:"`.
- `docs/data-protection.md`: the prefix it names (`vacas:`, `vacas:oidc.`).
- Both files are privacy paths, so this is a commit of its own and goes through the
  privacy review.

### E. Deployment and tooling

- `Dockerfile`: `ConnectionStrings__VacasDb`, data in `/var/lib/vacas/vacas.db`.
- `compose.yaml`: project `vacas`, image `vacas:<version>`, volume `vacas-data` mounted at
  `/var/lib/vacas`, port variable `VACAS_PORT`.
- `.env.example`, `.dockerignore`, `.github/workflows/ci.yml` (image tag `vacas:ci`, the
  OIDC audience and client id `vacas-e2e`, `vacas-e2e-spa`), `scripts/check.sh` (its
  temporary directory, connection string and OIDC ids).
- `tools/e2e` (`oidc-stub.mjs`, `flows.test.mjs`, `README.md`), `tools/perf`
  (`harness.mjs`, `README.md`), `tools/browser/driver.mjs`: temporary file prefixes and ids.
- `scripts/hooks/fixtures/*.json`: the example paths (`/home/dev/vacas`).
- `.claude/skills/perf` and `.claude/skills/release`.

### F. Documentation

- `README.md` (the title, the CI badge, the license section), `NOTICE.txt`,
  `TRADEMARK.md`, `SECURITY.md`, and in `docs/`: `deployment.md`, `architecture.md`,
  `development.md`, `regions-and-holidays.md`.
- `CHANGELOG.md`, under Unreleased: the existing entries that name `FooCalendar` name
  `Vacas`, and one line under Changed: the product was renamed from Foo Calendar to Vacas,
  its settings, data directory, volume and metrics with it.
- The privacy paths among the docs, `docs/user-guide.md` and
  `.claude/agents/privacy-reviewer.md`, change in a commit of their own, which goes through
  the privacy review.

### After the build: the folder

Done by the owner once the build session has ended, since a session cannot move its own
working directory: move `/media/data/repos/foo-calendar` to `/media/data/repos/vacas`,
move Claude Code's project directory and memory with it, rename the local `.env` settings,
the development database and the Docker volume.

## Order of work

Each step is its own commit and leaves `scripts/check.sh` passing.

1. A.
2. B.
3. C.
4. D, through the privacy review.
5. E.
6. F, except the privacy paths.
7. F's privacy paths, through the privacy review. This commit also sets this spec's status
   to Done, its row in `docs/specs/README.md` to Done, and `SPEC.md`'s pending list back to
   none.

## Done when

- `git grep -i -I -E 'foo([ _.+-]|%20)?calendar'` finds only ADR 0021, this spec, the
  changelog's Changed line and the review's entry in `docs/agentic-development.md`.
- `git grep -i 'calendar mark' -- . ':!docs/decisions/0021-*' ':!docs/specs/0007-*'` finds
  nothing.
- The footer, the tab title and the API reference's title say Vacas, and the favicon and
  footer show the cow (checked by the owner).
- `scripts/check.sh` passes, and CI is green on `master`.

## Open questions

None. Answered by the owner on 2026-11-29: nothing runs the app, so the old connection
string is not refused and the old browser storage is not removed; the trademark registers
are not checked before the build.
