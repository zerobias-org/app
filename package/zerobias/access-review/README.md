# Access Review

A ZeroBias app (Angular 21) for running a user access review of an org, made with `scripts/create-app.mjs`. What it
does for users is in [`metadata/ABOUTME.md`](metadata/ABOUTME.md); this file is for developers.

## Pages

| Route | Page | What |
| --- | --- | --- |
| `/review` | `pages/review/review.ts` | `zb-remote-table` over the org's members (users, service accounts, API keys) with their groups and roles, Keep / Flag per member, progress, **Export CSV** and **New review** (asks first). |
| `/summary` | `pages/summary/summary.ts` | Counts by type, disabled, in no group, the most-held roles, review progress and the flagged members with who flagged them. |

The root redirects to `/review`.

## Code

- `core/members.ts`: `searchMembers` (one table page) and `loadAllMembers` (pages of 100, up to 3,000) over
  `hydraClient.getOrgApi().searchOrgMembers` with `types: USER, SERVICE_ACCOUNT, API_KEY`; `toMember` turns an
  `OrgMemberExtended` into a plain row.
- `core/review-store.ts`: `ReviewStore`, the current review cycle per org (decision, note, who, when), and `toCsv`
  (every cell quoted; values starting `= + - @` are prefixed with `'` so spreadsheets don't run them).

## Where decisions are kept

The platform has nowhere to store review decisions yet, so `ReviewStore` keeps them in this browser's `localStorage`
under `zb-access-review:<orgId>`. They don't follow the user to another browser, and clearing site data loses them;
the CSV export is the record. Moving them onto the platform (a task per review, or a store keyed by org) is the obvious
next step.

## Platform calls

| Call | Used for | Changes anything |
| --- | --- | --- |
| `hydraClient.getOrgApi().searchOrgMembers` | both pages and the export | no |

## Run it

```bash
export ZB_TOKEN='<a ZeroBias API key>'   # npm install reads @zerobias-* packages with it
npm install
export API_KEY='<your CI ZeroBias API key>'
npm start                                # http://localhost:4200/zerobias-access-review/
npm test                                 # members, the store and CSV, both pages, the routes
npm run gen:nav                          # after changing core/nav.ts or the routes; CI runs gen:nav:check
```

Local dev talks to `https://ci.zerobias.com` through `proxy.conf.js`, which adds your `API_KEY`.

## Before publishing

- `metadata/screenshots/` were taken on CI's UI Development org and show real people's names and emails; retake them
  on test data.
- Replace the default icons in `public/images/nav/`, then run `zbb gate` and commit `gate-stamp.json` (the repo's
  `AGENTS.md`).
