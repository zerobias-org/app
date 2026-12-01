import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ZbEmptyStateContainerComponent } from '@zerobias-org/ngx-library';

/**
 * The starting page: what to do next, until the app has pages of its own. Replace it (or point the root route at your
 * first page) once you've built one.
 */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ZbEmptyStateContainerComponent],
  template: `
    <zb-empty-state-container class="home-empty" [fill]="true" data-testid="home-empty">
      <div class="get-started">
        <mat-icon class="icon">rocket_launch</mat-icon>
        <h1 class="title">Nothing here yet</h1>
        <p class="lead">
          App Template is running: signed in, in your org, with the ZeroBias frame around it.
          Here's how to make it yours.
        </p>

        <section class="block" data-testid="home-steps-page">
          <h2>Add your first page</h2>
          <p class="script">From the repo root, <code>node scripts/add-page.mjs app-template reports</code> does
            steps 1 to 3. By hand:</p>
          <ol>
            <li>Build a component in <code>src/app/pages/</code>, using <code>&#64;zerobias-org/ngx-library</code>
              (tables, panels, empty states) so it looks like the portal.</li>
            <li>Add its route in <code>src/app/app.routes.ts</code>.</li>
            <li>Add a nav item in <code>src/app/core/nav.ts</code>:
              <code>{{ navItemExample }}</code>. It shows in the left rail here and becomes a page in the portal
              nav.</li>
            <li>Point the root route at it, or keep this page and remove it later.</li>
          </ol>
        </section>

        <section class="block" data-testid="home-steps-publish">
          <h2>Before you publish</h2>
          <ol>
            <li>Run <code>npm run gen:nav</code> and commit <code>generated_nav/</code> (CI checks it).</li>
            <li>Replace the default icons in <code>public/images/nav/color/</code> and <code>white/</code>
              (keep the file names).</li>
            <li>Set <code>zerobias.nav</code> in <code>package.json</code>: name, description, tile order and an
              accent colour no other app uses.</li>
          </ol>
        </section>

        <p class="more">More in the app's <code>README.md</code> and <code>src/app/frame/README.md</code>.</p>
      </div>
    </zb-empty-state-container>
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0;
      box-sizing: border-box; padding: var(--zb-spacing-md);
    }
    .home-empty { margin: 0; overflow: auto; }
    .get-started {
      display: flex; flex-direction: column; align-items: center; gap: var(--zb-spacing-sm);
      max-width: 560px; padding: var(--zb-spacing-lg) var(--zb-spacing-md); color: var(--zb-text);
    }
    .icon { color: var(--zb-primary); }
    .title { margin: 0; font-size: 20px; font-weight: 600; }
    .lead { margin: 0; text-align: center; color: var(--zb-secondary-text); }
    .block {
      align-self: stretch; margin-top: var(--zb-spacing-sm); padding: var(--zb-spacing-md);
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); background: var(--zb-background);
    }
    .block h2 { margin: 0 0 var(--zb-spacing-sm); font-size: 14px; font-weight: 600; }
    .script { margin: 0 0 var(--zb-spacing-sm); font-size: 13px; }
    .block ol { margin: 0; padding-left: var(--zb-spacing-lg); font-size: 13px; line-height: 1.7; }
    .more { margin: var(--zb-spacing-sm) 0 0; font-size: 12px; color: var(--zb-secondary-text); }
    code { font-size: 12px; }
  `,
})
export class Home {
  protected readonly navItemExample = "{ label: 'Reports', path: '/reports', icon: 'description' }";
}
