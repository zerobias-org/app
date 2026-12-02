import Link from "next/link";
import { APP_NAME, APP_TITLE } from "@/lib/app";

const NAV_ITEM_EXAMPLE = `{ label: "Reports", path: "/reports", icon: "description" }`;

/** Read me: how this app is put together and what to do next. Part of the starter pages (src/boilerplate/). */
export function Readme() {
  return (
    <div className="page">
      <article className="doc" data-testid="readme">
        <header className="intro">
          <span className="material-symbols-outlined intro-icon" aria-hidden>rocket_launch</span>
          <div>
            <h1>{APP_TITLE}</h1>
            <p className="lead">
              A ZeroBias app (React, Next.js), running: signed in, in your org, inside the ZeroBias frame. This page says
              how it&apos;s put together and what to do next.
            </p>
          </div>
        </header>

        <section data-testid="readme-frame">
          <h2>What you have</h2>
          <ul>
            <li><b>The frame</b> (<code>src/components/AppShell.tsx</code>, <code>Header.tsx</code>, <code>UserMenu.tsx</code>).
              On its own, the app shows the portal-styled header, the account menu (org switcher, theme, API key, sign out) and
              this left rail. Inside the portal&apos;s iframe it shows only your pages, and keeps its route in step with the
              portal URL (<code>src/lib/portal-nav.ts</code>), so deep links and refresh work.</li>
            <li><b>The client</b> (<code>@zerobias-com/zerobias-client</code>). The session, the org and every platform API,
              through <code>useSession().api</code>; moving to routes, other apps and resources through
              <code> useSession().nav</code>. See <Link href="/examples/api-calls">API calls</Link>.</li>
            <li><b>Components</b> (<code>src/components/</code>) and the portal&apos;s design tokens (<code>src/styles/</code>), so
              pages look like the portal. See <Link href="/examples/remote-table">Remote table</Link>.</li>
            <li><b>Portal nav</b>: <code>npm run gen:nav</code> writes the platform nav YAML from your nav items and routes.</li>
            <li><b>App icons</b>: <code>public/images/nav/color/</code> and <code>white/</code>, at the paths the nav YAML names.
              The header uses the color one.</li>
          </ul>
        </section>

        <section data-testid="readme-run">
          <h2>Run it</h2>
          <pre><code>{`export ZB_TOKEN='<a ZeroBias API key>'      # npm install reads @zerobias-* with it
npm install
export API_KEY='<your CI ZeroBias API key>'
npm run dev                                 # http://localhost:3000/
npm test`}</code></pre>
          <p>Local dev talks to <code>https://ci.zerobias.com</code> (<code>.env.development</code>) and sends your
            <code> API_KEY</code> with each request. A deployed app uses the platform session instead, and is served at
            <code> /{APP_NAME}/</code>.</p>
        </section>

        <section data-testid="readme-page">
          <h2>Add your first page</h2>
          <p className="first">From the repo root, <code>node scripts/add-page.mjs {APP_NAME} reports</code> does steps 1 to
            4 for you (<code>--help</code> for the options). Then build the page. By hand:</p>
          <ol>
            <li>Add <code>src/app/reports/page.tsx</code> (Next.js routes by folder).</li>
            <li>Add <code>{`{ path: "reports" }`}</code> to <code>ROUTES</code> in <code>src/lib/routes.ts</code> (the nav
              generator reads it; a test checks it matches the folders).</li>
            <li>Add a nav item in <code>src/lib/nav.ts</code>: <code>{NAV_ITEM_EXAMPLE}</code>. It shows in the left rail and
              becomes a page in the portal nav.</li>
            <li>Run <code>npm run gen:nav</code> and commit <code>nav/</code>. CI runs <code>npm run gen:nav:check</code>.</li>
          </ol>
          <p>Routes with an id (a detail page): Next.js static export can&apos;t prerender <code>[id]</code> folders, so use a
            fixed path and a query parameter, e.g. <code>/reports/detail?id=…</code>, read with <code>useSearchParams()</code>.</p>
        </section>

        <section data-testid="readme-commands">
          <h2>Commands</h2>
          <p className="first">Repo scripts run from the root of the <code>app</code> repo; app scripts from this app&apos;s
            folder. Every repo script takes <code>--help</code>, and <code>--json</code> for scripts and AI agents.</p>
          <table className="commands">
            <tbody>
              <tr><td colSpan={2} className="group">Repo root</td></tr>
              <tr>
                <td><code>{"node scripts/create-app.mjs --org <org> --app <app> --framework react"}</code></td>
                <td>A new app, <code>{"package/<org>/<org>-<app>/"}</code>, from this boilerplate. Checks the name is free;
                  runs <code>npm install</code>. Options: <code>--title</code>, <code>--description</code>, <code>--accent</code>,
                  <code> --order</code>, <code>--no-install</code>, <code>--yes</code>.</td>
              </tr>
              <tr>
                <td><code>{`node scripts/add-page.mjs ${APP_NAME} <page>`}</code></td>
                <td>A page: its <code>page.tsx</code>, its route and nav item, and the portal nav. Options: <code>--label</code>,
                  <code> --path</code> (e.g. <code>reports/archived</code>), <code>--icon</code> (a Material Symbols name),
                  <code> --no-nav</code>, <code>--no-gen-nav</code>.</td>
              </tr>
              <tr><td><code>node --test scripts/app-scripts.test.mjs</code></td><td>The two scripts&apos; tests</td></tr>
              <tr><td colSpan={2} className="group">This app</td></tr>
              <tr><td><code>npm run dev</code></td><td>Run it locally (<code>API_KEY</code> set), at <code>localhost:3000</code></td></tr>
              <tr><td><code>npm test</code></td><td>The unit tests (Vitest)</td></tr>
              <tr><td><code>npm run build</code></td><td>The static export, in <code>dist/</code></td></tr>
              <tr><td><code>npm run typecheck</code> / <code>npm run lint</code></td><td>Types and lint</td></tr>
              <tr><td><code>npm run gen:nav</code></td><td>Write the portal nav YAML in <code>nav/</code></td></tr>
              <tr><td><code>npm run gen:nav:check</code></td><td>Fail if <code>nav/</code> is out of date (CI runs it)</td></tr>
            </tbody>
          </table>
        </section>

        <section data-testid="readme-skills">
          <h2>AI skills</h2>
          <p className="first">Working with an AI agent? The repo has two skills it can follow, in <code>.claude/skills/</code>.
            Claude Code picks them up on its own; for other agents, point them at the <code>SKILL.md</code> files (the
            repo&apos;s <code>AGENTS.md</code> does).</p>
          <table>
            <tbody>
              <tr><td><code>create-zerobias-app</code></td><td>&quot;Create an app for me.&quot; Asks for your org slug, app name
                and framework, runs <code>create-app</code>, then checks the new app tests and builds.</td></tr>
              <tr><td><code>add-zerobias-app-page</code></td><td>&quot;Add a reports page.&quot; Runs <code>add-page</code>, builds
                what you asked for in the page, then runs the tests, the nav check and the build.</td></tr>
            </tbody>
          </table>
          <p>Both stop before committing: you decide when, and it&apos;s one app per PR.</p>
        </section>

        <section data-testid="readme-files">
          <h2>Where things are</h2>
          <table>
            <tbody>
              <tr><td><code>src/app/</code></td><td>Your pages, one folder per route (<code>page.tsx</code>)</td></tr>
              <tr><td><code>src/lib/routes.ts</code></td><td>The routes, for the portal nav</td></tr>
              <tr><td><code>src/lib/nav.ts</code></td><td>The rail&apos;s links, and the portal nav&apos;s pages</td></tr>
              <tr><td><code>src/components/</code></td><td>The frame and shared components (RemoteTable, EmptyState, …)</td></tr>
              <tr><td><code>src/context/session-context.tsx</code></td><td><code>useSession()</code>: user, org, api, nav</td></tr>
              <tr><td><code>src/boilerplate/</code></td><td>These starter pages</td></tr>
              <tr><td><code>public/images/nav/</code></td><td>The app icons</td></tr>
              <tr><td><code>metadata/</code></td><td>About the app: <code>ABOUTME.md</code>, <code>screenshots/</code> (not deployed)</td></tr>
              <tr><td><code>package.json</code> → <code>zerobias.nav</code></td><td>The portal tile: name, description, order, accent</td></tr>
              <tr><td><code>.env.development</code> / <code>.env.production</code></td><td>Local dev backend; the deployed base path</td></tr>
            </tbody>
          </table>
        </section>

        <section data-testid="readme-boilerplate">
          <h2>The starter pages</h2>
          <p className="first">This page, <Link href="/examples/remote-table">Remote table</Link> and
            {" "}<Link href="/examples/api-calls">API calls</Link> are for you, not your users, and they aren&apos;t in the portal
            nav. When you&apos;re done with them, delete <code>src/boilerplate/</code>, <code>src/app/readme/</code>,
            <code> src/app/examples/</code>, the <code>...BOILERPLATE_NAV</code> line in <code>src/lib/nav.ts</code>, and the
            starter-pages import in <code>src/app/page.tsx</code> (set <code>START</code> to <code>null</code>). The app goes back
            to its empty states until you add your own pages.</p>
        </section>

        <section data-testid="readme-publish">
          <h2>Before you publish</h2>
          <ol>
            <li>At least one page of your own, with its nav item, and <code>nav/</code> up to date.</li>
            <li>Your own icons in <code>public/images/nav/color/</code> and <code>white/</code> (keep the file names).</li>
            <li><code>metadata/ABOUTME.md</code> filled in, and screenshots in <code>metadata/screenshots/</code>.</li>
            <li><code>zerobias.nav</code> in <code>package.json</code>: name, description, tile order, and an accent colour no
              other app uses.</li>
            <li>One app per PR (see the repo&apos;s <code>AGENTS.md</code>).</li>
          </ol>
        </section>

        <p className="more">More in the app&apos;s <code>README.md</code>.</p>
      </article>
    </div>
  );
}
