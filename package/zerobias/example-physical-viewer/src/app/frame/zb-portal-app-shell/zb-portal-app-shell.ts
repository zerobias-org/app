import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { NavigationService } from '@zerobias-com/zerobias-angular-client';
import { BrowserUtils } from '@zerobias-com/zerobias-client';

import { ZbUserMenuComponent } from '../zb-user-menu/zb-user-menu';

/** One link in the shell's side rail. */
export interface ZbPortalNavItem {
  readonly label: string;
  /** Router path (absolute, e.g. `/` or `/reports`). */
  readonly path: string;
  /** Material Symbols ligature name. */
  readonly icon: string;
}

/**
 * The app's frame (see ../README.md): the toolbar, nav, account menu and portal behaviour around its pages. An app
 * forked from this one keeps it and puts its own pages inside:
 *
 *  - Standalone: the portal-styled toolbar (icon, "ZeroBias", the app's title, the account menu — org switcher, theme,
 *    API key, sign out — and a `[zbShellActions]` slot for extra toolbar buttons), the 4px accent bar, and a side rail
 *    of `navItems`.
 *  - In the portal's iframe: none of that — the portal supplies its own toolbar and nav — just the content,
 *    filling the frame. And it starts the client's `NavigationService`, so routes sync with the portal URL (deep links).
 *
 *   <zb-portal-app-shell appName="example-physical-viewer" appTitle="Example Physical Viewer" [navItems]="navItems">
 *     <router-outlet />
 *   </zb-portal-app-shell>
 */
@Component({
  selector: 'zb-portal-app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, MatSidenavModule, MatToolbarModule, MatIconModule, ZbUserMenuComponent],
  templateUrl: './zb-portal-app-shell.html',
  styleUrl: './zb-portal-app-shell.scss',
})
export class ZbPortalAppShellComponent implements OnInit {
  /** The app's portal URL segment — its `<base href>` without slashes (e.g. `example-physical-viewer`). */
  readonly appName = input.required<string>();
  /** The app's display name, beside "ZeroBias" in the standalone toolbar. */
  readonly appTitle = input<string>('');
  /** The toolbar icon (relative to the app's base href). */
  readonly appIcon = input<string>('app-icon.svg');
  /** The standalone side rail's links; none hides the rail. */
  readonly navItems = input<readonly ZbPortalNavItem[]>([]);

  /** Running in the portal's iframe: the portal's own toolbar and nav frame the app, so the shell's are hidden. */
  protected readonly inPortal = BrowserUtils.isIframeApp();
  private readonly nav = inject(NavigationService);

  ngOnInit(): void {
    this.nav.start(this.appName());
  }
}
