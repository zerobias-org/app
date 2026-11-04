import { Injectable, inject } from '@angular/core';
import { ZerobiasClientApiService, ZerobiasClientAppService } from '@zerobias-com/zerobias-angular-client';

/* TO MOVE → ngx-library (see ./README.md). Self-contained: no imports from the app. */

/**
 * The app's handle on the ZeroBias client: `api` (every SDK client — `platformClient`, `graphqlClient`, …) and `app`
 * (session, orgs, SSO), both from the Angular client. `init()` establishes / checks the session once.
 */
@Injectable({ providedIn: 'root' })
export class ZbClientService {
  readonly api = inject(ZerobiasClientApiService);
  readonly app = inject(ZerobiasClientAppService);
  private initialized?: Promise<void>;

  init(): Promise<void> {
    if (!this.initialized) {
      this.initialized = this.app.init((req) => req).then(() => undefined);
    }
    return this.initialized;
  }
}
