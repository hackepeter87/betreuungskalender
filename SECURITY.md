# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| Current release line and `main` | Yes |
| Older snapshots | No |

## Reporting a vulnerability

Please use GitHub Security Advisories if they are enabled for the repository.
Do not open a public issue containing exploit details or personal data.

Do not attach real backups, SQLite files, JSON exports, PDFs, CSV files,
screenshots with family data, authentication cookies, proxy headers, OIDC
tokens, authorization codes, state, nonce, PKCE verifier values, or client
secrets. Do not include native session cookie values or raw session tokens.
Use a minimal reproduction with fictional data.

If private reporting is unavailable, open a public issue requesting a private
contact channel without disclosing the vulnerability details.

## Security boundary

Betreuungskalender is intended for private, self-hosted use. The operator is
responsible for TLS, host updates, firewall rules, disk encryption, access
control, reverse-proxy configuration, and protected backups. See
[`docs/security.md`](docs/security.md).

Workspace membership is the authorization source for native OIDC users.
Removing a membership also invalidates that identity's active application
sessions; restoring membership requires a new login.

Selected member data scopes also constrain actor-label resolution and every
full care-entry projection. Hidden records and care-party references must not
introduce identifiers or display names into scoped responses.

Updates and deletions of scoped care entries, recurring-care rules, and
unavailability records re-read and authorize the current stored record inside
the mutation transaction. Concurrent scope or record changes fail without
partial writes.

The browser clears all user-scoped in-memory state before logout or account
replacement and coordinates this transition across open tabs. The coordination
signal contains no identity, token, or domain data.

Owner-approved privacy actions require a fresh no-store preview and execute in
one transaction. Their technical result records contain stable action codes
and aggregate counts, not previous authentication subjects or personal
content. Reusable results are bound to the current domain-data generation;
replacement or deletion of the application data advances that generation in
the same transaction and therefore requires a fresh evaluation. Approved
profile anonymization uses collision-resistant neutral labels,
removes child birth attributes, clears directly linked identifying audit
snapshots, and neutralizes mapped transfer actors. It never searches or
rewrites free text heuristically.

Approved erasure actions physically delete only the selected live-database
records and relationships after dependency and shared-record checks. Ambiguous
shared content is blocked, and any failure rolls back the full transaction.

When shared care-party assignments are enabled, non-admin planning and reduced
schedule access is limited to the user's assigned care parties.

Actual care ranges submitted through confirmation workflows use the same
supported-date and maximum-duration limits as regular care entries.

CSV exports encode stored text as inert spreadsheet content. They can still
contain sensitive domain data and require the same protection as other exports.

## Temporary runtime exception

The v1.36.3 testing image temporarily accepts CVE-2026-107494 and
CVE-2026-124709 in Debian's `libssl3t64` 3.5.9 package. Both findings affect
OpenSSL QUIC processing. Betreuungskalender exposes HTTP/1.1 through its
application listener and does not enable QUIC or HTTP/3, so that code path is
not reachable in the supported deployment model.

The exception is limited to the exact affected package PURLs, expires at
00:00 UTC on 2026-12-16, and is tracked in
[issue #911](https://github.com/hackepeter87/betreuungskalender/issues/911).
Repository maintainers own its removal. It must be removed sooner if a verified
Node.js 26 and Distroless runtime containing OpenSSL 3.5.10 or later becomes
available. All other high and critical image findings remain release blockers.
