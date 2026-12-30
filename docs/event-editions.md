# Fixed activity editions (Monday / Thursday)

The issue seals at 00:00 America/Toronto each Monday and Thursday. The
browser computes the Toronto civil date and handles DST. The release owner
must seal from evidence and source pins available **before** the cutoff;
equal second-resolution evidence is insufficient. A missing/late seal is
not filled from the current list or by using the previous edition. The
pending entries enter the next successfully sealed edition, if still eligible.

## Independent immutable edition manifest

The website consumes the same-origin, release-owned route
`/event-editions/v1/<YYYY-MM-DD>.json`. The response must be HTTP 200,
application/json, with the adapter's `X-Career-Prereq-Edition: sealed-v1`
header. The endpoint must be served by the approved read-only delivery
authority, not a client-generated file, SPA fallback, mutable release sidecar,
or arbitrary public asset. The header alone is not a cryptographic proof.
The pure handler in `web/worker/sealed-edition-adapter.mjs` verifies the
trusted stored object creation time in the strict first-five-minute window,
target/date, schema and member evidence. It serves only the current Toronto
issue, with GET/HEAD; absent binding and invalid objects return 404, never a
body pretending to be sealed. The production/staging Wrangler configurations
remain assets-only (not-found handling none); the older Sites read-only
`serve-public.mjs` route map is also unchanged. Neither calls this handler
until the release owner approves a dedicated immutable read-only binding.
This candidate does not configure a storage binding, scheduler, writer,
deployment, or permissions. Without a trusted route the issue is unavailable
and login notices do not fire; Practice Opportunities remains available.

Manifest fields:

- `schema_version: 1`, `target: staging | production`, `edition_id`
  (Toronto Monday/Thursday date), `cutoff_at` (canonical UTC seconds),
  `previous_edition_id` (earlier sealed edition or null for bootstrap), `bootstrap`.
- `source_pin`: datasetVersion, contractCommit, archiveSha256, bundleSha256,
  inventorySha256 of the exact reviewed source; `source_code_commit`: 40-hex SHA.
- `members`: unique stable opportunity IDs (1-256 UTF-8 bytes, no surrounding
  whitespace/control characters); each carries `first_admitted_edition`,
  `first_published_at`, and `evidence_available_at`.
- Bootstrap historical members have all three fields null, and are never
  announced. New admission stores the true evidenced first public appearance
  and separately when that evidence became durably available. Both must be
  ordered and strictly pre-cutoff for admission. Writer emits conservative
  UTC seconds; reader checks genuine fractional evidence exactly as well.
  Never equate approval/collection time with actual public publication.

The publication writer must verify actual target deployment receipt, approved
bundle/archive/hash, reviewed activity IDs and trusted independent availability
metadata; it must preserve previous membership/admission across issues and
cannot rewrite old manifests. An event observed Friday but whose evidence
only becomes available Tuesday must not enter Monday's issue; Thursday may
admit it exactly once. Source pin is historical by design, not required to
equal the current live data pin. The shared synthetic fixture is
`web/tests/fixtures/event-edition-contract.json`.

## Membership, live updates and UI

Current reviewed rows intersect the manifest session IDs **before grouping**.
Changed title/date/deadlines, cancellations, closed registration and expiry
follow the current reviewed records, not historical copies. Membership is
frozen but facts are live; a new ID cannot enter mid-issue even if its
first-publication time is backfilled. Current time-based expiry/deadlines
reevaluate about once a minute and on foreground/reconnect.

A new website deployment supplies the new approved live pin on page load.
For a long-open tab, the shared session checks the same-origin deployment
receipt without cookies/cache on initial load, foreground/reconnect and
every 60 seconds while visible. If the approved live pin changes, the old
weekly list and popup are suppressed and a deliberate page reload is offered.
There is no automatic reload or false claim of push-instant cancellation.
The live practice catalogue, like all pinned data pages, receives new
approved data on reload. If receipt or edition cannot be verified, the weekly
list and notices fail closed. The current edition refetches at the exact
boundary, with bounded retry when sealing is pending.

With labels selected, show all eligible matching groups, including overlap
with Recent Practice. Without labels, show at most ten; home excludes the
source-series IDs actually displayed in the desktop Recent Practice card
(no phantom exclusion on compact layouts). First-admitted groups come first;
remaining groups use a stable hash seeded by the edition and group ID.
Changed availability or actual recent-card selection may replace an entry,
but never with an ID outside the seal. Filters live only under My/activities.

Login notices use only unseen sessions first admitted to the current edition
matching account preferences, with stable issue/ID keys and existing urgency,
eligibility and waitlist wording. Legacy numeric revision acknowledgments
suppress the stable ID. No content revision or mid-issue addition triggers
a new popup. No real email job or database migration is included.

## Activation gate and acceptance

Do not merge/activate solely on the website's local tests. The data-side
immutable ledger and seal producer, read-only trusted route and real approved
target need independent release-owner approval and integration verification.
Do not modify or publish the current data pin merely to fill the UI.
Use the shared fixture and real current approved bundle in an isolated
browser to verify DST, late evidence, exact cutoff, immutable IDs, same-post
sessions, cancellation/reschedule/deadline, fallback link, fixed picks, tagged
overlap, actual top-card exclusion and no unsolicited mid-issue notices.
Use existing account-sync runbook for isolated account A/B, never production
by default. The upstream source/review process remains the authority.
