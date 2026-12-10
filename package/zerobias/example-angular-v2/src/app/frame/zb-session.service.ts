import { inject, Injectable, signal } from '@angular/core';
import type { Subscription } from 'rxjs';
import type { Org, WhoAmI } from '@zerobias-com/dana-sdk';
import type { ZerobiasClientApi } from '@zerobias-com/zerobias-client';
import { ZbClientService } from './zb-client.service';

/**
 * Session state as signals — the Angular counterpart of the React `SessionProvider`. `user` / `org`
 * are sourced from the client's RxJS streams (`app.getWhoAmI()`, `app.getCurrentOrg()`); `api` is
 * the direct SDK handle every feature component reads. `connect()` is called once from the
 * APP_INITIALIZER, after `ZbClientService.init()` has resolved.
 */
@Injectable({ providedIn: 'root' })
export class ZbSessionService {
  private readonly zb = inject(ZbClientService);
  private readonly subs: Subscription[] = [];

  /** True once the client has initialized and the streams are wired. */
  readonly ready = signal(false);
  readonly user = signal<WhoAmI | undefined>(undefined);
  readonly org = signal<Org | undefined>(undefined);
  /** Direct SDK access for feature components. Undefined until ready. */
  readonly api = signal<ZerobiasClientApi | undefined>(undefined);

  /** Wire the streams. Call once, after the client's init() has resolved. */
  connect(): void {
    if (this.ready()) return;
    this.api.set(this.zb.api);
    this.subs.push(this.zb.app.getWhoAmI().subscribe((u) => this.user.set(u)));
    this.subs.push(this.zb.app.getCurrentOrg().subscribe((o) => this.org.set(o)));
    this.ready.set(true);
  }

  /**
   * Switch the active org, then restart the app at its entry URL. Everything an app loaded — pages, and the root
   * services' caches — belongs to the old org, so a clean start is the only switch every app gets right without
   * wiring each page to the org. The client starts in the user's saved default org, which `selectOrg` has just set.
   * The entry URL, not the current one: a deep link into the old org's data (a boundary, a plan) would not resolve.
   */
  async selectOrg(next: Org): Promise<void> {
    const current = this.org()?.id?.toString();
    await this.zb.app.selectOrg(next);
    if (next.id?.toString() !== current) {
      this.restartApp();
    }
  }

  /** Reload at the app's entry URL (its `<base href>`). A seam for tests. */
  restartApp(): void {
    window.location.assign(document.baseURI);
  }

  logout(): void {
    this.zb.app.onLogout();
  }
}
