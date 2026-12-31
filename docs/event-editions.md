# Approval-time activity editions (#68)

The existing release's verified `dataset_provenance.json` provides the optional
opportunity record's `first_published_at`. It is the **first approval time**, not
an exact public visibility time. The website embeds it into its release config
only after existing package checksums, signature and human-review validation.
Older records without that field count as historical; never as new. Explicit
null, malformed or later-than-release-approval values are not accepted in signed
releases. No new storage, public endpoint or scheduled writer is required.

Toronto Monday/Thursday 00:00 starts each edition. Published records approved
strictly before the cutoff belong; those approved at or after the cutoff wait
for the next edition. Approval within the preceding cutoff interval marks the
record new in that edition only. A release arriving late can insert a record
into the applicable edition; very late releases may skip a new-event notice.
This approximation was deliberately accepted. Current approved records, not an
old copy, provide dates, cancellation and deadline state. Existing deployment
receipt polling hides an obsolete loaded pin pending a deliberate reload.

Without selected tags: new first, edition-seeded deterministic hash order,
exclude the actually rendered recent practice series, cap at ten. With tags:
all matching eligible records, including overlaps. Login notices are current
edition only and acknowledged using account-scoped stable edition keys.
No real mail/SQL, extra store, manifest writer or Cron is involved.
