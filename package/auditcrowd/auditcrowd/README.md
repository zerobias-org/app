# AuditCrowd app

AuditCrowd's app on ZeroBias's hosts, served at `/auditcrowd` (on QA:
`https://auditcrowd.qa.zerobias.com/auditcrowd`). Next.js, statically exported, on the ZeroBias v2
client. It lives in `package/auditcrowd/auditcrowd`: the first folder is the owning org, and the
second is the app, which the deploy turns into the URL path.

| Route | Session | What it does |
|---|---|---|
| `/download` | None | The latest AuditCrowd Launcher, for anyone |
| `/launcher/connect` | ZeroBias | Signs the launcher in with the person's session |
| `/` | ZeroBias | Workspace, with a card to open or download the launcher |

How the download and the sign-in work: [docs/launcher.md](./docs/launcher.md). Agents and
contributors: read [AGENTS.md](./AGENTS.md) first.

## Run it locally

Needs Node 22+ and a ZeroBias API key of the environment you test (user menu → Create New API Key).

1. `npm ci`, with that key in `ZB_TOKEN` (it reads the private packages from `pkg.zerobias.org`).
2. Copy `.env.example` to `.env.development`.
3. `npm run dev`, then open `http://localhost:3001/download`. In development there is no
   `/auditcrowd` prefix.

A browser on localhost cannot hold ZeroBias's cookie, so every page but `/download` asks for your
own session id: sign in at the platform (`https://qa.zerobias.com`), copy `dana-session-id` from its
session storage and paste it. It is kept in localStorage, so the tab the launcher opens has it too,
and it is the same credential the deployed app uses. An API key in `NEXT_PUBLIC_API_KEY` also works.
To sign a launcher in, also run:

- the AuditCrowd API on port 8000, with `ZB_API_BASE` set to the same environment
  (`https://api.qa.zerobias.com` for QA);
- the launcher in development, with `LAUNCHER_AUDITCROWD_URL=http://localhost:3001` and
  `LAUNCHER_AUDITCROWD_API_URL=http://localhost:8000`.

## Checks

`npm test` · `npm run typecheck` · `npm run lint` · `npm run build` (writes `dist/`)
