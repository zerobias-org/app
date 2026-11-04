import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { ZeroBiasMessageType } from '@zerobias-com/zerobias-client';
import { ZbThemeService } from '@zerobias-org/ngx-library';

/**
 * TO MOVE → ngx-library (see ../README.md). Self-contained: no imports from the app.
 *
 * A stand-in portal for developing an app without the real one: it loads the app at its entry URL in an iframe and
 * plays the portal's side of the `app_ready` / `app_nav` handshake, logging every message both ways.
 *
 *   app → `app_ready`  → the harness sends the theme (ngx-library ZbThemeService, as the portal does), then
 *                        `app_nav { pathname }` with the route held in its own `?app=` (a deep link)
 *   app → `app_nav`    → the harness stores the route in `?app=` (replaceUrl), as the portal keeps it in its URL
 *
 * Refreshing the harness page therefore exercises a deep link: the iframe reloads at the entry URL and the route is
 * handed back over postMessage. Inside the iframe the shell's toolbar and rail should be hidden.
 *
 * What it shows: the app is framed correctly and the messages flow both ways. What it does NOT guarantee: that the
 * real portal routes to the app. The portal maps app paths to its own URL through its nav / route map, and it only
 * does that for apps it knows, so routing still has to be checked in the portal.
 *
 * Mount it on a dev-only route of the app itself (same origin, which is the local-dev portal origin):
 *
 *   { path: 'portal-test', loadComponent: () => import('./pages/portal-test').then((m) => m.PortalTest) }
 *   // pages/portal-test.ts template:  <zb-portal-test-harness appName="physical-viewer" />
 */
@Component({
  selector: 'zb-portal-test-harness',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="zb-harness-bar">
      <strong>Portal test harness</strong>
      <span class="zb-harness-route">route: <code>{{ appRoute() }}</code></span>
      <button type="button" (click)="reload()">Reload iframe</button>
      <button type="button" (click)="log.set([])">Clear log</button>
    </div>
    <iframe #frame [src]="src()" title="App in a portal iframe"></iframe>
    <ol class="zb-harness-log">
      @for (entry of log(); track $index) {
        <li><code>{{ entry }}</code></li>
      }
    </ol>
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: var(--zb-spacing-sm); }
    .zb-harness-bar { display: flex; align-items: center; gap: var(--zb-spacing-md); color: var(--zb-text); }
    .zb-harness-route {
      flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--zb-secondary-text);
    }
    iframe {
      flex: 1 1 auto; min-height: 0; width: 100%;
      border: 2px dashed var(--zb-primary); border-radius: var(--zb-radius-md);
    }
    .zb-harness-log {
      flex: 0 0 auto; max-height: 120px; overflow: auto; margin: 0; font-size: 12px; color: var(--zb-secondary-text);
    }
  `,
})
export class ZbPortalTestHarnessComponent {
  /** The app's portal URL segment — its `<base href>` without slashes (e.g. `physical-viewer`). */
  readonly appName = input.required<string>();

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly theme = inject(ZbThemeService);
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');

  /** The app's entry URL — never a sub-route, like the portal. */
  protected readonly src = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(`${location.origin}/${this.appName()}/`));
  /** The app-relative route this "portal" holds (its deep link). */
  protected readonly appRoute = signal(this.route.snapshot.queryParamMap.get('app') ?? '/');
  protected readonly log = signal<string[]>([]);

  constructor() {
    const onMessage = (event: MessageEvent) => {
      const app = this.frame().nativeElement.contentWindow;
      if (!app || event.source !== app || event.origin !== location.origin) {
        return;
      }
      this.note(`app → portal  ${JSON.stringify(event.data)}`);
      if (event.data?.type === ZeroBiasMessageType.APP_READY) {
        // As the portal does on app_ready: the theme (later changes go out from ZbThemeService itself, to every
        // iframe), then the route.
        this.theme.broadcastThemeToIframe(this.frame().nativeElement, location.origin);
        this.note(`portal → app  theme (${this.theme.isDarkMode() ? 'dark' : 'light'})`);
        const message = { type: ZeroBiasMessageType.APP_NAV, pathname: this.appRoute() };
        app.postMessage(message, location.origin);
        this.note(`portal → app  ${JSON.stringify(message)}`);
      } else if (event.data?.type === ZeroBiasMessageType.APP_NAV) {
        const prefix = `/${this.appName()}`;
        const pathname = String(event.data.pathname ?? '');
        const route = (pathname.startsWith(prefix) ? pathname.slice(prefix.length) : pathname) || '/';
        this.appRoute.set(route);
        void this.router.navigate([], { queryParams: { app: route }, queryParamsHandling: 'merge', replaceUrl: true });
      }
    };
    window.addEventListener('message', onMessage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('message', onMessage));
  }

  protected reload(): void {
    this.note('reload iframe (entry URL)');
    this.frame().nativeElement.contentWindow?.location.reload();
  }

  private note(entry: string): void {
    this.log.update((log) => [...log, entry]);
  }
}
