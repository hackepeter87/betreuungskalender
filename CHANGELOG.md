# Changelog

All notable changes to this project are documented in this file. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows semantic versioning where practical.

## [Unreleased]

### Added

- Document the reusable layout, form and accessibility patterns in DESIGN.md.
- Allow operators to configure exact private HTTPS destinations for external
  calendar feeds. The default remains public-only.

### Changed

- Show the month and upcoming appointments together on the dashboard. On
  phones, a compact month opens day details without entering an edit form.

### Fixed

- Flag affected closed months when recurring care changes their appointments,
  without reopening them or flagging unchanged schedules.
- Enforce external calendar storage limits across all sources. Imports and
  refreshes that exceed a limit leave the last accepted events intact.

## [1.36.4] - 2026-12-12

### Security

- Refresh the build and minimal runtime baselines to Node.js 26.15.0.
- Update the runtime to OpenSSL 3.5.10 and the Debian glibc security fix.
- Update vulnerable runtime and tooling dependencies, including Undici,
  DOMPurify, and cross-spawn.
- Remove the temporary OpenSSL QUIC vulnerability exceptions after the fixed
  runtime became available.
- Add cache-resistant, platform-specific registry verification for upstream
  runtime blocker decisions.

### Testing

- Exercise the configured Undici proxy transport through a real local CONNECT
  proxy and require immutable platform-specific runtime evidence for release
  decisions.

## [1.36.3] - 2026-12-02

### Security

- Refresh the build baseline to Node.js 26.14.0 and the Distroless runtime to
  remove the reported zstd finding.
- Update vulnerable transitive `glob`, `minimatch`, and `cross-spawn`
  dependencies.
- Document a package-scoped exception for the two OpenSSL QUIC findings in the
  testing runtime. The application does not enable QUIC or HTTP/3; the
  exception expires at 00:00 UTC on 2026-12-16 and issue #911 tracks its removal.

### Testing

- Make the weekly recurring-care browser check independent of whether the
  selected month contains four or five Fridays.

## [1.36.2] - 2026-11-16

### Fixed

- Describe the recurring-care workflow as care planning instead of a
  target-versus-actual comparison.
- Align the initial calendar preview with the first appointment and supported
  synchronization horizon instead of an unrelated calendar year.
- Preserve deliberately selected preview dates while explaining disjoint
  periods and offering an explicit alignment action.
- Let the editor and calendar preview size independently without stretching an
  empty preview panel to the full form height.

### Accessibility and testing

- Cover future series, manual preview ranges, explicit realignment and
  responsive layouts at phone, tablet and desktop widths.
- Preserve keyboard operation, accessible names, focus visibility and reflow.

### Compatibility

- No database migration, recurrence-rule change or event-identity change is
  included.
- Existing SQLite and PostgreSQL installations, APIs, authentication,
  authorization, backups, transfers and calendar feeds remain compatible.

## [1.36.1] - 2026-11-14

### Fixed

- Keep mobile page actions, native form controls, help triggers, calendar-feed
  status, report metadata, audit rows, and recurring-care controls within their
  owning layout at narrow viewport widths.
- Present odd-sized summary groups as complete label/value rows instead of
  leaving visually empty metric cells.
- Reserve the fixed mobile navigation area once so final content and actions
  retain consistent closing space.

### Accessibility and testing

- Add Chromium and WebKit layout contracts at 320 and 390 CSS pixels and
  refresh the reviewed visual baselines for the affected surfaces.

### Compatibility

- No database migration or product-logic change is included.
- Existing SQLite and PostgreSQL installations, APIs, authentication,
  authorization, backups, transfers, calendar feeds, and event identifiers
  remain compatible.

## [1.36.0] - 2026-11-12

### Added

- Add an optional, disabled-by-default controlled demonstration mode with
  bounded public projections, explicit tester authorization, transactional
  resets, and protected operational status.
- Add a reviewed third-party software inventory, license policy, notices, and
  source/image SBOM checks to the release process.

### Changed

- Move the supported runtime baseline to Node.js 26 LTS with npm 12.2.2 and
  retain a bounded Node.js 24 rollback-compatibility check for this release.
- Stabilize personal calendar-feed lifecycle controls and diagnostics without
  rotating existing active feed URLs.
- Consolidate month navigation, form guidance, responsive layouts, and
  accessibility behavior across calendar and settings workflows.
- Update compatible application, build, browser-test, container-scan, and
  GitHub Actions dependencies after compatibility and vulnerability review.

### Security and privacy

- Revalidate care-data scopes transactionally before scoped mutations and
  clear obsolete browser identity state when account relationships change.
- Bind completed privacy actions to the current domain-data generation so an
  earlier result cannot be reused after an in-application replacement or
  deletion.
- Restrict the optional demonstration mode to explicit allowlisted operations,
  bounded data, rate limits, and fail-closed reset behavior.
- Retire remaining legacy authentication-proxy artifacts from current operator
  documentation and deployment examples.

### Compatibility

- Apply migration `038` on SQLite and PostgreSQL to track the domain-data
  generation used by privacy-action previews and completed results.
- Existing calendar feed tokens and event identifiers remain valid unless they
  are explicitly replaced, revoked, or lose their authorized membership.
- Demo mode remains disabled by default and this release does not authorize
  infrastructure activation or public exposure.
- Existing SQLite and PostgreSQL installations remain supported.

## [1.35.4] - 2026-10-31

### Fixed

- Advertise an hourly refresh interval in personal iCalendar feeds so
  compatible calendar clients can schedule subscription updates explicitly.

### Security and reliability

- Update compatible static-delivery and development-tool dependencies and
  resolve newly reported transitive dependency advisories.

### Compatibility

- Preserve existing feed URLs, event identifiers, calendar content, access
  controls, and revocation behavior.
- No database migration or breaking API, authentication, authorization,
  backup, or transfer contract change is included.
- Existing SQLite and PostgreSQL installations remain compatible.

## [1.35.3] - 2026-10-26

### Security and reliability

- Update supported runtime dependencies with current security and maintenance
  fixes, including the web server, validation, and mail transport packages.
- Keep legacy migration payload processing within the established application
  limits before records are normalized or imported.
- Refresh the pinned Node.js 24 build baseline and immutable container image
  references.

### Changed

- Update compatible application, build, lint, and browser-test dependencies
  without adopting deferred major runtime or compiler migrations.
- Apply the current accessibility rules and align visible control labels with
  their accessible names across navigation and calendar actions.
- Refresh the immutable CodeQL SARIF upload action revision.

### Compatibility

- No database migration or breaking API, authentication, authorization,
  backup, or transfer contract change is included.
- Existing SQLite and PostgreSQL installations remain compatible.
- Node.js 26 and other deferred major upgrades remain outside this release.

## [1.35.2] - 2026-10-18

### Changed

- Use TypeScript 6 as the transition compiler while retaining the supported
  Node.js 24 runtime baseline.
- Load optional local environment files explicitly in application and
  operational entry points instead of relying on removed preload behavior.
- Update compatible runtime and development dependencies, including Fastify
  plugins, Nodemailer, Playwright, ESLint, Vite, and related tooling.
- Refresh immutable GitHub Actions pins and the Node.js 24 container build
  image digest.

### Compatibility

- No product, API, database schema, authentication, authorization, backup, or
  transfer contract changes are included.
- Existing SQLite and PostgreSQL installations remain compatible.
- Node.js 26 remains outside this release until its separately planned LTS
  migration is complete.

## [1.35.1] - 2026-10-12

### Changed

- Present existing members before the invitation action and move invitation
  creation into a focused responsive dialog.
- Separate role and care-party scope choices and use the same readable review
  structure for invitations and existing-member access changes.
- Replace the dense inline privacy controls with a guided modal workflow that
  keeps warnings, blockers, confirmation, and cancellation in one place.
- Align owner settings rows, actions, forms, and review summaries across mobile,
  tablet, and desktop widths.

### Compatibility

- No API, database schema, authentication, authorization, backup, or transfer
  contract changes are required.
- Existing SQLite and PostgreSQL installations remain compatible.

## [1.35.0] - 2026-10-11

### Added

- Add explicit per-member care-data scopes for all care parties, selected care
  parties, or no care records.
- Add an owner-facing access summary and preview before invitations or existing
  member permissions are changed.

### Changed

- Consolidate role, care-data scope, invitation, and member administration in
  one settings workflow with clear capability descriptions.
- Apply the same scoped access rules to care entries, reports, calendar feeds,
  confirmations, transfers, and supporting domain records.

### Security and privacy

- Enforce role capabilities and care-data scopes on the server for every
  affected read and write path instead of relying on interface visibility.
- Revalidate access changes transactionally and preserve owner safeguards,
  audit attribution, and generic error responses.

### Compatibility

- Apply migration `037` on SQLite and PostgreSQL to store explicit member data
  scopes while preserving existing workspace memberships.
- Existing backups, restores, invitations, and portable transfers remain
  supported.

## [1.34.0] - 2026-10-11

### Added

- Add an owner-only workflow to inventory privacy-relevant records and preview
  approved access revocation, anonymization, and erasure actions before any
  data is changed.
- Add explicit confirmation and stale-preview protection for privacy actions,
  with aggregate-only technical results.

### Changed

- Revoke workspace access and detach current authentication identities as one
  controlled operation before later lifecycle actions are applied.
- Preserve shared-domain consistency and protected historical context while
  anonymizing approved attributes or removing approved domain data.
- Document how backups, exports, portable transfers, and restored data relate
  to operator-managed privacy requests.

### Security and privacy

- Execute approved lifecycle actions transactionally with owner safeguards,
  authorization revalidation, idempotency, rollback, and audit attribution.
- Keep public responses, logs, and downloadable technical results free of
  personal record contents and authentication identifiers.
- Avoid automatic retention decisions or legal conclusions; the operator
  remains responsible for defining and approving each action.

### Compatibility

- Apply migrations `035` and `036` on SQLite and PostgreSQL for bounded action
  state and nullable child birth attributes required by approved anonymization.
- Existing installations, backups, exports, and portable transfer packages
  remain supported.

## [1.33.1] - 2026-10-01

### Security and reliability

- Update the PDF sanitization dependency to its patched maintenance release.
- Refresh the digest-pinned distroless Node.js runtime with the corrected
  distribution packages while preserving the non-root runtime contract.
- Revalidate the final application image with dependency, container, runtime,
  SQLite, and PostgreSQL security checks.

### Compatibility

- No product behavior, API, database schema, authentication, or configuration
  change is required.
- Existing SQLite and PostgreSQL installations remain compatible.

## [1.33.0] - 2026-09-30

### Added

- Add explicit preview and confirmation for changing one recurring-care
  occurrence, the selected and following occurrences, or the whole series.
- Add an atomic series-splitting workflow for changes from a selected
  occurrence onward.

### Changed

- Preserve completed, partially completed, cancelled, and manually changed
  care records when recurring rules are reconciled.
- Consolidate backup health into one status at the end of the overview instead
  of showing separate and duplicated indicators.
- Refresh compatible patch-level runtime, persistence, static-file, container,
  and workflow dependencies.

### Security and reliability

- Revalidate recurring-care previews inside the write transaction and reject
  stale fingerprints without partial changes.
- Keep recurring-care changes equivalent across SQLite and PostgreSQL 16 and
  18, with explicit audit attribution for each change scope.
- Improve contrast and keyboard/focus coverage for the recurring-care scope
  selection across supported mobile, tablet, and desktop widths.

### Compatibility

- No database migration or authentication change is required.
- Existing rules, historical outcomes, manual exceptions, backups, and
  portable transfers remain compatible.

## [1.32.0] - 2026-09-21

### Added

- Add an operator-controlled email channel for care-confirmation notifications,
  disabled by default and independent from invitation email delivery.
- Add bounded, idempotent delivery state for due notifications and explicit
  reminders without storing recipient addresses or message content.

### Changed

- Retire pending confirmation tasks atomically when planned care is completed,
  partially completed, or cancelled through the entry editor.
- Recheck task state, permissions, conflicts, preferences, and the current
  account email immediately before notification delivery.
- Share the hardened SMTP transport between invitations and notification mail
  while keeping both operator capabilities independent.

### Security and privacy

- Keep notification messages generic and free of child names, care periods,
  locations, notes, conflict details, tokens, and tracking resources.
- Reject stale confirmation and reminder actions without changing domain data.
- Preserve equivalent confirmation and delivery behavior across SQLite and
  PostgreSQL.

### Compatibility

- Apply migration `034` to add technical notification delivery state for both
  supported database backends.
- Existing notification preferences and invitation email behavior remain
  compatible; notification email remains opt-in and disabled by default.

## [1.31.0] - 2026-09-21

### Added

- Add an event-first editor for recurring care with familiar weekly,
  biweekly, monthly, one-time, and custom repeat choices.
- Add an immediate plain-language summary and representative occurrence
  preview before a recurring series is saved.

### Changed

- Keep uncommon recurrence controls in an explicitly advanced section.
- Present historical backfill as a separate, collapsed management action for
  an already saved series.
- Use consistent responsive steps on compact screens while retaining the full
  editor on larger viewports.

### Compatibility

- Preserve the existing recurrence expansion, stored rule format, generated
  occurrence keys, permissions, and historical exceptions.
- No database migration, authentication change, or deployment configuration
  change is required.

## [1.30.2] - 2026-09-15

### Changed

- Update the supported mail transport and request rate-limiting dependencies.
- Refresh the pinned Node.js 24 container build baseline.
- Update SQLite and shared persistence dependencies while retaining SQLite as
  the default and PostgreSQL as an optional backend.
- Move the frontend build to Vite 8 and its supported Rolldown configuration
  while preserving the established browser target, CSS output, and lazy chunk
  boundaries.

### Security

- Keep external message resource access disabled and confirm that the resolved
  production dependency tree contains no known npm vulnerabilities.
- Preserve the existing authorization, request throttling, persistence, and
  runtime-security behavior across SQLite and PostgreSQL validation paths.

## [1.30.1] - 2026-09-15

### Changed

- Update supported application, development, and browser-test dependencies
  within the established runtime and toolchain majors.
- Refresh the pinned minimal Node.js runtime image and reviewed immutable
  GitHub Actions revisions.
- Keep automatic dependency proposals within the supported Node.js major and
  exclude local worktree checkouts from repository analysis.

### Fixed

- Keep the PostgreSQL container smoke test's secret-redaction checks reliable
  for generated values that resemble command options.
- Bound a platform-specific visual raster difference to one reviewed pixel in
  one test scenario without weakening the remaining visual baselines.

### Security

- Retain immutable workflow and container references and confirm that the
  resolved production dependencies contain no known npm vulnerabilities.

## [1.30.0] - 2026-09-15

### Added

- Add bounded request identifiers and structured, privacy-preserving runtime
  diagnostics.
- Add an optional Prometheus-compatible listener on a separate private port,
  disabled by default and protected by a file-backed bearer token.
- Add bounded dependency update and vulnerability-review automation without
  automatic merging or release publication.

### Changed

- Make legacy browser migration capabilities explicit for the selected
  database while retaining SQLite-only backup replacement.
- Strengthen maintained TypeScript projects with checked indexed access, exact
  optional properties, and type-aware external-boundary linting.
- Bind transfer approval, native OIDC rate limits, workspace reads,
  notifications, calendar processing, and sensitive browser responses to
  their current authorization and processing limits.
- Align the release guide with the PostgreSQL, security, browser, container,
  Helm, and documentation gates used by the current release process.

### Security

- Keep sensitive browser responses non-cacheable and require matching browser
  origins for session-changing native OIDC and recovery actions.
- Keep diagnostic and metrics output free of domain values, credentials,
  identity claims, request targets, and user-controlled high-cardinality labels.

## [1.29.2] - 2026-09-13

### Security

- Bound calendar, planning, reporting, external-calendar, transfer, and related
  processing before large result sets are materialized.
- Preserve established ownership during first-use completion and bind native
  OIDC login completion and session validity to the current browser and active
  workspace membership.
- Apply care-party access consistently to compatibility planning routes and
  reduced schedule views.
- Validate confirmation ranges with the same supported-date and duration
  contract as regular care entries.
- Encode exported CSV text as inert spreadsheet content and reject report audit
  selections that cannot be returned completely.
- Update the supported mail transport dependency.

### Changed

- Keep limit and authorization failures generic, non-cacheable where sensitive,
  and free of domain values.

## [1.29.1] - 2026-09-08

### Security

- Enforce registered API authorization metadata consistently for all supported
  request-target forms.
- Align care-conflict changes with the same workspace permissions as the
  affected care entries.
- Require explicit trusted-proxy source boundaries and a stable configured
  identity subject.
- Preserve route-specific request budgets for authentication, onboarding,
  recovery, import, export, and ordinary API workflows.

## [1.29.0] - 2026-09-04

### Added

- Add System, Light, and Dark appearance preferences stored locally in the
  browser, while keeping printed reports and PDFs on a light background.
- Add automated accessibility checks, translation coverage checks, and
  light/dark visual regression coverage for critical workflows.

### Changed

- Consolidate shared form, section, status, and action styles and remove
  competing page overrides. Enforce stylesheet ownership and size limits.
- Align settings, setup, calendar, dashboard, reporting, transfer, and supporting
  pages with shared responsive style primitives.
- Refresh current authentication, persistence, appearance, and screenshot
  documentation with deterministic fictional desktop and mobile examples.

### Fixed

- Keep long navigation labels, report headings, and report tables readable at
  tablet widths without changing print layout.
- Keep empty unavailability messages below their table headers in generated
  PDF reports.

## [1.28.0] - 2026-09-03

### Added

- Add an optional PostgreSQL 16-18 persistence backend with an ordered schema,
  serialized startup migrations, readiness integration, and file-backed
  credentials.
- Add opt-in PostgreSQL deployment paths for Docker Compose and Helm while
  retaining SQLite as the default.
- Add cross-driver application and portable-transfer parity tests for SQLite,
  PostgreSQL 16, and PostgreSQL 18.

### Changed

- Document driver-specific backup, restore, update, rollback, TLS, and portable
  transfer responsibilities in one operator guide.
- Keep every database mode on one application replica and mark the
  chart-provided PostgreSQL database as evaluation-only.
- Make SQLite maintenance and archive-update tools refuse PostgreSQL instead of
  implying an unsupported backup or rollback path.

## [1.27.0] - 2026-09-02

### Added

- Add a backend-neutral persistence-driver contract with explicit transaction,
  migration, health, and lifecycle boundaries.
- Add released-migration checksums and SQLite upgrade-parity tests that verify
  data preservation, foreign keys, rollback, integrity, and idempotency.

### Changed

- Route identity, workspace, calendar, reporting, transfer, and operational
  persistence through the asynchronous SQLite runtime.
- Update Fastify and transitive URI-validation dependencies to patched
  releases.

## [1.26.1] - 2026-09-02

### Added

- Serve operator-provided legal notice and privacy text through public,
  non-cached pages without creating an application session.
- Add clearly incomplete German operator templates and read-only Docker,
  Compose, Podman, and Helm mounting guidance.
- Add a deployment-specific framework for retention, erasure requests,
  browser storage, and controller/processor role decisions.

### Changed

- Activate optional service-worker cache storage only after accepted PWA
  installation, standalone use, or explicit Push activation.
- Keep API, authentication, onboarding, recovery, and operator legal responses
  outside the optional application cache.

## [1.26.0] - 2026-09-02

### Added

- Add deterministic cross-page visual regression baselines at six supported
  viewport widths with semantic overflow, overlay, focus, and keyboard checks.
- Document stylesheet ownership, deferred frontend loading, visual baseline
  review, and temporary analysis-output handling.

### Changed

- Replace the accumulated stylesheet with explicit token, base, shell,
  component, page, responsive, utility, and print layers.
- Load secondary application pages and report dependencies only when they are
  opened while keeping the dashboard and first-use setup in the eager bundle.
- Bundle the application font locally for consistent rendering without an
  external font request.
- Keep generated review files and temporary databases outside repository
  navigation and remove obsolete compatibility helpers.

### Fixed

- Restore focus and Escape handling for the responsive More menu.
- Keep CSV export controls within the tablet-width settings grid.

## [1.25.0] - 2026-09-01

### Added

- Add cursor-based audit-history pages with stable ordering, bounded page
  sizes, and a supporting SQLite index.
- Add bounded display-name resolution for actor IDs already referenced by the
  loaded domain data.

### Changed

- Use one shared implementation for recurring contact-rule previews and
  server-side synchronization.
- Define one typed settings contract for browser and server and reject unknown,
  invalid, or inactive writable values.
- Load audit history only from its dedicated view while retaining the bounded
  legacy endpoint for one compatibility version.
- Return only the complete invitation URL from invitation-creation APIs after
  removing the expired compatibility field for the separate raw token.

## [1.24.3] - 2026-09-01

### Changed

- Name personal calendar events after the affected children and responsible
  care party while keeping the calendar name separate.
- Use concise, readable child lists for events involving one or more children.

### Fixed

- Keep generated iCalendar lines within the UTF-8 byte limit, including titles
  with non-ASCII characters.
- Use neutral event-title fallbacks when historical child or care-party records
  are no longer active.

## [1.24.2] - 2026-08-31

### Fixed

- Show multi-day care, unavailability, and timed external-calendar records on
  every occupied day in the responsive agenda.
- Preserve exclusive midnight and all-day end semantics while keeping the
  complete date and time range visible on repeated agenda cards.
- Keep agenda day counts aligned with the records shown on each day without
  expanding the agenda beyond the selected month.

## [1.24.1] - 2026-08-30

### Changed

- Apply one explicit protected-route registry to authenticated application
  routes and validate its coverage when the server starts.
- Keep public and pre-authentication entry points explicit while preserving
  the existing Local, Native OIDC, and Trusted Proxy sign-in flows.

### Fixed

- Validate every resolved address and redirect before retrieving an external
  HTTPS calendar.
- Bound external calendar downloads by redirect count, elapsed time, and
  compressed and decoded response size.
- Return generic external-calendar errors without exposing source details.

## [1.24.0] - 2026-08-26

### Added

- Add ISO week numbers and accessible day-overflow navigation to the month
  calendar.
- Add server-authoritative care-conflict previews and explicit resolution for
  individual recurring occurrences.
- Add previewed, idempotent synchronization of past recurring dates for a
  selected period of up to 36 months.
- Add consistent server-side report snapshots for custom reporting periods.

### Changed

- Use shared half-open time-range semantics and inclusive civil-date ranges
  across frontend and server validation.
- Query the complete visible six-week month grid for care, holidays,
  unavailability, and external calendar items.
- Display normalized holiday periods without duplicating their imported source
  events.
- Keep report statistics, metadata, print output, and PDF output on the same
  immutable snapshot.

### Fixed

- Reject invalid date and time ranges before saving.
- Show multi-day care ranges consistently on adjacent-month calendar days.
- Suppress confirmation and reminder delivery while care overlaps remain open.
- Exclude explicitly backfilled past recurring dates from automatic reminder
  creation while leaving them available for domain review.

## [1.23.1] - 2026-08-26

### Fixed

- Keep dashboard confirmation, child summary, data quality, and backup panels
  proportionate across wide desktop and responsive tablet layouts.
- Compose settings fields into bounded, readable columns on wide screens while
  preserving the fluid section baseline.
- Stack external-calendar file and feed controls within their settings panel on
  tablet and mobile viewports without horizontal overflow.

## [1.23.0] - 2026-08-24

### Changed

- Introduce a shared fluid page, spacing, typography, panel, and responsive
  form baseline across the application.
- Let dashboard, calendar, settings, report, backup, and documentation views
  use the available desktop width while preserving focused inner content.
- Place dashboard secondary information below the full-width calendar in a
  balanced responsive grid.
- Replace generic documentation-rule cards with concise practical guidance.

### Fixed

- Keep the collapsed sidebar account menu inside the viewport and preserve
  immediate width recovery for the main content.
- Use a transparent navigation variant of the established application logo.
- Align settings grids, help controls, labels, and action spacing across
  desktop, tablet, and mobile layouts.

## [1.22.1] - 2026-08-24

### Changed

- Show a server-authoritative before-and-after comparison before replacing
  domain data through a portable transfer.
- Guide transfer imports through review, explicit confirmation, and historical
  actor mapping instead of exposing implementation-oriented counters.
- Provide a privacy-preserving local review report with aggregate validation
  results and a shortened package fingerprint.

### Security

- Mark every transfer response as non-cacheable and return stable generic error
  codes without package contents or personal data.

## [1.22.0] - 2026-08-24

### Added

- Add a versioned portable instance-transfer package for complete domain data
  and historical actor snapshots without identity-provider credentials.
- Add owner-only transfer preview, mandatory dry run, atomic import, explicit
  actor mapping, and transfer-linked invitations.
- Route integrated demo datasets through the same validation and import core.

### Changed

- Allow native OIDC display names to use a configurable presentation claim
  while retaining the stable subject as the technical identity.
- Treat portable transfer exports as sensitive backup artifacts in release and
  container checks.

## [1.21.0] - 2026-08-23

### Added

- Allow first-use setup to create no, one, or several children through
  repeatable, responsive child cards.
- Add an array-based first-use API contract for initial child records while
  retaining the previous singular input for one compatibility release.

### Changed

- Store the owner, initial care parties, settings, and every submitted child in
  one transaction so partial first-use state cannot be committed.

## [1.20.7] - 2026-08-23

### Changed

- Use the established PWA application icon consistently in desktop and mobile
  navigation, including the collapsed sidebar.
- Reorder desktop sidebar footer controls and balance instance-information and
  invitation layouts across desktop and tablet widths.

### Fixed

- Remove the exact local-development identity from deployed member and
  assignment lists while preserving historical audit references.
- Keep first-use primary-care selection directly operable for either initial
  caregiver.

## [1.20.6] - 2026-08-23

### Fixed

- Keep the exact token-bound native-OIDC owner-setup and invitation entry
  routes reachable while preserving the authenticated SPA boundary.
- Cover owner setup, invitation acceptance, rejected onboarding values, and
  ordinary membership enforcement in the production runtime test suite.

## [1.20.5] - 2026-08-20

### Changed

- Require an active application membership for every ordinary native-OIDC
  login, including before the initial owner is established.
- Use the one-time owner setup link as the exclusive native-OIDC path for
  establishing the first owner.
- Allow ownerless existing installations to establish an owner without
  recreating or changing existing domain data.
- Require the configured admin group for trusted-proxy first-use setup.

### Removed

- Removed the obsolete owner-bootstrap API and Settings action; guided first
  use now continues only from an authorized owner session.

## [1.20.4] - 2026-08-20

### Added

- Publish the versioned Helm OCI chart to GHCR from the exact GitHub release
  tag and verify anonymous pull access.

### Changed

- Reworked the first-use setup into compact, responsive sections that support
  more than one child without turning the setup into an oversized form.
- Use the same complete invitation link for manual sharing and email delivery.
- Require an active workspace membership for regular OIDC sign-in after the
  first owner has completed setup.

### Removed

- Removed the obsolete invitation-code entry form and its separate API route.

## [1.20.3] - 2026-08-18

### Changed

- Refreshed compatible Fastify, OIDC, and mail runtime dependencies.
- Revalidated the production dependency tree and minimal runtime image.

## [1.20.2] - 2026-08-13

### Changed

- Updated the reproducible build and CI toolchain to npm 12.0.1 on Node.js
  24.18.0.
- Reduced the production container to a digest-pinned minimal Node.js runtime
  without a shell, package manager, or build-only operating-system tools.

## [1.20.1] - 2026-08-05

### Changed

- Updated affected transitive dependencies to maintained patch versions.
- Made recurring-rule and selected-month browser tests independent of the
  current calendar month.

## [1.20.0] - 2026-07-31

### Added

- Added a production-ready Helm chart for deploying the application on
  Kubernetes with configurable images, ingress, TLS, persistent storage,
  probes, resources, scheduling constraints, labels, and annotations.
- Added Helm deployment guidance and an architecture decision record covering
  the supported SQLite, storage, security-context, and upgrade model.
- Added automated Helm linting and rendering checks to continuous integration
  and release validation.

### Changed

- Release archives now include the Helm chart and validate that its application
  version matches the packaged application version.
- Kubernetes deployments run with one application replica and a `Recreate`
  strategy because the embedded SQLite database supports one application
  writer rather than horizontally scaled pods.
- The chart defaults to a non-root container, a read-only root filesystem, and
  dedicated writable mounts for application data, backups, and temporary data.

## [1.19.0] - 2026-07-31

### Added

- Added fixed workspace roles for admins, editors, schedulers, and viewers,
  backed by named server-side permissions.
- Added restricted child, caregiver, and appointment projections for users who
  need scheduling access without sensitive family details.
- Added owner-managed invitations, role changes, and member removal for the
  shared workspace.

### Changed

- Existing membership roles migrate deterministically: `admin` remains
  `admin`, `parent` becomes `editor`, and `readonly` becomes `viewer`.
- Once an installation owner exists, active application memberships are the
  authoritative source of workspace access. Identity-provider groups remain a
  compatibility path only before ownership is established.
- Scheduler access is limited to planned future appointments for assigned
  caregivers and excludes notes, evidence, costs, trips, custom locations, and
  lifecycle actions.
- The browser requests only the datasets and projections allowed by the
  current workspace permissions.

### Security

- Protected API routes now declare a named permission and fail closed when the
  classification is missing.
- Removing a member immediately revokes workspace API access, personal
  calendar-feed tokens, push subscriptions, and pending confirmations.
- Role and care-party assignment changes are applied to existing personal
  feeds and confirmation tasks on the next request.
- Installation setup metadata is separated from general application settings
  and ownership survives a domain-data reset.
- Restricted API responses remove sensitive fields before serialization.

## [1.18.2] - 2026-07-26

### Changed

- Updated the Fastify server, static asset delivery, PDF sanitation, and build
  tooling dependencies to maintained compatible versions.
- Pinned npm 11.18.0 in every Node-based GitHub Actions job so CI uses the same
  package-manager version as local and container release builds.
- Added regression coverage that keeps the workflow npm version aligned with
  the version declared by the project.

## [1.18.1] - 2026-07-15

### Added

- Added a dismissible installation suggestion for supported browsers so the
  application can be added to the device as a PWA without obscuring the main
  workflow.

### Changed

- Chromium-based browsers use the browser-provided install prompt only after
  installation is available, while iPhone and iPad users receive concise
  platform-specific guidance.
- Installation guidance is hidden in standalone mode and during setup or
  invitation onboarding, and a dismissal is remembered locally for 30 days.

## [1.18.0] - 2026-07-13

### Added

- Added a shared care-conflict model for planned and actual care entries across
  calendar, agenda, entry lists, reports, and exports.
- Added transactional validation that rejects overlapping completed or partial
  care for the same child while keeping planned overlaps visible for review.
- Added a guided four-step mobile flow for defining custom recurring contact
  rules with a live occurrence preview.

### Changed

- Reports and holiday allocations now merge same-party time and expose
  ambiguous cross-party actual-care overlap instead of counting it twice.
- Care lifecycle actions are handled from the entry workflow; contact-rule
  authoring remains focused on recurrence, preview, synchronization, and
  preserved exceptions.
- Calendar, agenda, and entry views use the same neutral conflict status and
  link users to the editable entry.
- Derived conflict responses use fixed processing budgets and expose an
  explicit completeness state instead of returning partial results as complete.

### Security

- Actual-care conflict checks execute in the same serialized write transaction
  as the update and return a generic conflict response without disclosing
  inaccessible entries.

## [1.17.1] - 2026-07-13

### Changed

- Multi-day unavailability now shows its complete date and time range in the
  mobile agenda.
- Mobile entry status filters remain fully visible without horizontal
  scrolling, and the calendar uses one contextual create action.
- Personal calendar feed event titles include the assigned child labels while
  existing feed URLs, tokens, and scopes remain unchanged.
- Link-based onboarding now shows a dismissible completion message after the
  user returns to the application.

### Fixed

- Improved reliability of first-use and invitation completion.
- Preserved an explicit invitation email opt-out while the recipient address
  is edited.

## [1.17.0] - 2026-07-12

### Added

- Added provider-neutral landing pages for owner setup and invitation links,
  including clear continuation and invalid, expired, revoked, or used states.
- Added an admin-only invitation delivery capability so the email option is
  shown only when outbound mail is fully configured.

### Changed

- Invitation creation now defaults to email delivery when a recipient address
  and working mail configuration are available, while manual code sharing
  remains available.
- Normal native OIDC login now requires either an application membership or a
  configured role claim even while first-use setup is incomplete. Only a
  validated owner-setup or invitation context may create its intended
  membership.
- Expanded the self-hosted onboarding documentation with owner secret mounts,
  membership precedence, group fallback, and upgrade compatibility guidance.

### Security

- Onboarding continuation URLs are redacted from request logs, and error pages
  never include the submitted bearer value.
- Invitation email availability fails closed when mail configuration cannot be
  confirmed without blocking member administration.

## [1.16.0] - 2026-07-12

### Added

- Added contextual server-side OIDC login transactions for normal login,
  initial owner setup, and invitation acceptance.
- Added a short-lived, one-time owner setup link backed by a mounted secret
  file and an audited owner membership claim.
- Added invitation links that start native OIDC login and assign the invited
  application role after the validated callback.

### Changed

- Invitation emails now use the automatic invitation login flow. Manual token
  acceptance remains available as a compatibility fallback.
- Owner membership claim and first-use setup completion are separate steps, so
  the existing setup wizard remains authoritative.

### Security

- Setup and invitation bearer values are redacted from application request
  logs and are persisted only as SHA-256 hashes.
- Owner setup links are time-limited and single-use. Invitation expiry,
  revocation, and single-use checks remain transactional.
- Onboarding callbacks retain OIDC state, nonce, PKCE, issuer, audience, and
  session-cookie validation.

## [1.15.1] - 2026-07-12

### Fixed

- Corrected holiday allocation so each calendar day is counted once, explicit
  care takes precedence, and uncovered child shares fall back to the configured
  primary care party.
- Kept calendar agenda groups within the selected month, including holiday
  periods that cross month boundaries.
- Synchronized bounded recurring contact rules across their complete configured
  range, with an explicit action for existing rules and a 36-month safety limit.
- Batched due care-confirmation pushes to one generic notification per user and
  sweep while retaining each in-app confirmation task.
- Corrected the first-use setup form alignment on wide screens.

### Changed

- Updated continuous-integration actions for the current Node.js runner.
- Added release checks that keep the README release link aligned with package,
  lockfile, release notes, and deployment examples.

### Security

- The manual contact-rule synchronization endpoint uses existing write limits,
  care-party authorization, bounded expansion, and idempotent occurrence keys.
- Batched push text remains generic and contains no child names, schedules, or
  other care details.

## [1.15.0] - 2026-07-06

### Added

- Added a collapsible desktop sidebar so the calendar can use more horizontal
  space while keeping navigation available.
- Added external calendar feed URLs as read-only calendar overlays. HTTPS feed
  URLs can be added, refreshed, replaced, disabled, or deleted from Settings.

### Changed

- External calendar sources now distinguish local ICS files from URL feeds while
  keeping imported events read-only and excluded from reports and statistics.
- Calendar and agenda views now surface when a recurring rule date falls inside
  a holiday period. Holiday periods remain planning frames and do not silently
  replace care entries.

### Security

- External calendar feed URLs require HTTPS, reject obvious local/private hosts,
  are fetched with timeout and size limits, and are shown only in redacted form
  because provider URLs can contain bearer-like tokens.

### Documentation

- Updated external-calendar, data-model, README, and security documentation for
  URL feed overlays and explicit holiday/contact-rule behavior.

## [1.14.0] - 2026-07-06

### Changed

- Invitation emails now use the configured installation label as the sender
  display name when available, while `SMTP_FROM` remains the sender mailbox.

### Documentation

- Added a self-hosted onboarding and member-administration guide covering
  first-use setup, owner bootstrap, app memberships, invitations, and readiness
  checks.
- Updated the README and security policy to reflect the current self-hosted
  release line and setup/member-administration scope.

## [1.13.0] - 2026-07-06

### Added

- Added a guided first-use setup wizard for fresh self-hosted installations.
  The wizard walks through owner confirmation, basic child setup, care-party
  setup, default values, and the initial calendar/feed discovery steps.
- Added setup-focused care-party defaults so fresh installations can start with
  a clear primary care party and standard handover values.
- Added clearer empty states for installations without existing children, care
  entries, care parties, or feed configuration.
- Added a calendar/feed discovery step that points new installations to external
  calendar import, holiday source selection, and personal calendar-feed setup.
- Added a local Settings preference to show or hide inline field-help icons.
  The central Help page remains available when inline icons are hidden.

### Changed

- Renamed the navigation entry from "Rules" to "Help" to better match the
  central guidance page.
- Improved first-use guidance so setup tasks are presented as a connected flow
  instead of scattered configuration surfaces.

### Testing

- Added backend coverage for setup completion with owner, care party, child,
  and default settings.
- Added E2E coverage for the setup wizard, fresh-install empty states,
  calendar/feed discovery, and the help-icon visibility preference.
- Re-ran lint, unit tests, build, E2E, and release checks across the merged
  v1.13.0 changes.

## [1.12.0] - 2026-07-06

### Added

- Added invitation token acceptance so users can join an existing instance with
  owner-issued invitation codes.
- Added owner-scoped member management APIs for listing app users, assigning
  app-managed roles, revoking invitations, and removing explicit app roles.
- Added Settings UI for invitation creation, one-time invitation code display,
  member role management, and invitation revocation.
- Added optional SMTP-based invitation delivery. Owners can send an invitation
  email when mail delivery is configured, while the one-time code remains
  available as a manual fallback.

### Security

- Invitation tokens are stored hashed, expire, are single-use, and are only
  revealed once at creation time.
- Invitation and member-management actions are owner/admin scoped and audited.
- Invitation email delivery returns generic failure states and does not expose
  SMTP credentials or invitation tokens through server logs.

### Changed

- Documented the invitation public base URL and SMTP configuration in
  deployment and security documentation.
- Kept OIDC group-derived roles as compatibility fallback while app-managed
  memberships become the preferred access-control model for shared instances.

### Testing

- Added backend coverage for invitation acceptance, member role assignment,
  member removal safeguards, invitation revocation, and SMTP delivery success
  and failure handling.
- Added E2E coverage for Settings-based invitation and member workflows.
- Re-ran lint, unit, build, E2E, runtime-security, and release checks across
  the merged v1.12.0 changes.

## [1.11.0] - 2026-07-05

### Added

- Added admin-only instance readiness information for abstract version,
  runtime, migration, setup, and feature status checks.
- Added first-use setup state to `/api/session` so fresh self-hosted
  installations can be detected without browser-local state.
- Added application-managed memberships that can override identity-provider
  group-derived roles for known users while keeping existing OIDC group mapping
  as compatibility fallback.
- Added an explicit first-run owner bootstrap flow for fresh installations. The
  signed-in setup user can confirm ownership once, creating an admin membership
  and completing setup with audit entries.

### Changed

- Native OIDC can create a provisional setup session without a matching role
  group only while first-run setup is incomplete. General write APIs remain
  blocked until an application membership exists.
- Documented the app-managed access model and first-run owner bootstrap in the
  configuration, data-model, and security documentation.

### Testing

- Added backend coverage for setup-state detection, owner bootstrap audit
  records, app-managed membership role resolution, trusted-proxy membership
  authorization, and Native OIDC provisional setup sessions.
- Re-ran the full unit, build, E2E, runtime-security, and release checks.

## [1.10.2] - 2026-07-05

### Fixed

- Fixed mobile agenda cards for external calendar events so event titles no
  longer collapse into a narrow vertical text column.
- Fixed mobile contact-rule time-span fields so date-offset and time inputs stay
  inside their card on narrow screens.
- Fixed mobile contact-rule summary metrics and generated-entry actions so the
  seventh metric and help buttons no longer look detached from their cards.
- Fixed mobile holiday statistics and care-party share cards so the fifth metric
  and person shares stay aligned inside their panels.
- Fixed the mobile analytics export actions so CSV/PDF buttons and help icons no
  longer overlap.
- Fixed the mobile care-entry form so period fields, toggles, and help buttons no
  longer appear oversized.
- Fixed mobile care-entry collapsible sections so trip, cost, and notes headers
  stay aligned inside their cards.
- Fixed mobile calendar-feed spacing so status, scope selection, help icon, and
  explanatory text stay visually grouped.
- Fixed mobile entry status filters so all filter options are visible without
  horizontal scrolling.
- Hid the notification E-Mail channel controls until server-side E-Mail delivery
  is implemented.

### Testing

- Added iPhone regression coverage for readable external calendar agenda cards.
- Added iPhone regression coverage for contained contact-rule time-span inputs.
- Added iPhone regression coverage for contact-rule summary metrics and
  generated-entry actions.
- Added iPhone regression coverage for holiday statistics and care-party share
  layouts.
- Added iPhone regression coverage for analytics export action containment.
- Added iPhone regression coverage for compact mobile care-entry form controls.
- Added iPhone regression coverage for mobile care-entry collapsible section
  headers.
- Added iPhone regression coverage for mobile calendar-feed spacing.
- Added iPhone regression coverage for the mobile entry status filter grid.
- Added iPhone regression coverage that notification settings do not expose the
  unfinished E-Mail channel.
- Re-ran the full desktop, iPhone, and iPad E2E suite.

## [1.10.1] - 2026-07-04

### Fixed

- Fixed the mobile calendar agenda so holiday periods are scoped to the selected
  month instead of showing unrelated periods from earlier months.
- Hardened the mobile month calendar layout with deterministic event limits and
  short labels for holidays, unavailability, and generated care entries.
- Tightened mobile layouts for entries, analytics, holiday management, backup,
  audit log, unavailability, external calendar, and feed settings surfaces to
  avoid horizontal overflow and control/button overlap.
- Aligned desktop Settings default-value fields and help buttons.

### Testing

- Added iPhone regression coverage for month-scoped calendar agenda data.
- Added mobile and desktop horizontal-overflow regression checks for the
  reported v1.10.1 layout surfaces.
- Captured visual QA screenshots for the affected mobile and desktop views.

## [1.10.0] - 2026-07-04

### Added

- Added `TRUSTED_PROXY_CIDRS` for trusted-proxy deployments so proxy identity
  headers are accepted only from configured source IPs or CIDR ranges.
- Added documentation for trusted-proxy CIDR handling with external HAProxy and
  containerized reverse proxies.

### Changed

- Moved upcoming care entries higher on the dashboard so the next actionable
  dates appear before secondary metric cards.
- Changed the desktop notification entry from a detached icon to an integrated
  sidebar navigation row.
- Clarified notification timing and channel editability in Settings.

### Fixed

- Fixed mobile layout issues across the calendar, agenda, entries filter,
  settings, external calendar import, calendar feed, backup, reports, audit log,
  holidays, and unavailability surfaces.
- Fixed the dashboard "open appointments" metric so it acts as a navigation
  shortcut to the filtered entries surface.
- Removed the stale local SQLite information card from the desktop sidebar.

### Testing

- Added regression coverage for trusted proxy source-address enforcement.
- Verified the UI fixes with the existing desktop, iPhone, and iPad E2E suites.

## [1.9.1] - 2026-07-03

### Security

- Hardened shared-care authorization boundaries so non-admin users can only
  update or delete care entries and contact rules for care parties they are
  assigned to.
- Added regression coverage for shared-care parent separation across care
  entries and contact rules.

### Fixed

- Fixed the test/demo data reset path so confirmation and notification records
  are cleared before dependent care entries and app users are removed.

## [1.7.3] - 2026-07-03

### Changed

- Changed holiday allocation fallback so holiday blocks without explicit care
  entries are credited to the configured default responsible care party instead
  of falling back to the legacy father/mother holiday assignment.
- Updated the care-entry form so partially completed care can be corrected or
  documented with actual children, actual time range, and actual responsible
  care party outside the confirmation-center flow.

### Fixed

- Fixed normal care-entry updates so partial actual-care fields are persisted
  through `/api/care-entries` instead of only being preserved after a
  confirmation answer.

### Testing

- Added an end-to-end regression for documenting a partially completed care
  entry with one actual child and an actual time range.

## [1.7.2] - 2026-07-03

### Added

- Added a persistent in-app notification center with sidebar and mobile header
  bell access for open care-confirmation tasks.
- Added an explicit default responsible care party setting used by care entries
  and contact rules when no other care party is selected.
- Added calendar-visible holiday periods in the month grid and agenda.
- Added actual-care fields for partially completed entries so confirmations can
  record actual children, time ranges, and responsible care parties separately
  from the original plan.
- Added care-entry deviation metadata for rescheduled, swapped, externally
  blocked, cancelled, partial, and other factual deviations while preserving
  the original planned period.
- Added externally blocked contact periods as a neutral unavailability scope
  with optional child and care-party references.

### Changed

- Changed holiday allocation statistics to derive care-party shares from care
  entries that overlap recorded holiday periods instead of relying on new
  father/mother/shared holiday assignments.
- Changed holiday and period statistics to use actual children, actual times,
  and actual care parties for partially completed care entries.
- Updated entry, agenda, and report surfaces to show documented deviations and
  the original planned period where applicable.
- Updated contact, analytics, calendar, CSV, and PDF report surfaces to
  distinguish externally blocked contact from the care party's own
  unavailability.
- Updated holiday management copy so holiday blocks are described as planning
  frames while actual holiday credit comes from normal care entries.

## [1.7.0] - 2026-07-03

### Added

- Added external-calendar source classification for overlay-only calendars and
  holiday sources.
- Added explicit holiday-block derivation from all-day imported holiday source
  events without silently changing existing holiday blocks.
- Added follow-up care confirmations for past planned entries, including
  `completed`, `partial`, and `cancelled` confirmation outcomes.
- Added per-user notification preferences and optional privacy-preserving Web
  Push subscriptions for confirmation reminders.

### Security

- Restricted stored Web Push subscription endpoints to HTTPS hosts listed in
  `WEB_PUSH_ALLOWED_ENDPOINT_HOSTS` to avoid server-side request forgery.
- Kept PWA notification click targets same-origin even if a malformed push
  payload is received.

## [1.6.2] - 2026-07-02

### Added

- Included care-entry locations in personal iCalendar feed events as
  `LOCATION`, using custom locations when present and otherwise the configured
  location label.

### Testing

- Added an end-to-end regression test proving that a child color selected in
  Settings is persisted and rendered in the month calendar.

## [1.6.1] - 2026-07-02

### Fixed

- Fixed overlapping labels, help buttons, date/time inputs, and impact toggles
  in the unavailability modal on desktop, tablet, and mobile viewports.
- Open the unavailability form in a dedicated wider modal layout while keeping
  the modal vertically scrollable and preventing horizontal overflow.

## [1.6.0] - 2026-07-02

### Added

- Added RRULE-compatible recurring contact rules for daily, weekly, and monthly
  schedules using bounded, validated RFC 5545-style recurrence lines.
- Added a flexible contact-rule builder with frequency, interval, weekday,
  monthly day, monthly ordinal, and multiple time-span controls.
- Added release ADR documentation for the RRULE-compatible contact-rule model.

### Changed

- Replaced the template-first contact-rule screen with a free recurrence
  workflow that previews generated calendar dates before saving.
- Contact-rule saving continues to synchronize planned entries automatically
  while preserving manually changed or cancelled exceptions.
- Localized the default care-party label from `Primary caregiver` to
  `Hauptbetreuung` without renaming user-created care parties.
- Polished Settings user assignments, care-party rows, external holiday
  calendar import controls, calendar feed actions, and unavailability forms.

### Security

- RRULE input is parsed through the maintained `rrule` library and restricted
  to supported daily, weekly, and monthly schedules with bounded intervals,
  counts, and schedule-line counts.

### Testing

- Added unit coverage for weekly intervals, multiple weekdays, monthly day,
  ordinal weekday, last weekday, count-limited rules, DST-boundary dates, and
  invalid or excessive RRULE input.

## [1.5.1] - 2026-07-02

### Fixed

- Normalized mobile Settings layout so external calendar source rows, toggle
  controls, and calendar feed fields no longer overflow or appear misaligned.
- Aligned the mobile dashboard close-month action with its help control.
- Hardened release hygiene checks around generated image artifacts.

### Testing

- Made native OIDC runtime-security session fixtures use future-relative
  expiration times so CI does not fail after a fixed calendar date.

## [1.5.0] - 2026-07-02

### Added

- Added flexible contact rules with calendar-style preview, automatic planned
  entry synchronization on save, and exception-preserving single-occurrence
  editing.
- Added domain-level care parties for responsible caregivers, separate from
  authenticated `app_users`.
- Added scoped iCalendar feeds for all visible care entries or a selected care
  party while preserving existing legacy feed tokens.
- Added optional admin-managed OIDC user-to-care-party assignments for shared
  operation without making shared use mandatory.
- Added end-to-end coverage for rule creation, calendar visibility, care-party
  assignment, and scoped feed output.

### Changed

- Contact-rule setup is now a guided workflow with presets, real calendar
  previews, and immediate feedback about synchronized entries.
- Personal calendar feeds no longer need to rely on technical `created_by`
  ownership once users rotate to the new `all` or `party` scopes.

### Security

- Shared operation keeps role authorization based on `app_users` while limiting
  non-admin writes to assigned care parties once assignments are configured.
- Calendar feed URLs remain bearer secrets and continue to exclude notes,
  evidence references, trips, costs, audit metadata, deleted entries, and
  cancelled entries.

## [1.4.3] - 2026-07-01

### Added

- Added an opt-in `DEMO_DATASETS_ENABLED` demo/staging feature that lets admin
  users load a fully synthetic edge-case dataset for demos and regression
  checks.

### Changed

- Mobile authenticated headers now use a compact user icon with a submenu for
  display name, role, and logout instead of showing a crowded role/logout chip
  directly in the header.
- Demo/staging deployment documentation now explains the synthetic edge-case
  dataset loader and keeps it disabled for production by default.

### Fixed

- Mobile native OIDC sessions now remain visible and usable from the header
  without overflowing narrow iPhone-sized layouts.

## [1.4.2] - 2026-07-01

### Changed

- Native OIDC logout now redirects the browser through the provider
  end-session endpoint so Keycloak SSO sessions are ended, not only the local
  app session.
- Added `OIDC_POST_LOGOUT_REDIRECT_URI` for explicit Keycloak post-logout
  redirect configuration, defaulting to the app origin derived from
  `OIDC_REDIRECT_URI`.

### Security

- Logout continues to keep tokens out of browser storage and logs while
  clearing the app cookie and revoking the server-side session before provider
  logout navigation.

## [1.4.1] - 2026-07-01

### Changed

- Native OIDC deployments with `REQUIRE_AUTH=true` now redirect browser SPA
  entry requests to `/auth/login` when no valid server-side session exists.
- The frontend now loads `/api/session` before domain data and clears stale
  local data, write actions, errors, and user display state when authentication
  is required but no longer valid.

### Security

- Unauthenticated users can no longer receive the React SPA shell in native OIDC
  mode when browser login is required.
- Session expiry or logout followed by `401` API responses refreshes the
  frontend session state instead of leaving stale authenticated UI visible.

## [1.4.0] - 2026-07-01

### Added

- Added native OIDC authentication with Authorization Code + PKCE login,
  callback, logout, server-side login state, opaque session cookies, and
  claim-based mapping into the existing `app_users` model.
- Added native OIDC frontend login/logout handling while keeping `/api/session`
  as the UI source for authentication and role state.
- Added native OIDC installation, migration, rollback, and release validation
  documentation for Podman/Compose deployments without oauth2-proxy.
- Added native OIDC release hardening checks, trusted-proxy transition
  guidance, and `v1.4.0` release notes covering migration, rollback, and
  security validation.
- Added GHCR testing and production image-promotion workflows plus
  image-based Podman Compose examples for demo and production channels.

### Changed

- Updated the release/container toolchain to Node.js 24 LTS with npm 11.18.0 and
  direct `node` container startup to avoid npm runtime update-notifier noise.

### Security

- Native OIDC keeps raw tokens out of browser storage and stores only opaque
  server-side session material.
- Native OIDC production mode rejects users without a configured role group
  when `OIDC_REQUIRE_ROLE_CLAIM=true`.
- Trusted-proxy/oauth2-proxy remains documented as a transition and rollback
  mode instead of being removed by this release.

## [1.3.0] - 2026-06-30

### Added

- Added a revocable personal iCalendar subscription feed for care entries
  created by the signed-in user.
- Added migration `008_calendar_feed_tokens` for per-user calendar feed token
  hashes.
- Added calendar-style preview cards for recurring contact-rule generation so
  operators can see how generated Friday-to-Sunday care times repeat before
  writing them to the calendar.
- Added a GitHub release image publishing workflow for GHCR that validates the
  tagged runtime, pushes the release image, and records the immutable digest on
  the GitHub release.

### Changed

- Updated release-image deployment documentation for the GHCR image path and
  digest-based runtime verification.

### Security

- Calendar feed URLs are bearer secrets; only SHA-256 token hashes are stored in
  SQLite, feed tokens do not grant `/api/*` access, and request logs redact
  `/calendar/<token>.ics` paths.
- The feed excludes notes, evidence references, trips, costs, audit metadata,
  deleted entries, and cancelled entries.

## [1.2.0] - 2026-06-30

### Added

- Added actor metadata for children, trips, costs, holiday periods, contact
  rules, and monthly closures through migration `007_actor_metadata`.
- Added multi-user audit attribution coverage for trusted OIDC/proxy users.
- Added UI change metadata in domain lists so care entries, children, holidays,
  unavailable periods, and contact dates show who last changed them.

### Changed

- Audit log views now resolve internal user IDs to display names when the
  corresponding `app_users` record is available.
- Domain records preserve stable `createdBy` and `updatedBy` user IDs for
  follow-up collaboration features instead of relying only on audit rows.

### Security

- Existing role authorization remains enforced through the v1.1.0 trusted OIDC
  claim model.
- No tokens, secrets, or real deployment values are introduced by this release.

## [1.1.0] - 2026-06-30

### Added

- Added internal OIDC-backed `app_users` records with migration
  `006_oidc_users`.
- Added server-side authorization derived from trusted OIDC group claims.
- Added configurable OIDC identity, display-name, email, and group header
  names.
- Added admin, parent, and readonly permission levels for API access.

### Changed

- API audit identity now uses stable internal user IDs derived from the trusted
  OIDC subject instead of mutable display names or email addresses.
- Existing trusted-proxy deployments can keep working during the first rollout
  with `OIDC_REQUIRE_ROLE_CLAIM=false` until Keycloak/oauth2-proxy group headers
  are confirmed.

### Security

- Administrative import, destructive app-data operations, and legacy migration
  endpoints now require an admin role when OIDC claim authorization is active.
- Direct app access must remain private when `TRUST_PROXY_AUTH=true` because
  trusted identity and group headers are accepted only from the proxy boundary.

## [1.0.0] - 2026-06-29

### Added

- Added a complete PWA icon set, browser favicon, Apple touch icon, and
  installable manifest icons using repo-owned assets.
- Added regression coverage for PWA metadata, installable icon references, and
  release-check handling of public app icons.

### Changed

- Promoted the validated `v1.0.0-rc.2` release candidate line to the first
  stable `1.0.0` release.
- Updated release examples, environment templates, README project status, and
  deployment documentation for the stable `v1.0.0` artifact path.
- Kept the supported single-port OIDC Compose deployment as the recommended
  internet-facing auth topology for the stable release.

### Fixed

- Fixed the installable app title by using `Betreuungskalender` consistently in
  the web app manifest, browser metadata, and iOS home-screen metadata.
- Fixed release validation so generated public app icons are allowed while the
  sensitive-artifact guard continues to block unexpected images elsewhere.

### Validation

- No database schema migration, API contract change, or production deployment is
  introduced by the stable release cut.

## [1.0.0-rc.2] - 2026-06-29

### Added

- Added a supported single-port OIDC release Compose deployment where only
  oauth2-proxy publishes a host port and the app stays private on the Compose
  network.
- Added OIDC release environment and oauth2-proxy configuration examples for
  the archive deployment layout.
- Added a post-`1.0.0` authentication architecture decision record for native
  OIDC, multi-parent collaboration, and protected calendar feed work.
- Added release/update validation coverage for OIDC topology, archive paths,
  and example configuration files.

### Changed

- Hardened rootless Podman OIDC deployment guidance, including config-file
  permissions, cookie secret generation, health validation, and troubleshooting.
- Clarified that `v1.0.0-rc.1` does not contain the OIDC deployment files and
  that a newer verified release artifact is required for the normal OIDC
  deployment path.
- Removed deployment-specific real examples from generic deployment
  documentation.

### Validation

- No product feature scope, database schema migration, or API contract change is
  introduced by this release candidate.
- The release candidate is intended to create a verified artifact containing the
  OIDC deployment files added after `v1.0.0-rc.1`.

## [1.0.0-rc.1] - 2026-06-28

### Changed

- Promoted the validated `v0.5.0` operational and product baseline to the first
  `1.0.0` release candidate.
- Updated project status and release documentation for the `v1.0.0-rc.1`
  candidate cut.

### Validation

- The release candidate keeps the existing SQLite/API persistence model,
  responsive frontend, reporting/export flows, backup/restore scripts, update
  and rollback workflow, runtime security checks, and E2E coverage intact.
- No database schema migration, API contract change, or production deployment is
  introduced by this release candidate.

## [0.5.0] - 2026-06-24

### Added

- A Compose-first, verified update workflow with a dry run, update lock,
  SHA-256 archive verification, backup verification, readiness checks, and
  paired runtime/database rollback.
- A minimal release-runtime image, release archive validation, and automated
  runtime, container, update, rollback, backup, and responsive E2E coverage.

### Changed

- GitHub Actions now use Node 24-runtime action versions while application
  validation continues to run on Node.js 22.
- Release documentation now uses reusable version placeholders for the
  maintained preparation, tag, archive, and publish steps.

### Security

- API routes now enforce central Fastify rate limits with stricter limits for
  writes, imports, migrations, and exports.
- Route-level policy metadata makes rate-limit coverage verifiable by CodeQL;
  no alerts were suppressed or dismissed.

## [0.4.0] - 2026-06-21

### Added

- Typed German-first internationalization with an English language pack,
  localized interface copy, reports, and PDF vocabulary.
- Provider-independent import of local `.ics` holiday calendar files, source
  visibility controls, and read-only calendar overlays.
- Backup and restore support for external calendar sources and normalized
  events.
- Parser, migration, API, and responsive end-to-end coverage for recent
  calendar, language-pack, and operational workflows.

### Changed

- Release validation, deployment automation, checksummed artifacts, and
  container health validation are reproducible through the project scripts and
  workflows.
- Imported external calendar events remain isolated from care entries,
  statistics, reports, exports, and month closure.

### Security

- Updated `dompurify` to resolve the prior moderate advisory.
- Added rate limiting to external calendar import and source-management routes.

## [0.3.0] - 2026-06-12

### Added

- SQLite/API-backed domain persistence for children, care entries, holidays,
  contact patterns, trips, costs, unavailable periods, settings, monthly
  closings, and audit records.
- Migration assistant for legacy browser data from `localStorage`.
- Import preview with duplicate and conflict detection.
- Transactional SQLite import with a required backup before replace mode.
- Exportable migration report and audit entries for migration actions.
- Server connectivity state, loading and error handling, and blocked writes
  while the backend is unavailable.
- Automated tests for legacy detection, migration conflicts, transaction
  rollback, and backup failure handling.

### Changed

- SQLite and the API are now the source of truth for domain data.
- Legacy `localStorage` domain data is now read only as a migration source and
  is never deleted automatically.
- The browser UI now loads and persists domain data exclusively through the
  API.

### Security

- Updated the transitive `shell-quote` development dependency to `1.8.4` to
  resolve CVE-2026-9277.

## [0.1.0] - 2026-06-07

### Added

- First public preview of Betreuungskalender.
- Child management and care entries with status, period, scope, overnight
  stays, location, handovers, notes, and evidence references.
- Configurable biweekly target schedule with planned/actual comparison,
  additional care, cancellation reasons, and overlap notices.
- Holiday management, unavailable periods, trips, costs, and period-based
  statistics.
- Monthly and yearly analyses for care days, overnights, weekends, holidays,
  travel distance, and costs.
- JSON backup and import, separate CSV exports, neutral PDF reports, and an
  A4-optimized print view.
- Monthly closure, data-quality checks, plausibility validation, soft deletion,
  and a field-level audit log.
- Responsive iPhone and iPad layouts, compact mobile agenda, touch-friendly
  forms, PWA manifest, and offline frontend fallback.
- Typed, touch-friendly help text and factual documentation rules.
- Fastify API with SQLite migrations, validation, health endpoints,
  configurable reverse-proxy authentication, restrictive CORS, and security
  headers.
- SQLite backup, restore verification, healthcheck, and release-check scripts.
- Multi-stage container image, Compose deployment, systemd examples, and
  operating documentation for LXC, reverse proxies, Keycloak, and
  oauth2-proxy.
- GitHub Actions CI using `npm ci`, the sensitive-artifact release check, and
  the Vite production build.
- Open-source project documentation, contribution guide, security policy, code
  of conduct, and MIT license.

### Security

- The release check blocks accidentally tracked databases, reports, exports,
  backups, and environment files.
- `/api/health` does not expose the configured database path.
- Proxy identity headers are trusted only when `TRUST_PROXY_AUTH=true`.
- API access is denied without a trusted identity when `REQUIRE_AUTH=true`.

### Notes

- This version is the first public preview.
- The application is a documentation tool and does not provide legal advice.
- Reports are technical summaries of user-entered data and are not official or
  legally reviewed documents.
