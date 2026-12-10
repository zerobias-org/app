import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { NavigationService } from '@zerobias-com/zerobias-angular-client';
import { BrowserUtils } from '@zerobias-com/zerobias-client';
import { ZbEmptyStateContainerComponent } from '@zerobias-org/ngx-library';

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
 *    of `navItems` (an empty state while there are none).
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
  imports: [
    RouterLink, RouterLinkActive, MatSidenavModule, MatToolbarModule, MatIconModule, ZbEmptyStateContainerComponent,
    ZbUserMenuComponent,
  ],
  templateUrl: './zb-portal-app-shell.html',
  styleUrl: './zb-portal-app-shell.scss',
})
export class ZbPortalAppShellComponent implements OnInit {
  /** The app's portal URL segment — its `<base href>` without slashes (e.g. `example-physical-viewer`). */
  readonly appName = input.required<string>();
  /** The app's display name, beside "ZeroBias" in the standalone toolbar. */
  readonly appTitle = input<string>('');
  /**
   * The toolbar icon (relative to the app's base href). Defaults to the app's own tile icon,
   * `public/images/nav/color/app_<app_name>.svg`: the same path the generated nav YAML names, so one file serves both.
   */
  readonly appIcon = input<string>();
  /** The standalone side rail's links; none shows the rail's empty state. */
  readonly navItems = input<readonly ZbPortalNavItem[]>([]);

  protected readonly iconSrc = computed(
    () => this.appIcon() ?? `images/nav/color/app_${this.appName().replace(/-/g, '_')}.svg`,
  );

  /** Running in the portal's iframe: the portal's own toolbar and nav frame the app, so the shell's are hidden. */
  protected readonly inPortal = BrowserUtils.isIframeApp();
  private readonly nav = inject(NavigationService);

  ngOnInit(): void {
    this.nav.start(this.appName());
  }
}
