# External calendars and holiday sources

The application can add provider-independent iCalendar sources as read-only
calendar overlays. Sources can be uploaded as local `.ics` files or added as an
HTTPS feed URL. Imported events are not care entries, report data, analytics
input, or custody statistics by themselves.

Each imported source has a source type:

- `Calendar overlay only`: events stay read-only overlays in the calendar.
- `Holiday source`: all-day events can be explicitly converted into holiday
  blocks from the holiday management page.

Deriving holiday blocks is always manual. Replacing, refreshing, or re-importing
an external calendar never silently changes existing holiday blocks. Events that
were already derived from the same imported event are skipped on later
derivation runs.

Holiday periods are planning frames. They do not automatically replace regular
recurring care entries. If a recurring care date falls inside a holiday period,
the calendar keeps both visible so the user can deliberately confirm, edit,
reschedule, or cancel the actual care entry.

## Supported input

- `VCALENDAR` with `VEVENT` entries
- `UID`, optional `RECURRENCE-ID`, `SUMMARY`, optional `DESCRIPTION` and `LOCATION`
- all-day and timed events, folded lines, escaped text, and common time-zone values
- all-day events use iCalendar's exclusive `DTEND` convention

## Feed URLs

Feed URLs must use HTTPS, must not contain embedded username/password
credentials, and by default may resolve only to public internet addresses. Literal IP
addresses, all DNS answers, and every redirect target are checked. Mixed DNS
answers that contain a local, private, reserved, or otherwise non-public
address are rejected. Operators can opt in to
[exact private HTTPS destinations](configuration.md#private-external-calendar-destinations)
for a trusted feed host. The selected approved address is pinned to the HTTPS
connection so a later DNS change cannot redirect that request. Feed URLs may
still contain bearer-like tokens in the path or query. Treat them like passwords.
The server stores the full URL so the feed can be refreshed, but API responses
and the UI show only the origin (scheme, hostname and port).

Refreshing a URL feed validates the new content before replacing stored events.
If refresh fails, the existing events remain available and the source records a
generic refresh error.

## Limits and exclusions

Files and fetched feeds are limited to 1 MB and 2,000 events. A single imported
event may cover at most 366 occupied calendar days, and one import or refresh
may cover at most 20,000 occupied event days in total. Calendar queries return
at most 10,000 matching external events. Each instance can import up to 20
sources and 10,000 stored events across all sources, including hidden ones.
Replacing or refreshing counts the replacement events instead of the old ones.
An over-limit import does not delete or replace previous data. Instance restore
and portable transfers keep their existing separate limits; if they restore a
larger calendar collection, delete unused sources to regain import capacity.
Feed downloads
allow at most five redirects and use one timeout for DNS resolution, redirects,
transfer, and body processing. Both transferred and decompressed content are
size-limited. Recurrence rules (`RRULE`) are rejected rather than silently
expanded or misrepresented; explicit recurrence instances with
`RECURRENCE-ID` are supported. CalDAV, provider-specific behavior, background
sync scheduling, and editing imported events are not supported.

## Replacement and privacy

Replacing a source validates the complete file or feed before a single
transaction updates the source. Events no longer contained in the replacement
are removed. Deleting a source deletes its events. Raw uploaded `.ics` files are
never retained. Source metadata and normalized events are included in JSON
backup and restore data, but raw external feed URLs are not exported by the app
data backup.

Already derived holiday blocks stay in holiday management even if the source is
replaced or deleted. This keeps documented holiday planning auditable and avoids
silent data loss.
