import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { NAV_ITEMS } from './core/nav';
import { ZbPortalAppShellComponent } from './to-ngx-library/zb-portal-app-shell/zb-portal-app-shell';

/**
 * App root — the prebuilt ZeroBias app frame (toolbar, account menu, rail; bare content in the portal's iframe; route
 * sync with the portal) around this app's own pages. Everything app-specific is the routes and the nav items.
 */
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, ZbPortalAppShellComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly navItems = NAV_ITEMS;
}
