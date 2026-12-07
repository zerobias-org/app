import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

/**
 * Read me: how this app is put together and what to do next. The same steps as the empty home page, in full. It lives
 * in the boilerplate, so it goes when you delete boilerplate/.
 */
@Component({
  selector: 'app-readme',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatIconModule],
  template: `
    <article class="readme" data-testid="readme">
      <header class="intro">
        <mat-icon class="icon">rocket_launch</mat-icon>
        <div>
          <h1>App Template</h1>
          <p class="lead">
            A ZeroBias app, running: signed in, in your org, inside the ZeroBias frame. This page says how it's put
            together and what to do next.
          </p>
        </div>
      </header>

      <section data-testid="readme-frame">
        <h2>What you have</h2>
        <ul>
          <li><b>The frame</b> (<code>src/app/frame/</code>). On its own, the app shows the portal-styled toolbar,
            the account menu (org switcher, theme, API key, sign out) and this left rail. Inside the portal's iframe it
            shows only your pages, and keeps its route in step with the portal URL, so deep links and refresh work.</li>
          <li><b>The client</b> (<code>&#64;zerobias-com/zerobias-angular-client</code>). The session, the org and every
            platform API, through <code>ZbSessionService.api()</code>. See <a routerLink="/examples/api-calls">API calls</a>.</li>
          <li><b>Components</b> (<code>&#64;zerobias-org/ngx-library</code>). Tables, panels, chips and empty states
            that look like the portal. See <a routerLink="/examples/remote-table">Remote table</a>.</li>
          <li><b>Portal nav</b>: <code>npm run gen:nav</code> (<code>zb-gen-nav</code>) writes the platform nav YAML
            from your nav items and routes.</li>
          <li><b>App icons</b>: <code>public/images/nav/color/</code> and <code>white/</code>, at the paths the nav
            YAML names. The toolbar uses the color one.</li>
        </ul>
      </section>

      <section data-testid="readme-run">
        <h2>Run it</h2>
        <pre><code>export ZB_TOKEN='&lt;a ZeroBias API key&gt;'      # npm install reads &#64;zerobias-* with it
npm install
export API_KEY='&lt;your CI ZeroBias API key&gt;'
npm start                                   # http://localhost:4200/app-template/
npm test</code></pre>
        <p>Local dev talks to <code>https://ci.zerobias.com</code> through <code>proxy.conf.js</code>, which adds your
          <code>API_KEY</code>. A deployed app uses the platform session instead.</p>
      </section>

      <section data-testid="readme-page">
        <h2>Add your first page</h2>
        <p class="first">From the repo root, <code>node scripts/add-page.mjs app-template reports</code> does steps 1 to
          4 for you (<code>--help</code> for the options). Then build the page. By hand:</p>
        <ol>
          <li>Build a component in <code>src/app/pages/</code>, with ngx-library components so it looks like the
            portal.</li>
          <li>Add its route in <code>src/app/app.routes.ts</code>.</li>
          <li>Add a nav item in <code>src/app/core/nav.ts</code>: <code>{{ navItemExample }}</code>. It shows in the
            left rail and becomes a page in the portal nav. Its <code>path</code> must be a route.</li>
          <li>Run <code>npm run gen:nav</code> and commit <code>nav/</code>. CI runs
            <code>npm run gen:nav:check</code>.</li>
        </ol>
      </section>

      <section data-testid="readme-commands">
        <h2>Commands</h2>
        <p class="first">Repo scripts run from the root of the <code>app</code> repo; app scripts from this app's folder.
          Every repo script takes <code>--help</code>, and <code>--json</code> for scripts and AI agents.</p>
        <table class="commands">
          <tbody>
            <tr><td colspan="2" class="group">Repo root</td></tr>
            <tr>
              <td><code>node scripts/create-app.mjs --org &lt;org&gt; --app &lt;app&gt;</code></td>
              <td>A new app, <code>package/&lt;org&gt;/&lt;org&gt;-&lt;app&gt;/</code>, from this boilerplate
                (<code>--framework react</code> for the React one). Checks the name is free; runs
                <code>npm install</code>. Options: <code>--title</code>, <code>--description</code>,
                <code>--accent</code>, <code>--order</code>, <code>--no-install</code>, <code>--yes</code>.</td>
            </tr>
            <tr>
              <td><code>node scripts/add-page.mjs app-template &lt;page&gt;</code></td>
              <td>A page: its component, route and nav item, and the portal nav. Options: <code>--label</code>,
                <code>--path</code> (e.g. <code>reports/archived</code>), <code>--icon</code> (a Material Symbols name),
                <code>--no-nav</code> (a page with no rail link, e.g. a detail page), <code>--no-gen-nav</code>.</td>
            </tr>
            <tr>
              <td><code>node --test scripts/app-scripts.test.mjs</code></td>
              <td>The two scripts' tests</td>
            </tr>
            <tr><td colspan="2" class="group">This app</td></tr>
            <tr><td><code>npm start</code></td><td>Run it locally (<code>API_KEY</code> set), at
              <code>localhost:4200/app-template/</code></td></tr>
            <tr><td><code>npm test</code></td><td>The unit tests</td></tr>
            <tr><td><code>npm run build</code></td><td>The production build, in <code>dist/</code></td></tr>
            <tr><td><code>npm run gen:nav</code></td><td>Write the portal nav YAML in <code>nav/</code> from
              your nav items</td></tr>
            <tr><td><code>npm run gen:nav:check</code></td><td>Fail if <code>nav/</code> is out of date (CI
              runs it)</td></tr>
          </tbody>
        </table>
      </section>

      <section data-testid="readme-skills">
        <h2>AI skills</h2>
        <p class="first">Working with an AI agent? The repo has two skills it can follow, in
          <code>.claude/skills/</code>. Claude Code picks them up on its own; for other agents, point them at the
          <code>SKILL.md</code> files (the repo's <code>AGENTS.md</code> does).</p>
        <table>
          <tbody>
            <tr>
              <td><code>create-zerobias-app</code></td>
              <td>"Create an app for me." Asks for your org slug, app name and framework, runs <code>create-app</code>,
                then checks the new app tests and builds.</td>
            </tr>
            <tr>
              <td><code>add-zerobias-app-page</code></td>
              <td>"Add a reports page." Runs <code>add-page</code>, builds what you asked for in the page (ngx-library
                components, the patterns in Remote table and API calls), then runs the tests, the nav check and the
                build.</td>
            </tr>
          </tbody>
        </table>
        <p>Both stop before committing: you decide when, and it's one app per PR.</p>
      </section>

      <section data-testid="readme-files">
        <h2>Where things are</h2>
        <table>
          <tbody>
            <tr><td><code>src/app/pages/</code></td><td>Your pages</td></tr>
            <tr><td><code>src/app/app.routes.ts</code></td><td>Your routes</td></tr>
            <tr><td><code>src/app/core/nav.ts</code></td><td>The rail's links, and the portal nav's pages</td></tr>
            <tr><td><code>src/app/frame/</code></td><td>The frame: shell, account menu, client and session setup</td></tr>
            <tr><td><code>src/app/boilerplate/</code></td><td>These starter pages</td></tr>
            <tr><td><code>public/images/nav/</code></td><td>The app icons</td></tr>
            <tr><td><code>metadata/</code></td><td>About the app: <code>ABOUTME.md</code>, <code>screenshots/</code> (not deployed)</td></tr>
            <tr><td><code>package.json</code> → <code>zerobias.nav</code></td><td>The portal tile: name, description, order, accent</td></tr>
            <tr><td><code>proxy.conf.js</code></td><td>Local dev: the backend and your API key</td></tr>
          </tbody>
        </table>
      </section>

      <section data-testid="readme-boilerplate">
        <h2>The starter pages</h2>
        <p>This page, <a routerLink="/examples/remote-table">Remote table</a> and
          <a routerLink="/examples/api-calls">API calls</a> are for you, not your users, and they aren't in the portal
          nav. When you're done with them, delete <code>src/app/boilerplate/</code> and the two lines that use it
          (<code>...BOILERPLATE_ROUTES</code> in <code>app.routes.ts</code>, <code>...BOILERPLATE_NAV</code> in
          <code>core/nav.ts</code>). The app goes back to its empty states until you add your own pages.</p>
      </section>

      <section data-testid="readme-publish">
        <h2>Before you publish</h2>
        <ol>
          <li>At least one page of your own, with its nav item, and <code>nav/</code> up to date.</li>
          <li>Your own icons in <code>public/images/nav/color/</code> and <code>white/</code> (keep the file names).</li>
          <li><code>metadata/ABOUTME.md</code> filled in, and screenshots in <code>metadata/screenshots/</code>.</li>
          <li><code>zerobias.nav</code> in <code>package.json</code>: name, description, tile order, and an accent
            colour no other app uses.</li>
          <li>One app per PR (see the repo's <code>AGENTS.md</code>).</li>
        </ol>
      </section>

      <p class="more">More in the app's <code>README.md</code> and <code>src/app/frame/README.md</code>.</p>
    </article>
  `,
  styles: `
    :host { display: block; overflow: auto; }
    .readme { max-width: 820px; margin: 0 auto; padding: var(--zb-spacing-md); color: var(--zb-text); }
    .intro { display: flex; gap: var(--zb-spacing-md); align-items: flex-start; margin-bottom: var(--zb-spacing-md); }
    .icon { color: var(--zb-primary); margin-top: 4px; }
    h1 { margin: 0; font-size: 22px; font-weight: 600; }
    .lead { margin: var(--zb-spacing-xs) 0 0; color: var(--zb-secondary-text); }
    section {
      margin-top: var(--zb-spacing-md); padding: var(--zb-spacing-md);
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); background: var(--zb-background-card);
    }
    h2 { margin: 0 0 var(--zb-spacing-sm); font-size: 15px; font-weight: 600; }
    ul, ol { margin: 0; padding-left: var(--zb-spacing-lg); font-size: 13px; line-height: 1.7; }
    p { margin: var(--zb-spacing-sm) 0 0; font-size: 13px; line-height: 1.6; }
    p.first { margin: 0 0 var(--zb-spacing-sm); }
    pre {
      margin: 0; padding: var(--zb-spacing-sm) var(--zb-spacing-md); overflow-x: auto;
      border-radius: var(--zb-radius-sm); background: var(--zb-background); font-size: 12px; line-height: 1.6;
    }
    table { border-collapse: collapse; width: 100%; font-size: 13px; }
    td { padding: var(--zb-spacing-xs) var(--zb-spacing-sm); border-top: 1px solid var(--zb-divider); vertical-align: top; }
    tr:first-child td { border-top: 0; }
    td:first-child { white-space: nowrap; width: 1%; }
    .commands td:first-child { white-space: normal; width: 45%; }
    .commands td + td code { white-space: nowrap; }
    td.group {
      padding-top: var(--zb-spacing-sm); font-size: 12px; font-weight: 600; text-transform: uppercase;
      color: var(--zb-secondary-text);
    }
    a { color: var(--zb-primary); text-decoration: none; }
    a:hover { text-decoration: underline; }
    code { font-size: 12px; }
    .more { margin-top: var(--zb-spacing-md); color: var(--zb-secondary-text); font-size: 12px; }
  `,
})
export class Readme {
  protected readonly navItemExample = "{ label: 'Reports', path: '/reports', icon: 'description' }";
}
