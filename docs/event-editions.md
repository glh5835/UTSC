# Fixed activity editions (Monday / Thursday)

The issue closes at 00:00 America/Toronto each Monday and Thursday, inclusive.
This is a civil-time assumption, not a server job or an email schedule. DST
changes do not change local midnight. The previous cutoff is exclusive for
"new in this issue"; the current cutoff is inclusive.

## Upstream release dependency

The future approved Opportunities schema may expose optional
`first_published_at`: UTC ISO 8601 Z timestamp or null. It means the first
evidenced public publication of that stable opportunity ID (not ingestion,
source post, verification, or approval time). It is immutable across normal
revisions. Unknown/absent publication is excluded from fixed editions and login
notices, not assigned a fictional date. The current approved schema pins and
old release packages remain untouched. The live Practice Opportunities page
continues to show reviewed available events. Full behavior requires a future
approved data publication whose corresponding schema and pin carry evidence.
Never deploy unreviewed schemas or replace an approved data package just to
populate the issue.

## Membership and current safety

Membership is reconstructed from current approved release records and the issue
cutoff rather than storing historical record copies. This is not a historical
archive. A new publication after cutoff waits until the next issue. Changed
details, classification, cancellations, closing deadlines and expiry follow
current reviewed records immediately. No stale cancelled event can remain in
an issue merely to preserve the number ten.

With labels selected, show all matching eligible groups; without labels, exclude
the currently visible top three independent recent Practice groups by stable
series identity, prefer new-in-issue groups, then rank the remaining groups by
a deterministic hash of issue cutoff and stable ID. Show up to ten. The same
issue and available input always produce the same result, even after refresh.
An eligibility or top-three change may require a deterministic replacement,
but cannot admit a publication after cutoff. Do not duplicate sessions from a
single source series.

Login notices use only this issue's newly published sessions and retain the account filter,
stable issue/ID confirmation key, and urgency logic. Prior numeric revision acknowledgments also suppress the corresponding stable ID. They do not notify
between issues about newly published opportunities or content revisions to existing members. No email job or real
database migration is included here.

## Release / acceptance

The online website change and upstream release are separate approval steps.
Retain its current real dataset, test only synthetic known-time fixtures and
the old missing-field dataset locally. Verify same issue across devices,
Toronto winter/summer and DST boundaries, cutoff ties, future newcomers, old
unknown timestamps, cancellations/deadlines, same-source groups, and tagged
versus unfiltered behavior. Use the existing account-sync runbook for
isolated real-account testing, never production by default.
