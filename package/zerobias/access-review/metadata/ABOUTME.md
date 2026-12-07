## What it does

Runs a user access review of your org: everyone who can act in it (people, service accounts and API keys) with the
groups and roles they hold. Mark each one Keep or Flag, watch the progress, and export the whole review as CSV to keep
as evidence. A summary shows who has access at a glance: counts by type, disabled members, members in no group, the
most-held roles and everything flagged.

## Who it's for

Org admins and compliance owners who run periodic access reviews (SOC 2 CC6.2/CC6.3, ISO 27001 A.5.18, HIPAA
164.308(a)(4)) and need a record of who reviewed what, and when.

## Features

- Every member with type, groups and roles, searchable, in one table
- Keep / Flag per member, with progress and a flagged count; click again to undo
- Export CSV: every member, the decision, who made it and when (spreadsheet formulas defused)
- New review: start the next cycle with every member undecided
- Summary: counts by type, disabled, in no group, most-held roles, flagged members

## Data it uses

Reads the org's members, groups and roles (`hydraClient` org API). It changes nothing on the platform: decisions are
kept in this browser, per org, until you export them.

## What an org needs

Nothing beyond its members. Reviewing other members needs an org admin.
