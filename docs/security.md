# Security and privacy

## Intended use

Betreuungskalender is a private self-hosted documentation application. It is
not a multi-tenant cloud service and does not provide legal advice.

## Kubernetes boundary

The Helm chart runs the release image as a non-root user with a read-only root
filesystem, dropped capabilities, disabled service-account token mounting and
separate writable data, backup and temporary mounts. It enforces one application
pod and a `Recreate` rollout for every supported database mode because
application scheduling and rate limiting remain single-instance boundaries.
Kubernetes Secrets must be referenced rather than copied into values files or
ConfigMaps. PostgreSQL modes do not mount the SQLite claim; external mode uses
existing credential and CA Secrets, while the chart-provided database is
evaluation-only. Cluster-specific ingress, egress, storage encryption and
backup-copy policies remain deployment responsibilities. See
[deployment-helm.md](deployment-helm.md).

## Stored data

Depending on use, the application may store:

- Child names or aliases and birth month/year
- Care times, locations, handovers, notes, and evidence references
- Trips, costs, holiday periods, and unavailable periods
- Audit identities and change history
- Monthly closure summaries
- Personal calendar feed token hashes
- Optional app-user to care-party assignments for shared operation
- Optional Web Push subscription endpoints for confirmation reminders

The React UI reads and writes domain data only through the Fastify API and its
selected operational database. SQLite remains the default; PostgreSQL is an
explicit optional backend. Browser local storage is limited to non-sensitive
UI preferences and a non-identifying session-transition signal; it is not a
domain-data store or backup surface. Logout and authenticated-account changes
clear the in-memory domain store before another identity can render or export
data. Open tabs coordinate that clearing without storing account identifiers,
tokens, or domain content. A failed session refresh also clears the previous
account's in-memory data.

## Exports and backups

SQLite databases, JSON backups, CSV exports, and PDF reports may contain highly
sensitive family data. Protect them with disk encryption, restrictive file
permissions, access-controlled backup storage, and a tested deletion policy.
Do not send them unencrypted or upload them to public issue trackers.
CSV text cells are neutralized before download when spreadsheet applications
could otherwise interpret stored text as a formula. This does not reduce the
confidentiality requirements for the exported data.

Administrative data-replacement paths are intentionally narrower than normal
domain editing. `/api/app-data`, `/api/migration/*`, member administration,
care-party assignments, and demo-data loading require owner permissions.
Non-owner members cannot reset, import, migrate, or replace app data. Export-like
API routes require authentication and use the stricter export rate-limit class;
calendar feed URLs are the only unauthenticated export surface and are scoped
bearer secrets, not general API credentials.

Portable instance-transfer export, preview, dry run, import, actor mapping, and
transfer-linked invitations are owner-only and use the sensitive-operation rate
limit. JSON body size, structure depth, object width, string length, and total
record count are bounded before import. A dry run uses the same import core in
an in-memory current-schema SQLite database, performs integrity and relationship
checks, and leaves the target database unchanged. The real import repeats every
validation, requires the exact tested fingerprint, and commits domain
replacement atomically.
The successful dry run returns a short-lived server-signed confirmation, so a
caller cannot substitute a self-computed checksum for the required test run.
The confirmation is held by the browser only and is invalid after expiry or a
server restart.

Transfer responses are marked `no-store`. Logs and generic errors do not include
package contents, fingerprints, actor details, tokens, or validation payloads.
Transfer packages exclude OIDC subjects and claims, sessions, onboarding and
feed tokens, push subscriptions, recovery credentials, runtime secrets, and
private external-calendar feed URLs. Historical actors receive no access until
the owner explicitly maps them or creates an invitation.

The optional downloadable transfer review is generated in the browser and
contains only versions, aggregate counts, named check outcomes, warning counts,
a shortened fingerprint, and its creation time. It excludes names, email
addresses, domain content, complete identifiers, URLs, claims, tokens, and the
short-lived dry-run receipt. Dry-run review details are not persisted as an
import-history log.

Personal iCalendar feed URLs are bearer secrets. The application stores only a
hash of the token, but anyone with the generated URL can read that feed until
it is revoked. Feeds may cover all visible entries or one selected care party.
Rotate or revoke the URL from settings if it may have been shared
unintentionally.

## Network and authentication

- Use HTTPS at the reverse proxy.
- Set `REQUIRE_AUTH=true` in production.
- Set `AUTH_MODE=trusted-proxy` and `TRUST_PROXY_AUTH=true` only behind a
  trusted authentication proxy.
- Set `TRUSTED_PROXY_CIDRS` to the actual reverse-proxy source address or
  private proxy network. The allowlist controls forwarded client-address
  handling for rate limits in every authentication mode and additionally
  protects identity headers in trusted-proxy mode. Use IP addresses or CIDR
  ranges only; container or DNS names are not trust boundaries. Trusted-proxy
  mode fails startup when this allowlist is empty.
- Configure `OIDC_USER_ID_HEADER` for a stable, non-empty subject. Mutable email,
  display-name, role, and group attributes never substitute for that identity.
- Block all direct access that could bypass the configured authentication
  proxy. Trust only its actual source IP or smallest isolated CIDR; never trust
  all client networks.
- Restrict `ALLOWED_ORIGIN` to the exact public origin.
- Session-changing browser actions validate available `Origin`, `Referer`, and
  Fetch Metadata against that public origin. Authentication, onboarding,
  recovery, migration, and sensitive export responses use explicit `no-store`
  headers and remain network-only in the service worker.
- Keep API rate limits enabled and tune their documented environment variables
  only after reviewing expected client traffic. Imports, migrations, exports,
  and writes intentionally have stricter limits than normal API reads. Client
  identities used for limits are normalized and represented by bounded,
  server-generated keys; raw forwarded values are not used as keys.
- Keep the host, minimal Node.js 26 runtime, npm build toolchain, proxy, Keycloak,
  and container images updated.

Native OIDC handles authentication directly. The callback
path uses Authorization Code + PKCE, server-side state/nonce/PKCE verifier
records, a short-lived browser-bound callback marker, and the maintained
`openid-client` library for protocol validation. The marker is carried only in
an `HttpOnly`, `SameSite=Lax` cookie scoped to the callback path and is cleared
when the matching callback completes or is rejected.
Native sessions use an opaque `HttpOnly`, `SameSite=Lax` cookie. In production
the cookie is also `Secure`. The selected database stores only a hash of the
cookie token, the OIDC subject, timestamps, expiry, and revocation metadata. Native mode maps
validated OIDC identities to application users. Ordinary login requires an
active workspace membership; provider groups do not grant workspace access.
Only a validated owner-setup or invitation context can establish the matching
membership during onboarding.
Native mode rejects conflicting `TRUST_PROXY_AUTH=true` configuration and does
not accept proxy identity headers as an API authentication bypass.
The optional `OIDC_PROXY_URL` transport is fail-closed and does not read ambient
proxy environment variables. It accepts one explicit proxy origin and permits
OIDC network requests only to the HTTPS authority declared by
`OIDC_ISSUER_URL`; cross-authority redirects are rejected. This application
control does not replace egress filtering or proxy-side destination policy.

Controlled demo mode is a separate, disabled-by-default application contract.
It requires SQLite, native OIDC, normal authentication, and active local
memberships for every write. The anonymous read surface is limited to one
documented projection of a versioned fictional seed; members, identities,
email addresses, audit history, configuration, exports, and calendar-feed
credentials are not part of that schema. If the seed proof is missing or
invalid, the route fails closed instead of exposing the current database.
Provider groups and roles do not establish demo membership. Demo mode also
blocks invitation, import, restore, transfer, public-feed, external-calendar,
notification-channel, privacy-action, and technical-settings endpoints at the
server boundary. Notification delivery jobs do not run. Request bodies,
sessions, persisted care entries, and per-minute request rates are bounded;
limits fail with generic responses and never evict an active session. Existing
authentication, membership checks, trusted-proxy handling, and response
redaction remain authoritative.

The hourly controlled reset verifies stable fictional identifiers before any
replacement, drains writes, and commits domain replacement and OIDC-session
revocation in one SQLite transaction. A failed, interrupted, or overdue
generation is not published and remains write-blocked. Identity, membership,
recovery, audit, and security records are outside the reset allowlist. Recovery
limits are documented in [Controlled demo mode](controlled-demo-mode.md).

Trusted-proxy authentication remains a supported alternative with a different
trust boundary: only the configured, separately managed proxy may supply
identity headers. Preserve a verified prior deployment until native OIDC login,
membership access, logout, and session expiry have been accepted.

Recovery admin is a disabled-by-default break-glass path for identity-provider
outages. Enable it only through deliberate deployment configuration, preferably
with `RECOVERY_ADMIN_INITIAL_PASSWORD_FILE` mounted as a secret. The bootstrap
password only permits setting a new recovery password; normal admin API access
requires the changed recovery password and a valid short-lived server-side
recovery session. Do not expose the recovery URL in the normal UI, do not store
the bootstrap secret in the repository, and disable or rotate it after use.

## Application hardening

The server uses CSP and common security headers, restrictive CORS, redaction of
proxy identity headers, production-safe error responses, parameterized database
queries, validation, and an unprivileged container user. It does not use
external analytics, tracking services, or CDN runtime dependencies.

PostgreSQL credentials are accepted only through a mounted password file, not a
connection URL or plaintext password environment variable. Verified TLS with a
mounted CA file is the default. Startup configuration and connection failures
use generic error categories and do not expose credentials, file paths or
connection values. Database and certificate files remain operator-managed
secrets. Selecting PostgreSQL does not enable multiple application replicas.
PostgreSQL backup, restore, update, and disaster recovery also remain operator
responsibilities; the SQLite maintenance scripts and archive updater refuse
that backend. See [database backends](database-backends.md).

Audit history is loaded only in its protected view or as an explicitly
requested part of a report snapshot. The normal application startup does not
receive the audit log. Cursor-based audit responses are bounded, not cached,
and require `audit:view`. Display-name resolution accepts only a bounded list of
actor IDs referenced by domain records and returns no email addresses, claims,
or unrelated accounts. For members with a selected care-data scope, actor
labels are derived only from records visible in that scope; globally visible
records remain global. Full care-entry, conflict, confirmation, and report
projections omit care-party references outside the same scope.

The current review baseline, implemented controls, residual risks, and deferred
security work are summarized in [security-baseline.md](security-baseline.md).

Calendar feed tokens grant access only to the read-only `.ics` endpoint. They
are not accepted for `/api/*` routes. Feed output excludes notes, evidence
references, trips, costs, audit metadata, deleted entries, and cancelled
entries. Existing legacy feed tokens retain their original user-created scope;
new scoped tokens can be rotated per all-calendar or care-party scope.

External calendar imports and external calendar feed URLs are treated as
untrusted input. The server parses ICS data with `ical.js`, rejects oversized
calendars, excessive event counts, unsupported recurrence rules, invalid date
ranges, and overlong text fields, and returns only generic error codes for
rejected sources. Imports and refreshes enforce an atomic aggregate budget of
20 sources and 10,000 stored events per instance, independent of visibility.
URL feeds must use HTTPS. Every literal address and every DNS
result must be a public unicast address by default; mixed public/private DNS
answers are rejected. The optional `EXTERNAL_CALENDAR_PRIVATE_TARGETS` policy
permits exact DNS-hostname/private-address pairs on HTTPS port 443 only. For a
configured hostname, **all** DNS answers must be explicitly allowed private
addresses, including when other answers are public. Bare IPv4 RFC1918 and IPv6
ULA addresses are supported; URL IP literals, CIDR entries, wildcard hosts,
loopback, link-local, mapped IPv6, scoped IPv6 and other reserved ranges are not
exceptions. Invalid policy configuration prevents startup with a generic error.
This trusts every path served by the allowed virtual host, not only a particular
calendar URL. Only trusted operators can change this environment configuration;
calendar users cannot supply it through the API. An approved server must not act
as a proxy to other services. Network policy remains a separate exact-IP/port
boundary. Public redirect destinations retain the existing public-only policy;
private destinations require their own exact mapping. The selected address is
pinned to a fresh HTTPS connection, and every
redirect is resolved and checked again before it is followed. Redirect count,
the complete fetch duration, transferred bytes, decompressed bytes, and parsed
event counts are bounded. The UI and source API show only the feed origin;
provider URLs can contain bearer-like path or query tokens. Imported summary,
description, and location values are stored as data and must not be logged or
rendered as trusted HTML.

Contact-rule writes and explicit synchronization use the normal write rate
limit and care-party authorization checks. Fully bounded rules are limited to
36 months before recurrence expansion to avoid excessive database work. The
sync remains idempotent and does not overwrite cancelled or manually changed
entries.

Historical contact-rule synchronization requires a server-generated preview
fingerprint and validates the selected range again during the write. Backfilled
past entries are excluded from automatic confirmation and push-reminder
creation; users review them in the authenticated application instead.

Derived care-conflict responses enforce fixed candidate, child-association,
and result budgets. When a complete overview cannot be produced within these
budgets, the API returns an explicit incomplete state instead of a partial
result. Actual-care write validation remains transactional and limits its query
to matching children and overlapping actual intervals.

Care-confirmation push messages remain generic and exclude child names, exact
times, notes, and other case details. When several confirmations become due in
the same sweep, the service sends at most one push per user while retaining all
individual tasks in the authenticated in-app notification view.

Care parties are domain records, not authentication principals. Active
workspace memberships carry an explicit `all` or `selected` care-data scope;
an empty selected scope grants no care-party domain data. This scope is
independent of every other member and complements, rather than replaces, the
fixed workspace role. The same scope is enforced for direct and list reads,
writes, planning, conflicts, confirmations, reports, month summaries, and
personal feeds. Hidden records do not contribute identifiers, timestamps,
counts, or conflict markers to scoped responses. Access failures use a generic
response without record details. Scoped report snapshots omit global audit
history rather than exposing audit fields that cannot be safely projected to a
single care-data scope.

Scoped updates and deletions of care entries, recurring-care rules, and
unavailability records lock the current membership scope and relevant domain
records before applying a change. Source and destination care-party access is
checked against that transaction state. A concurrent record change returns a
generic conflict, and the transaction rolls back without audit or child-record
side effects.

Membership and invitation access changes use an owner-only preview. The server
derives fixed capability codes from the same role-permission model used for
authorization and binds the proposed role and care-data scope to a fingerprint
of the current membership and active care parties. Applying a stale preview
returns a generic conflict without changing membership, assignments, feeds, or
pending confirmation work. Role and scope are committed in one database
transaction; narrowing access revokes user-bound delivery state in that same
transaction. Preview responses are not cached, and clients cannot submit
custom permission lists.

Partial confirmation updates validate the resolved actual care range before
any write. Explicit values and values defaulted from the planned entry are
subject to the same supported-date and maximum-duration limits as normal care
entries. Invalid ranges return an abstract error code without echoing submitted
care data.

## Local security baseline checks

Run the local security baseline before security-sensitive changes and
release-adjacent work:

```bash
npm run security:check
```

The command combines the dependency audit, production-style runtime security
assertions, and release artifact validation:

- `npm audit --audit-level=high`
- `npm run test:security-runtime`
- `npm run release:check`

This intentionally reuses existing local checks instead of adding a heavyweight
scanner to every developer workflow. ZAP-style DAST is documented as an
optional local or staging review against fictional data only; it is not part of
default CI and must not be pointed at production. See
[security-review.md](security-review.md).

Automated update pull requests, immutable workflow and container references,
high-risk review areas, advisory exceptions, and rollback are defined in
[dependency-maintenance.md](dependency-maintenance.md). Automation never
merges, releases, or promotes a dependency change by itself.

## Access-control baseline

Server-side authorization is enforced for `/api/*` routes before route
handlers run. UI visibility is only a convenience layer and must not be treated
as the security boundary.

The workspace-scoped role model and complete protected route classification
are defined in [ADR 0005](adr/0005-workspace-permissions.md) and the
[API permission inventory](api-permissions.md). New protected routes must
declare a recognized named permission; omission is a denial, not a fallback to
the request method.

| Capability | Owner | Admin | Editor | Scheduler | Viewer |
| --- | --- | --- | --- | --- | --- |
| Appointment and basic child view | Allowed | Allowed | Allowed | Reduced response | Reduced response |
| Normal appointment writes | Allowed | Allowed | Allowed | Future assigned planning only | `403` |
| Replace a conflicting rule occurrence | Allowed | Allowed | Allowed | `403` | `403` |
| Sensitive child data and notes | Allowed | Allowed | Allowed | `403` | `403` |
| Settings and exports | Allowed | Allowed | `403` | `403` | `403` |
| Member and destructive administration | Allowed | `403` | `403` | `403` | `403` |

Calendar feed bearer tokens never authenticate general API routes. Scheduler
and viewer clients use dedicated summary and schedule endpoints; sensitive
fields are removed before serialization rather than hidden by the browser.

Native OIDC ordinary login requires an active application membership.
Configured identity-provider groups do not establish workspace access in this
mode. Trusted-proxy mode can use configured groups as a compatibility source
before an owner exists. Once `setup.ownerUserId` exists, the latest membership
record is authoritative in every production auth mode: an active membership
grants its workspace role, a deleted membership revokes access, and a missing
membership grants no workspace access.

Removing a member also revokes all active native OIDC application sessions for
that identity within the membership transaction. Restoring access later
requires a new login; previously revoked sessions remain invalid. Sessions for
other members are not affected.

Owner-approved privacy actions use a separate preview fingerprint and recheck
the current owner, selected subject, dependencies, and database state inside
one transaction. The preview and any reusable completed result are also bound
to the current domain-data generation. In-app replacement or deletion advances
that generation atomically, so recreated data cannot reuse an earlier result;
a failed replacement rolls the generation back with the data. Identity
detachment revokes selected memberships, sessions,
feeds, notification channels, and current assignments before replacing the
authentication subject with a reserved non-authenticating tombstone. The
previous subject, address, and display values are not copied into the technical
result record, API error, or normal log output. A later invitation for the same
external identity creates a new internal user without inheriting historical
access.

Approved anonymization clears the selected profile attributes and directly
linked before/after audit snapshots, and uses stable neutral labels for retained
application and transfer references. It does not inspect notes, locations,
evidence references, imported calendar text, or other free text. Such records
remain an explicit operator review item rather than being changed by name
matching or another heuristic.

Approved domain erasure uses the same fingerprinted transaction. It physically
deletes only the selected profile, relationship, or complete record graph after
rechecking dependencies. Records shared with unaffected subjects are retained;
ambiguous free text and care-party records linked to child data block automatic
execution. Foreign-key failures, stale previews, and consistency failures roll
back the complete action. The result exposes only stable action codes and
aggregate counts.

Trusted-proxy first-use setup requires the configured admin group while no
owner exists. Parent, viewer, and missing-role fallback identities cannot
establish the owner. Once ownership is established, an unfinished first-use
setup remains bound to that same active owner and cannot assign a replacement.

Member administration is owner-scoped. Once `setup.ownerUserId` exists, only
that app user can create or revoke invitations and change application
membership roles. Existing installations without an explicit owner use the
secret-backed owner setup link to establish ownership explicitly without
changing existing domain data.

Application invitations use one-time bearer tokens. The server stores only a
SHA-256 token hash, expiry, revocation status, target role, and acceptance
metadata. Treat raw invitation URLs like passwords: they are shown only at
creation time and should be shared through a trusted channel. Manual sharing
and optional email delivery use the same complete URL. There is no separate
code-entry API.

Optional invitation email delivery sends the same bearer invitation link
through an operator-configured SMTP relay. Keep `INVITATION_EMAIL_ENABLED`
disabled until `SMTP_HOST`, `SMTP_FROM`, TLS mode, and any SMTP credentials are
configured in private deployment state. SMTP passwords must never be committed
or placed in release artifacts. The setup installation label is used as the
sender display name when available; the actual sender mailbox still comes from
`SMTP_FROM`. Delivery errors returned to owners must remain generic and must not
include raw tokens, SMTP credentials, relay hostnames, or provider stack traces.

Optional care-confirmation email delivery is independently controlled by
`NOTIFICATION_EMAIL_ENABLED` and remains disabled by default. Enabling it also
requires complete SMTP sender configuration, a valid current account email, and
an explicit per-event user opt-in. Recipients cannot be entered freely. Mail
contains only a generic notice and an application link derived from
`ALLOWED_ORIGIN`; it contains no child names, care periods, locations, notes,
evidence references, conflicts, bearer tokens, tracking pixels, or read
receipts. Delivery state stores neither recipient addresses nor message bodies,
and raw transport errors are reduced to an abstract status.

Fresh native-OIDC installations require the explicit, secret-backed owner setup
link. The validated callback creates the initial admin membership and owner
designation; the guided first-use wizard then records application defaults.
Ownerless existing installations can use the same link without recreating
domain data. The action is audited and becomes unavailable once an owner exists.

The exact native-OIDC `GET` routes `/setup`, `/setup/continue`, `/invite`, and
`/invite/continue` are controlled token entry points and must reach their
server-side validation handlers before the authenticated SPA fallback. Their
reachability is not workspace authorization: the one-time token, OIDC context,
callback validation, and resulting membership remain mandatory. Unknown
subpaths and ordinary browser routes remain protected.

The full self-hosted setup, owner, member, and invitation model is documented
in [self-hosted-onboarding.md](self-hosted-onboarding.md).

Care confirmation push notifications are deliberately generic. Push payloads
must not include child names, exact care times, locations, notes, evidence
references, costs, trips, or other sensitive case details. Store VAPID private
keys only as deployment secrets such as environment variables; never commit
them to the repository or write them into release artifacts. Push subscription
endpoints are user-controlled input, so the server only accepts HTTPS endpoints
whose host is configured in `WEB_PUSH_ALLOWED_ENDPOINT_HOSTS`. Keep that list
limited to real browser push providers and do not add internal, loopback, or
wildcard domains.

The optional service worker is not registered during an ordinary browser
visit. An accepted PWA installation, a standalone app launch, or explicit Push
activation records the local activation preference and enables the application
cache. Existing automatic registrations without that preference or an active
Push subscription are removed. API, authentication, onboarding, recovery, and
operator legal responses are network-only, and responses marked `no-store`
must never be written to the cache. This storage is operational PWA state only;
it is not analytics or tracking storage.

Opaque authentication and recovery cookies are technically required for the
selected login flow and expire with their configured server-side sessions.
Local interface preferences retain only presentation choices such as language,
help visibility, and navigation state until the user clears site data. Neither
storage category is used for analytics, advertising, or cross-site tracking.

The UI references external evidence by name only; it does not upload or store
evidence files.

## Logging

Set `LOG_LEVEL=info` or `warn` in production. Request bodies are not logged by
default. Every HTTP response includes a bounded `X-Request-ID`; a syntactically
valid inbound identifier may be preserved for proxy correlation, while invalid
or oversized values are replaced. Completion and error events use normalized
route templates rather than raw paths or query strings. Authentication and
cookie headers are redacted. Native OIDC tokens,
authorization codes, state, nonce, PKCE verifiers, raw claims, and client
secrets must not be logged. Native session cookie values and raw session
tokens must not be logged; store only their hashes server-side. Recovery admin
passwords, password hashes, salts, bootstrap secrets, session cookie values,
and raw recovery tokens must not be logged. Do not add
names, notes, evidence references, exported data, or full request bodies to
routine logs.

Routine JSON logs contain only the timestamp, severity, stable event code,
request identifier, normalized route, method, status, duration, and narrowly
required runtime state. Operators are responsible for restricting log access,
rotating collected output, and selecting a retention period appropriate to
their installation. Application logs are operational diagnostics and do not
replace the domain audit history.

Application request logs use registered route templates and never raw path or
query values. Reverse proxies may still log full URLs unless configured
otherwise.

## Metrics

The optional Prometheus-compatible listener is disabled by default, uses a
separate internal port, and requires a bearer token from a mounted file. The
application HTTP listener and ingress do not expose metrics. Metric labels are
limited to normalized route templates, bounded HTTP methods and status classes,
and fixed background-job outcomes. They never contain identities, domain data,
URLs, IP addresses, request IDs, claims, tokens, filenames, or free text.

Operators control network access, scraping, alerting, and retention. Metrics
are runtime diagnostics and are not analytics or an audit record.

Initial owner setup uses a one-time bearer value from a mounted secret file.
Only its SHA-256 hash, validity window, and consumption metadata are stored in
the selected database. The link is accepted only while no owner is established;
the authenticated OIDC subject is bound to the resulting owner membership.
An ownerless installation with existing data can establish its first owner
without repeating the setup wizard or replacing domain data. The raw
value must not be placed in environment files or logs. The mounted secret is
validated again before the owner membership is assigned, so replacing or
removing the file invalidates an unfinished setup flow. Setup and invitation
landing pages and redirects are returned with explicit no-store cache headers.

Before the first owner is established, trusted-proxy mode may use configured
groups for its documented compatibility role. Native OIDC always requires an
active app membership for normal login. Only a validated owner-setup or
invitation context may establish the matching membership. Rejected login,
setup, and invitation responses are returned without caching, and rejected
callbacks clear the callback marker and any existing app session cookie.

## Operator responsibility

The operator remains responsible for server hardening, TLS, authentication,
firewall rules, physical security, encrypted storage, backup protection,
retention, incident response, and compliance with applicable privacy rules.
Use the [operator data-lifecycle guide](operator-data-lifecycle.md) to document
deployment-specific retention, erasure handling, and controller/processor
roles. The guide records current soft-delete and backup limitations and does
not replace professional legal review.
