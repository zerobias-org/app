# The AuditCrowd Launcher: download and sign-in

This app is where people get the AuditCrowd Launcher and sign it in with their ZeroBias session.
On QA it is served at `https://auditcrowd.qa.zerobias.com/auditcrowd`, after AuditCrowd's login
(`zerobias-org/login`, `package/auditcrowd`), which opens `/auditcrowd` after signing in and links to
`/auditcrowd/download`.

| Route | Session | What it does |
|---|---|---|
| `/download` | **None** (`PUBLIC_ROUTES` in `src/lib/launcher.ts`) | Reads the launcher manifest and offers the latest build: AuditCrowd Setup (launcher + WAIDE's node) when the release has it **and the launcher is signed**, else the launcher installer. Below, every version to download. Falls back to the releases page. |
| `/` | ZeroBias | The home page carries a launcher card: **Open the launcher** (`auditcrowd://connect`) and **Download**. |
| `/launcher/connect` | ZeroBias | The browser half of the launcher's sign-in (below). Opened without the launcher's parameters, it offers to open the launcher. |

`src/components/AppShell.tsx` puts every route behind the session gate except the public ones. A
public page never starts the ZeroBias client, so a visitor without a session is not sent to the login.

## Always the latest launcher

`/download` and the home card read `launcher.json` from `auditcrowd/-Launcher-files` (raw GitHub,
`Access-Control-Allow-Origin: *`, cached 5 minutes) when the page opens. Publishing a launcher
release changes what is offered **without deploying this app**. Only https downloads are accepted.
`NEXT_PUBLIC_LAUNCHER_MANIFEST_URL` points it elsewhere.

Setup refuses an unsigned launcher ("launcher.json names no signing certificate"), so for an unsigned
release the page offers the launcher's own installer instead.

**All versions** come from the same repo's GitHub releases (`api.github.com`, 60 reads an hour per
address): tags `vX.Y.Z` from `OLDEST_LISTED` (0.4.0) on that hold the installer. The list is hidden
when GitHub does not answer. The latest is the one `launcher.json` names, so publishing needs both
the release and a push of `launcher.json`.

## Signing the launcher in (PKCE handoff)

1. The launcher (or **Open the launcher** here, through `auditcrowd://connect`) makes a PKCE verifier,
   which never leaves it, and opens `/launcher/connect?c=<challenge>&s=<state>&d=<device>&p=<port>`.
2. The person is signed in here and presses **Authorize the launcher**. That press is the approval:
   the page never authorizes by itself, so another program cannot get a key by opening this link.
3. The page calls the AuditCrowd API, `POST {NEXT_PUBLIC_BACKEND_BASE}/launcher/handoff`, with the
   person's own `Authorization: Session <id>` and `dana-org-id` of the current org. The API checks the
   session with the ZeroBias environment this page is on (the request's origin) and answers a
   one-time code, bound to the challenge, valid 60 seconds.
4. The page sends the code to the launcher's loopback listener, `http://127.0.0.1:<port>/callback`, or to
   `auditcrowd://callback` without a port. Never to another host.
5. The launcher redeems the code with its verifier. The API creates the person's own key in that
   ZeroBias environment (`POST /dana/me/keys`, named "AuditCrowd Launcher · <device> · <time>") and
   returns it to the launcher once. The key never reaches this page and is listed under the person's
   API keys, where they can revoke it.
