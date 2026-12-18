import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { environment } from '../environments/environment';
import en from '../i18n/en.json';
import { routes } from './app.routes';
import { provideZbApp } from './frame/zb-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // The ZeroBias app frame: client + session bootstrap, ngx-library providers (see frame/README.md).
    // `en`: the English the library components show; `npm run i18n:check` finds a missing key.
    ...provideZbApp(environment, en),
  ],
};
